# Sift

**Offline macOS File Triage & Organization Studio**

Sift is a desktop application for rapidly sorting, bucketing, and analyzing large collections of media, documents, and mixed files—completely offline. Built with Electron, React, and TypeScript, it turns messy folders into organized buckets with full undo and restore-to-origin safety.

---

## Key Features

- **Staging & Folder Workspaces:** Open any existing folder on disk or create a dedicated staging session. Sift automatically resumes your last active session on launch.
- **Swipe Triage:** Review files one by one and sort them into **Save** (with optional nested **Buckets**), **Think** (review queue), or **Delete**.
- **Think Queue:** Revisit undecided files in a dedicated queue without losing your place.
- **Library Table:** Search, filter, bulk-move, and rename files across zones and buckets.
- **Analytics Dashboard:** Inspect file counts, storage breakdown, and session progress.
- **Undo & Restore to Origin:** Step-by-step undo for triage actions, plus one-click restore to move individual files or an entire session back to their original locations on disk.
- **macOS Native Integration:** Built-in support for Quick Look, Reveal in Finder, and Open with Default App.
- **In-App Update Check:** Automatically checks GitHub Releases on launch and notifies you when a newer version is available.

---

## Supported Formats

| Category | Formats | In-App Preview |
| :--- | :--- | :--- |
| **Images** | `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.bmp`, `.svg`, `.ico`, `.avif` | Native inline viewer with zoom |
| **HEIC & Camera RAW** | `.heic`, `.heif`, `.tiff`, `.tif`, `.dng`, `.cr2`, `.cr3`, `.nef`, `.arw`, `.raf`, `.orf`, `.rw2`, `.pef`, `.srw`, `.jp2`, `.tga`, `.psd` | Transcoded on macOS via `sips` (cached) |
| **Video** | `.mp4`, `.mov`, `.m4v`, `.webm`, `.mkv`, `.avi`, `.ogv`, `.3gp`, `.3g2`, `.flv`, `.f4v`, `.wmv`, `.ts`, `.mts`, `.m2ts`, `.vob`, `.mpg`, `.mpeg`, `.rm`, `.rmvb`, `.asf`, `.divx` | Inline player with HTTP range streaming |
| **Audio** | `.mp3`, `.wav`, `.ogg`, `.m4a`, `.flac`, `.aac`, `.wma`, `.opus`, `.aiff`, `.mid` | Inline audio player |
| **PDF** | `.pdf` | Native inline PDF viewer |
| **Text & Code** | `.txt`, `.md`, `.json`, `.csv`, `.tsv`, `.xml`, `.yaml`, `.yml`, `.toml`, `.ini`, `.log`, `.js`, `.ts`, `.tsx`, `.jsx`, `.py`, `.rb`, `.go`, `.rs`, `.java`, `.c`, `.cpp`, `.h`, `.cs`, `.swift`, `.kt`, `.php`, `.html`, `.css`, `.scss`, `.sql`, `.sh`, `.zsh` | Monospace preview (first 64 KB) |
| **Documents** | `.docx`, `.xlsx`, `.xls`, `.ods`, `.epub` | Rendered inline (`mammoth`, `xlsx`, `epubjs`) |
| **Apple & Office** | `.pages`, `.numbers`, `.key`, `.pptx`, `.ppt`, `.doc`, `.odt`, `.odp`, `.rtf` | macOS `qlmanage` preview image |
| **Archives & Other** | `.zip`, `.tar`, `.gz`, `.tgz`, `.rar`, `.7z`, `.bz2`, `.xz`, `.dmg`, `.iso`, and any other extension | Metadata card + Quick Look / Open External |

---

## User Manual

### 1. Starting a Session
1. Launch **Sift**.
2. Drag and drop files or folders onto the welcome screen, or choose **Open Existing Folder** / **New Staging Session**.
3. Choose whether dragged files should be **copied** or **moved** into the workspace.

### 2. Triaging Files
- Use **Swipe** view to inspect each file inline and send it to **Save** (optionally assigning a bucket), **Think**, or **Delete**.
- Switch to **Think Queue** to make final decisions on deferred files.
- Use **Library** to filter by zone or bucket, rename files, or bulk-move selections.

### 3. Exporting & Recovering
- **Export:** Copy or move your organized buckets to any destination folder on disk.
- **Undo:** Revert your most recent triage action.
- **Restore to Origin:** Move tracked files back to their pre-drag locations on disk at any time.

---

## Development & Build Commands

Run all commands from the `deleter/` directory:

```bash
# Start Vite + Electron in development mode (live reload)
npm run dev

# Compile TypeScript and Vite production bundles (dist/ and dist-electron/)
npm run build

# Build and refresh release/Sift.app
npm run dist:mac

# Build release/Sift.app and replace /Applications/Sift.app (quit Sift first)
npm run install:mac
```

---

## Roadmap

- **Folder-Structure-Preserving Ingest:** Option to browse and triage nested folders in place without flattening files into `raw/`.
- **Large Dataset Virtualization:** Chunked scanning and virtualized lists for workspaces with tens of thousands of files.
