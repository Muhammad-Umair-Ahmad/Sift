import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  Clock,
  Table2,
  BarChart3,
  Folder,
  ChevronRight,
  ChevronDown,
  FolderOpen,
  SlidersHorizontal,
  FolderOutput,
  Plus,
  Check,
  X,
  Home,
  FolderPlus,
  RotateCcw,
  ChevronsUpDown,
  GitBranch,
  Pencil,
} from 'lucide-react';
import { AppView, BucketNode, SessionSummary, WorkspaceSnapshot } from '../types';
import { formatBytes } from '../utils/format';

const BUCKET_DRAG_MIME = 'application/x-sift-bucket';

function getParentPath(bucketPath: string): string | null {
  const idx = bucketPath.lastIndexOf('/');
  return idx === -1 ? null : bucketPath.slice(0, idx);
}

function canDropBucket(sourcePath: string | null, targetParentPath: string | null): boolean {
  if (!sourcePath) return false;
  if (getParentPath(sourcePath) === targetParentPath) return false;
  if (targetParentPath === null) return true;
  if (targetParentPath === sourcePath) return false;
  if (targetParentPath.startsWith(`${sourcePath}/`)) return false;
  return true;
}

interface SidebarProps {
  snapshot: WorkspaceSnapshot;
  sessions: SessionSummary[];
  activeView: AppView;
  activeBucket: string | null;
  selectedTableBucket: string | null;
  onChangeView: (view: AppView) => void;
  onSelectBucketForTable: (bucketPath: string | null) => void;
  onSetActiveBucket: (bucketPath: string | null) => void;
  onCreateBucket: (relativePath: string) => void;
  onMoveBucket: (sourceBucketPath: string, targetParentPath: string | null) => void;
  onOpenBucketGraph: () => void;
  onOpenSettings: () => void;
  onOpenExport: () => void;
  onOpenSessionsHub: () => void;
  onOpenNewSession: () => void;
  onOpenResetSession: () => void;
  onRenameSession: (rootPath: string, newName: string) => void;
  onSwitchSession: (rootPath: string) => void;
  onRevealWorkspace: () => void;
  onRevealDeleted: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  snapshot,
  sessions,
  activeView,
  activeBucket,
  selectedTableBucket,
  onChangeView,
  onSelectBucketForTable,
  onSetActiveBucket,
  onCreateBucket,
  onMoveBucket,
  onOpenBucketGraph,
  onOpenSettings,
  onOpenExport,
  onOpenSessionsHub,
  onOpenNewSession,
  onOpenResetSession,
  onRenameSession,
  onSwitchSession,
  onRevealWorkspace,
  onRevealDeleted,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [creatingUnder, setCreatingUnder] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [renamingSession, setRenamingSession] = useState(false);
  const [sessionDraft, setSessionDraft] = useState('');
  const [draggingBucket, setDraggingBucket] = useState<string | null>(null);
  const [dropBucketTarget, setDropBucketTarget] = useState<string | '__root__' | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const { stats, config, buckets } = snapshot;

