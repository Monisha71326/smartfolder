from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from pathlib import Path
import sqlite3, hashlib, os, datetime, subprocess, sys, shutil, csv, json, uuid, hmac, secrets, time, contextvars

APP_DIR=Path.home()/'.smart_class_file_manager'
APP_DIR.mkdir(exist_ok=True)
USERS_DIR=APP_DIR/'users'; USERS_DIR.mkdir(exist_ok=True)   # one private folder + database per person
LEGACY_DB=APP_DIR/'index.db'                                  # single-user database from older versions
ACCOUNTS=APP_DIR/'accounts.db'
SECRET_FILE=APP_DIR/'secret.key'
if not SECRET_FILE.exists(): SECRET_FILE.write_text(secrets.token_hex(32))
SECRET=SECRET_FILE.read_text().strip().encode()

# Public routes: everything else needs a signed-in user (X-Token header).
PUBLIC={'/api/health','/api/users','/api/login'}
CUR=contextvars.ContextVar('cur_user',default=None)

async def auth(request:Request):
 if request.method=='OPTIONS' or request.url.path in PUBLIC or not request.url.path.startswith('/api/'): return
 u=verify_token(request.headers.get('x-token',''))
 if not u: raise HTTPException(401,'Please sign in')
 CUR.set(u)

app=FastAPI(title='Smart Class File Manager API', version='2.0.0', dependencies=[Depends(auth)])
app.add_middleware(CORSMiddleware,allow_origins=['*'],allow_methods=['*'],allow_headers=['*'])

SUPPORTED={'.pdf','.doc','.docx','.xls','.xlsx','.ppt','.pptx','.txt','.jpg','.jpeg','.png','.csv','.zip','.bmp','.webp'}

SCHEMA='''CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY,path TEXT UNIQUE,name TEXT,ext TEXT,size INTEGER,created REAL,modified REAL,indexed REAL,scanned REAL,category TEXT,content TEXT,hash TEXT,favorite INTEGER DEFAULT 0,opened INTEGER DEFAULT 0,missing INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS folders(id INTEGER PRIMARY KEY,path TEXT UNIQUE,added REAL,last_scan REAL,status TEXT DEFAULT 'Ready');
 CREATE TABLE IF NOT EXISTS tags(id INTEGER PRIMARY KEY,name TEXT UNIQUE); CREATE TABLE IF NOT EXISTS file_tags(file_id INTEGER,tag_id INTEGER,PRIMARY KEY(file_id,tag_id));
 CREATE TABLE IF NOT EXISTS scan_history(id INTEGER PRIMARY KEY,folder TEXT,started REAL,finished REAL,files_found INTEGER,errors INTEGER);
 CREATE TABLE IF NOT EXISTS search_history(id INTEGER PRIMARY KEY,q TEXT,at REAL); CREATE TABLE IF NOT EXISTS categories(name TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
 CREATE TABLE IF NOT EXISTS ignored(path TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS undo_log(token TEXT PRIMARY KEY,label TEXT,payload TEXT,at REAL);'''
DEFAULT_CATEGORIES=['Workbooks','Worksheets','Class Notes','Question Papers','Answer Keys','Assignments','Lesson Plans','Study Materials','Exam Materials','Certificates','Images','Reports','Personal Documents','Other Files']
_ready=set()
def init_user_db(path):
 c=sqlite3.connect(path)
 try:
  c.executescript(SCHEMA)
  for cat in DEFAULT_CATEGORIES: c.execute('INSERT OR IGNORE INTO categories VALUES(?)',(cat,))
  c.commit()
 finally: c.close()

def user_dir():
 u=CUR.get()
 if not u: raise HTTPException(401,'Please sign in')
 d=USERS_DIR/u['id']; d.mkdir(exist_ok=True); return d
def db():
 """Opens the database of the signed-in user ONLY. There is no way to reach another user's database from here."""
 path=user_dir()/'index.db'
 if str(path) not in _ready: init_user_db(path); _ready.add(str(path))
 c=sqlite3.connect(path); c.row_factory=sqlite3.Row; c.execute('PRAGMA foreign_keys=ON'); return c

