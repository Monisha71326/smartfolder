import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {LayoutDashboard,Files,CalendarPlus,Clock,Star,FolderOpen,ScanSearch,Settings,Search,RefreshCw,Plus,FileText,Image as ImageIcon,Table,Heart,ExternalLink,Folder,Copy,Download,Sun,Moon,Presentation,Database,X,Trash2,Sparkles,Undo2,ChevronLeft,ChevronRight,FolderPlus,ArrowUp,HardDrive,Check,LogOut,ChevronDown,Lock,UserPlus,User,Users as Users2} from 'lucide-react';
import './style.css';

const API='http://127.0.0.1:8000/api';
type FileItem={id:number,name:string,path:string,ext:string,size:number,category:string,modified:number,favorite:number,content:string,opened:number};
const store=(k:string,v?:string)=>{try{if(v===undefined)return sessionStorage.getItem(k)||'';v?sessionStorage.setItem(k,v):sessionStorage.removeItem(k)}catch{return ''}};
let TOKEN=store('sc_token') as string;let onAuthFail:()=>void=()=>{};
const setToken=(t:string)=>{TOKEN=t;store('sc_token',t)};
const hdr=(h:any={})=>({...h,'X-Token':TOKEN});
const get=(u:string)=>fetch(API+u,{headers:hdr()}).then(r=>{if(r.status===401){onAuthFail();throw new Error('auth')}return r.json()});
const formatSize=(n:number)=>n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;
const T:any={'.pdf':['PDF','#ef4444',FileText],'.doc':['DOC','#3b82f6',FileText],'.docx':['DOC','#3b82f6',FileText],'.xls':['XLS','#16a34a',Table],'.xlsx':['XLS','#16a34a',Table],'.csv':['CSV','#0d9488',Table],'.ppt':['PPT','#f59e0b',Presentation],'.pptx':['PPT','#f59e0b',Presentation],'.txt':['TXT','#64748b',FileText]};
const meta=(e:string)=>T[e]||(['.jpg','.jpeg','.png','.bmp','.webp'].includes(e)?['IMG','#a855f7',ImageIcon]:['FILE','#64748b',Files]);
const SUB:any={'Dashboard':'Everything you have indexed, at a glance.','All Files':'Search by name, path or what is written inside.','Today Added':'Files that were indexed today.','Recently Opened':'Pick up where you left off.','Favorites':'Files you starred.','Duplicate Files':'Identical copies found by SHA-256.','Categories':'Files sorted by what they are for.','Folder Management':'Folders the scanner watches.','Scan History':'Every scan, newest first.','Smart Cleanup':'Find clutter and remove it safely.','Settings':'Backup and export.'};

function CountUp({value}:{value:number}){const[n,setN]=useState(0);const from=useRef(0);
 useEffect(()=>{const s=from.current,t0=performance.now();let raf=0;const step=(t:number)=>{const p=Math.min(1,(t-t0)/900);setN(Math.round(s+(value-s)*(1-Math.pow(1-p,3))));if(p<1)raf=requestAnimationFrame(step);else from.current=value};raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf)},[value]);
 return <>{n.toLocaleString()}</>}

