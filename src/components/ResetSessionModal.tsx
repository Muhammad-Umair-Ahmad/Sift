import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { WorkspaceStats } from '../types';

interface ResetSessionModalProps {
  open: boolean;
  stats: WorkspaceStats;
  onReset: (zones: Array<'saved' | 'think' | 'deleted'>) => void;
  onClose: () => void;
}

export const ResetSessionModal: React.FC<ResetSessionModalProps> = ({
  open,
  stats,
  onReset,
  onClose,
}) => {
  const [includeSaved, setIncludeSaved] = useState(false);
  const [includeThink, setIncludeThink] = useState(true);
  const [includeDeleted, setIncludeDeleted] = useState(true);

  useEffect(() => {
    if (open) {
      setIncludeSaved(stats.thinkCount === 0 && stats.deletedCount === 0 && stats.savedCount > 0);
      setIncludeThink(stats.thinkCount > 0);
      setIncludeDeleted(stats.deletedCount > 0);
    }
  }, [open, stats.savedCount, stats.thinkCount, stats.deletedCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedZones: Array<'saved' | 'think' | 'deleted'> = [];
  if (includeSaved) selectedZones.push('saved');
  if (includeThink) selectedZones.push('think');
  if (includeDeleted) selectedZones.push('deleted');

  const totalToMove =
    (includeSaved ? stats.savedCount : 0) +
    (includeThink ? stats.thinkCount : 0) +
    (includeDeleted ? stats.deletedCount : 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <RotateCcw size={15} color="var(--accent-blue)" />
            <h3 style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>
              Renew / Re-triage Session
            </h3>
          </div>
          <button className="btn btn-icon btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
          Choose which folders to move back into the Swipe queue (<code>_Raw</code>). Nothing is
          deleted and original file locations remain tracked.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(
            [
              ['deleted', 'Staged _Deleted', stats.deletedCount, includeDeleted, setIncludeDeleted, 'var(--accent-delete)'],
              ['think', 'Think Queue (_Think)', stats.thinkCount, includeThink, setIncludeThink, 'var(--accent-think)'],
              ['saved', 'Saved & Buckets (_Saved)', stats.savedCount, includeSaved, setIncludeSaved, 'var(--accent-save)'],
            ] as const
          ).map(([key, label, count, checked, setter, dotColor]) => (
            <label
              key={key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                cursor: count > 0 ? 'pointer' : 'not-allowed',
                opacity: count > 0 ? 1 : 0.45,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  disabled={count === 0}
                  checked={checked && count > 0}
                  onChange={(e) => setter(e.target.checked)}
                  style={{ accentColor: 'var(--accent-blue)' }}
                />
                <span className="transport-dot" style={{ background: dotColor }} />
                <span>{label}</span>
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--text-tertiary)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {count} {count === 1 ? 'file' : 'files'}
              </span>
            </label>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={totalToMove === 0}
            onClick={() => {
              onReset(selectedZones);
              onClose();
            }}
          >
            Move {totalToMove} Back to Swipe
          </button>
        </div>
      </div>
    </div>
  );
};
