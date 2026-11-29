# Smart Class File Manager – AI Powered Document Organizer

A local-first Windows desktop file indexing/search tool. It indexes file metadata and extracted text without moving, renaming, or deleting your source files.

## Current functional modules
- Dashboard statistics from SQLite
- Add/remove scan folders
- Recursive scan of common document/image formats
- Metadata indexing, modified-file refresh, SHA-256 duplicate grouping
- Search by filename, path, and extracted document text
- PDF, DOCX, XLSX, PPTX, TXT, CSV text extraction (OCR is not yet integrated)
- Favorites, recent-opened tracking, category suggestions
- Today-added, duplicates, scan history, folder management
- Open file and reveal in Explorer
- SQLite backup and CSV inventory export
- Light/dark UI theme
- **Cascade delete**: removing a folder also removes all of its indexed files (nested/overlapping folders are handled safely)
- **Delete = dashboard only**: the trash button hides a file in the app; your real files are never deleted and the file will not come back on rescan (Settings > Bring them back to undo)
- **Incremental scan**: only new/changed files are read; the scan reports "N new, N already indexed"
- **Folder picker**: choose a drive from a dropdown, browse folders, create a new folder, and add it. No typing paths
- **Pagination**: 25/50/100 per page on All Files, Favorites, Today Added, Recently Opened
- **Undo toast**: every index removal can be undone for 1 hour
- **Auto-clean on scan**: files deleted/moved on disk disappear from the index automatically
- **Smart Cleanup page**: ghost-file check, empty files, biggest files, files untouched for a year
- **Duplicates cleaner**: per-copy delete and "keep newest, clean the rest" with space-saved estimate

## Multiple users (private spaces)
- On start you see **Who is using this?**: pick your name from the dropdown, or type a new name and press **Create & continue**.
- Every person has their own private database (`%USERPROFILE%\.smart_class_file_manager\users\<id>\index.db`). Folders, files, favorites, scans, backups and CSV exports are never shared, and the backend refuses any request without a valid sign-in token.
- Optional **PIN** (4-20 characters) locks a space. Without a PIN, anyone can open it from the list.
- **Switch user / Sign out** is in the sidebar (bottom left).
- Upgrading: the first user you create inherits the index from the old single-user version.

## Windows setup (development)
1. Install Python 3.11+ and Node.js LTS.
2. Open PowerShell in this project directory.
3. Backend:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
4. In a second PowerShell window, frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
5. Open the Vite URL shown (normally http://localhost:5173).
6. Add your folders using **Add Folder**, then press **Scan Folders**.

## Electron desktop shell
With backend and frontend development servers running, in a third terminal:
```powershell
cd electron
npm install
npm start
```

## Build UI
```powershell
cd frontend
npm run build
```

## Windows installer (shell packaging)
```powershell
cd frontend
npm run build
cd ..\electron
npm install
npm run build-win
```

Note: the installer currently packages the Electron shell/UI. For a fully self-contained installer that starts the Python backend automatically, the backend must be bundled with PyInstaller and Electron's main process needs a backend-launch integration. OCR, scheduling, restore UI, legacy DOC/XLS/PPT extraction, granular saved filters, and exhaustive test coverage are planned follow-up modules. The current project is a working functional baseline, not yet a production-certified complete implementation of every item in the original master prompt.
