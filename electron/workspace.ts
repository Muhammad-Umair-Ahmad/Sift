import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import {
  BucketNode,
  DecisionEvent,
  FileItem,
  FileKind,
  FileZone,
  IngestMode,
  SessionSummary,
  UndoEntry,
  WorkspaceConfig,
  WorkspaceSnapshot,
  WorkspaceStats,
} from './types';

const META_FILENAME = '.sift-session.json';
const APP_STATE_FILENAME = 'sift-app-state.json';

const IMAGE_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg', '.ico', '.avif', '.heic', '.heif', '.tiff', '.tif',
  '.dng', '.cr2', '.cr3', '.nef', '.arw', '.raf', '.orf', '.rw2', '.pef', '.srw', '.jxl', '.jp2', '.tga', '.psd',
]);
const VIDEO_EXTS = new Set([
  '.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v', '.ogv', '.3gp', '.3g2', '.flv', '.f4v', '.wmv',
  '.ts', '.mts', '.m2ts', '.vob', '.mpg', '.mpeg', '.rm', '.rmvb', '.asf', '.divx',
]);
const AUDIO_EXTS = new Set([
  '.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.wma', '.opus', '.aiff', '.mid',
]);
const PDF_EXTS = new Set(['.pdf']);
const TEXT_EXTS = new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.tsv', '.xml', '.yaml', '.yml', '.toml',
  '.ini', '.cfg', '.log', '.js', '.ts', '.tsx', '.jsx', '.py', '.rb', '.go', '.rs', '.java',
  '.c', '.cpp', '.h', '.hpp', '.cs', '.swift', '.kt', '.php', '.html', '.css', '.scss', '.sql', '.sh', '.zsh',
]);
const DOC_EXTS = new Set([
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp', '.rtf', '.pages', '.numbers', '.key', '.epub',
]);
const ARCHIVE_EXTS = new Set([
  '.zip', '.tar', '.gz', '.tgz', '.rar', '.7z', '.bz2', '.xz', '.dmg', '.iso',
]);

export function classifyFile(ext: string): FileKind {
  const lower = ext.toLowerCase();
  if (IMAGE_EXTS.has(lower)) return 'image';
  if (VIDEO_EXTS.has(lower)) return 'video';
  if (AUDIO_EXTS.has(lower)) return 'audio';
  if (PDF_EXTS.has(lower)) return 'pdf';
  if (TEXT_EXTS.has(lower)) return 'text';
  if (DOC_EXTS.has(lower)) return 'document';
  if (ARCHIVE_EXTS.has(lower)) return 'archive';
  return 'other';
}

export function buildMediaUrl(filePath: string): string {
  return `media://local?path=${encodeURIComponent(filePath)}`;
}

interface OriginRecord {
  originalPath: string;
  size: number;
  ino: number;
  ingestedAt: number;
}

interface PersistedSessionMeta {
  sessionId: string;
  sessionName: string;
  createdAt: number;
  cleanExit: boolean;
  rawDir?: string;
  savedDir?: string;
  thinkDir?: string;
  deletedDir?: string;
  recursive?: boolean;
  ingestMode?: IngestMode;
  origins: Record<string, OriginRecord>; // keyed by current file path AND fallback lookup by inode+size
  history: DecisionEvent[];
  undoStack: UndoEntry[];
}

interface AppState {
  lastActiveSessionPath: string | null;
  knownSessions: Array<{ rootPath: string; lastOpened: number }>;
}

/** Atomic write: write to temp file, fsync, and atomically rename into place. */
function writeJsonAtomic(filePath: string, data: unknown) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, payload, 0, 'utf-8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

export class WorkspaceManager {
  private config: WorkspaceConfig | null = null;
  private origins: Record<string, OriginRecord> = {};
  private history: DecisionEvent[] = [];
  private undoStack: UndoEntry[] = [];
  private recoveredFromCrash = false;
  private appDataDir: string;

  constructor(appDataDir: string) {
    this.appDataDir = appDataDir;
  }

  public getSessionsBaseDir(): string {
    return path.join(os.homedir(), 'Documents', 'Sift Sessions');
  }

  private getAppStatePath(): string {
    return path.join(this.appDataDir, APP_STATE_FILENAME);
  }

  private readAppState(): AppState {
    try {
      const p = this.getAppStatePath();
      if (!fs.existsSync(p)) {
        return { lastActiveSessionPath: null, knownSessions: [] };
      }
      const parsed = JSON.parse(fs.readFileSync(p, 'utf-8')) as AppState;
      return {
        lastActiveSessionPath: parsed.lastActiveSessionPath || null,
        knownSessions: (parsed.knownSessions || []).filter((s) => fs.existsSync(s.rootPath)),
      };
    } catch {
      return { lastActiveSessionPath: null, knownSessions: [] };
    }
  }

  private saveAppState(state: AppState) {
    try {
      writeJsonAtomic(this.getAppStatePath(), state);
    } catch {
      // ignore
    }
  }

  private recordActiveSession(rootPath: string | null) {
    const state = this.readAppState();
    state.lastActiveSessionPath = rootPath;
    if (rootPath) {
      const rest = state.knownSessions.filter((s) => s.rootPath !== rootPath);
      state.knownSessions = [{ rootPath, lastOpened: Date.now() }, ...rest].slice(0, 20);
    }
    this.saveAppState(state);
  }

