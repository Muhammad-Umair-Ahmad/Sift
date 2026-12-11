import { app, BrowserWindow, dialog, ipcMain, protocol, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { WorkspaceManager } from './workspace';
import { FileZone, IngestMode, WorkspaceConfig } from './types';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

const MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.tiff': 'image/tiff',
  '.tif': 'image/tiff',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.ogv': 'video/ogg',
  '.3gp': 'video/3gpp',
  '.flv': 'video/x-flv',
  '.wmv': 'video/x-ms-wmv',
  '.ts': 'video/mp2t',
  '.mts': 'video/mp2t',
  '.m2ts': 'video/mp2t',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.aiff': 'audio/aiff',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
};

let mainWindow: BrowserWindow | null = null;
let workspaceManager: WorkspaceManager;

const TRANSCODE_IMAGE_EXTS = new Set([
  '.heic', '.heif', '.tiff', '.tif', '.dng', '.cr2', '.cr3', '.nef', '.arw',
  '.raf', '.orf', '.rw2', '.pef', '.srw', '.jp2', '.tga', '.psd',
]);

const QL_THUMB_EXTS = new Set([
  '.pages', '.numbers', '.key', '.pptx', '.ppt', '.doc', '.odt', '.odp', '.rtf',
]);

async function getDisplayableImagePath(filePath: string, ext: string, stat: fs.Stats): Promise<{ path: string; mime: string } | null> {
  if (process.platform !== 'darwin') return null;
  const isSips = TRANSCODE_IMAGE_EXTS.has(ext);
  const isQl = QL_THUMB_EXTS.has(ext);
  if (!isSips && !isQl) return null;

  const { execFile } = await import('child_process');
  const { promisify } = await import('util');
  const crypto = await import('crypto');
  const os = await import('os');
  const execFileAsync = promisify(execFile);

  const cacheDir = path.join(os.tmpdir(), 'sift-media-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const key = crypto
    .createHash('sha1')
    .update(`${filePath}:${stat.mtimeMs}:${stat.size}`)
    .digest('hex');

  if (isSips) {
    const cachedPath = path.join(cacheDir, `${key}.jpg`);
    if (!fs.existsSync(cachedPath)) {
      await execFileAsync('sips', ['-s', 'format', 'jpeg', filePath, '--out', cachedPath]);
    }
    return { path: cachedPath, mime: 'image/jpeg' };
  }

  const cachedPng = path.join(cacheDir, `${key}.png`);
  if (!fs.existsSync(cachedPng)) {
    const qlOutDir = path.join(cacheDir, `ql-${key}`);
    fs.mkdirSync(qlOutDir, { recursive: true });
    await execFileAsync('qlmanage', ['-t', '-s', '1600', '-o', qlOutDir, filePath]);
    const produced = path.join(qlOutDir, `${path.basename(filePath)}.png`);
    if (fs.existsSync(produced)) {
      fs.renameSync(produced, cachedPng);
    }
    fs.rmSync(qlOutDir, { recursive: true, force: true });
  }
  return fs.existsSync(cachedPng) ? { path: cachedPng, mime: 'image/png' } : null;
}

function registerMediaProtocol() {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url);
      // searchParams.get() already percent-decodes once; do NOT call decodeURIComponent again
      const rawFilePath = url.searchParams.get('path');
      if (!rawFilePath) return new Response('Missing path', { status: 400 });
      if (!fs.existsSync(rawFilePath)) return new Response('Not found', { status: 404 });

      let stat = fs.statSync(rawFilePath);
      if (!stat.isFile()) return new Response('Not a file', { status: 400 });

      let filePath = rawFilePath;
      const ext = path.extname(filePath).toLowerCase();
      let contentType = MIME_MAP[ext] || 'application/octet-stream';

      const transcoded = await getDisplayableImagePath(filePath, ext, stat).catch(() => null);
      if (transcoded && fs.existsSync(transcoded.path)) {
        filePath = transcoded.path;
        contentType = transcoded.mime;
        stat = fs.statSync(filePath);
      }

      const totalSize = stat.size;
      const rangeHeader = request.headers.get('range');

      if (rangeHeader && totalSize > 0) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (match) {
          let start: number;
          let end: number;
          if (match[1] === '' && match[2] !== '') {
            // Suffix range: bytes=-500
            const suffixLen = parseInt(match[2], 10);
            start = Math.max(0, totalSize - suffixLen);
            end = totalSize - 1;
          } else {
            start = match[1] ? parseInt(match[1], 10) : 0;
            end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
          }

          if (Number.isNaN(start) || Number.isNaN(end) || start >= totalSize || start > end) {
            return new Response('Range Not Satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${totalSize}` },
            });
          }

          const chunkSize = end - start + 1;
          const nodeStream = fs.createReadStream(filePath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;

          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(chunkSize),
              'Content-Range': `bytes ${start}-${end}/${totalSize}`,
              'Accept-Ranges': 'bytes',
              'Cache-Control': 'no-store',
            },
          });
        }
      }

      if (totalSize === 0) {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Content-Length': '0',
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-store',
          },
        });
      }

      const nodeStream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(totalSize),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        },
      });
    } catch (err) {
      return new Response(`Error reading file: ${String(err)}`, { status: 500 });
    }
  });
}

