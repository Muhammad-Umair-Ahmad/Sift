import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Plus,
  Sun,
  Moon,
  ArrowRight,
  AlertCircle,
  Image as ImageIcon,
  Film,
  Music,
  FileText,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { IngestMode, SessionSummary } from '../types';
import { formatBytes, formatDateTime } from '../utils/format';

interface WelcomeStagingProps {
  sessions: SessionSummary[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenExisting: () => void;
  onOpenSession: (rootPath: string) => void;
  onRenameSession: (rootPath: string, newName: string) => void;
  onDropFiles: (paths: string[], mode: IngestMode) => void;
}

export const WelcomeStaging: React.FC<WelcomeStagingProps> = ({
  sessions,
  theme,
  onToggleTheme,
  onOpenExisting,
  onOpenSession,
  onRenameSession,
  onDropFiles,
}) => {
  const [ingestMode, setIngestMode] = useState<IngestMode>('move');
  const [dragging, setDragging] = useState(false);
  const [renamingRoot, setRenamingRoot] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        onOpenExisting();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpenExisting]);

  const isFileDrag = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleDrop = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    const paths = files.map((f) => window.sift.getPathForFile(f)).filter(Boolean);
    if (paths.length > 0) {
      onDropFiles(paths, ingestMode);
    }
  };

  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={handleDrop}
      style={{
        display: 'grid',
        gridTemplateColumns: '340px 1fr',
        height: '100vh',
        width: '100vw',
        overflow: 'hidden',
      }}
    >
      {/* Draggable macOS Titlebar */}
      <div
        className="titlebar-drag"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: 50,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: '0 18px',
          zIndex: 20,
          pointerEvents: 'none',
        }}
      >
        <button
          className="btn btn-icon btn-ghost titlebar-no-drag"
          style={{ pointerEvents: 'auto' }}
          onClick={onToggleTheme}
          title="Switch Light / Dark theme"
        >
          {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
        </button>
      </div>

      {/* Left Studio Rail: Brand + Actions */}
      <aside
        style={{
          background: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border-hairline)',
          padding: '74px 28px 26px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          height: '100%',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          {/* Brand Wordmark */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 10 }}>
              <img
                src="./app-icon.png"
                alt="Sift"
                draggable={false}
                style={{ width: 36, height: 36, borderRadius: 9, flexShrink: 0 }}
              />
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 22,
                  fontWeight: 600,
                  letterSpacing: '-0.03em',
                }}
              >
                Sift
              </span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Triage photos, videos, audio, and documents into clean buckets. Every move stays on
              your Mac.
            </p>
          </div>

          {/* Primary Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              className="btn btn-primary"
              style={{
                width: '100%',
                height: 40,
                justifyContent: 'space-between',
                padding: '0 14px',
                borderRadius: 10,
                fontSize: 13,
              }}
              onClick={onOpenExisting}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <FolderOpen size={15} />
                Open Folder…
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, opacity: 0.72 }}>
                ⌘O
              </span>
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 500 }}>On File Drop</div>
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                  How new sessions stage files
                </div>
              </div>
              <div className="segmented">
                <button
                  className={ingestMode === 'move' ? 'active' : ''}
                  onClick={() => setIngestMode('move')}
                >
                  Move
                </button>
                <button
                  className={ingestMode === 'copy' ? 'active' : ''}
                  onClick={() => setIngestMode('copy')}
                >
                  Copy
                </button>
              </div>
            </div>
          </div>

          {/* Minimal Gesture Legend */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="micro-label">Controls</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span className="transport-dot" style={{ background: 'var(--accent-save)' }} />
                  Save to Bucket
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-tertiary)' }}>
                  → / 1–9
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span className="transport-dot" style={{ background: 'var(--accent-think)' }} />
                  Think About It
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-tertiary)' }}>
                  ↑
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span className="transport-dot" style={{ background: 'var(--accent-delete)' }} />
                  Stage in Deleted
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-tertiary)' }}>
                  ←
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Studio Canvas: Interactive Drop Field + Sessions */}
      <main
        style={{
          position: 'relative',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          padding: '64px 36px 32px',
          overflowY: 'auto',
          background:
            theme === 'dark'
              ? 'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.03) 0%, transparent 62%)'
              : 'radial-gradient(circle at 50% 42%, rgba(0,0,0,0.025) 0%, transparent 62%)',
        }}
      >
        {/* Subtle XO-inspired dot grid background */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              theme === 'dark'
                ? 'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)'
                : 'radial-gradient(rgba(0,0,0,0.075) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            pointerEvents: 'none',
            opacity: dragging ? 0.9 : 0.55,
            transition: 'opacity 0.2s ease',
          }}
        />

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
            maxWidth: 760,
            width: '100%',
            margin: '0 auto',
            justifyContent: sessions.length === 0 ? 'center' : 'flex-start',
          }}
        >
          {/* Sleek Matte Drop Pad (no dashed web border!) */}
          <div
            style={{
              background: dragging ? 'var(--bg-active)' : 'var(--bg-surface)',
              border: `1px solid ${dragging ? 'var(--accent-blue)' : 'var(--border-hairline)'}`,
              borderRadius: 18,
              padding: sessions.length === 0 ? '56px 36px' : '28px 28px',
              boxShadow: dragging
                ? '0 0 0 4px rgba(0, 122, 255, 0.14), var(--shadow-card)'
                : 'var(--shadow-sm)',
              transition: 'all 0.18s ease',
              display: 'flex',
              flexDirection: sessions.length === 0 ? 'column' : 'row',
              alignItems: 'center',
              justifyContent: sessions.length === 0 ? 'center' : 'space-between',
              textAlign: sessions.length === 0 ? 'center' : 'left',
              gap: 18,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: sessions.length === 0 ? 'column' : 'row',
                alignItems: 'center',
                gap: 16,
              }}
            >
              <div
                style={{
                  width: sessions.length === 0 ? 52 : 42,
                  height: sessions.length === 0 ? 52 : 42,
                  borderRadius: 14,
                  background: dragging ? 'var(--accent-blue)' : 'var(--bg-recessed)',
                  color: dragging ? '#fff' : 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all 0.18s ease',
                }}
              >
                <Plus size={sessions.length === 0 ? 22 : 18} strokeWidth={1.8} />
              </div>

              <div>
                <div
                  style={{
                    fontSize: sessions.length === 0 ? 16.5 : 14.5,
                    fontWeight: 600,
                    letterSpacing: '-0.015em',
                    marginBottom: 4,
                  }}
                >
                  {dragging ? 'Release to start session' : 'Drop files or folders anywhere'}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Starts an isolated session in Documents so your files stay organized &amp;
                  reversible.
                </div>
              </div>
            </div>

            {sessions.length === 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  marginTop: 10,
                  color: 'var(--text-tertiary)',
                  fontSize: 11.5,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <ImageIcon size={13} /> Photos
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Film size={13} /> Videos
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Music size={13} /> Audio
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <FileText size={13} /> Docs &amp; Any File
                </span>
              </div>
            )}
          </div>

          {/* Sessions List */}
          {sessions.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0 2px',
                }}
              >
                <span className="micro-label">Sessions ({sessions.length})</span>
                <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                  Resume swiping or review deleted files
                </span>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 14,
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-xs)',
                }}
              >
                {sessions.map((s, idx) => {
                  const total = s.rawCount + s.savedCount + s.thinkCount + s.deletedCount;
                  const savedPct = total > 0 ? (s.savedCount / total) * 100 : 0;
                  const thinkPct = total > 0 ? (s.thinkCount / total) * 100 : 0;
                  const delPct = total > 0 ? (s.deletedCount / total) * 100 : 0;

                  const isRenaming = renamingRoot === s.rootPath;

                  return (
                    <div
                      key={s.rootPath}
                      onClick={() => {
                        if (!isRenaming) onOpenSession(s.rootPath);
                      }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '13px 16px',
                        background: 'transparent',
                        borderTop: idx > 0 ? '1px solid var(--border-subtle)' : 'none',
                        color: 'var(--text-primary)',
                        cursor: isRenaming ? 'default' : 'pointer',
                        textAlign: 'left',
                        fontFamily: 'var(--font-sans)',
                        gap: 16,
                        transition: 'background 0.12s ease',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {isRenaming ? (
                            <div
                              style={{ display: 'flex', alignItems: 'center', gap: 5, flex: 1, maxWidth: 320 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                className="input"
                                autoFocus
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    const trimmed = renameDraft.trim();
                                    if (trimmed && trimmed !== s.name) {
                                      onRenameSession(s.rootPath, trimmed);
                                    }
                                    setRenamingRoot(null);
                                  }
                                  if (e.key === 'Escape') setRenamingRoot(null);
                                }}
                                style={{ flex: 1, padding: '4px 8px', fontSize: 12.5 }}
                              />
                              <button
                                className="btn btn-icon"
                                style={{ width: 25, height: 25 }}
                                title="Save"
                                onClick={() => {
                                  const trimmed = renameDraft.trim();
                                  if (trimmed && trimmed !== s.name) {
                                    onRenameSession(s.rootPath, trimmed);
                                  }
                                  setRenamingRoot(null);
                                }}
                              >
                                <Check size={12} />
                              </button>
                              <button
                                className="btn btn-icon btn-ghost"
                                style={{ width: 25, height: 25 }}
                                title="Cancel"
                                onClick={() => setRenamingRoot(null)}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ) : (
                            <span
                              style={{
                                fontSize: 13.5,
                                fontWeight: 500,
                                letterSpacing: '-0.01em',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {s.name}
                            </span>
                          )}
                          {s.wasInterrupted && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 10.5,
                                fontWeight: 600,
                                color: 'var(--accent-think)',
                              }}
                            >
                              <AlertCircle size={11} />
                              Interrupted
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--text-tertiary)',
                            marginTop: 3,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatDateTime(s.lastOpened)} · {s.rawCount} left · {s.savedCount} saved ·{' '}
                          {s.deletedCount} deleted · {formatBytes(s.totalBytes)}
                        </div>
                      </div>

                      {/* Mini visual progress bar + rename */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                        {!isRenaming && (
                          <button
                            className="btn btn-icon btn-ghost"
                            style={{ width: 26, height: 26 }}
                            title="Rename session"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingRoot(s.rootPath);
                              setRenameDraft(s.name);
                            }}
                          >
                            <Pencil size={12.5} />
                          </button>
                        )}
                        <div
                          style={{
                            width: 72,
                            height: 4,
                            borderRadius: 99,
                            background: 'var(--bg-recessed)',
                            overflow: 'hidden',
                            display: 'flex',
                          }}
                        >
                          <div style={{ width: `${savedPct}%`, background: 'var(--accent-save)' }} />
                          <div style={{ width: `${thinkPct}%`, background: 'var(--accent-think)' }} />
                          <div style={{ width: `${delPct}%`, background: 'var(--accent-delete)' }} />
                        </div>
                        <ArrowRight size={14} color="var(--text-tertiary)" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