function App(){
 const[page,setPage]=useState('Dashboard'),[query,setQuery]=useState(''),[cat,setCat]=useState(''),[files,setFiles]=useState<FileItem[]>([]),[dash,setDash]=useState<any>({}),[folders,setFolders]=useState<any[]>([]),[categories,setCategories]=useState<any[]>([]),[busy,setBusy]=useState(false),[dark,setDark]=useState(false),[msg,setMsg]=useState<any>(null),[rev,setRev]=useState(0),[pg,setPg]=useState(0),[size,setSize]=useState(25),[total,setTotal]=useState(0),[modal,setModal]=useState<any>(null);
 const[user,setUser]=useState<string|null>(null),[ready,setReady]=useState(false),[umenu,setUmenu]=useState(false);
 const tm=useRef<any>(0);
 const resetData=()=>{setFiles([]);setDash({});setFolders([]);setCategories([]);setTotal(0);setQuery('');setCat('');setPage('Dashboard');setPg(0);setModal(null);setMsg(null);setUmenu(false)};
 const signOut=()=>{setToken('');setUser(null);resetData()};
 onAuthFail=signOut;
 useEffect(()=>{if(!TOKEN){setReady(true);return}get('/me').then(r=>setUser(r.name)).catch(()=>setToken('')).finally(()=>setReady(true))},[]);
 const signedIn=(name:string,token:string)=>{resetData();setToken(token);setUser(name)};
 const notify=(m:string,undoToken?:string|null)=>{setMsg({t:m,undo:undoToken});clearTimeout(tm.current);tm.current=setTimeout(()=>setMsg(null),undoToken?9000:3500)};
 const refresh=()=>{setRev(x=>x+1);load()};
 const undo=async(t:string)=>{const r=await action('/undo/'+t);if(r){notify(r.restored?`Restored ${r.restored} file${r.restored===1?'':'s'}`:'Undo complete');refresh()}};
 const req=useRef(0);
 const load=async()=>{const id=++req.current;try{
  const ep=page==='Today Added'?'/today':page==='Recently Opened'?'/recent':null,off=pg*size;
  const[d,f,c,fo]=await Promise.all([get('/dashboard'),get(ep||'/files?q='+encodeURIComponent(query)+(page==='Favorites'?'&favorite=true':'')+(cat?'&category='+encodeURIComponent(cat):'')+`&limit=${size}&offset=${off}`),get('/categories'),get('/folders')]);
  if(id!==req.current)return;
  let items:any[],t:number;
  if(ep){const all=f.filter((x:any)=>!query||(x.name+x.path).toLowerCase().includes(query.toLowerCase()));t=all.length;items=all.slice(off,off+size)}else{items=f.items||[];t=f.total||0}
  if(t>0&&off>=t&&pg>0){setPg(Math.ceil(t/size)-1);return}
  setDash(d);setFiles(items);setTotal(t);setCategories(c);setFolders(fo)}catch(e:any){if(e?.message!=='auth')notify('Backend not connected. Start FastAPI server first.')}};
 useEffect(()=>{setPg(0)},[query,page,cat,size]);
 useEffect(()=>{if(user)load()},[query,page,cat,pg,size,user]);
 const action=async(url:string,method='POST',body?:any)=>{try{const r=await fetch(API+url,{method,headers:hdr({'Content-Type':'application/json'}),body:body?JSON.stringify(body):undefined});if(r.status===401){onAuthFail();return null}const j=await r.json();if(!r.ok)throw new Error(j.detail||'Request failed');return j}catch(e:any){notify(e.message);return null}};
 const addFolder=async(p:string)=>{const r=await action('/folders','POST',{path:p});if(r){setModal(null);notify(r.exists?'Folder already added. Press Scan folders to pick up only the new files':'Folder added. Press Scan folders to index it');load()}};
 const scan=async()=>{setBusy(true);notify('Scanning selected folders…');const r=await action('/scan');setBusy(false);if(r)notify(r.new+r.updated===0?`Scan complete: no new files (${r.unchanged} already indexed)`:`Scan complete: ${r.new} new, ${r.updated} updated, ${r.unchanged} already indexed`,null);load()};
 const open=(id:number)=>action(`/files/${id}/open`).then(r=>{if(!r)refresh()}),reveal=(id:number)=>action(`/files/${id}/reveal`),fav=(id:number)=>action(`/files/${id}/favorite`).then(()=>load());
 const go=(n:string)=>{setCat('');setPage(n)};
 const askDel=(files:any[],title?:string)=>setModal({del:files,title});
 const del=async(ids:number[])=>{setModal(null);const r=await action('/files/delete','POST',{ids});if(r){notify(`${r.removed} removed from dashboard. Your files on disk are untouched`,r.undo);refresh()}};
 const nav:any=[['Dashboard',LayoutDashboard],['All Files',Files],['Today Added',CalendarPlus,dash.today_added],['Recently Opened',Clock],['Favorites',Star,dash.favorites],['Duplicate Files',Copy,dash.duplicate_groups],['Categories',FolderOpen],['Folder Management',Folder],['Scan History',ScanSearch],['Smart Cleanup',Sparkles],['Settings',Settings]];
 const hour=new Date().getHours(),greet=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
 const list=<Rows files={files} {...{open,reveal,fav,askDel}} onAdd={()=>setModal('add')}/>;
 const counts:any={};(dash.categories||[]).forEach((x:any)=>counts[x.category]=x.count);
 const exts=(dash.extension_counts||[]).slice(0,6),tot=exts.reduce((a:number,x:any)=>a+x.count,0)||1;let acc=0;
 if(!ready)return <div className="app"/>;
 if(!user)return <div className={dark?'app dark':'app'}><Login onDone={signedIn}/></div>;
 return <div className={dark?'app dark':'app'}>
 <aside className="sidebar"><div className="brand"><div className="brand-icon">SC</div><div><b>Smart Class</b><small>File Manager</small></div></div>
  <nav>{nav.map(([n,I,badge]:any)=><button className={'nav '+(page===n?'active':'')} onClick={()=>go(n)} key={n}><I size={18}/><span>{n}</span>{badge>0&&<em>{badge}</em>}</button>)}</nav>
  <div className="sidebar-foot"><div className="user-box">{umenu&&<div className="user-menu"><button onClick={signOut}><Users2 size={15}/>Switch user</button><button onClick={signOut}><LogOut size={15}/>Sign out</button></div>}<button className="user-chip" onClick={()=>setUmenu(!umenu)}><span className="avatar">{user.trim().charAt(0).toUpperCase()}</span><span className="u-name"><b>{user}</b><small>Your private space</small></span><ChevronDown size={16}/></button></div><div className="local"><span className="green-dot"/>Offline, local storage</div><button className="nav" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}<span>{dark?'Light mode':'Dark mode'}</span></button></div></aside>
 <main><header><div><h1>{page}</h1><p>{SUB[page]}</p></div>{page!=='Dashboard'&&<div className="top-actions"><button className="secondary" onClick={()=>setModal('add')}><Plus size={16}/>Add folder</button><button className="primary" onClick={scan} disabled={busy}><RefreshCw size={16} className={busy?'spin':''}/>{busy?'Scanning…':'Scan folders'}</button></div>}</header>
 <div className="page" key={page}>
 {page==='Dashboard'?<>
  <section className={'hero'+(busy?' scanning':'')}><div className="hero-text"><p>{greet}</p><h2><CountUp value={dash.total_files||0}/> files</h2><span>indexed across {dash.folders||0} folders. Nothing leaves your computer.</span>
   <div className="top-actions"><button className="primary light" onClick={scan} disabled={busy}><RefreshCw size={16} className={busy?'spin':''}/>{busy?'Scanning…':'Scan folders'}</button><button className="ghost" onClick={()=>setModal('add')}><Plus size={16}/>Add folder</button></div></div>
   <div className="stack" aria-hidden>{['.pdf','.docx','.xlsx','.pptx'].map((e,i)=>{const[l,c,I]=meta(e);return <div className="sheet" style={{'--c':c,'--k':i} as any} key={e}><I size={22}/><b>{l}</b><i/><i/><i/></div>})}<div className="sweep"/></div></section>
  <section className="stats">{[['Folders',dash.folders,Folder,'#6366f1'],['Added today',dash.today_added,CalendarPlus,'#06b6d4'],['Favorites',dash.favorites,Star,'#f59e0b'],['Duplicate groups',dash.duplicate_groups,Copy,'#ef4444']].map(([l,v,I,c]:any,i)=><Stat key={l} label={l} value={v||0} icon={I} c={c} i={i}/>)}</section>
  <div className="two"><section className="panel"><div className="panel-head"><h2>Recently indexed</h2><button className="text-btn" onClick={()=>go('All Files')}>View all</button></div><Rows files={dash.recent||[]} {...{open,reveal,fav,askDel}} onAdd={()=>setModal('add')}/></section>
  <section className="panel"><h2>File types</h2><div className="donut-wrap"><svg viewBox="0 0 140 140" className="donut"><circle cx="70" cy="70" r="52" className="track"/>{exts.map((x:any)=>{const len=x.count/tot*326.7,o=acc;acc+=len;return <circle key={x.ext} cx="70" cy="70" r="52" className="seg" style={{stroke:meta(x.ext)[1]}} strokeDasharray={`${Math.max(len-3,0.5)} 326.7`} strokeDashoffset={-o} transform="rotate(-90 70 70)"/>})}<text x="70" y="68" textAnchor="middle" className="d-n">{dash.total_files||0}</text><text x="70" y="86" textAnchor="middle" className="d-l">files</text></svg>
   <div className="legend">{exts.map((x:any)=><div key={x.ext}><i style={{background:meta(x.ext)[1]}}/>{x.ext||'Unknown'}<b>{x.count}</b></div>)}</div></div>
   <h2 className="second-heading">Categories</h2>{(dash.categories||[]).slice(0,6).map((x:any)=><div className="distribution" key={x.category}><div className="dist-top"><span>{x.category}</span><b>{x.count}</b></div><div className="bar"><i style={{width:`${Math.min(100,x.count/(dash.total_files||1)*100)}%`}}/></div></div>)}</section></div></>
 :page==='Folder Management'?<section className="panel"><div className="panel-head"><h2>Indexed folders</h2></div>{folders.length===0&&<div className="empty">No folders yet. Add one to start indexing.</div>}{folders.map((f,i)=><div className="folder-row" style={{'--i':i} as any} key={f.path}><div className="file-icon big"><Folder size={20}/></div><div className="folder-info"><b>{f.path}</b><small>{f.files} indexed files · last scan {f.last_scan?new Date(f.last_scan*1000).toLocaleString():'never'}</small></div><span className={'status '+f.status}>{f.status}</span><button className="danger" onClick={()=>setModal({remove:f.path,files:f.files})}>Remove</button></div>)}</section>
 :page==='Categories'?<section className="cat-grid">{categories.map((c,i)=><button className="cat-card" style={{'--i':i,'--h':(i*47)%360} as any} onClick={()=>{setCat(c.name);setQuery('');setPage('All Files')}} key={c.name}><FolderOpen/><b>{c.name}</b><small>{counts[c.name]||0} files</small></button>)}<p className="hint">Suggestions use filename and extracted text.</p></section>
 :page==='Duplicate Files'?<DuplicatePage rev={rev} askDel={askDel}/>:page==='Smart Cleanup'?<CleanupPage rev={rev} {...{open,reveal,fav,askDel,action,notify,refresh}}/>:page==='Scan History'?<HistoryPage/>:page==='Settings'?<SettingsPage action={action} notify={notify}/>
 :<section className="panel"><div className="search-row"><Search/><input placeholder="Search file name, path or document content…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="secondary" onClick={()=>setQuery('')}>Clear</button>}</div>
  {cat&&<div className="chips"><span className="chip">{cat}<button onClick={()=>setCat('')}><X size={12}/></button></span></div>}{list}<Pager {...{total,pg,size,setPg,setSize}}/></section>}
 </div><footer>Smart Class File Manager <span>Privacy-first. Files remain on your computer.</span></footer></main>
 {modal&&<div className="overlay" onClick={()=>setModal(null)}><div className={'modal'+(modal==='add'?' wide':'')} onClick={e=>e.stopPropagation()}>{modal==='add'?<FolderPicker onCancel={()=>setModal(null)} onAdd={addFolder}/>
  :modal.del?<DeleteModal files={modal.del} title={modal.title} onCancel={()=>setModal(null)} onDelete={del}/>
  :<><h2>Remove this folder?</h2><p>It will stop being scanned, and its <b>{modal.files||0} indexed files</b> will be removed from the index too. Files on your disk are not deleted, and you can undo right after.</p><div className="modal-actions"><button className="secondary" onClick={()=>setModal(null)}>Cancel</button><button className="danger" onClick={async()=>{const r=await action('/folders?path='+encodeURIComponent(modal.remove),'DELETE');setModal(null);if(r)notify(`Folder removed. ${r.removed_files} indexed files cleaned up`,r.undo);refresh()}}>Remove</button></div></>}</div></div>}
 {msg&&<div className="toast" key={msg.t} style={{'--d':msg.undo?'9s':'3.5s'} as any}>{msg.t}{msg.undo&&<button className="undo-btn" onClick={()=>{undo(msg.undo);setMsg(null)}}><Undo2 size={14}/>Undo</button>}</div>}</div>}