# ---------- Accounts (people who use this computer) ----------
def acc():
 c=sqlite3.connect(ACCOUNTS); c.row_factory=sqlite3.Row
 c.execute('CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,salt TEXT,pin_hash TEXT,created REAL)')
 return c
def hash_pin(pin,salt): return hashlib.pbkdf2_hmac('sha256',pin.encode(),bytes.fromhex(salt),120000).hex()
def make_token(uid): return uid+'.'+hmac.new(SECRET,uid.encode(),'sha256').hexdigest()
def verify_token(tok):
 uid,_,sig=tok.partition('.')
 if not uid or not sig or not hmac.compare_digest(sig,hmac.new(SECRET,uid.encode(),'sha256').hexdigest()): return None
 with acc() as c: r=c.execute('select id,name from users where id=?',(uid,)).fetchone()
 return dict(r) if r else None

class UserIn(BaseModel):
 name:str
 pin:str=''

def clean_name(n):
 n=' '.join(n.split())
 if not n: raise HTTPException(400,'Please enter your name')
 if len(n)>40: raise HTTPException(400,'Name is too long (max 40 characters)')
 return n

@app.get('/api/users')
def list_users():
 """Names for the sign-in dropdown. Nothing else about a person is exposed."""
 with acc() as c: return [{'name':r['name'],'locked':bool(r['pin_hash'])} for r in c.execute('select name,pin_hash from users order by name collate nocase')]

@app.post('/api/users')
def create_user(data:UserIn):
 name=clean_name(data.name); pin=data.pin.strip()
 if pin and not 4<=len(pin)<=20: raise HTTPException(400,'PIN must be 4 to 20 characters (or leave it empty)')
 with acc() as c:
  if c.execute('select 1 from users where name=?',(name,)).fetchone(): raise HTTPException(409,'That name already exists. Pick it from the list and sign in')
  first=c.execute('select count(*) n from users').fetchone()['n']==0
  uid=uuid.uuid4().hex; salt=secrets.token_hex(16)
  c.execute('insert into users values(?,?,?,?,?)',(uid,name,salt,hash_pin(pin,salt) if pin else '',time.time()))
 d=USERS_DIR/uid; d.mkdir(exist_ok=True)
 migrated=False
 if first and LEGACY_DB.exists():   # the very first person inherits the index built before profiles existed
  shutil.copy2(LEGACY_DB,d/'index.db'); LEGACY_DB.rename(APP_DIR/'index.legacy.db'); migrated=True
 return {'token':make_token(uid),'name':name,'migrated':migrated}

@app.post('/api/login')
def login(data:UserIn):
 with acc() as c: r=c.execute('select * from users where name=?',(clean_name(data.name),)).fetchone()
 if not r: raise HTTPException(404,'No such user. Type a new name to create one')
 if r['pin_hash'] and not hmac.compare_digest(r['pin_hash'],hash_pin(data.pin.strip(),r['salt'])):
  time.sleep(0.7); raise HTTPException(403,'Wrong PIN')
 return {'token':make_token(r['id']),'name':r['name']}

@app.get('/api/me')
def me(): return {'name':CUR.get()['name']}

def categorize(name,ext,content=''):
 s=(name+' '+content[:2000]).lower()
 if ext in ['.xlsx','.xls']: return 'Workbooks'
 if ext in ['.jpg','.jpeg','.png','.bmp','.webp']: return 'Images'
 rules=[('Question Papers',['question paper','questionpaper','exam paper','test paper']),('Answer Keys',['answer key','answers']),('Assignments',['assignment']),('Lesson Plans',['lesson plan']),('Certificates',['certificate']),('Class Notes',['class note','notes']),('Worksheets',['worksheet']),('Study Materials',['study material','study guide']),('Reports',['report'])]
 for category,terms in rules:
  if any(t in s for t in terms): return category
 return 'Other Files'