  const submitBucket = () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreatingUnder(null);
      return;
    }
    const targetPath = creatingUnder ? `${creatingUnder}/${trimmed}` : trimmed;
    onCreateBucket(targetPath);
    if (creatingUnder) {
      setExpanded((prev) => ({ ...prev, [creatingUnder]: true }));
    }
    setNewName('');
    setCreatingUnder(null);
  };

  const renderBucketTree = (nodes: BucketNode[], depth = 0) => {
    return nodes.map((node) => {
      const hasChildren = node.children.length > 0;
      const isExpanded = expanded[node.path] ?? true;
      const isSelected = activeView === 'table' && selectedTableBucket === node.path;
      const isSaveTarget = activeBucket === node.path;

      const isDropOver = dropBucketTarget === node.path;

      return (
        <div key={node.path}>
          <div
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData(BUCKET_DRAG_MIME, node.path);
              e.dataTransfer.setData('text/plain', node.path);
              setDraggingBucket(node.path);
            }}
            onDragEnd={() => {
              setDraggingBucket(null);
              setDropBucketTarget(null);
            }}
            onDragOver={(e) => {
              if (!canDropBucket(draggingBucket, node.path)) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = 'move';
              if (dropBucketTarget !== node.path) setDropBucketTarget(node.path);
            }}
            onDragLeave={() => {
              if (dropBucketTarget === node.path) setDropBucketTarget(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const src = draggingBucket || e.dataTransfer.getData(BUCKET_DRAG_MIME);
              setDraggingBucket(null);
              setDropBucketTarget(null);
              if (canDropBucket(src, node.path)) {
                onMoveBucket(src, node.path);
              }
            }}
            className={isDropOver ? 'sidebar-bucket-drop-over' : ''}
            style={{
              display: 'flex',
              alignItems: 'center',
              paddingLeft: depth * 12,
              gap: 2,
              opacity: draggingBucket === node.path ? 0.4 : 1,
            }}
          >
            <button
              className="btn-ghost"
              style={{
                width: 18,
                height: 24,
                border: 'none',
                borderRadius: 5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: hasChildren ? 'pointer' : 'default',
                opacity: hasChildren ? 0.6 : 0,
              }}
              onClick={() =>
                hasChildren && setExpanded((prev) => ({ ...prev, [node.path]: !isExpanded }))
              }
            >
              {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            </button>

            <button
              className={`nav-item ${isSelected ? 'active' : ''}`}
              style={{ padding: '5px 8px', flex: 1, minWidth: 0, fontSize: 12.5 }}
              onClick={() => {
                onSetActiveBucket(node.path);
                onSelectBucketForTable(node.path);
                onChangeView('table');
              }}
              title={`${node.path} · ${node.totalCount} files · ${formatBytes(node.totalBytes)}`}
            >
              <Folder
                size={13}
                strokeWidth={1.8}
                color={isSaveTarget ? 'var(--accent-save)' : 'var(--text-tertiary)'}
                style={{ flexShrink: 0 }}
              />
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {node.name}
              </span>
              <span className="nav-count">{node.totalCount}</span>
            </button>

            <button
              className="btn-ghost"
              style={{
                width: 20,
                height: 20,
                border: 'none',
                borderRadius: 5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                opacity: 0.65,
              }}
              title={`Add sub-bucket inside ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setCreatingUnder(node.path);
                setNewName('');
              }}
            >
              <Plus size={11} />
            </button>
          </div>

          {creatingUnder === node.path && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: `4px 4px 4px ${(depth + 1) * 12 + 20}px`,
              }}
            >
              <input
                className="input"
                autoFocus
                placeholder="Sub-bucket…"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitBucket();
                  if (e.key === 'Escape') setCreatingUnder(null);
                }}
                style={{ padding: '4px 7px', fontSize: 12, flex: 1, minWidth: 0 }}
              />
              <button className="btn btn-icon" style={{ width: 24, height: 24 }} onClick={submitBucket}>
                <Check size={11} />
              </button>
              <button
                className="btn btn-icon"
                style={{ width: 24, height: 24 }}
                onClick={() => setCreatingUnder(null)}
              >
                <X size={11} />
              </button>
            </div>
          )}

          {hasChildren && isExpanded && renderBucketTree(node.children, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside className="sidebar">
      {/* Session Switcher Header */}
      <div
        ref={menuRef}
        className="sidebar-section"
        style={{
          paddingBottom: 12,
          borderBottom: '1px solid var(--border-subtle)',
          position: 'relative',
        }}
      >
        {renamingSession ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              className="input"
              autoFocus
              value={sessionDraft}
              onChange={(e) => setSessionDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const trimmed = sessionDraft.trim();
                  if (trimmed && trimmed !== config.sessionName) {
                    onRenameSession(config.rootPath, trimmed);
                  }
                  setRenamingSession(false);
                }
                if (e.key === 'Escape') setRenamingSession(false);
              }}
              placeholder="Session name…"
              style={{ flex: 1, minWidth: 0, padding: '5px 8px', fontSize: 12 }}
            />
            <button
              className="btn btn-icon"
              style={{ width: 26, height: 26, flexShrink: 0 }}
              title="Save session name"
              onClick={() => {
                const trimmed = sessionDraft.trim();
                if (trimmed && trimmed !== config.sessionName) {
                  onRenameSession(config.rootPath, trimmed);
                }
                setRenamingSession(false);
              }}
            >
              <Check size={12} />
            </button>
            <button
              className="btn btn-icon btn-ghost"
              style={{ width: 26, height: 26, flexShrink: 0 }}
              title="Cancel"
              onClick={() => setRenamingSession(false)}
            >
              <X size={12} />
            </button>
          </div>
        ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 4,
          }}
        >
          <button
            onClick={() => setMenuOpen((o) => !o)}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              padding: '4px 6px',
              borderRadius: 8,
              border: 'none',
              background: menuOpen ? 'var(--bg-hover)' : 'transparent',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              textAlign: 'left',
              fontFamily: 'var(--font-sans)',
              transition: 'background 0.12s ease',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
            onMouseLeave={(e) => {
              if (!menuOpen) e.currentTarget.style.background = 'transparent';
            }}
            title="Switch session, create new, or go Home"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <img
                src="./logo.png"
                alt="Sift"
                draggable={false}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 7,
                  flexShrink: 0,
                  border: '1px solid var(--border-hairline)',
                  objectFit: 'cover',
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    letterSpacing: '-0.015em',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {config.sessionName}
                </div>
                <div
                  style={{
                    fontSize: 10.5,
                    color: 'var(--text-tertiary)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stats.totalFiles} items · {formatBytes(stats.totalBytes)}
                </div>
              </div>
            </div>
            <ChevronsUpDown size={13} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
          </button>

          <div style={{ display: 'flex', gap: 1, flexShrink: 0 }}>
            <button
              className="btn btn-icon btn-ghost"
              style={{ width: 26, height: 26 }}
              onClick={onRevealWorkspace}
              title="Reveal Session Folder in Finder"
            >
              <FolderOpen size={13.5} />
            </button>
            <button
              className="btn btn-icon btn-ghost"
              style={{ width: 26, height: 26 }}
              onClick={onOpenSettings}
              title="Session Preferences & Restore"
            >
              <SlidersHorizontal size={13.5} />
            </button>
          </div>
        </div>
        )}

        {/* Session Switcher Popover */}
        {menuOpen && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 4px)',
              left: 10,
              right: 10,
              zIndex: 60,
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-strong)',
              borderRadius: 12,
              boxShadow: 'var(--shadow-popover)',
              padding: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            <button
              className="nav-item"
              style={{ fontSize: 12.5, padding: '7px 9px' }}
              onClick={() => {
                setMenuOpen(false);
                onOpenSessionsHub();
              }}
            >
              <Home size={13.5} />
              Home / All Sessions
              <span className="nav-count" style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>
                ⇧⌘H
              </span>
            </button>
            <button
              className="nav-item"
              style={{ fontSize: 12.5, padding: '7px 9px' }}
              onClick={() => {
                setMenuOpen(false);
                onOpenNewSession();
              }}
            >
              <FolderPlus size={13.5} color="var(--accent-blue)" />
              New Session…
              <span className="nav-count" style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>
                ⌘N
              </span>
            </button>
            <button
              className="nav-item"
              style={{ fontSize: 12.5, padding: '7px 9px' }}
              onClick={() => {
                setMenuOpen(false);
                setSessionDraft(config.sessionName);
                setRenamingSession(true);
              }}
            >
              <Pencil size={13.5} />
              Rename Session…
            </button>
            <button
              className="nav-item"
              style={{ fontSize: 12.5, padding: '7px 9px' }}
              disabled={stats.savedCount + stats.thinkCount + stats.deletedCount === 0}
              onClick={() => {
                setMenuOpen(false);
                onOpenResetSession();
              }}
            >
              <RotateCcw size={13.5} />
              Renew / Re-triage…
            </button>

            {sessions.filter((s) => s.rootPath !== config.rootPath).length > 0 && (
              <>
                <div
                  style={{
                    height: 1,
                    background: 'var(--border-subtle)',
                    margin: '5px 4px',
                  }}
                />
                <div className="micro-label" style={{ padding: '3px 8px 4px' }}>
                  Recent Sessions
                </div>
                {sessions
                  .filter((s) => s.rootPath !== config.rootPath)
                  .slice(0, 5)
                  .map((s) => (
                    <button
                      key={s.rootPath}
                      className="nav-item"
                      style={{ fontSize: 12, padding: '6px 9px' }}
                      onClick={() => {
                        setMenuOpen(false);
                        onSwitchSession(s.rootPath);
                      }}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                        }}
                      >
                        {s.name}
                      </span>
                      <span className="nav-count">{s.rawCount} left</span>
                    </button>
                  ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* Views */}
      <div className="sidebar-section" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div className="sidebar-label">Views</div>
        <button
          className={`nav-item ${activeView === 'swipe' ? 'active' : ''}`}
          onClick={() => onChangeView('swipe')}
        >
          <Layers size={14} strokeWidth={1.8} />
          Swipe (_Raw)
          <span className="nav-count">{stats.rawCount}</span>
        </button>
        <button
          className={`nav-item ${activeView === 'think' ? 'active' : ''}`}
          onClick={() => onChangeView('think')}
        >
          <Clock size={14} strokeWidth={1.8} />
          Think
          <span className="nav-count">{stats.thinkCount}</span>
        </button>
        <button
          className={`nav-item ${activeView === 'table' && !selectedTableBucket ? 'active' : ''}`}
          onClick={() => {
            onSelectBucketForTable(null);
            onChangeView('table');
          }}
        >
          <Table2 size={14} strokeWidth={1.8} />
          Library
          <span className="nav-count">{stats.totalFiles}</span>
        </button>
        <button
          className={`nav-item ${activeView === 'analytics' ? 'active' : ''}`}
          onClick={() => onChangeView('analytics')}
        >
          <BarChart3 size={14} strokeWidth={1.8} />
          Analytics
        </button>
      </div>

      {/* Buckets */}
      <div
        className="sidebar-section"
        style={{ flex: 1, overflowY: 'auto', minHeight: 0, paddingTop: 6 }}
      >
        <div
          className={`sidebar-label ${dropBucketTarget === '__root__' ? 'sidebar-bucket-drop-over' : ''}`}
          onDragOver={(e) => {
            if (!canDropBucket(draggingBucket, null)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            if (dropBucketTarget !== '__root__') setDropBucketTarget('__root__');
          }}
          onDragLeave={() => {
            if (dropBucketTarget === '__root__') setDropBucketTarget(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const src = draggingBucket || e.dataTransfer.getData(BUCKET_DRAG_MIME);
            setDraggingBucket(null);
            setDropBucketTarget(null);
            if (canDropBucket(src, null)) {
              onMoveBucket(src, null);
            }
          }}
          title={draggingBucket ? 'Drop here to move bucket to root (_Saved)' : undefined}
        >
          <span>{dropBucketTarget === '__root__' ? 'Drop to Root' : 'Buckets'}</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
            {buckets.length > 0 && (
              <button
                className="btn-ghost"
                style={{
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 20,
                  height: 20,
                  borderRadius: 5,
                }}
                title="Open Bucket Map (drag & reorganize)"
                onClick={onOpenBucketGraph}
              >
                <GitBranch size={12} />
              </button>
            )}
            <button
              className="btn-ghost"
              style={{
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 20,
                height: 20,
                borderRadius: 5,
              }}
              title="New Bucket"
              onClick={() => {
                setCreatingUnder('');
                setNewName('');
              }}
            >
              <Plus size={13} />
            </button>
          </div>
        </div>

        {creatingUnder === '' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 4px 8px' }}>
            <input
              className="input"
              autoFocus
              placeholder="Trips or Trips/Beach"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitBucket();
                if (e.key === 'Escape') setCreatingUnder(null);
              }}
              style={{ padding: '4px 7px', fontSize: 12, flex: 1, minWidth: 0 }}
            />
            <button className="btn btn-icon" style={{ width: 24, height: 24 }} onClick={submitBucket}>
              <Check size={11} />
            </button>
            <button
              className="btn btn-icon"
              style={{ width: 24, height: 24 }}
              onClick={() => setCreatingUnder(null)}
            >
              <X size={11} />
            </button>
          </div>
        )}

        {buckets.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', padding: '6px 8px' }}>
            No buckets yet.
          </div>
        ) : (
          renderBucketTree(buckets)
        )}
      </div>

      {/* Quiet Non-Destructive Footer */}
      <div
        className="sidebar-section"
        style={{
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          paddingTop: 10,
          paddingBottom: 12,
        }}
      >
        {stats.savedCount > 0 && (
          <button
            className="btn"
            style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 10px' }}
            onClick={onOpenExport}
          >
            <FolderOutput size={13} color="var(--accent-blue)" />
            Export Buckets…
          </button>
        )}

        {stats.deletedCount > 0 && (
          <button
            className="btn btn-ghost"
            style={{
              width: '100%',
              justifyContent: 'space-between',
              fontSize: 12,
              padding: '5px 8px',
            }}
            onClick={onRevealDeleted}
            title="Open _Deleted folder in Finder to delete manually"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FolderOpen size={12.5} color="var(--accent-delete)" />
              Open _Deleted
            </span>
            <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums', color: 'var(--text-tertiary)' }}>
              {stats.deletedCount}
            </span>
          </button>
        )}

        <button
          className="btn btn-ghost"
          style={{ width: '100%', fontSize: 12, justifyContent: 'flex-start', padding: '5px 8px' }}
          onClick={onOpenSessionsHub}
        >
          <Home size={13} />
          Home / Sessions
        </button>
      </div>
    </aside>
  );
};