function Login({onDone}:{onDone:(name:string,token:string)=>void}){
 let last='';try{last=localStorage.getItem('sc_last_user')||''}catch{}
 const[users,setUsers]=useState<any[]>([]),[name,setName]=useState(last),[pin,setPin]=useState(''),[open,setOpen]=useState(false),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{fetch(API+'/users').then(r=>r.json()).then(setUsers).catch(()=>setErr('Backend not connected. Start FastAPI server first.'))},[]);
 const t=name.trim().toLowerCase(),match=users.find(u=>u.name.toLowerCase()===t),isNew=!!t&&!match,list=users.filter(u=>!t||u.name.toLowerCase().includes(t));
 const pick=(n:string)=>{setName(n);setPin('');setErr('');setOpen(false)};
 const go=async()=>{if(!t||busy)return;setBusy(true);setErr('');try{
  const r=await fetch(API+(isNew?'/users':'/login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name.trim(),pin})});const j=await r.json();
  if(!r.ok){setErr(typeof j.detail==='string'?j.detail:'Check your name and PIN');return}
  try{localStorage.setItem('sc_last_user',j.name)}catch{}
  onDone(j.name,j.token)}catch{setErr('Backend not connected. Start FastAPI server first.')}finally{setBusy(false)}};
 return <div className="login-page"><div className="login-card">
  <div className="brand login-brand"><div className="brand-icon">SC</div><div><b>Smart Class</b><small>File Manager</small></div></div>
  <h1>Who is using this?</h1><p className="hint">Each person gets a private space. Your files are never shown to anyone else.</p>
  <label className="pick-label">Your name</label>
  <div className="combo"><div className="drive-select"><User size={17}/><input autoFocus placeholder="Pick a name or type a new one…" value={name} maxLength={40} onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)} onChange={e=>{setName(e.target.value);setErr('');setOpen(true)}} onKeyDown={e=>{if(e.key==='Enter'&&(!needPin(match)||pin))go();if(e.key==='Escape')setOpen(false)}}/><button type="button" className="icon-btn" tabIndex={-1} onMouseDown={e=>{e.preventDefault();setOpen(!open)}}><ChevronDown size={17}/></button></div>
   {open&&(list.length>0||isNew)&&<div className="combo-list">{list.map(u=><button key={u.name} onMouseDown={e=>{e.preventDefault();pick(u.name)}}><span className="avatar sm">{u.name.charAt(0).toUpperCase()}</span><span>{u.name}</span>{u.locked&&<Lock size={13}/>}</button>)}
    {isNew&&<button className="new" onMouseDown={e=>{e.preventDefault();setOpen(false)}}><UserPlus size={15}/><span>Create new user “{name.trim()}”</span></button>}</div>}</div>
  {needPin(match)&&<><label className="pick-label">PIN</label><div className="drive-select"><Lock size={17}/><input type="password" placeholder="Enter your PIN" value={pin} onChange={e=>{setPin(e.target.value);setErr('')}} onKeyDown={e=>e.key==='Enter'&&go()}/></div></>}
  {isNew&&<><label className="pick-label">PIN (optional)</label><div className="drive-select"><Lock size={17}/><input type="password" placeholder="Set a 4+ character PIN to lock your space" value={pin} maxLength={20} onChange={e=>setPin(e.target.value)} onKeyDown={e=>e.key==='Enter'&&go()}/></div><p className="hint">Without a PIN, anyone can open your space from this list.</p></>}
  {err&&<div className="pick-err">{err}</div>}
  <button className="primary login-go" disabled={!t||busy||(needPin(match)&&!pin)} onClick={go}>{busy?'Please wait…':isNew?'Create & continue':'Continue'}</button>
 </div></div>}