def extract(path):
 p=Path(path); ext=p.suffix.lower()
 try:
  if ext=='.pdf':
   import fitz
   doc=fitz.open(path); return '\n'.join(page.get_text() for page in doc)[:150000]
  if ext=='.docx':
   from docx import Document
   d=Document(path); return '\n'.join(x.text for x in d.paragraphs)[:100000]
  if ext=='.xlsx':
   from openpyxl import load_workbook
   w=load_workbook(path,read_only=True,data_only=True); out=[]
   for sh in w:
    out.extend(' '.join(str(v) for v in row if v is not None) for row in sh.iter_rows(values_only=True))
   return '\n'.join(out)[:100000]
  if ext=='.pptx':
   from pptx import Presentation
   prs=Presentation(path); return '\n'.join(shape.text for slide in prs.slides for shape in slide.shapes if hasattr(shape,'text'))[:100000]
  if ext in ['.txt','.csv']: return p.read_text(errors='ignore')[:100000]
 except Exception: return ''
 return ''

def file_hash(path):
 h=hashlib.sha256()
 try:
  with open(path,'rb') as f:
   for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
  return h.hexdigest()
 except: return ''

class FolderIn(BaseModel): path:str
class OpenIn(BaseModel): path:str
class CategoryIn(BaseModel): category:str
class TagIn(BaseModel): tag:str
class DeleteIn(BaseModel):
 ids:list[int]

def is_under(path,root):
 # True when path is root itself or sits inside it (separator-aware, so D:\Class never matches D:\Class2)
 a=os.path.normcase(os.path.normpath(path)); b=os.path.normcase(os.path.normpath(root))
 return a==b or a.startswith(b.rstrip('\\/')+os.sep)

def chunks(items,n=500):
 for i in range(0,len(items),n): yield items[i:i+n]

def forget_files(c,ids,label,folder_row=None,ignore=False):
 """Remove files (and their tags) from the index ONLY. Real files on disk are never touched.
 ignore=True also remembers the paths so a rescan does not bring them back. Snapshot allows undo for 1 hour."""
 if not ids and not folder_row: return None
 rows=[]; tags=[]
 for part in chunks(ids):
  m=','.join('?'*len(part))
  rows+=[dict(r) for r in c.execute(f'select * from files where id in ({m})',part)]
  tags+=[list(r) for r in c.execute(f'select file_id,tag_id from file_tags where file_id in ({m})',part)]
 ign=[r['path'] for r in rows] if ignore else []
 token=uuid.uuid4().hex[:12]
 c.execute('delete from undo_log where at<?',(time_now()-3600,))
 c.execute('insert into undo_log values(?,?,?,?)',(token,label,json.dumps({'files':rows,'tags':tags,'folder':folder_row,'ignored':ign}),time_now()))
 for part in chunks(ids):
  m=','.join('?'*len(part))
  c.execute(f'delete from file_tags where file_id in ({m})',part)
  c.execute(f'delete from files where id in ({m})',part)
 for pth in ign: c.execute('insert or ignore into ignored(path) values(?)',(pth,))
 return token

@app.get('/api/health')
def health(): return {'status':'ok'}
@app.get('/api/dashboard')
def dashboard():
 with db() as c:
  total=c.execute('select count(*) n from files where missing=0').fetchone()['n']; folders=c.execute('select count(*) n from folders').fetchone()['n']
  today=datetime.date.today().isoformat(); todaycount=c.execute('select count(*) n from files where date(indexed,"unixepoch","localtime")=?',(today,)).fetchone()['n']
  extcounts=[dict(r) for r in c.execute('select ext,count(*) count from files where missing=0 group by ext order by count desc')]
  cats=[dict(r) for r in c.execute('select category,count(*) count from files where missing=0 group by category order by count desc')]
  fav=c.execute('select count(*) n from files where favorite=1').fetchone()['n']; dups=c.execute('select count(*) n from (select hash from files where hash<>"" and size>0 and missing=0 group by hash having count(*)>1)').fetchone()['n']
  recent=[dict(r) for r in c.execute('select * from files where missing=0 order by indexed desc limit 10')]
  return {'total_files':total,'folders':folders,'today_added':todaycount,'favorites':fav,'duplicate_groups':dups,'extension_counts':extcounts,'categories':cats,'recent':recent}