function createWindow() {
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: 'Sift',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 16, y: 18 } : undefined,
    vibrancy: isMac ? 'under-window' : undefined,
    visualEffectState: isMac ? 'active' : undefined,
    backgroundColor: isMac ? '#00000000' : '#f5f5f7',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (process.env.ELECTRON_DEV === '1') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    const distHtml = path.join(__dirname, '../dist/index.html');
    if (fs.existsSync(distHtml)) {
      mainWindow.loadFile(distHtml);
    } else {
      mainWindow.loadURL('http://localhost:5173');
    }
  }

  // Mark session cleanly closed when the window closes on macOS (Cmd+W)
  mainWindow.on('close', () => {
    workspaceManager?.closeCurrentSessionCleanly();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('workspace:listSessions', () => workspaceManager.listSessions());
  ipcMain.handle('workspace:getLastActiveSession', () =>
    workspaceManager.getLastActiveSessionPath()
  );
  ipcMain.handle('workspace:clearActiveSession', () => {
    workspaceManager.clearActiveSessionPointer();
    return true;
  });

  ipcMain.handle('workspace:pickDirectory', async (event, title?: string) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow ?? undefined;
    const opts: Electron.OpenDialogOptions = {
      title: title || 'Select Folder',
      properties: ['openDirectory', 'createDirectory'],
    };
    const result = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('workspace:open', (_event, rootPath: string) =>
    workspaceManager.openWorkspace(rootPath)
  );
  ipcMain.handle('workspace:createStaging', (_event, customName?: string) =>
    workspaceManager.createStagingSession(customName)
  );
  ipcMain.handle('workspace:updateConfig', (_event, partial: Partial<WorkspaceConfig>) =>
    workspaceManager.updateConfig(partial)
  );
  ipcMain.handle('workspace:refresh', () => workspaceManager.getSnapshot());

  ipcMain.handle('workspace:ingestPaths', (_event, sourcePaths: string[], mode?: IngestMode) =>
    workspaceManager.ingestPaths(sourcePaths, mode)
  );
  ipcMain.handle(
    'workspace:triage',
    (_event, filePath: string, action: 'save' | 'think' | 'delete', bucket?: string | null) =>
      workspaceManager.triageFile(filePath, action, bucket)
  );
  ipcMain.handle(
    'workspace:bulkMove',
    (_event, filePaths: string[], targetZone: FileZone, bucket?: string | null) =>
      workspaceManager.bulkMoveFiles(filePaths, targetZone, bucket)
  );
  ipcMain.handle(
    'workspace:resetSession',
    (_event, zones: Array<'saved' | 'think' | 'deleted'>) =>
      workspaceManager.resetSession(zones)
  );
  ipcMain.handle('workspace:restoreToOrigin', (_event, filePaths: string[]) =>
    workspaceManager.restoreToOrigin(filePaths)
  );
  ipcMain.handle('workspace:restoreEntireSession', () =>
    workspaceManager.restoreEntireSession()
  );
  ipcMain.handle(
    'workspace:exportBuckets',
    (_event, destinationDir: string, mode: IngestMode, bucketPath?: string | null) =>
      workspaceManager.exportBuckets(destinationDir, mode, bucketPath)
  );
  ipcMain.handle('workspace:rename', (_event, filePath: string, newName: string) =>
    workspaceManager.renameFile(filePath, newName)
  );
  ipcMain.handle('workspace:undo', () => workspaceManager.undoLast());
  ipcMain.handle('workspace:createBucket', (_event, relativePath: string) =>
    workspaceManager.createBucket(relativePath)
  );

  ipcMain.handle('file:readTextPreview', (_event, filePath: string) =>
    workspaceManager.readTextPreview(filePath)
  );
  ipcMain.handle('file:revealInFinder', (_event, filePath: string) => {
    shell.showItemInFolder(filePath);
    return true;
  });
  ipcMain.handle('file:openExternal', async (_event, filePath: string) => {
    await shell.openPath(filePath);
    return true;
  });
  ipcMain.handle('file:quickLook', (event, filePath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
    if (process.platform === 'darwin' && win) {
      win.previewFile(filePath);
      return true;
    }
    shell.openPath(filePath);
    return true;
  });

  ipcMain.handle('app:checkForUpdates', async () => {
    const currentVersion = app.getVersion();
    const fallbackUrl = 'https://github.com/Muhammad-Umair-Ahmad/Sift/releases';
    try {
      const res = await fetch(
        'https://api.github.com/repos/Muhammad-Umair-Ahmad/Sift/releases/latest',
        { headers: { 'User-Agent': 'Sift-App' } }
      );
      if (!res.ok) {
        return { hasUpdate: false, currentVersion, latestVersion: currentVersion, releaseUrl: fallbackUrl };
      }
      const data = (await res.json()) as { tag_name?: string; html_url?: string };
      const latestVersion = (data.tag_name ?? '').replace(/^v/i, '').trim() || currentVersion;
      const releaseUrl = data.html_url || fallbackUrl;
      const toParts = (v: string) => v.split('.').map((n) => parseInt(n, 10) || 0);
      const a = toParts(latestVersion);
      const b = toParts(currentVersion);
      const hasUpdate = [0, 1, 2].some((i) => {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
        return false;
      }) && (() => {
        for (let i = 0; i < 3; i++) {
          if ((a[i] ?? 0) > (b[i] ?? 0)) return true;
          if ((a[i] ?? 0) < (b[i] ?? 0)) return false;
        }
        return false;
      })();
      return { hasUpdate, currentVersion, latestVersion, releaseUrl };
    } catch {
      return { hasUpdate: false, currentVersion, latestVersion: currentVersion, releaseUrl: fallbackUrl };
    }
  });

  ipcMain.handle('app:openExternalUrl', async (_event, url: string) => {
    if (url.startsWith('https://')) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    const devIcon = path.join(__dirname, '../build/icon.png');
    if (fs.existsSync(devIcon)) {
      app.dock.setIcon(devIcon);
    }
  }
  workspaceManager = new WorkspaceManager(app.getPath('userData'));
  registerMediaProtocol();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  workspaceManager?.closeCurrentSessionCleanly();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