  public getLastActiveSessionPath(): string | null {
    const state = this.readAppState();
    if (state.lastActiveSessionPath && fs.existsSync(state.lastActiveSessionPath)) {
      return state.lastActiveSessionPath;
    }
    return null;
  }

  public listSessions(): SessionSummary[] {
    const state = this.readAppState();
    const seen = new Map<string, number>();

    for (const s of state.knownSessions) {
      if (fs.existsSync(s.rootPath)) {
        seen.set(path.resolve(s.rootPath), s.lastOpened);
      }
    }

    // Also discover any session directories inside ~/Documents/Sift Sessions
    const baseDir = this.getSessionsBaseDir();
    if (fs.existsSync(baseDir)) {
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
        const full = path.resolve(baseDir, entry.name);
        if (!seen.has(full)) {
          const stat = fs.statSync(full);
          seen.set(full, stat.mtimeMs);
        }
      }
    }

    const summaries: SessionSummary[] = [];
    for (const [rootPath, lastOpened] of seen.entries()) {
      try {
        const meta = this.readMeta(rootPath);
        const rawDir = meta.rawDir || path.join(rootPath, '_Raw');
        const savedDir = meta.savedDir || path.join(rootPath, '_Saved');
        const thinkDir = meta.thinkDir || path.join(rootPath, '_Think');
        const deletedDir = meta.deletedDir || path.join(rootPath, '_Deleted');

        const countDir = (dir: string): { count: number; bytes: number } => {
          let count = 0;
          let bytes = 0;
          if (!fs.existsSync(dir)) return { count, bytes };
          const walk = (d: string) => {
            for (const e of fs.readdirSync(d, { withFileTypes: true })) {
              if (e.name.startsWith('.')) continue;
              const p = path.join(d, e.name);
              if (e.isDirectory()) walk(p);
              else if (e.isFile()) {
                count++;
                bytes += fs.statSync(p).size;
              }
            }
          };
          walk(dir);
          return { count, bytes };
        };

        const raw = countDir(rawDir);
        const saved = countDir(savedDir);
        const think = countDir(thinkDir);
        const del = countDir(deletedDir);

        summaries.push({
          sessionId: meta.sessionId,
          name: meta.sessionName || path.basename(rootPath),
          rootPath,
          createdAt: meta.createdAt,
          lastOpened,
          rawCount: raw.count,
          savedCount: saved.count,
          thinkCount: think.count,
          deletedCount: del.count,
          totalBytes: raw.bytes + saved.bytes + think.bytes + del.bytes,
          wasInterrupted: meta.cleanExit === false,
        });
      } catch {
        // skip unreadable session
      }
    }