@app.get('/api/folders')
def folders():
 with db() as c:
  paths=[r['path'] for r in c.execute('select path from files where missing=0')]
  out=[]
  for r in c.execute('select * from folders order by path'):
   d=dict(r); d['files']=sum(1 for x in paths if is_under(x,d['path'])); out.append(d)
  return out
@app.post('/api/folders')
def add_folder(data:FolderIn):
 p=Path(data.path).expanduser()
 if not p.exists() or not p.is_dir(): raise HTTPException(400,'Folder path does not exist or is not a folder')
 rp=str(p.resolve())
 with db() as c:
  exists=c.execute('select 1 from folders where path=?',(rp,)).fetchone() is not None
  if not exists: c.execute('insert into folders(path,added) values(?,?)',(rp,time_now()))
 return {'ok':True,'path':rp,'exists':exists}
def time_now(): return datetime.datetime.now().timestamp()
@app.delete('/api/folders')
def remove_folder(path:str):
 """Stop watching a folder AND forget every file that was indexed from it (originals on disk are never touched).
 Files that are also covered by another watched folder are kept."""
 with db() as c:
  frow=c.execute('select * from folders where path=?',(path,)).fetchone()
  if not frow: raise HTTPException(404,'Folder is not in the list')
  others=[r['path'] for r in c.execute('select path from folders where path<>?',(path,))]
  ids=[r['id'] for r in c.execute('select id,path from files') if is_under(r['path'],path) and not any(is_under(r['path'],o) for o in others)]
  token=forget_files(c,ids,'Folder removed',dict(frow))
  c.execute('delete from folders where path=?',(path,))
 return {'ok':True,'removed_files':len(ids),'undo':token}
@app.post('/api/scan')
def scan_all():
 """Incremental scan: only NEW or CHANGED files are read. Unchanged files cost one stat() and nothing else.
 Files removed from the dashboard (ignored list) are skipped. Files deleted on disk are dropped from the index."""
 with db() as c:
  roots=[r['path'] for r in c.execute('select path from folders')]
  ignored={r['path'] for r in c.execute('select path from ignored')}
  known={r['path']:r['modified'] for r in c.execute('select path,modified from files')}
 n_new=n_upd=n_same=errors=removed=0
 for root in roots:
  started=time_now(); found=0; seen=set()
  with db() as c: c.execute('update folders set status="Scanning" where path=?',(root,))
  for dirpath,dirs,files in os.walk(root):
   dirs[:]=[d for d in dirs if not d.startswith('.') and d.lower() not in ['node_modules','venv','.git']]
   for filename in files:
    path=os.path.join(dirpath,filename); ext=Path(filename).suffix.lower()
    if ext not in SUPPORTED or path in ignored: continue
    try:
     st=os.stat(path); found+=1; seen.add(path)
     if path in known and known[path]==st.st_mtime: n_same+=1; continue
     content=extract(path); h=file_hash(path); now=time_now(); cat=categorize(filename,ext,content)
     with db() as c:
      c.execute('''insert into files(path,name,ext,size,created,modified,indexed,scanned,category,content,hash,missing) values(?,?,?,?,?,?,?,?,?,?,?,0)
      on conflict(path) do update set name=excluded.name,ext=excluded.ext,size=excluded.size,created=excluded.created,modified=excluded.modified,scanned=excluded.scanned,category=excluded.category,content=excluded.content,hash=excluded.hash,missing=0''', (path,filename,ext,st.st_size,st.st_ctime,st.st_mtime,now,now,cat,content,h))
     if path in known: n_upd+=1
     else: n_new+=1
     known[path]=st.st_mtime
    except Exception: errors+=1
  with db() as c:
   c.execute('update folders set status="Ready",last_scan=? where path=?',(time_now(),root))
   c.execute('insert into scan_history(folder,started,finished,files_found,errors) values(?,?,?,?,?)',(root,started,time_now(),found,errors))
   # Skipped when the root itself is unreachable (e.g. unplugged drive) so nothing is wiped by mistake.
   if os.path.isdir(root):
    gone=[r['id'] for r in c.execute('select id,path from files') if is_under(r['path'],root) and r['path'] not in seen and not os.path.exists(r['path'])]
    if gone: forget_files(c,gone,'Missing files cleaned'); removed+=len(gone)
 return {'ok':True,'scanned':n_new+n_upd+n_same,'new':n_new,'updated':n_upd,'unchanged':n_same,'errors':errors,'folders':len(roots),'removed':removed}
