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
