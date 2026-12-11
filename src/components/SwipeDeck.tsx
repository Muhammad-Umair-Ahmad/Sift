import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, FolderOpen, Eye, Check, FolderOutput, FolderPlus, Home } from 'lucide-react';
import { BucketNode, FileItem, FileKind } from '../types';
import { flattenBuckets, formatBytes, formatDate, KIND_META } from '../utils/format';
import { FilePreview } from './FilePreview';
import { BucketDock } from './BucketDock';

type SortMode = 'newest' | 'oldest' | 'largest' | 'smallest' | 'name';

interface SwipeDeckProps {
  mode: 'raw' | 'think';
  files: FileItem[];
  buckets: BucketNode[];
  activeBucket: string | null;
  canUndo: boolean;
  disabled?: boolean;
  savedCount?: number;
  triagedCount?: number;
  onSetActiveBucket: (bucketPath: string | null) => void;
  onTriage: (
    file: FileItem,
    action: 'save' | 'think' | 'delete',
    bucket?: string | null
  ) => Promise<void> | void;
  onUndo: () => void;
  onCreateBucket: (relativePath: string, saveFile: FileItem | null) => void;
  onMoveBucket: (sourceBucketPath: string, targetParentPath: string | null) => void;
  onOpenBucketGraph: () => void;
  onOpenExport?: () => void;
  onOpenNewSession?: () => void;
  onOpenResetSession?: () => void;
  onGoHome?: () => void;
}

