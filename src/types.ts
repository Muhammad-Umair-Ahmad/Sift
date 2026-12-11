export type FileKind =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'text'
  | 'document'
  | 'archive'
  | 'other';

export type FileZone = 'raw' | 'saved' | 'think' | 'deleted';

export type IngestMode = 'move' | 'copy';

export type AppView = 'swipe' | 'think' | 'table' | 'analytics';

export interface FileItem {
  id: string;
  name: string;
  path: string;
  relativePath: string;
  ext: string;
  kind: FileKind;
  size: number;
  mtimeMs: number;
  birthtimeMs: number;
  zone: FileZone;
  bucket: string | null;
  mediaUrl: string;
  originalPath: string | null;
}

export interface BucketNode {
  name: string;
  path: string;
  fullPath: string;
  count: number;
  totalCount: number;
  totalBytes: number;
  children: BucketNode[];
}

export interface UndoEntry {
  id: string;
  timestamp: number;
  action: 'save' | 'think' | 'delete' | 'return_raw' | 'restore_origin' | 'move' | 'rename' | 'ingest';
  fileName: string;
  fromPath: string;
  toPath: string;
  undoable: boolean;
  size: number;
  kind: FileKind;
  bucket: string | null;
  ingestBatch?: Array<{ fromPath: string; toPath: string; mode: IngestMode }>;
}

export interface DecisionEvent {
  timestamp: number;
  action: 'save' | 'think' | 'delete' | 'undo' | 'restore';
  size: number;
  kind: FileKind;
  bucket: string | null;
  fileName: string;
}

export interface WorkspaceConfig {
  sessionId: string;
  sessionName: string;
  createdAt: number;
  rootPath: string;
  rawDir: string;
  savedDir: string;
  thinkDir: string;
  deletedDir: string;
  recursive: boolean;
  ingestMode: IngestMode;
}

export interface WorkspaceStats {
  rawCount: number;
  rawBytes: number;
  savedCount: number;
  savedBytes: number;
  thinkCount: number;
  thinkBytes: number;
  deletedCount: number;
  deletedBytes: number;
  restorableCount: number;
  totalFiles: number;
  totalBytes: number;
}

export interface WorkspaceSnapshot {
  config: WorkspaceConfig;
  files: FileItem[];
  buckets: BucketNode[];
  undoStack: UndoEntry[];
  history: DecisionEvent[];
  stats: WorkspaceStats;
  recoveredFromCrash: boolean;
}

export interface SessionSummary {
  sessionId: string;
  name: string;
  rootPath: string;
  createdAt: number;
  lastOpened: number;
  rawCount: number;
  savedCount: number;
  thinkCount: number;
  deletedCount: number;
  totalBytes: number;
  wasInterrupted: boolean;
}

export interface SiftAPI {
  getPathForFile: (file: File) => string;
  listSessions: () => Promise<SessionSummary[]>;
  getLastActiveSession: () => Promise<string | null>;
  clearActiveSession: () => Promise<boolean>;
  pickDirectory: (title?: string) => Promise<string | null>;
  openWorkspace: (rootPath: string) => Promise<WorkspaceSnapshot>;
  createStagingSession: (customName?: string) => Promise<WorkspaceSnapshot>;
  updateConfig: (partial: Partial<WorkspaceConfig>) => Promise<WorkspaceSnapshot>;
  renameSession: (
    rootPath: string,
    newName: string
  ) => Promise<{ snapshot: WorkspaceSnapshot | null; sessions: SessionSummary[] }>;
  refreshWorkspace: () => Promise<WorkspaceSnapshot>;
  ingestPaths: (
    sourcePaths: string[],
    mode?: IngestMode
  ) => Promise<{ ingested: number; snapshot: WorkspaceSnapshot }>;
  triageFile: (
    filePath: string,
    action: 'save' | 'think' | 'delete',
    bucket?: string | null
  ) => Promise<WorkspaceSnapshot>;
  bulkMoveFiles: (
    filePaths: string[],
    targetZone: FileZone,
    bucket?: string | null
  ) => Promise<WorkspaceSnapshot>;
  resetSession: (
    zones: Array<'saved' | 'think' | 'deleted'>
  ) => Promise<{ moved: number; snapshot: WorkspaceSnapshot }>;
  restoreToOrigin: (
    filePaths: string[]
  ) => Promise<{ restored: number; skipped: number; snapshot: WorkspaceSnapshot }>;
  restoreEntireSession: () => Promise<{
    restored: number;
    skipped: number;
    snapshot: WorkspaceSnapshot;
  }>;
  exportBuckets: (
    destinationDir: string,
    mode: IngestMode,
    bucketPath?: string | null
  ) => Promise<{ exported: number; destination: string; snapshot: WorkspaceSnapshot }>;
  renameFile: (filePath: string, newName: string) => Promise<WorkspaceSnapshot>;
  undoLast: () => Promise<{ undone: UndoEntry | null; snapshot: WorkspaceSnapshot }>;
  createBucket: (
    relativePath: string
  ) => Promise<{ bucketPath: string; snapshot: WorkspaceSnapshot }>;
  moveBucket: (
    sourceBucketPath: string,
    targetParentPath: string | null
  ) => Promise<{ bucketPath: string; snapshot: WorkspaceSnapshot }>;
  readTextPreview: (filePath: string) => Promise<{ content: string; truncated: boolean }>;
  revealInFinder: (filePath: string) => Promise<boolean>;
  openExternal: (filePath: string) => Promise<boolean>;
  quickLook: (filePath: string) => Promise<boolean>;
  checkForUpdates: () => Promise<{
    hasUpdate: boolean;
    currentVersion: string;
    latestVersion: string;
    releaseUrl: string;
  }>;
  openExternalUrl: (url: string) => Promise<boolean>;
  onMenuUndo: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    sift: SiftAPI;
  }
}