const needPin=(u:any)=>!!u&&u.locked;

function Stat({label,value,icon:I,c,i}:any){return <div className="stat" style={{'--c':c,'--i':i} as any} onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--x',e.clientX-r.left+'px');e.currentTarget.style.setProperty('--y',e.clientY-r.top+'px')}}><div className="stat-icon"><I size={19}/></div><div><small>{label}</small><strong><CountUp value={value}/></strong></div></div>}

function Rows({files,open,reveal,fav,askDel,onAdd,emptyText}:any){
 if(!files.length&&emptyText)return <div className="empty small">{emptyText}</div>;
 if(!files.length)return <div className="empty"><svg width="84" height="70" viewBox="0 0 84 70"><rect x="10" y="14" width="46" height="52" rx="6" className="e1"/><rect x="26" y="4" width="46" height="52" rx="6" className="e2"/></svg><p>No files indexed yet. Add folders and run a scan.</p><button className="primary" onClick={onAdd}><Plus size={16}/>Add folder</button></div>;
 return <div className="rows">{files.map((f:any,i:number)=>{const[l,c,I]=meta(f.ext);return <div className="row" style={{'--c':c,'--i':Math.min(i,12)} as any} key={f.id}>
  <div className="file-icon"><I size={17}/></div><div className="file-main"><b>{f.name}</b><small className="path">{f.path}</small></div>
  <span className="pill">{f.category||'Other Files'}</span><span className="meta">{formatSize(f.size||0)}</span><span className="meta">{f.modified?new Date(f.modified*1000).toLocaleDateString():'—'}</span>
  <div className="row-actions"><button title="Favorite" key={f.favorite} className={f.favorite?'on pop':''} onClick={()=>fav(f.id)}><Heart size={16} fill={f.favorite?'currentColor':'none'}/></button><button title="Open file" onClick={()=>open(f.id)}><ExternalLink size={16}/></button><button title="Reveal in folder" onClick={()=>reveal(f.id)}><FolderOpen size={16}/></button><button title="Remove from dashboard (file stays on disk)" className="del" onClick={()=>askDel([f])}><Trash2 size={16}/></button></div></div>})}</div>}

function FolderPicker({onCancel,onAdd}:any){
 const[roots,setRoots]=useState<any>({drives:[],shortcuts:[]}),[sel,setSel]=useState(''),[data,setData]=useState<any>(null),[err,setErr]=useState(''),[making,setMaking]=useState(false),[name,setName]=useState('');
 const openDir=async(p:string)=>{try{const r=await get('/fs/list?path='+encodeURIComponent(p));if(r.detail){setErr(r.detail);return}setErr('');setData(r)}catch{setErr('Backend not connected. Start FastAPI server first.')}};
 useEffect(()=>{get('/fs/roots').then(setRoots).catch(()=>setErr('Backend not connected. Start FastAPI server first.'))},[]);
 const pick=(p:string)=>{setSel(p);setMaking(false);if(p)openDir(p)};
 const mk=async()=>{try{const r=await fetch(API+'/fs/mkdir',{method:'POST',headers:hdr({'Content-Type':'application/json'}),body:JSON.stringify({parent:data.path,name})}).then(x=>x.json());if(r.detail){setErr(typeof r.detail==='string'?r.detail:'Invalid folder name');return}setMaking(false);setName('');openDir(r.path)}catch{setErr('Could not create folder')}};
 return <><h2>Add a folder</h2><p>Choose a drive, open the folder you want, then press <b>Add this folder</b>.</p>
  <label className="pick-label">Drive</label>
  <div className="drive-select"><HardDrive size={17}/><select value={sel} onChange={e=>pick(e.target.value)}><option value="">Choose a drive or quick place…</option>
   <optgroup label="Drives">{roots.drives.map((d:any)=><option key={d.path} value={d.path}>{d.label}</option>)}</optgroup>
   <optgroup label="Quick places">{roots.shortcuts.map((d:any)=><option key={d.path} value={d.path}>{d.label}</option>)}</optgroup></select></div>
  {err&&<div className="pick-err">{err}</div>}
  {data?<>
   <div className="crumb"><button className="icon-btn" disabled={!data.parent} title="Go up" onClick={()=>openDir(data.parent)}><ArrowUp size={16}/></button><span title={data.path}>{data.path}</span><button className="icon-btn" title="Create new folder here" onClick={()=>{setMaking(!making);setName('')}}><FolderPlus size={17}/></button></div>
   {making&&<div className="mk-row"><input autoFocus placeholder="New folder name" value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==='Enter'&&name.trim()&&mk()}/><button className="primary" disabled={!name.trim()} onClick={mk}>Create</button></div>}
   <div className="dir-list">{data.folders.length===0&&<div className="dir-empty">No sub-folders here.</div>}{data.folders.map((f:any)=><button className="dir" key={f.path} onClick={()=>openDir(f.path)}><Folder size={17}/><span>{f.name}</span><ChevronRight size={15}/></button>)}</div>
   <div className="pick-foot"><small>{data.added?'Already added':`${data.files} supported file${data.files===1?'':'s'} directly in this folder (sub-folders are scanned too)`}</small></div>
   <div className="modal-actions"><button className="secondary" onClick={onCancel}>Cancel</button><button className="primary" disabled={data.added} onClick={()=>onAdd(data.path)}><Check size={16}/>Add this folder</button></div></>
  :<><div className="dir-list placeholder">Select a drive above to browse its folders.</div><div className="modal-actions"><button className="secondary" onClick={onCancel}>Cancel</button></div></>}</>}