@app.get('/api/files')
def list_files(q:str='',category:str='',ext:str='',favorite:bool=False,limit:int=100,offset:int=0):
 limit=max(1,min(limit,500)); offset=max(0,offset)
 with db() as c:
  where=' where missing=0'; args=[]
  if q:
   where+=' and (name like ? or path like ? or content like ?)'; args.extend([f'%{q}%',f'%{q}%',f'%{q}%'])
   if offset==0: c.execute('insert into search_history(q,at) values(?,?)',(q,time_now()))
  if category: where+=' and category=?'; args.append(category)
  if ext: where+=' and ext=?'; args.append(ext)
  if favorite: where+=' and favorite=1'
  total=c.execute('select count(*) n from files'+where,args).fetchone()['n']
  cols='id,path,name,ext,size,created,modified,indexed,scanned,category,hash,favorite,opened,missing'
  rows=[dict(r) for r in c.execute(f'select {cols} from files{where} order by modified desc limit ? offset ?',args+[limit,offset])]
  return {'items':rows,'count':len(rows),'total':total,'offset':offset,'limit':limit}
@app.get('/api/categories')
def categories():
 with db() as c: return [dict(r) for r in c.execute('select name from categories order by name')]
@app.post('/api/files/{file_id}/favorite')
def toggle_favorite(file_id:int):
 with db() as c:
  r=c.execute('select favorite from files where id=?',(file_id,)).fetchone()
  if not r: raise HTTPException(404,'File not found')
  val=0 if r['favorite'] else 1; c.execute('update files set favorite=? where id=?',(val,file_id)); return {'favorite':val}
@app.post('/api/files/{file_id}/category')
def change_category(file_id:int,data:CategoryIn):
 with db() as c:
  c.execute('insert or ignore into categories(name) values(?)',(data.category,)); c.execute('update files set category=? where id=?',(data.category,file_id)); return {'ok':True}
@app.post('/api/files/{file_id}/open')
def open_file(file_id:int):
 with db() as c:
  r=c.execute('select path from files where id=?',(file_id,)).fetchone()
  if not r: raise HTTPException(404)
  p=r['path']; c.execute('update files set opened=opened+1 where id=?',(file_id,))
 if not os.path.exists(p):
  with db() as c: forget_files(c,[file_id],'Missing file cleaned')
  raise HTTPException(404,'That file no longer exists on disk, so it was removed from the index')
 if sys.platform=='win32': os.startfile(p)
 elif sys.platform=='darwin': subprocess.Popen(['open',p])
 else: subprocess.Popen(['xdg-open',p])
 return {'ok':True}
@app.post('/api/files/{file_id}/reveal')
def reveal_file(file_id:int):
 with db() as c: r=c.execute('select path from files where id=?',(file_id,)).fetchone()
 if not r: raise HTTPException(404)
 path=r['path']; folder=os.path.dirname(path)
 if sys.platform=='win32': subprocess.Popen(['explorer','/select,',path])
 elif sys.platform=='darwin': subprocess.Popen(['open',folder])
 else: subprocess.Popen(['xdg-open',folder])
 return {'ok':True}
@app.get('/api/duplicates')
def duplicates():
 with db() as c:
  groups=[]
  for g in c.execute('select hash from files where hash<>"" and size>0 and missing=0 group by hash having count(*)>1').fetchall():
   files=[dict(r) for r in c.execute('select id,name,path,ext,size,category,modified,favorite from files where hash=? and missing=0 order by modified desc',(g['hash'],))]
   groups.append({'hash':g['hash'],'copies':len(files),'files':files})
  return groups
@app.get('/api/today')
def today():
 with db() as c: return [dict(r) for r in c.execute('select * from files where date(indexed,"unixepoch","localtime")=date("now","localtime") and missing=0 order by indexed desc')]
@app.get('/api/recent')
def recent():
 with db() as c: return [dict(r) for r in c.execute('select * from files where opened>0 and missing=0 order by scanned desc limit 100')]
