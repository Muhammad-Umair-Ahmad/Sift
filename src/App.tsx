import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  RefreshCw,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Home,
} from 'lucide-react';
import {
  AppView,
  FileItem,
  FileZone,
  IngestMode,
  SessionSummary,
  WorkspaceConfig,
  WorkspaceSnapshot,
} from './types';
import { formatBytes } from './utils/format';
import { WelcomeStaging } from './components/WelcomeStaging';
import { Sidebar } from './components/Sidebar';
import { SwipeDeck } from './components/SwipeDeck';
import { LibraryTable } from './components/LibraryTable';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { SettingsModal } from './components/SettingsModal';
import { ExportModal } from './components/ExportModal';
import { ConfirmModal } from './components/ConfirmModal';
import { NewSessionModal } from './components/NewSessionModal';
import { ResetSessionModal } from './components/ResetSessionModal';
import { BucketGraphModal } from './components/BucketGraphModal';

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message.replace(/^Error invoking remote method '[^']+':\s*Error:\s*/i, '');
  return String(err);
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('sift-theme') as 'light' | 'dark') || 'light';
  });
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeView, setActiveView] = useState<AppView>('swipe');
  const [activeBucket, setActiveBucket] = useState<string | null>(null);
  const [selectedTableBucket, setSelectedTableBucket] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [resetSessionOpen, setResetSessionOpen] = useState(false);
  const [bucketGraphOpen, setBucketGraphOpen] = useState(false);
  const [exportState, setExportState] = useState<{ open: boolean; bucket: string | null }>({
    open: false,
    bucket: null,
  });
  const [dropOverlay, setDropOverlay] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'warn' } | null>(null);
  const [updateInfo, setUpdateInfo] = useState<{
    latestVersion: string;
    releaseUrl: string;
  } | null>(null);

  const dragCounter = useRef(0);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sift-theme', theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    window.sift
      .checkForUpdates()
      .then((res) => {
        if (res.hasUpdate) {
          setUpdateInfo({ latestVersion: res.latestVersion, releaseUrl: res.releaseUrl });
        }
      })
      .catch(() => {});
  }, []);

  const showToast = useCallback((msg: string, kind: 'ok' | 'warn' = 'ok') => {
    setToast({ msg, kind });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const list = await window.sift.listSessions();
      setSessions(list);
    } catch {
      // ignore
    }
  }, []);

  // Auto-resume last active session on launch (with crash recovery detection)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lastPath = await window.sift.getLastActiveSession();
        if (lastPath && !cancelled) {
          const snap = await window.sift.openWorkspace(lastPath);
          if (!cancelled) {
            setSnapshot(snap);
            if (snap.recoveredFromCrash) {
              showToast('Recovered interrupted session — all files intact', 'warn');
            }
          }
        }
        await loadSessions();
      } catch (err) {
        if (!cancelled) showToast(formatError(err), 'warn');
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadSessions, showToast]);

  const handleOpenExisting = async () => {
    try {
      const picked = await window.sift.pickDirectory('Choose Folder to Triage');
      if (!picked) return;
      const snap = await window.sift.openWorkspace(picked);
      setSnapshot(snap);
      setActiveView('swipe');
      setActiveBucket(null);
      setSelectedTableBucket(null);
      if (snap.recoveredFromCrash) {
        showToast('Recovered interrupted session — all files intact', 'warn');
      }
      loadSessions();
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleOpenSession = async (rootPath: string) => {
    try {
      const snap = await window.sift.openWorkspace(rootPath);
      setSnapshot(snap);
      setActiveView('swipe');
      setActiveBucket(null);
      setSelectedTableBucket(null);
      if (snap.recoveredFromCrash) {
        showToast('Recovered interrupted session — all files intact', 'warn');
      }
      loadSessions();
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleWelcomeDrop = async (paths: string[], mode: IngestMode) => {
    try {
      const staged = await window.sift.createStagingSession();
      await window.sift.updateConfig({ ingestMode: mode });
      const res = await window.sift.ingestPaths(paths, mode);
      setSnapshot(res.snapshot);
      setActiveView('swipe');
      setActiveBucket(null);
      loadSessions();
      showToast(
        `${mode === 'move' ? 'Moved' : 'Copied'} ${res.ingested} file${res.ingested === 1 ? '' : 's'} into ${staged.config.sessionName}`
      );
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleWorkspaceDrop = async (paths: string[]) => {
    if (!snapshot) return;
    try {
      const res = await window.sift.ingestPaths(paths, snapshot.config.ingestMode);
      setSnapshot(res.snapshot);
      if (res.ingested > 0) {
        showToast(
          `${snapshot.config.ingestMode === 'move' ? 'Moved' : 'Copied'} ${res.ingested} file${res.ingested === 1 ? '' : 's'} into _Raw (⌘Z to undo)`
        );
      }
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleRefresh = async () => {
    if (!snapshot) return;
    try {
      const snap = await window.sift.refreshWorkspace();
      setSnapshot(snap);
      showToast('Session refreshed');
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleTriage = async (
    file: FileItem,
    action: 'save' | 'think' | 'delete',
    bucket?: string | null
  ) => {
    try {
      const snap = await window.sift.triageFile(file.path, action, bucket);
      setSnapshot(snap);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleUndo = useCallback(async () => {
    try {
      const res = await window.sift.undoLast();
      setSnapshot(res.snapshot);
      if (res.undone) {
        const verb =
          res.undone.action === 'rename'
            ? 'Undid rename of'
            : res.undone.action === 'delete'
              ? 'Restored'
              : res.undone.action === 'ingest'
                ? 'Undid import of'
                : 'Undid move of';
        showToast(`${verb} ${res.undone.fileName}`);
      }
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  }, [showToast]);

  const handleOpenSessionsHub = useCallback(async () => {
    try {
      await window.sift.clearActiveSession();
      setSnapshot(null);
      loadSessions();
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  }, [loadSessions, showToast]);

  const handleCreateNewSession = async (customName?: string) => {
    try {
      const snap = await window.sift.createStagingSession(customName);
      setSnapshot(snap);
      setActiveView('swipe');
      setActiveBucket(null);
      setSelectedTableBucket(null);
      loadSessions();
      showToast(`Started session ${snap.config.sessionName}`);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleResetSession = async (zones: Array<'saved' | 'think' | 'deleted'>) => {
    try {
      const res = await window.sift.resetSession(zones);
      setSnapshot(res.snapshot);
      setActiveView('swipe');
      showToast(`Moved ${res.moved} file${res.moved === 1 ? '' : 's'} back to Swipe queue`);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  // Global Cmd/Ctrl+Z undo, Cmd+N new session, and Cmd+Shift+H home
  useEffect(() => {
    const isModalOpen =
      settingsOpen ||
      exportState.open ||
      restoreConfirmOpen ||
      newSessionOpen ||
      resetSessionOpen ||
      bucketGraphOpen;
    if (!snapshot || isModalOpen) return;
    const hasUndo = snapshot.undoStack.some((u) => u.undoable);

    const isTextInput = (el: HTMLElement | null) =>
      Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target as HTMLElement | null)) return;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && hasUndo) {
        e.preventDefault();
        handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setNewSessionOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleOpenSessionsHub();
      }
    };

    const unsubscribeMenuUndo = window.sift.onMenuUndo(() => {
      const active = document.activeElement as HTMLElement | null;
      if (isTextInput(active)) {
        document.execCommand('undo');
        return;
      }
      if (hasUndo) handleUndo();
    });

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      unsubscribeMenuUndo();
    };
  }, [
    snapshot,
    settingsOpen,
    exportState.open,
    restoreConfirmOpen,
    newSessionOpen,
    resetSessionOpen,
    bucketGraphOpen,
    handleUndo,
    handleOpenSessionsHub,
  ]);

  const handleCreateBucket = async (relativePath: string, saveFile?: FileItem | null) => {
    try {
      const created = await window.sift.createBucket(relativePath);
      const sanitized = created.bucketPath;
      let snap = created.snapshot;
      setActiveBucket(sanitized);
      if (saveFile) {
        snap = await window.sift.triageFile(saveFile.path, 'save', sanitized);
        showToast(`Created "${sanitized}" & saved ${saveFile.name}`);
      } else {
        showToast(`Created bucket "${sanitized}"`);
      }
      setSnapshot(snap);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleMoveBucket = async (sourceBucketPath: string, targetParentPath: string | null) => {
    try {
      const res = await window.sift.moveBucket(sourceBucketPath, targetParentPath);
      const newPath = res.bucketPath;
      setSnapshot(res.snapshot);

      const remap = (current: string | null): string | null => {
        if (!current) return current;
        if (current === sourceBucketPath) return newPath;
        if (current.startsWith(`${sourceBucketPath}/`)) {
          return `${newPath}${current.slice(sourceBucketPath.length)}`;
        }
        return current;
      };
      setActiveBucket((prev) => remap(prev));
      setSelectedTableBucket((prev) => remap(prev));

      const movedName = newPath.split('/').pop() || newPath;
      showToast(
        targetParentPath
          ? `Moved "${movedName}" into "${targetParentPath.replace(/\//g, ' › ')}"`
          : `Moved "${movedName}" to main _Saved root`
      );
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleBulkMove = async (
    filePaths: string[],
    targetZone: FileZone,
    bucket?: string | null
  ) => {
    try {
      const snap = await window.sift.bulkMoveFiles(filePaths, targetZone, bucket);
      setSnapshot(snap);
      showToast(
        targetZone === 'raw'
          ? `Returned ${filePaths.length} file${filePaths.length === 1 ? '' : 's'} to _Raw`
          : targetZone === 'deleted'
            ? `Moved ${filePaths.length} file${filePaths.length === 1 ? '' : 's'} to _Deleted (⌘Z to undo)`
            : `Moved ${filePaths.length} file${filePaths.length === 1 ? '' : 's'}`
      );
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleRestoreToOrigin = async (filePaths: string[]) => {
    try {
      const res = await window.sift.restoreToOrigin(filePaths);
      setSnapshot(res.snapshot);
      if (res.restored > 0) {
        showToast(
          `Moved ${res.restored} file${res.restored === 1 ? '' : 's'} back to original location`
        );
      } else {
        showToast('No recorded original path for selected files', 'warn');
      }
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleRestoreEntireSession = async () => {
    setRestoreConfirmOpen(false);
    try {
      const res = await window.sift.restoreEntireSession();
      setSnapshot(res.snapshot);
      showToast(
        `Restored ${res.restored} file${res.restored === 1 ? '' : 's'} back to original folders`
      );
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleExportBuckets = async (
    destinationDir: string,
    mode: IngestMode,
    bucketPath: string | null
  ) => {
    try {
      const res = await window.sift.exportBuckets(destinationDir, mode, bucketPath);
      setSnapshot(res.snapshot);
      showToast(
        `${mode === 'move' ? 'Moved' : 'Copied'} ${res.exported} file${res.exported === 1 ? '' : 's'} to destination`
      );
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleRename = async (filePath: string, newName: string) => {
    try {
      const snap = await window.sift.renameFile(filePath, newName);
      setSnapshot(snap);
      showToast(`Renamed to ${newName}`);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleUpdateConfig = async (partial: Partial<WorkspaceConfig>) => {
    try {
      const snap = await window.sift.updateConfig(partial);
      setSnapshot(snap);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const handleRenameSession = async (rootPath: string, newName: string) => {
    try {
      const res = await window.sift.renameSession(rootPath, newName);
      if (res.snapshot) setSnapshot(res.snapshot);
      setSessions(res.sessions);
      showToast(`Renamed session to "${newName.trim()}"`);
    } catch (err) {
      showToast(formatError(err), 'warn');
    }
  };

  const toastNode = toast && (
    <div
      style={{
        position: 'fixed',
        bottom: 20,
        right: 22,
        zIndex: 110,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 15px',
        borderRadius: 12,
        background: 'var(--bg-surface-elevated)',
        border: '1px solid var(--border-strong)',
        boxShadow: 'var(--shadow-popover)',
        fontSize: 12.5,
        fontWeight: 500,
      }}
    >
      {toast.kind === 'warn' ? (
        <AlertCircle size={15} color="var(--accent-think)" />
      ) : (
        <CheckCircle2 size={15} color="var(--accent-save)" />
      )}
      {toast.msg}
    </div>
  );

  const updateBanner = updateInfo && (
    <div
      style={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        zIndex: 90,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 12px',
        borderRadius: 10,
        background: 'var(--bg-elevated, #1e1e22)',
        border: '1px solid var(--border-subtle, rgba(255,255,255,0.12))',
        boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
        fontSize: 13,
      }}
    >
      <span>Sift v{updateInfo.latestVersion} is available</span>
      <button
        type="button"
        className="btn-primary"
        style={{ padding: '4px 10px', fontSize: 12 }}
        onClick={() => window.sift.openExternalUrl(updateInfo.releaseUrl)}
      >
        Download
      </button>
      <button
        type="button"
        aria-label="Dismiss update"
        style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.7, fontSize: 15 }}
        onClick={() => setUpdateInfo(null)}
      >
        ×
      </button>
    </div>
  );

  if (booting) {
    return <div className="app-shell" />;
  }

  if (!snapshot) {
    return (
      <>
        <WelcomeStaging
          sessions={sessions}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onOpenExisting={handleOpenExisting}
          onOpenSession={handleOpenSession}
          onRenameSession={handleRenameSession}
          onDropFiles={handleWelcomeDrop}
        />
        {toastNode}
        {updateBanner}
      </>
    );
  }

  const rawFiles = snapshot.files.filter((f) => f.zone === 'raw');
  const thinkFiles = snapshot.files.filter((f) => f.zone === 'think');
  const canUndo = snapshot.undoStack.some((u) => u.undoable);
  const modalOpen =
    settingsOpen ||
    exportState.open ||
    restoreConfirmOpen ||
    newSessionOpen ||
    resetSessionOpen ||
    bucketGraphOpen;

  const viewTitle =
    activeView === 'swipe'
      ? 'Swipe'
      : activeView === 'think'
        ? 'Think Queue'
        : activeView === 'table'
          ? selectedTableBucket
            ? selectedTableBucket.replace(/\//g, ' › ')
            : 'Library'
          : 'Analytics';

  const isFileDrag = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  return (
    <div
      className="app-shell"
      onDragEnter={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragCounter.current++;
        setDropOverlay(true);
      }}
      onDragOver={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragCounter.current--;
        if (dragCounter.current <= 0) {
          dragCounter.current = 0;
          setDropOverlay(false);
        }
      }}
      onDrop={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dragCounter.current = 0;
        setDropOverlay(false);
        const dropped = Array.from(e.dataTransfer.files || []);
        const paths = dropped.map((f) => window.sift.getPathForFile(f)).filter(Boolean);
        if (paths.length > 0) handleWorkspaceDrop(paths);
      }}
    >
      <Sidebar
        snapshot={snapshot}
        sessions={sessions}
        activeView={activeView}
        activeBucket={activeBucket}
        selectedTableBucket={selectedTableBucket}
        onChangeView={setActiveView}
        onSelectBucketForTable={setSelectedTableBucket}
        onSetActiveBucket={setActiveBucket}
        onCreateBucket={(rel) => handleCreateBucket(rel, null)}
        onMoveBucket={handleMoveBucket}
        onOpenBucketGraph={() => setBucketGraphOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenExport={() => setExportState({ open: true, bucket: null })}
        onOpenSessionsHub={handleOpenSessionsHub}
        onOpenNewSession={() => setNewSessionOpen(true)}
        onOpenResetSession={() => setResetSessionOpen(true)}
        onRenameSession={handleRenameSession}
        onSwitchSession={handleOpenSession}
        onRevealWorkspace={() => window.sift.revealInFinder(snapshot.config.rootPath)}
        onRevealDeleted={() => window.sift.revealInFinder(snapshot.config.deletedDir)}
      />

      <main className="main-area">
        <header className="topbar titlebar-drag">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 style={{ fontSize: 14, fontWeight: 600, letterSpacing: '-0.015em' }}>{viewTitle}</h1>
          </div>

          <div className="titlebar-no-drag" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {snapshot.stats.deletedBytes > 0 && (
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--text-tertiary)',
                  fontVariantNumeric: 'tabular-nums',
                  marginRight: 6,
                }}
              >
                {formatBytes(snapshot.stats.deletedBytes)} in _Deleted
              </span>
            )}
            <button
              className="btn btn-icon btn-ghost"
              onClick={handleOpenSessionsHub}
              title="Home / All Sessions (⇧⌘H)"
            >
              <Home size={14} />
            </button>
            <button
              className="btn btn-icon btn-ghost"
              onClick={handleRefresh}
              title="Rescan session folder"
            >
              <RefreshCw size={14} />
            </button>
            <button
              className="btn btn-icon btn-ghost"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title="Switch Light / Dark theme"
            >
              {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            </button>
          </div>
        </header>

        {activeView === 'swipe' && (
          <SwipeDeck
            mode="raw"
            files={rawFiles}
            buckets={snapshot.buckets}
            activeBucket={activeBucket}
            canUndo={canUndo}
            disabled={modalOpen}
            savedCount={snapshot.stats.savedCount}
            triagedCount={
              snapshot.stats.savedCount +
              snapshot.stats.thinkCount +
              snapshot.stats.deletedCount
            }
            onSetActiveBucket={setActiveBucket}
            onTriage={handleTriage}
            onUndo={handleUndo}
            onCreateBucket={(rel, file) => handleCreateBucket(rel, file)}
            onMoveBucket={handleMoveBucket}
            onOpenBucketGraph={() => setBucketGraphOpen(true)}
            onOpenExport={() => setExportState({ open: true, bucket: null })}
            onOpenNewSession={() => setNewSessionOpen(true)}
            onOpenResetSession={() => setResetSessionOpen(true)}
            onGoHome={handleOpenSessionsHub}
          />
        )}

        {activeView === 'think' && (
          <SwipeDeck
            mode="think"
            files={thinkFiles}
            buckets={snapshot.buckets}
            activeBucket={activeBucket}
            canUndo={canUndo}
            disabled={modalOpen}
            onSetActiveBucket={setActiveBucket}
            onTriage={handleTriage}
            onUndo={handleUndo}
            onCreateBucket={(rel, file) => handleCreateBucket(rel, file)}
            onMoveBucket={handleMoveBucket}
            onOpenBucketGraph={() => setBucketGraphOpen(true)}
          />
        )}

        {activeView === 'table' && (
          <LibraryTable
            files={snapshot.files}
            buckets={snapshot.buckets}
            selectedBucket={selectedTableBucket}
            onSelectBucket={setSelectedTableBucket}
            onBulkMove={handleBulkMove}
            onRestoreToOrigin={handleRestoreToOrigin}
            onRename={handleRename}
            onCreateBucket={(rel) => handleCreateBucket(rel, null)}
            onRevealDeleted={() => window.sift.revealInFinder(snapshot.config.deletedDir)}
            onOpenExport={(bucket) => setExportState({ open: true, bucket })}
          />
        )}

        {activeView === 'analytics' && (
          <AnalyticsDashboard
            snapshot={snapshot}
            onQuickDelete={(file) => handleTriage(file, 'delete')}
          />
        )}
      </main>

      {dropOverlay && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">
            <UploadCloud size={34} color="var(--accent-blue)" style={{ marginBottom: 10 }} />
            <h2 style={{ fontSize: 17, fontWeight: 600, marginBottom: 4 }}>
              Drop files to add to _Raw
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Files will be{' '}
              <strong>{snapshot.config.ingestMode === 'move' ? 'moved' : 'copied'}</strong> into{' '}
              <code>{snapshot.config.sessionName}/_Raw</code>
            </p>
          </div>
        </div>
      )}

      {toastNode}

      <SettingsModal
        open={settingsOpen}
        config={snapshot.config}
        restorableCount={snapshot.stats.restorableCount}
        onUpdateConfig={handleUpdateConfig}
        onRenameSession={handleRenameSession}
        onRestoreSession={() => setRestoreConfirmOpen(true)}
        onClose={() => setSettingsOpen(false)}
      />

      <ExportModal
        open={exportState.open}
        buckets={snapshot.buckets}
        initialBucket={exportState.bucket}
        onExport={handleExportBuckets}
        onClose={() => setExportState({ open: false, bucket: null })}
      />

      <ConfirmModal
        open={restoreConfirmOpen}
        title={`Move back ${snapshot.stats.restorableCount} files to original folders?`}
        description="Every tracked file in this session will be moved back to its pre-drag location on disk. No files will be deleted."
        confirmLabel="Restore All"
        onConfirm={handleRestoreEntireSession}
        onCancel={() => setRestoreConfirmOpen(false)}
      />

      <NewSessionModal
        open={newSessionOpen}
        onCreate={handleCreateNewSession}
        onClose={() => setNewSessionOpen(false)}
      />

      <ResetSessionModal
        open={resetSessionOpen}
        stats={snapshot.stats}
        onReset={handleResetSession}
        onClose={() => setResetSessionOpen(false)}
      />

      <BucketGraphModal
        open={bucketGraphOpen}
        buckets={snapshot.buckets}
        activeBucket={activeBucket}
        onSetActiveBucket={setActiveBucket}
        onMoveBucket={handleMoveBucket}
        onCreateBucket={(rel) => handleCreateBucket(rel, null)}
        onClose={() => setBucketGraphOpen(false)}
      />

      {updateBanner}
    </div>
  );
};