function DeleteModal({files,title,onCancel,onDelete}:any){const ids=files.map((f:any)=>f.id),one=files.length===1;
 return <><h2>{title||(one?'Remove from dashboard?':`Remove ${files.length} files from dashboard?`)}</h2>
  <p>{one?<b>{files[0].name}</b>:`${files.length} files selected.`} will be hidden in Smart Class and skipped on future scans. <b>Nothing is deleted from your computer.</b> You can undo right after.</p>
  <div className="modal-actions"><button className="secondary" onClick={onCancel}>Cancel</button><button className="danger" onClick={()=>onDelete(ids)}><Trash2 size={15}/>Remove</button></div></>}

function DuplicatePage({rev,askDel}:any){const[rows,setRows]=useState<any[]>([]);useEffect(()=>{get('/duplicates').then(setRows).catch(()=>{})},[rev]);
 const extra=rows.flatMap(g=>g.files.slice(1));
 return <section className="panel"><div className="panel-head"><h2>Duplicate files</h2>{extra.length>0&&<button className="danger" onClick={()=>askDel(extra,`Remove ${extra.length} older copies from dashboard?`)}><Trash2 size={15}/>Keep newest, hide {extra.length} older</button>}</div>
  <p className="hint">Identified by SHA-256 hash. Removing a copy only hides it here; your files stay on disk.</p>
  {rows.length?rows.map((g,i)=><div className="duplicate" style={{'--i':i} as any} key={g.hash}><b><span className="badge">{g.copies}</span>{g.files[0].name}</b>
   {g.files.map((f:any,j:number)=><div className="dup-file" key={f.id}><span className={'pill '+(j===0?'keep':'')}>{j===0?'Newest':'Older'}</span><small title={f.path}>{f.path}</small><em>{formatSize(f.size||0)}</em><button title="Remove from dashboard" onClick={()=>askDel([f])}><Trash2 size={15}/></button></div>)}</div>)
  :<div className="empty">No duplicates detected yet. Scan your folders to check.</div>}</section>}