@app.get('/api/scan-history')
def history():
 with db() as c: return [dict(r) for r in c.execute('select * from scan_history order by id desc limit 100')]
@app.post('/api/backup')
def backup():
 target=user_dir()/('backup_'+datetime.datetime.now().strftime('%Y%m%d_%H%M%S')+'.db'); shutil.copy2(user_dir()/'index.db',target); return {'path':str(target)}
@app.get('/api/export')
def export_inventory():
 target=user_dir()/'file_inventory.csv'
 with db() as c, open(target,'w',newline='',encoding='utf-8-sig') as f:
  w=csv.writer(f); w.writerow(['Name','Path','Extension','Size','Category','Modified','Favorite']);
  for r in c.execute('select name,path,ext,size,category,modified,favorite from files where missing=0'): w.writerow(list(r))
 return {'path':str(target)}
@app.get('/api/file/{file_id}/preview')
def preview(file_id:int):
 with db() as c: r=c.execute('select path,ext,content from files where id=?',(file_id,)).fetchone()
 if not r: raise HTTPException(404)
 return {'path':r['path'],'ext':r['ext'],'text':r['content'][:5000]}

@app.post('/api/files/delete')
def delete_files(data:DeleteIn):
 """Remove files from the dashboard/index only. The real files on disk are NEVER deleted,
 and they stay hidden on future scans until you use Settings > Bring them back."""
 ids=list(dict.fromkeys(data.ids))
 if not ids: raise HTTPException(400,'No files selected')
 with db() as c: token=forget_files(c,ids,'Files removed',ignore=True)
 return {'ok':True,'removed':len(ids),'undo':token}

@app.post('/api/undo/{token}')
def undo(token:str):
 with db() as c:
  r=c.execute('select payload from undo_log where token=?',(token,)).fetchone()
  if not r: raise HTTPException(404,'Nothing to undo (undo is available for 1 hour)')
  p=json.loads(r['payload'])
  f=p.get('folder')
  if f: c.execute('insert or ignore into folders(path,added,last_scan,status) values(?,?,?,?)',(f['path'],f['added'],f['last_scan'],'Ready'))
  for row in p['files']:
   cols=list(row.keys())
   c.execute(f"insert or replace into files({','.join(cols)}) values({','.join('?'*len(cols))})",[row[k] for k in cols])
  for ft in p['tags']: c.execute('insert or ignore into file_tags values(?,?)',ft)
  for pth in p.get('ignored',[]): c.execute('delete from ignored where path=?',(pth,))
  c.execute('delete from undo_log where token=?',(token,))
 return {'ok':True,'restored':len(p['files'])}

@app.get('/api/cleanup')
def cleanup():
 year_ago=time_now()-365*86400
 base='select id,name,path,ext,size,category,modified,favorite,opened from files where missing=0 and '
 with db() as c:
  q=lambda sql,a=(): [dict(r) for r in c.execute(sql,a)]
  return {'empty':q(base+'size=0 order by name limit 100'),
          'large':q(base+'size>0 order by size desc limit 10'),
          'stale':q(base+'modified<? and opened=0 and favorite=0 order by modified asc limit 50',(year_ago,))}

@app.post('/api/cleanup/missing')
def clean_missing():
 with db() as c:
  gone=[r['id'] for r in c.execute('select id,path from files') if not os.path.exists(r['path'])]
  token=forget_files(c,gone,'Missing files cleaned')
 return {'ok':True,'removed':len(gone),'undo':token}

@app.get('/api/ignored')
def ignored_count():
 with db() as c: return {'count':c.execute('select count(*) n from ignored').fetchone()['n']}

@app.delete('/api/ignored')
def clear_ignored():
 with db() as c:
  n=c.execute('select count(*) n from ignored').fetchone()['n']; c.execute('delete from ignored')
 return {'ok':True,'cleared':n}

# ---------- Folder picker (drive dropdown + folder browser) ----------
class MkdirIn(BaseModel):
 parent:str
 name:str

