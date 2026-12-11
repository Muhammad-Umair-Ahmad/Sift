import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  FileZone,
  IngestMode,
  SessionSummary,
  UndoEntry,
  WorkspaceConfig,
  WorkspaceSnapshot,
} from './types';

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

const api: SiftAPI = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  listSessions: () => ipcRenderer.invoke('workspace:listSessions'),
  getLastActiveSession: () => ipcRenderer.invoke('workspace:getLastActiveSession'),
  clearActiveSession: () => ipcRenderer.invoke('workspace:clearActiveSession'),
  pickDirectory: (title?: string) => ipcRenderer.invoke('workspace:pickDirectory', title),
  openWorkspace: (rootPath: string) => ipcRenderer.invoke('workspace:open', rootPath),
  createStagingSession: (customName?: string) =>
    ipcRenderer.invoke('workspace:createStaging', customName),
  updateConfig: (partial: Partial<WorkspaceConfig>) =>
    ipcRenderer.invoke('workspace:updateConfig', partial),
  renameSession: (rootPath: string, newName: string) =>
    ipcRenderer.invoke('workspace:renameSession', rootPath, newName),
  refreshWorkspace: () => ipcRenderer.invoke('workspace:refresh'),
  ingestPaths: (sourcePaths: string[], mode?: IngestMode) =>
    ipcRenderer.invoke('workspace:ingestPaths', sourcePaths, mode),
  triageFile: (filePath: string, action: 'save' | 'think' | 'delete', bucket?: string | null) =>
    ipcRenderer.invoke('workspace:triage', filePath, action, bucket),
  bulkMoveFiles: (filePaths: string[], targetZone: FileZone, bucket?: string | null) =>
    ipcRenderer.invoke('workspace:bulkMove', filePaths, targetZone, bucket),
  resetSession: (zones: Array<'saved' | 'think' | 'deleted'>) =>
    ipcRenderer.invoke('workspace:resetSession', zones),
  restoreToOrigin: (filePaths: string[]) =>
    ipcRenderer.invoke('workspace:restoreToOrigin', filePaths),
  restoreEntireSession: () => ipcRenderer.invoke('workspace:restoreEntireSession'),
  exportBuckets: (destinationDir: string, mode: IngestMode, bucketPath?: string | null) =>
    ipcRenderer.invoke('workspace:exportBuckets', destinationDir, mode, bucketPath),
  renameFile: (filePath: string, newName: string) =>
    ipcRenderer.invoke('workspace:rename', filePath, newName),
  undoLast: () => ipcRenderer.invoke('workspace:undo'),
  createBucket: (relativePath: string) => ipcRenderer.invoke('workspace:createBucket', relativePath),
  moveBucket: (sourceBucketPath: string, targetParentPath: string | null) =>
    ipcRenderer.invoke('workspace:moveBucket', sourceBucketPath, targetParentPath),
  readTextPreview: (filePath: string) => ipcRenderer.invoke('file:readTextPreview', filePath),
  revealInFinder: (filePath: string) => ipcRenderer.invoke('file:revealInFinder', filePath),
  openExternal: (filePath: string) => ipcRenderer.invoke('file:openExternal', filePath),
  quickLook: (filePath: string) => ipcRenderer.invoke('file:quickLook', filePath),
  checkForUpdates: () => ipcRenderer.invoke('app:checkForUpdates'),
  openExternalUrl: (url: string) => ipcRenderer.invoke('app:openExternalUrl', url),
  onMenuUndo: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on('app:undo', handler);
    return () => ipcRenderer.removeListener('app:undo', handler);
  },
};

contextBridge.exposeInMainWorld('sift', api);