function CleanupPage({rev,open,reveal,fav,askDel,action,notify,refresh}:any){const[d,setD]=useState<any>({empty:[],large:[],stale:[]});useEffect(()=>{get('/cleanup').then(setD).catch(()=>{})},[rev]);
 const common={open,reveal,fav,askDel};
 return <div className="cleanup"><section className="panel clean-top"><div className="file-icon big"><Sparkles size={20}/></div><div><h2>Ghost check</h2><p className="hint">Indexed files that were deleted or moved outside this app. Remove them from the index in one click.</p></div>
   <button className="secondary" onClick={async()=>{const r=await action('/cleanup/missing');if(r){notify(r.removed?`${r.removed} missing files removed from index`:'No missing files. Your index is clean.',r.removed?r.undo:null);refresh()}}}><Sparkles size={16}/>Check now</button></section>
  <section className="panel"><div className="panel-head"><h2>Empty files <span className="count">{d.empty.length}</span></h2>{d.empty.length>1&&<button className="danger" onClick={()=>askDel(d.empty,`Remove all ${d.empty.length} empty files from dashboard?`)}><Trash2 size={15}/>Hide all</button>}</div><Rows files={d.empty} {...common} emptyText="No empty files. Nice and tidy."/></section>
  <section className="panel"><div className="panel-head"><h2>Biggest space hogs</h2></div><Rows files={d.large} {...common} emptyText="Nothing indexed yet."/></section>
  <section className="panel"><div className="panel-head"><h2>Untouched for a year <span className="count">{d.stale.length}</span></h2></div><p className="hint">Never opened here, not starred, and not modified in 12 months.</p><Rows files={d.stale} {...common} emptyText="Everything here is recent. Nothing to clean."/></section></div>}

