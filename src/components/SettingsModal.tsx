import React, { useEffect, useState } from 'react';
import { FolderOpen, Undo2, X, Check } from 'lucide-react';
import { IngestMode, WorkspaceConfig } from '../types';

interface SettingsModalProps {
  open: boolean;
  config: WorkspaceConfig;
  restorableCount: number;
  onUpdateConfig: (partial: Partial<WorkspaceConfig>) => void;
  onRenameSession: (rootPath: string, newName: string) => void;
  onRestoreSession: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  config,
  restorableCount,
  onUpdateConfig,
  onRenameSession,
  onRestoreSession,
  onClose,
}) => {
  const [nameDraft, setNameDraft] = useState(config.sessionName);

  useEffect(() => {
    if (open) setNameDraft(config.sessionName);
  }, [open, config.sessionName]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pickOverride = async (
    key: 'rawDir' | 'savedDir' | 'thinkDir' | 'deletedDir',
    label: string
  ) => {
    const picked = await window.sift.pickDirectory(`Select ${label} Folder`);
    if (picked) {
      onUpdateConfig({ [key]: picked });
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18,
          }}
        >
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>
              Session Preferences
            </h3>
            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>
              Session ID: <code>{config.sessionId}</code> · Strictly non-destructive
            </div>
          </div>
          <button className="btn btn-icon btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div>
            <div className="micro-label" style={{ marginBottom: 5 }}>
              Session Name
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const trimmed = nameDraft.trim();
                    if (trimmed && trimmed !== config.sessionName) {
                      onRenameSession(config.rootPath, trimmed);
                    }
                  }
                }}
                placeholder="Session name…"
                style={{ flex: 1, fontSize: 12.5 }}
              />
              <button
                className="btn"
                disabled={!nameDraft.trim() || nameDraft.trim() === config.sessionName}
                onClick={() => {
                  const trimmed = nameDraft.trim();
                  if (trimmed && trimmed !== config.sessionName) {
                    onRenameSession(config.rootPath, trimmed);
                  }
                }}
              >
                <Check size={13} />
                Save
              </button>
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>On File Drop</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                Move or copy dragged files into _Raw
              </div>
            </div>
            <div className="segmented">
              {(
                [
                  ['move', 'Move'],
                  ['copy', 'Copy'],
                ] as Array<[IngestMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  className={config.ingestMode === m ? 'active' : ''}
                  onClick={() => onUpdateConfig({ ingestMode: m })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              padding: '2px 0',
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Scan Subfolders</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                Include nested files when opening an existing folder
              </div>
            </div>
            <input
              type="checkbox"
              checked={config.recursive}
              onChange={() => onUpdateConfig({ recursive: !config.recursive })}
              style={{ accentColor: 'var(--accent-blue)', width: 16, height: 16 }}
            />
          </label>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {(
            [
              ['rawDir', 'Raw Queue (_Raw)', config.rawDir],
              ['savedDir', 'Saved & Buckets (_Saved)', config.savedDir],
              ['thinkDir', 'Think Queue (_Think)', config.thinkDir],
              ['deletedDir', 'Staged Deleted (_Deleted)', config.deletedDir],
            ] as const
          ).map(([key, label, value]) => (
            <div key={key}>
              <div className="micro-label" style={{ marginBottom: 5 }}>
                {label}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  readOnly
                  value={value}
                  style={{ flex: 1, fontSize: 12, color: 'var(--text-secondary)' }}
                />
                <button className="btn" onClick={() => pickOverride(key, label)}>
                  <FolderOpen size={13} />
                  Change
                </button>
              </div>
            </div>
          ))}

          {restorableCount > 0 && (
            <>
              <div style={{ height: 1, background: 'var(--border-subtle)' }} />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>Move Back Entire Session</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                    Restore all {restorableCount} tracked files to their original folders
                  </div>
                </div>
                <button
                  className="btn"
                  onClick={() => {
                    onRestoreSession();
                    onClose();
                  }}
                >
                  <Undo2 size={13} />
                  Restore All
                </button>
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 22 }}>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