@app.get('/api/fs/roots')
def fs_roots():
 """Drives the user can choose from, plus quick places (Desktop, Documents, Downloads)."""
 drives=[]
 if sys.platform=='win32':
  import ctypes
  mask=ctypes.windll.kernel32.GetLogicalDrives()
  for i in range(26):
   if not mask&(1<<i): continue
   letter=chr(65+i); root=f'{letter}:\\'
   kind=ctypes.windll.kernel32.GetDriveTypeW(root)   # 2 removable, 3 fixed, 4 network, 5 cd-rom
   buf=ctypes.create_unicode_buffer(261)
   ready=ctypes.windll.kernel32.GetVolumeInformationW(root,buf,261,None,None,None,None,0)
   if not ready and kind!=3: continue   # skip empty card readers / CD drives
   name={2:'Removable',3:'Local Disk',4:'Network',5:'CD/DVD'}.get(kind,'Drive')
   label=buf.value or name
   drives.append({'path':root,'label':f'{letter}: Drive ({label})'})
 else:
  drives.append({'path':'/','label':'Computer (/)'})
 home=Path.home(); places=[{'path':str(home),'label':'Home'}]
 for n in ['Desktop','Documents','Downloads']:
  if (home/n).is_dir(): places.append({'path':str(home/n),'label':n})
 return {'drives':drives,'shortcuts':places}

@app.get('/api/fs/list')
def fs_list(path:str):
 p=Path(path)
 if not p.is_dir(): raise HTTPException(400,'That folder is not available')
 folders=[]; nfiles=0
 try:
  with os.scandir(p) as it:
   for e in it:
    try:
     if e.is_dir(follow_symlinks=False):
      if e.name.startswith(('.','$')) or e.name=='System Volume Information': continue
      folders.append({'name':e.name,'path':e.path})
     elif e.is_file() and Path(e.name).suffix.lower() in SUPPORTED: nfiles+=1
    except OSError: continue
 except PermissionError: raise HTTPException(403,'You do not have permission to open this folder')
 folders.sort(key=lambda x:x['name'].lower())
 with db() as c: added=c.execute('select 1 from folders where path=?',(str(p.resolve()),)).fetchone() is not None
 return {'path':str(p),'parent':None if p.parent==p else str(p.parent),'folders':folders,'files':nfiles,'added':added}

@app.post('/api/fs/mkdir')
def fs_mkdir(data:MkdirIn):
 name=data.name.strip(); parent=Path(data.parent)
 if not name or name in ('.','..') or name.endswith('.') or any(ch in name for ch in '<>:"/\\|?*'): raise HTTPException(400,'Invalid folder name. Avoid \\ / : * ? " < > |')
 if not parent.is_dir(): raise HTTPException(400,'Parent folder is not available')
 target=parent/name
 if target.exists(): raise HTTPException(409,'A folder with that name already exists')
 try: target.mkdir()
 except OSError as e: raise HTTPException(400,f'Could not create folder: {e.strerror or e}')
 return {'ok':True,'path':str(target)}

# ---------- Serve the React frontend from the same deployment ----------
# Expected build output: <project-root>/frontend/dist
FRONTEND_DIST = Path(__file__).resolve().parents[2] / 'frontend' / 'dist'
FRONTEND_INDEX = FRONTEND_DIST / 'index.html'

@app.get('/{full_path:path}', include_in_schema=False)
def serve_frontend(full_path: str):
    # Keep unknown API URLs as API 404 responses; never return the React page for them.
    if full_path == 'api' or full_path.startswith('api/'):
        raise HTTPException(status_code=404, detail='API endpoint not found')

    if not FRONTEND_INDEX.is_file():
        raise HTTPException(
            status_code=503,
            detail='Frontend build not found. Run npm run build in the frontend folder.'
        )

    root = FRONTEND_DIST.resolve()
    requested = (FRONTEND_DIST / full_path).resolve()

    # Prevent path traversal outside the built frontend directory.
    try:
        requested.relative_to(root)
    except ValueError:
        raise HTTPException(status_code=404, detail='Not found')

    # Serve built assets (JS, CSS, images, etc.). For React routes, return index.html.
    if requested.is_file():
        return FileResponse(requested)
    return FileResponse(FRONTEND_INDEX)