function Pager({total,pg,size,setPg,setSize}:any){
 if(!total)return null;
 const pages=Math.ceil(total/size),from=pg*size+1,to=Math.min(total,(pg+1)*size);
 const nums:(number|string)[]=[];for(let i=0;i<pages;i++){if(i===0||i===pages-1||Math.abs(i-pg)<=1)nums.push(i);else if(nums[nums.length-1]!=='…')nums.push('…')}
 return <div className="pager"><span>Showing {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}</span>
  {pages>1&&<div className="pages"><button disabled={pg===0} onClick={()=>setPg(pg-1)}><ChevronLeft size={16}/></button>{nums.map((n,i)=>n==='…'?<i key={'e'+i}>…</i>:<button key={n} className={n===pg?'on':''} onClick={()=>setPg(n as number)}>{(n as number)+1}</button>)}<button disabled={pg>=pages-1} onClick={()=>setPg(pg+1)}><ChevronRight size={16}/></button></div>}
  <label>Per page <select value={size} onChange={e=>setSize(+e.target.value)}>{[25,50,100].map(n=><option key={n}>{n}</option>)}</select></label></div>}

function HistoryPage(){const[rows,setRows]=useState<any[]>([]);useEffect(()=>{get('/scan-history').then(setRows).catch(()=>{})},[]);
 return <section className="panel"><h2>Scan history</h2><div className="timeline">{rows.map((r,i)=><div className={'history-row'+(r.errors?' err':'')} style={{'--i':Math.min(i,12)} as any} key={r.id}><b>{r.folder}</b><span>{r.files_found} files, {r.errors} errors</span><small>{new Date(r.started*1000).toLocaleString()}</small></div>)}</div>{!rows.length&&<div className="empty">No scans yet.</div>}</section>}