export const SwipeDeck: React.FC<SwipeDeckProps> = ({
  mode,
  files,
  buckets,
  activeBucket,
  canUndo,
  disabled = false,
  savedCount = 0,
  triagedCount = 0,
  onSetActiveBucket,
  onTriage,
  onUndo,
  onCreateBucket,
  onMoveBucket,
  onOpenBucketGraph,
  onOpenExport,
  onOpenNewSession,
  onOpenResetSession,
  onGoHome,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [flying, setFlying] = useState<'save' | 'delete' | 'think' | null>(null);
  const [mediaToggleSignal, setMediaToggleSignal] = useState(0);

  const startRef = useRef<{ x: number; y: number } | null>(null);
  const busyRef = useRef(false);
  const flyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  const deck = useMemo(() => {
    const filtered =
      kindFilter === 'all' ? files : files.filter((f) => f.kind === kindFilter);
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortMode === 'newest') return b.mtimeMs - a.mtimeMs;
      if (sortMode === 'oldest') return a.mtimeMs - b.mtimeMs;
      if (sortMode === 'largest') return b.size - a.size;
      if (sortMode === 'smallest') return a.size - b.size;
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [files, kindFilter, sortMode]);

  const currentFile = deck[0] || null;
  const nextFile = deck[1] || null;
  const flatBuckets = useMemo(() => flattenBuckets(buckets), [buckets]);

  const triggerAction = useCallback(
    (action: 'save' | 'think' | 'delete', bucketOverride?: string | null) => {
      if (!currentFile || busyRef.current) return;
      if (mode === 'think' && action === 'think') return;

      busyRef.current = true;
      setFlying(action);
      setDrag({ x: 0, y: 0, active: false });

      const targetBucket =
        action === 'save'
          ? bucketOverride !== undefined
            ? bucketOverride
            : activeBucket
          : null;

      flyTimerRef.current = window.setTimeout(async () => {
        try {
          await onTriage(currentFile, action, targetBucket);
        } finally {
          setFlying(null);
          busyRef.current = false;
        }
      }, 200);
    },
    [currentFile, mode, activeBucket, onTriage]
  );

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (!currentFile) return;

      const consume = () => {
        e.preventDefault();
        e.stopPropagation();
        const active = document.activeElement as HTMLElement | null;
        if (active && (active.tagName === 'VIDEO' || active.tagName === 'AUDIO')) {
          active.blur();
        }
      };

      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        consume();
        triggerAction('save');
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        consume();
        triggerAction('delete');
      } else if ((e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') && mode === 'raw') {
        consume();
        triggerAction('think');
      } else if (e.key === ' ') {
        consume();
        setMediaToggleSignal((n) => n + 1);
      } else if (e.key === '0') {
        consume();
        onSetActiveBucket(null);
        triggerAction('save', null);
      } else if (/^[1-9]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        if (flatBuckets[idx]) {
          consume();
          const bPath = flatBuckets[idx].path;
          onSetActiveBucket(bPath);
          triggerAction('save', bPath);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [disabled, currentFile, mode, canUndo, onUndo, triggerAction, flatBuckets, onSetActiveBucket]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (busyRef.current || e.button !== 0) return;
    startRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ x: 0, y: 0, active: true });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!startRef.current || !drag.active) return;
    setDrag({
      x: e.clientX - startRef.current.x,
      y: e.clientY - startRef.current.y,
      active: true,
    });
  };

  const handlePointerCancel = () => {
    startRef.current = null;
    setDrag({ x: 0, y: 0, active: false });
  };

  const handlePointerUp = () => {
    if (!startRef.current) return;
    const { x, y } = drag;
    startRef.current = null;

    if (x > 110) {
      triggerAction('save');
    } else if (x < -110) {
      triggerAction('delete');
    } else if (y < -100 && mode === 'raw') {
      triggerAction('think');
    } else {
      setDrag({ x: 0, y: 0, active: false });
    }
  };

  let cardTransform = `translate3d(${drag.x}px, ${drag.y}px, 0) rotate(${drag.x * 0.032}deg)`;
  let cardOpacity = 1;
  if (flying === 'save') {
    cardTransform = 'translate3d(640px, -30px, 0) rotate(18deg)';
    cardOpacity = 0;
  } else if (flying === 'delete') {
    cardTransform = 'translate3d(-640px, -30px, 0) rotate(-18deg)';
    cardOpacity = 0;
  } else if (flying === 'think') {
    cardTransform = 'translate3d(0px, -500px, 0) scale(0.94)';
    cardOpacity = 0;
  }

  const saveOpacity = flying === 'save' ? 1 : Math.min(1, Math.max(0, (drag.x - 30) / 85));
  const deleteOpacity = flying === 'delete' ? 1 : Math.min(1, Math.max(0, (-drag.x - 30) / 85));
  const thinkOpacity =
    mode === 'raw'
      ? flying === 'think'
        ? 1
        : Math.min(1, Math.max(0, (-drag.y - 35) / 80))
      : 0;

  return (
    <div className="swipe-stage">
      {/* Quiet Minimal Filter Row */}
      <div
        style={{
          width: '100%',
          maxWidth: 860,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            className="select-clean"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | FileKind)}
            style={{ padding: '4px 9px', fontSize: 12 }}
          >
            <option value="all">All Types ({files.length})</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="audio">Audio</option>
            <option value="pdf">PDFs</option>
            <option value="text">Text &amp; Code</option>
            <option value="document">Documents</option>
            <option value="archive">Archives</option>
            <option value="other">Other</option>
          </select>

          <select
            className="select-clean"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            style={{ padding: '4px 9px', fontSize: 12 }}
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="largest">Largest</option>
            <option value="smallest">Smallest</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>

        <span
          style={{
            fontSize: 12,
            color: 'var(--text-tertiary)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {deck.length} {deck.length === 1 ? 'item' : 'items'} left
        </span>
      </div>

      {/* Hero Card Stack */}
      <div className="card-stack-wrap">
        {!currentFile ? (
          <div
            className="studio-card"
            style={{
              textAlign: 'center',
              padding: '44px 36px',
              maxWidth: 420,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 99,
                background: 'var(--accent-save-bg)',
                color: 'var(--accent-save)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 4,
              }}
            >
              <Check size={20} strokeWidth={2.2} />
            </div>
            <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.015em' }}>
              {mode === 'think' ? 'Think Queue Clear' : 'All Caught Up'}
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {files.length === 0
                ? mode === 'think'
                  ? 'Swipe up on any file in the main deck to set it aside here.'
                  : 'Drop more files anywhere in the window to keep going, or open Library & Analytics.'
                : 'No files match this filter.'}
            </p>
            {kindFilter !== 'all' ? (
              <button
                className="btn"
                style={{ marginTop: 6 }}
                onClick={() => setKindFilter('all')}
              >
                Show All Types
              </button>
            ) : (
              mode === 'raw' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    marginTop: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  {savedCount > 0 && onOpenExport && (
                    <button className="btn btn-primary" onClick={onOpenExport}>
                      <FolderOutput size={13.5} />
                      Export Buckets
                    </button>
                  )}
                  {onOpenNewSession && (
                    <button className="btn" onClick={onOpenNewSession}>
                      <FolderPlus size={13.5} />
                      New Session
                    </button>
                  )}
                  {triagedCount > 0 && onOpenResetSession && (
                    <button className="btn" onClick={onOpenResetSession}>
                      <RotateCcw size={13.5} />
                      Renew Session
                    </button>
                  )}
                  {onGoHome && (
                    <button className="btn btn-ghost" onClick={onGoHome}>
                      <Home size={13.5} />
                      Home
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        ) : (
          <>
            {nextFile && (
              <div className="swipe-card swipe-card-behind">
                <div style={{ flex: 1, background: 'var(--bg-recessed)' }} />
              </div>
            )}

            <div
              key={currentFile.id}
              className="swipe-card"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              style={{
                transform: cardTransform,
                opacity: cardOpacity,
                cursor: drag.active ? 'grabbing' : 'grab',
                transition: drag.active
                  ? 'none'
                  : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease',
              }}
            >
              {saveOpacity > 0.05 && (
                <div className="swipe-stamp stamp-save" style={{ opacity: saveOpacity }}>
                  Save{activeBucket ? ` · ${activeBucket.split('/').pop()}` : ''}
                </div>
              )}
              {deleteOpacity > 0.05 && (
                <div className="swipe-stamp stamp-delete" style={{ opacity: deleteOpacity }}>
                  _Deleted
                </div>
              )}
              {thinkOpacity > 0.05 && (
                <div className="swipe-stamp stamp-think" style={{ opacity: thinkOpacity }}>
                  Think
                </div>
              )}

              <div style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
                <FilePreview file={currentFile} mediaToggleSignal={mediaToggleSignal} />
              </div>

              {/* Clean 1-line Studio Caption Bar */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  padding: '10px 16px',
                  borderTop: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                }}
              >
                <div
                  style={{
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 10,
                    flex: 1,
                  }}
                >
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: 500,
                      letterSpacing: '-0.01em',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={currentFile.name}
                  >
                    {currentFile.name}
                  </span>
                  <span
                    style={{
                      fontSize: 11.5,
                      color: 'var(--text-tertiary)',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {KIND_META[currentFile.kind].label} · {formatBytes(currentFile.size)} ·{' '}
                    {formatDate(currentFile.mtimeMs)}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <button
                    className="btn btn-icon btn-ghost"
                    style={{ width: 28, height: 28 }}
                    onClick={() => window.sift.quickLook(currentFile.path)}
                    title="Quick Look"
                  >
                    <Eye size={14} />
                  </button>
                  <button
                    className="btn btn-icon btn-ghost"
                    style={{ width: 28, height: 28 }}
                    onClick={() => window.sift.revealInFinder(currentFile.path)}
                    title="Reveal in Finder"
                  >
                    <FolderOpen size={14} />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Unified Studio Console: Transport + Single-Row Buckets */}
      <div className="studio-console">
        <div className="transport-bar">
          <button
            className="transport-icon-btn"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Cmd+Z)"
          >
            <RotateCcw size={15} />
          </button>

          <button
            className="transport-btn delete"
            disabled={!currentFile}
            onClick={() => triggerAction('delete')}
            title="Move to _Deleted (←)"
          >
            <span className="transport-dot" style={{ background: 'var(--accent-delete)' }} />
            Delete
            <span className="kbd-hint">←</span>
          </button>

          {mode === 'raw' && (
            <button
              className="transport-btn think"
              disabled={!currentFile}
              onClick={() => triggerAction('think')}
              title="Swipe Up or ↑"
            >
              <span className="transport-dot" style={{ background: 'var(--accent-think)' }} />
              Think
              <span className="kbd-hint">↑</span>
            </button>
          )}

          <button
            className="transport-btn save"
            disabled={!currentFile}
            onClick={() => triggerAction('save')}
            title="Swipe Right or →"
          >
            <span className="transport-dot" style={{ background: 'var(--accent-save)' }} />
            Save{activeBucket ? ` · ${activeBucket.split('/').pop()}` : ''}
            <span className="kbd-hint" style={{ opacity: 0.6 }}>
              →
            </span>
          </button>
        </div>

        <BucketDock
          buckets={buckets}
          activeBucket={activeBucket}
          hasCurrentFile={Boolean(currentFile)}
          onSetActiveBucket={onSetActiveBucket}
          onQuickSaveToBucket={(bucketPath) => triggerAction('save', bucketPath)}
          onCreateBucket={(relPath, saveNow) =>
            onCreateBucket(relPath, saveNow ? currentFile : null)
          }
          onMoveBucket={onMoveBucket}
          onOpenBucketGraph={onOpenBucketGraph}
        />
      </div>
    </div>
  );
};