    summaries.sort((a, b) => b.lastOpened - a.lastOpened);
    return summaries;
  }

  public createStagingSession(customName?: string): WorkspaceSnapshot {
    const baseDir = this.getSessionsBaseDir();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
      now.getHours()
    )}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const shortId = crypto.randomBytes(3).toString('hex');
    const folderName = customName
      ? `${stamp}_${customName.replace(/[\\/:*?"<>|]/g, '').trim()}_${shortId}`
      : `${stamp}_${shortId}`;

    const rootPath = path.join(baseDir, folderName);
    fs.mkdirSync(rootPath, { recursive: true });
    return this.openWorkspace(rootPath, true);
  }

  public openWorkspace(rootPath: string, isNewSession = false): WorkspaceSnapshot {
    // Gracefully close any previously active session before switching
    if (this.config && path.resolve(this.config.rootPath) !== path.resolve(rootPath)) {
      this.closeCurrentSessionCleanly();
    }

    if (!fs.existsSync(rootPath)) {
      fs.mkdirSync(rootPath, { recursive: true });
    }

    const metaPath = path.join(rootPath, META_FILENAME);
    const hasMeta = fs.existsSync(metaPath);
    const meta = this.readMeta(rootPath);

    // Detect if the previous run ended abruptly (power loss / force quit)
    this.recoveredFromCrash = !isNewSession && hasMeta && meta.cleanExit === false;

    const rawDir = meta.rawDir || path.join(rootPath, '_Raw');
    const savedDir = meta.savedDir || path.join(rootPath, '_Saved');
    const thinkDir = meta.thinkDir || path.join(rootPath, '_Think');
    const deletedDir = meta.deletedDir || path.join(rootPath, '_Deleted');

    this.config = {
      sessionId: meta.sessionId,
      sessionName: meta.sessionName || path.basename(rootPath),
      createdAt: meta.createdAt,
      rootPath,
      rawDir,
      savedDir,
      thinkDir,
      deletedDir,
      recursive: meta.recursive ?? false,
      ingestMode: meta.ingestMode || 'move',
    };

    this.origins = meta.origins || {};
    this.history = meta.history || [];
    this.undoStack = meta.undoStack || [];

    this.ensureZoneDirs();
    // Scan first so any inode-reconciled origins are captured before persisting
    const snapshot = this.getSnapshot();
    // Mark session as active (cleanExit = false until graceful close)
    this.writeMeta(false);
    this.recordActiveSession(rootPath);
    // Reset recoveredFromCrash after delivering it on the initial open snapshot
    this.recoveredFromCrash = false;

    return snapshot;
  }

  public closeCurrentSessionCleanly() {
    if (!this.config) return;
    this.writeMeta(true);
  }

  public clearActiveSessionPointer() {
    this.closeCurrentSessionCleanly();
    this.config = null;
    this.recordActiveSession(null);
  }

  public updateConfig(partial: Partial<WorkspaceConfig>): WorkspaceSnapshot {
    if (!this.config) throw new Error('No session open');
    const next: WorkspaceConfig = {
      ...this.config,
      ...partial,
      rootPath: this.config.rootPath,
      sessionId: this.config.sessionId,
      createdAt: this.config.createdAt,
    };

    // Guard against duplicate or nested zone directories
    const zoneDirs = [
      path.resolve(next.rawDir),
      path.resolve(next.savedDir),
      path.resolve(next.thinkDir),
      path.resolve(next.deletedDir),
    ];
    for (let i = 0; i < zoneDirs.length; i++) {
      for (let j = i + 1; j < zoneDirs.length; j++) {
        if (this.isInsideDir(zoneDirs[i], zoneDirs[j]) || this.isInsideDir(zoneDirs[j], zoneDirs[i])) {
          throw new Error('Zone folders cannot overlap or be nested inside each other');
        }
      }
    }

    this.config = next;
    this.ensureZoneDirs();
    this.writeMeta(false);
    return this.getSnapshot();
  }

  public renameSession(
    rootPath: string,
    newName: string
  ): { snapshot: WorkspaceSnapshot | null; sessions: SessionSummary[] } {
    const clean = newName.trim();
    if (!clean) throw new Error('Session name cannot be empty');
    if (!fs.existsSync(rootPath)) throw new Error('Session folder not found');

    const resolvedTarget = path.resolve(rootPath);
    if (this.config && path.resolve(this.config.rootPath) === resolvedTarget) {
      this.config = { ...this.config, sessionName: clean };
      this.writeMeta(false);
      return { snapshot: this.getSnapshot(), sessions: this.listSessions() };
    }

    const meta = this.readMeta(resolvedTarget);
    meta.sessionName = clean;
    writeJsonAtomic(path.join(resolvedTarget, META_FILENAME), meta);
    return {
      snapshot: this.config ? this.getSnapshot() : null,
      sessions: this.listSessions(),
    };
  }

  private ensureZoneDirs() {
    if (!this.config) return;
    fs.mkdirSync(this.config.rawDir, { recursive: true });
    fs.mkdirSync(this.config.savedDir, { recursive: true });
    fs.mkdirSync(this.config.thinkDir, { recursive: true });
    fs.mkdirSync(this.config.deletedDir, { recursive: true });
  }

  private readMeta(rootPath: string): PersistedSessionMeta {
    const metaPath = path.join(rootPath, META_FILENAME);
    try {
      if (fs.existsSync(metaPath)) {
        const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as PersistedSessionMeta;
        return {
          ...parsed,
          sessionId: parsed.sessionId || crypto.randomBytes(3).toString('hex'),
          sessionName: parsed.sessionName || path.basename(rootPath),
          createdAt: parsed.createdAt || Date.now(),
          origins: parsed.origins || {},
          history: parsed.history || [],
          undoStack: parsed.undoStack || [],
        };
      }
    } catch {
      // fall through to safe defaults
    }
    const stat = fs.existsSync(rootPath) ? fs.statSync(rootPath) : null;
    return {
      sessionId: crypto.randomBytes(3).toString('hex'),
      sessionName: path.basename(rootPath),
      createdAt: stat?.birthtimeMs || Date.now(),
      cleanExit: true,
      origins: {},
      history: [],
      undoStack: [],
    };
  }

  private writeMeta(cleanExit: boolean) {
    if (!this.config) return;
    const metaPath = path.join(this.config.rootPath, META_FILENAME);
    const data: PersistedSessionMeta = {
      sessionId: this.config.sessionId,
      sessionName: this.config.sessionName,
      createdAt: this.config.createdAt,
      cleanExit,
      rawDir: this.config.rawDir,
      savedDir: this.config.savedDir,
      thinkDir: this.config.thinkDir,
      deletedDir: this.config.deletedDir,
      recursive: this.config.recursive,
      ingestMode: this.config.ingestMode,
      origins: this.origins,
      history: this.history.slice(-2500),
      undoStack: this.undoStack.slice(-300),
    };
    try {
      writeJsonAtomic(metaPath, data);
    } catch {
      // ignore
    }
  }

  private isInsideDir(targetPath: string, dirPath: string): boolean {
    const rel = path.relative(dirPath, targetPath);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  }

  private getUniqueTargetPath(targetDir: string, fileName: string): string {
    fs.mkdirSync(targetDir, { recursive: true });
    const parsed = path.parse(fileName);
    let candidate = path.join(targetDir, fileName);
    let counter = 1;
    while (fs.existsSync(candidate)) {
      candidate = path.join(targetDir, `${parsed.name} (${counter})${parsed.ext}`);
      counter++;
    }
    return candidate;
  }

  private moveFileSafe(src: string, dest: string) {
    if (path.resolve(src) === path.resolve(dest)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    try {
      fs.renameSync(src, dest);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EXDEV') {
        const srcStat = fs.statSync(src);
        const tmpDest = `${dest}.${process.pid}.${Date.now()}.tmp`;
        try {
          fs.copyFileSync(src, tmpDest);
          try {
            fs.utimesSync(tmpDest, srcStat.atime, srcStat.mtime);
          } catch {
            // best-effort timestamp preservation
          }
          fs.renameSync(tmpDest, dest);
        } catch (copyErr) {
          if (fs.existsSync(tmpDest)) {
            try {
              fs.unlinkSync(tmpDest);
            } catch {
              // ignore
            }
          }
          throw copyErr;
        }
        fs.unlinkSync(src);
      } else {
        throw err;
      }
    }
  }

  private transferOrigin(fromPath: string, toPath: string) {
    const existing = this.origins[fromPath];
    if (existing) {
      delete this.origins[fromPath];
      this.origins[toPath] = existing;
    }
  }

  private findOriginForFile(filePath: string, size: number, ino: number): OriginRecord | null {
    if (this.origins[filePath]) return this.origins[filePath];
    // Crash-recovery fallback: if the file moved on disk right before crash, match by inode + size
    for (const [recordedPath, rec] of Object.entries(this.origins)) {
      if (rec.ino === ino && rec.size === size && !fs.existsSync(recordedPath)) {
        delete this.origins[recordedPath];
        this.origins[filePath] = rec;
        return rec;
      }
    }
    return null;
  }

  public ingestPaths(
    sourcePaths: string[],
    mode?: IngestMode
  ): { ingested: number; snapshot: WorkspaceSnapshot } {
    if (!this.config) {
      this.createStagingSession();
    }
    const cfg = this.config!;
    const effectiveMode = mode || cfg.ingestMode;
    let ingested = 0;
    let totalBytes = 0;
    const batch: Array<{ fromPath: string; toPath: string; mode: IngestMode }> = [];

    const processEntry = (entryPath: string) => {
      if (!fs.existsSync(entryPath)) return;
      const stat = fs.lstatSync(entryPath);
      if (stat.isSymbolicLink()) return;
      if (stat.isDirectory()) {
        if (
          path.resolve(entryPath) === path.resolve(cfg.rootPath) ||
          this.isInsideDir(entryPath, cfg.rootPath)
        ) {
          return;
        }
        for (const child of fs.readdirSync(entryPath)) {
          if (child.startsWith('.')) continue;
          processEntry(path.join(entryPath, child));
        }
        return;
      }

      if (!stat.isFile()) return;
      const base = path.basename(entryPath);
      if (base.startsWith('.') || base === META_FILENAME) return;
      if (this.isInsideDir(entryPath, cfg.rootPath)) return;

      const dest = this.getUniqueTargetPath(cfg.rawDir, base);
      const originalPath = path.resolve(entryPath);

      if (effectiveMode === 'move') {
        this.moveFileSafe(entryPath, dest);
        const destStat = fs.statSync(dest);
        totalBytes += destStat.size;
        this.origins[dest] = {
          originalPath,
          size: destStat.size,
          ino: destStat.ino,
          ingestedAt: Date.now(),
        };
        // Persist immediately after each moved file so a mid-ingest crash never loses its origin
        this.writeMeta(false);
      } else {
        fs.copyFileSync(entryPath, dest);
        totalBytes += stat.size;
      }
      batch.push({ fromPath: originalPath, toPath: dest, mode: effectiveMode });
      ingested++;
    };

    for (const p of sourcePaths) {
      processEntry(p);
    }

    if (batch.length > 0) {
      this.undoStack.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        action: 'ingest',
        fileName:
          batch.length === 1 ? path.basename(batch[0].toPath) : `${batch.length} imported files`,
        fromPath: batch[0].fromPath,
        toPath: batch[0].toPath,
        undoable: true,
        size: totalBytes,
        kind: classifyFile(path.extname(batch[0].toPath)),
        bucket: null,
        ingestBatch: batch,
      });
      this.writeMeta(false);
    }

    return { ingested, snapshot: this.getSnapshot() };
  }

  public createBucket(relativeBucketPath: string): { bucketPath: string; snapshot: WorkspaceSnapshot } {
    if (!this.config) throw new Error('No session open');
    const segments = relativeBucketPath
      .split(/[\\/]/)
      .map((seg) => seg.trim().replace(/[<>:"|?*]/g, ''))
      .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..' && !seg.startsWith('.'));

    if (segments.length === 0) throw new Error('Invalid bucket name');
    const cleanRel = segments.join('/');
    const targetDir = path.join(this.config.savedDir, ...segments);
    if (!this.isInsideDir(targetDir, this.config.savedDir)) {
      throw new Error('Invalid bucket path');
    }
    fs.mkdirSync(targetDir, { recursive: true });
    return { bucketPath: cleanRel, snapshot: this.getSnapshot() };
  }

  public moveBucket(
    sourceBucketPath: string,
    targetParentPath: string | null
  ): { bucketPath: string; snapshot: WorkspaceSnapshot } {
    if (!this.config) throw new Error('No session open');

    const normalizeRel = (rel: string) =>
      rel
        .split(/[\\/]/)
        .map((seg) => seg.trim())
        .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');

    const srcSegments = normalizeRel(sourceBucketPath);
    if (srcSegments.length === 0) throw new Error('Invalid source bucket path');
    const cleanSrc = srcSegments.join('/');

    const dstParentSegments = targetParentPath ? normalizeRel(targetParentPath) : [];
    const cleanDstParent = dstParentSegments.length > 0 ? dstParentSegments.join('/') : null;

    // Prevent moving a bucket into itself or one of its own descendants
    if (
      cleanDstParent &&
      (cleanDstParent === cleanSrc || cleanDstParent.startsWith(`${cleanSrc}/`))
    ) {
      throw new Error('Cannot move a bucket into itself or its sub-bucket');
    }

    const srcFull = path.join(this.config.savedDir, ...srcSegments);
    const dstParentFull = cleanDstParent
      ? path.join(this.config.savedDir, ...dstParentSegments)
      : this.config.savedDir;

    if (
      !this.isInsideDir(srcFull, this.config.savedDir) ||
      !this.isInsideDir(dstParentFull, this.config.savedDir)
    ) {
      throw new Error('Invalid bucket path');
    }
    if (!fs.existsSync(srcFull) || !fs.statSync(srcFull).isDirectory()) {
      throw new Error('Source bucket not found');
    }

    // Already under this parent — no-op
    if (path.resolve(path.dirname(srcFull)) === path.resolve(dstParentFull)) {
      return { bucketPath: cleanSrc, snapshot: this.getSnapshot() };
    }

    fs.mkdirSync(dstParentFull, { recursive: true });

    const baseName = srcSegments[srcSegments.length - 1];
    let finalName = baseName;
    let dstFull = path.join(dstParentFull, finalName);
    let counter = 2;
    while (fs.existsSync(dstFull)) {
      finalName = `${baseName} (${counter})`;
      dstFull = path.join(dstParentFull, finalName);
      counter++;
    }

    fs.renameSync(srcFull, dstFull);

    // Remap recorded origin paths for any files inside the moved directory tree
    const oldPrefix = `${path.resolve(srcFull)}${path.sep}`;
    const newPrefix = `${path.resolve(dstFull)}${path.sep}`;
    const updatedOrigins: Record<string, OriginRecord> = {};
    for (const [k, v] of Object.entries(this.origins)) {
      const resolvedKey = path.resolve(k);
      if (resolvedKey.startsWith(oldPrefix)) {
        updatedOrigins[newPrefix + resolvedKey.slice(oldPrefix.length)] = v;
      } else {
        updatedOrigins[k] = v;
      }
    }
    this.origins = updatedOrigins;
    this.writeMeta(false);

    const newBucketPath = cleanDstParent ? `${cleanDstParent}/${finalName}` : finalName;
    return { bucketPath: newBucketPath, snapshot: this.getSnapshot() };
  }

  private triageFileInternal(
    filePath: string,
    action: 'save' | 'think' | 'delete',
    bucket?: string | null
  ): boolean {
    if (!this.config || !fs.existsSync(filePath)) return false;

    let targetDir = this.config.deletedDir;
    if (action === 'save') {
      if (bucket) {
        const segments = bucket
          .split(/[\\/]/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && s !== '.' && s !== '..');
        targetDir = path.join(this.config.savedDir, ...segments);
        if (!this.isInsideDir(targetDir, this.config.savedDir)) {
          throw new Error('Invalid bucket path');
        }
      } else {
        targetDir = this.config.savedDir;
      }
    } else if (action === 'think') {
      targetDir = this.config.thinkDir;
    }

    // No-op if the file is already in the target directory (avoids spurious "(1)" renames)
    if (path.resolve(path.dirname(filePath)) === path.resolve(targetDir)) {
      return false;
    }

    const stat = fs.statSync(filePath);
    const fileName = path.basename(filePath);
    const ext = path.extname(fileName);
    const kind = classifyFile(ext);
    const size = stat.size;

    const toPath = this.getUniqueTargetPath(targetDir, fileName);
    this.moveFileSafe(filePath, toPath);
    this.transferOrigin(filePath, toPath);

    this.undoStack.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      action,
      fileName,
      fromPath: filePath,
      toPath,
      undoable: true,
      size,
      kind,
      bucket: action === 'save' ? bucket || null : null,
    });

    this.history.push({
      timestamp: Date.now(),
      action,
      size,
      kind,
      bucket: action === 'save' ? bucket || null : null,
      fileName,
    });
    return true;
  }

  /** Strictly non-destructive triage: Delete ALWAYS moves to _Deleted. */
  public triageFile(
    filePath: string,
    action: 'save' | 'think' | 'delete',
    bucket?: string | null
  ): WorkspaceSnapshot {
    if (!this.config) throw new Error('No session open');
    if (this.triageFileInternal(filePath, action, bucket)) {
      this.writeMeta(false);
    }
    return this.getSnapshot();
  }

  public bulkMoveFiles(
    filePaths: string[],
    targetZone: FileZone,
    bucket?: string | null
  ): WorkspaceSnapshot {
    if (!this.config) throw new Error('No session open');
    let changed = false;

    for (const filePath of filePaths) {
      if (!fs.existsSync(filePath)) continue;
      if (targetZone === 'raw') {
        if (path.resolve(path.dirname(filePath)) === path.resolve(this.config.rawDir)) {
          continue;
        }
        const dest = this.getUniqueTargetPath(this.config.rawDir, path.basename(filePath));
        const stat = fs.statSync(filePath);
        this.moveFileSafe(filePath, dest);
        this.transferOrigin(filePath, dest);
        this.undoStack.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
          action: 'return_raw',
          fileName: path.basename(dest),
          fromPath: filePath,
          toPath: dest,
          undoable: true,
          size: stat.size,
          kind: classifyFile(path.extname(dest)),
          bucket: null,
        });
        changed = true;
      } else if (targetZone === 'saved') {
        if (this.triageFileInternal(filePath, 'save', bucket)) changed = true;
      } else if (targetZone === 'think') {
        if (this.triageFileInternal(filePath, 'think')) changed = true;
      } else if (targetZone === 'deleted') {
        if (this.triageFileInternal(filePath, 'delete')) changed = true;
      }
    }

    if (changed) {
      this.writeMeta(false);
    }
    return this.getSnapshot();
  }

  /** Move files from selected triaged zones back into _Raw so the user can re-triage the session. */
  public resetSession(zones: Array<'saved' | 'think' | 'deleted'>): {
    moved: number;
    snapshot: WorkspaceSnapshot;
  } {
    if (!this.config) throw new Error('No session open');
    const snap = this.getSnapshot();
    const zoneSet = new Set(zones);
    const targets = snap.files.filter((f) => f.zone !== 'raw' && zoneSet.has(f.zone));
    if (targets.length === 0) {
      return { moved: 0, snapshot: snap };
    }
    const updated = this.bulkMoveFiles(
      targets.map((f) => f.path),
      'raw'
    );
    return { moved: targets.length, snapshot: updated };
  }

  /** Restore specific files back to their pre-session original folder on disk. */
  public restoreToOrigin(filePaths: string[]): {
    restored: number;
    skipped: number;
    snapshot: WorkspaceSnapshot;
  } {
    if (!this.config) throw new Error('No session open');
    let restored = 0;
    let skipped = 0;

    for (const filePath of filePaths) {
      if (!fs.existsSync(filePath)) {
        skipped++;
        continue;
      }
      const stat = fs.statSync(filePath);
      const origin = this.findOriginForFile(filePath, stat.size, stat.ino);
      if (!origin) {
        skipped++;
        continue;
      }

      const origDir = path.dirname(origin.originalPath);
      const origName = path.basename(origin.originalPath);
      fs.mkdirSync(origDir, { recursive: true });
      const dest = fs.existsSync(origin.originalPath)
        ? this.getUniqueTargetPath(origDir, origName)
        : origin.originalPath;

      this.moveFileSafe(filePath, dest);
      delete this.origins[filePath];

      this.undoStack.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        action: 'restore_origin',
        fileName: origName,
        fromPath: filePath,
        toPath: dest,
        undoable: true,
        size: stat.size,
        kind: classifyFile(path.extname(origName)),
        bucket: null,
      });

      this.history.push({
        timestamp: Date.now(),
        action: 'restore',
        size: stat.size,
        kind: classifyFile(path.extname(origName)),
        bucket: null,
        fileName: origName,
      });
      restored++;
    }

    if (restored > 0) {
      this.writeMeta(false);
    }
    return { restored, skipped, snapshot: this.getSnapshot() };
  }

  /** Restore every file in the current session that has a recorded origin path. */
  public restoreEntireSession(): {
    restored: number;
    skipped: number;
    snapshot: WorkspaceSnapshot;
  } {
    const snap = this.getSnapshot();
    const restorablePaths = snap.files.filter((f) => f.originalPath).map((f) => f.path);
    return this.restoreToOrigin(restorablePaths);
  }

  /** Export _Saved (or a single bucket/sub-bucket) by moving or copying to a user-chosen destination. */
  public exportBuckets(
    destinationDir: string,
    mode: IngestMode,
    bucketPath?: string | null
  ): { exported: number; destination: string; snapshot: WorkspaceSnapshot } {
    if (!this.config) throw new Error('No session open');
    const sourceRoot = bucketPath
      ? path.join(this.config.savedDir, ...bucketPath.split(/[\\/]/).filter(Boolean))
      : this.config.savedDir;

    if (!this.isInsideDir(sourceRoot, this.config.savedDir)) {
      throw new Error('Invalid bucket path');
    }
    if (!fs.existsSync(sourceRoot)) {
      return { exported: 0, destination: destinationDir, snapshot: this.getSnapshot() };
    }
    const baseTarget = bucketPath
      ? path.join(destinationDir, path.basename(sourceRoot))
      : destinationDir;
    if (
      this.isInsideDir(path.resolve(destinationDir), path.resolve(sourceRoot)) ||
      this.isInsideDir(path.resolve(baseTarget), path.resolve(sourceRoot))
    ) {
      throw new Error('Destination folder cannot overlap with the exported bucket folder');
    }
    fs.mkdirSync(baseTarget, { recursive: true });

    let exported = 0;

    const walkExport = (srcDir: string, dstDir: string) => {
      fs.mkdirSync(dstDir, { recursive: true });
      for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const srcFull = path.join(srcDir, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          walkExport(srcFull, path.join(dstDir, entry.name));
        } else if (entry.isFile()) {
          const dstFull = this.getUniqueTargetPath(dstDir, entry.name);
          if (mode === 'move') {
            this.moveFileSafe(srcFull, dstFull);
            delete this.origins[srcFull];
          } else {
            fs.copyFileSync(srcFull, dstFull);
          }
          exported++;
        }
      }
    };

    walkExport(sourceRoot, baseTarget);
    if (exported > 0) {
      this.writeMeta(false);
    }
    return { exported, destination: baseTarget, snapshot: this.getSnapshot() };
  }

  public renameFile(filePath: string, newName: string): WorkspaceSnapshot {
    if (!this.config) throw new Error('No session open');
    if (!fs.existsSync(filePath)) throw new Error('File not found');
    const cleanName = newName.trim().replace(/[\\/:*?"<>|]/g, '');
    if (!cleanName || cleanName === '.' || cleanName === '..' || cleanName.startsWith('.')) {
      throw new Error('Invalid filename (cannot be empty or start with a dot)');
    }
    const dir = path.dirname(filePath);
    const dest = path.join(dir, cleanName);
    if (dest !== filePath) {
      // Support case-only rename on case-insensitive macOS filesystems (e.g. photo.jpg -> Photo.jpg)
      const isCaseOnly = dest.toLowerCase() === filePath.toLowerCase();
      const finalDest = isCaseOnly ? dest : this.getUniqueTargetPath(dir, cleanName);
      fs.renameSync(filePath, finalDest);
      this.transferOrigin(filePath, finalDest);
      const stat = fs.statSync(finalDest);
      this.undoStack.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        action: 'rename',
        fileName: path.basename(finalDest),
        fromPath: filePath,
        toPath: finalDest,
        undoable: true,
        size: stat.size,
        kind: classifyFile(path.extname(finalDest)),
        bucket: null,
      });
      this.writeMeta(false);
    }
    return this.getSnapshot();
  }

  public undoLast(): { undone: UndoEntry | null; snapshot: WorkspaceSnapshot } {
    if (!this.config) throw new Error('No session open');

    while (this.undoStack.length > 0) {
      const entry = this.undoStack.pop()!;
      if (!entry.undoable) continue;

      if (entry.action === 'ingest' && entry.ingestBatch && entry.ingestBatch.length > 0) {
        let undoneCount = 0;
        for (const item of entry.ingestBatch) {
          if (!fs.existsSync(item.toPath)) continue;
          if (item.mode === 'move') {
            const origDir = path.dirname(item.fromPath);
            fs.mkdirSync(origDir, { recursive: true });
            const restoreTarget = fs.existsSync(item.fromPath)
              ? this.getUniqueTargetPath(origDir, path.basename(item.fromPath))
              : item.fromPath;
            this.moveFileSafe(item.toPath, restoreTarget);
            delete this.origins[item.toPath];
          } else {
            fs.rmSync(item.toPath, { force: true });
          }
          undoneCount++;
        }
        if (undoneCount === 0) continue;
        this.writeMeta(false);
        return {
          undone: {
            ...entry,
            fileName:
              undoneCount === 1
                ? path.basename(entry.toPath)
                : `${undoneCount} imported files`,
          },
          snapshot: this.getSnapshot(),
        };
      }

      if (!entry.toPath || !fs.existsSync(entry.toPath)) {
        continue;
      }

      const restoreDir = path.dirname(entry.fromPath);
      fs.mkdirSync(restoreDir, { recursive: true });
      const isCaseOnlyRename =
        entry.action === 'rename' &&
        entry.fromPath.toLowerCase() === entry.toPath.toLowerCase();
      const restoreTarget =
        !isCaseOnlyRename && fs.existsSync(entry.fromPath)
          ? this.getUniqueTargetPath(restoreDir, path.basename(entry.fromPath))
          : entry.fromPath;

      this.moveFileSafe(entry.toPath, restoreTarget);
      if (entry.action === 'restore_origin') {
        const restoredStat = fs.statSync(restoreTarget);
        this.origins[restoreTarget] = {
          originalPath: entry.toPath,
          size: restoredStat.size,
          ino: restoredStat.ino,
          ingestedAt: Date.now(),
        };
      } else {
        this.transferOrigin(entry.toPath, restoreTarget);
      }

      this.history.push({
        timestamp: Date.now(),
        action: 'undo',
        size: entry.size,
        kind: entry.kind,
        bucket: entry.bucket,
        fileName: entry.fileName,
      });
      this.writeMeta(false);
      return { undone: entry, snapshot: this.getSnapshot() };
    }

    this.writeMeta(false);
    return { undone: null, snapshot: this.getSnapshot() };
  }

  public readTextPreview(filePath: string, maxBytes = 64 * 1024): { content: string; truncated: boolean } {
    const stat = fs.statSync(filePath);
    const truncated = stat.size > maxBytes;
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(Math.min(stat.size, maxBytes));
      fs.readSync(fd, buf, 0, buf.length, 0);
      return { content: buf.toString('utf-8'), truncated };
    } finally {
      fs.closeSync(fd);
    }
  }

  private scanFiles(): { files: FileItem[]; buckets: BucketNode[] } {
    if (!this.config) return { files: [], buckets: [] };
    const cfg = this.config;
    const files: FileItem[] = [];

    const specialDirs = [
      path.resolve(cfg.rawDir),
      path.resolve(cfg.savedDir),
      path.resolve(cfg.thinkDir),
      path.resolve(cfg.deletedDir),
    ];

    const addFile = (fullPath: string, zone: FileZone, bucket: string | null) => {
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) return;
        const name = path.basename(fullPath);
        if (name.startsWith('.') || name === META_FILENAME) return;
        const ext = path.extname(name);
        const origin = this.findOriginForFile(fullPath, stat.size, stat.ino);

        files.push({
          id: fullPath,
          name,
          path: fullPath,
          relativePath: path.relative(cfg.rootPath, fullPath),
          ext: ext.toLowerCase(),
          kind: classifyFile(ext),
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          birthtimeMs: stat.birthtimeMs || stat.mtimeMs,
          zone,
          bucket,
          mediaUrl: buildMediaUrl(fullPath),
          originalPath: origin ? origin.originalPath : null,
        });
      } catch {
        // skip unreadable
      }
    };

    // 1. Scan _Raw (and also any loose files at rootPath when opening an existing folder)
    const scanRawDir = (dir: string, allowRecurse: boolean) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === META_FILENAME) continue;
        const full = path.resolve(dir, entry.name);
        if (specialDirs.includes(full)) continue;
        if (entry.isDirectory()) {
          if (allowRecurse) scanRawDir(full, true);
        } else if (entry.isFile()) {
          addFile(full, 'raw', null);
        }
      }
    };
    scanRawDir(cfg.rawDir, true);
    // If the user opened an existing folder with loose files at root, include them as raw too
    if (path.resolve(cfg.rawDir) !== path.resolve(cfg.rootPath)) {
      scanRawDir(cfg.rootPath, cfg.recursive);
    }

    // 2. Scan _Saved & Buckets
    const scanSavedTree = (dir: string, relBucket: string): BucketNode[] => {
      if (!fs.existsSync(dir)) return [];
      const nodes: BucketNode[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const full = path.join(dir, entry.name);
        if (entry.isFile()) {
          addFile(full, 'saved', relBucket || null);
        } else if (entry.isDirectory()) {
          const childRel = relBucket ? `${relBucket}/${entry.name}` : entry.name;
          const children = scanSavedTree(full, childRel);
          const directFiles = files.filter((f) => f.zone === 'saved' && f.bucket === childRel);
          const directBytes = directFiles.reduce((acc, f) => acc + f.size, 0);
          const childTotalCount = children.reduce((acc, c) => acc + c.totalCount, 0);
          const childTotalBytes = children.reduce((acc, c) => acc + c.totalBytes, 0);

          nodes.push({
            name: entry.name,
            path: childRel,
            fullPath: full,
            count: directFiles.length,
            totalCount: directFiles.length + childTotalCount,
            totalBytes: directBytes + childTotalBytes,
            children,
          });
        }
      }
      nodes.sort((a, b) => a.name.localeCompare(b.name));
      return nodes;
    };
    const buckets = scanSavedTree(cfg.savedDir, '');

    // 3. Scan _Think and _Deleted
    const scanSimpleZone = (dir: string, zone: FileZone) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const full = path.join(dir, entry.name);
        if (entry.isFile()) addFile(full, zone, null);
        else if (entry.isDirectory()) scanSimpleZone(full, zone);
      }
    };
    scanSimpleZone(cfg.thinkDir, 'think');
    scanSimpleZone(cfg.deletedDir, 'deleted');

    return { files, buckets };
  }

  public getSnapshot(): WorkspaceSnapshot {
    if (!this.config) throw new Error('No session open');
    const { files, buckets } = this.scanFiles();

    const stats: WorkspaceStats = {
      rawCount: 0,
      rawBytes: 0,
      savedCount: 0,
      savedBytes: 0,
      thinkCount: 0,
      thinkBytes: 0,
      deletedCount: 0,
      deletedBytes: 0,
      restorableCount: 0,
      totalFiles: files.length,
      totalBytes: 0,
    };

    for (const f of files) {
      stats.totalBytes += f.size;
      if (f.originalPath) stats.restorableCount++;
      if (f.zone === 'raw') {
        stats.rawCount++;
        stats.rawBytes += f.size;
      } else if (f.zone === 'saved') {
        stats.savedCount++;
        stats.savedBytes += f.size;
      } else if (f.zone === 'think') {
        stats.thinkCount++;
        stats.thinkBytes += f.size;
      } else if (f.zone === 'deleted') {
        stats.deletedCount++;
        stats.deletedBytes += f.size;
      }
    }

    return {
      config: { ...this.config },
      files,
      buckets,
      undoStack: [...this.undoStack],
      history: [...this.history],
      stats,
      recoveredFromCrash: this.recoveredFromCrash,
    };
  }
}