function SettingsPage({action,notify}:any){const[ig,setIg]=useState(0);useEffect(()=>{get('/ignored').then(r=>setIg(r.count)).catch(()=>{})},[]);return <section className="settings"><div className="panel"><div className="file-icon big"><Database size={20}/></div><h2>Backup database</h2><p className="hint">Saves a copy of your index in your user profile.</p><button className="secondary" onClick={async()=>{const r=await action('/backup');if(r)notify('Database backup saved: '+r.path)}}><Database size={16}/>Backup database</button></div>
 <div className="panel"><div className="file-icon big"><Download size={20}/></div><h2>Export CSV inventory</h2><p className="hint">One row per indexed file.</p><button className="secondary" onClick={async()=>{const r=await action('/export','GET');if(r)notify('CSV inventory exported: '+r.path)}}><Download size={16}/>Export CSV</button></div>
 <div className="panel"><div className="file-icon big"><Undo2 size={20}/></div><h2>Removed files</h2><p className="hint">{ig} file{ig===1?'':'s'} you removed from the dashboard are skipped on every scan.</p><button className="secondary" disabled={!ig} onClick={async()=>{const r=await action('/ignored','DELETE');if(r){setIg(0);notify(`${r.cleared} files will be indexed again on the next scan`)}}}><Undo2 size={16}/>Bring them back</button></div>
 <p className="hint wide">Database location: %USERPROFILE%\.smart_class_file_manager\index.db</p></section>}

createRoot(document.getElementById('root')!).render(<App/>);
