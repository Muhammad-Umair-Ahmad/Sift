import React, { useEffect, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';

interface NewSessionModalProps {
  open: boolean;
  onCreate: (customName?: string) => void;
  onClose: () => void;
}

export const NewSessionModal: React.FC<NewSessionModalProps> = ({
  open,
  onCreate,
  onClose,
}) => {
  const [name, setName] = useState('');

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = () => {
    onCreate(name.trim() || undefined);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderPlus size={16} color="var(--accent-blue)" />
            <h3 style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>
              New Session
            </h3>
          </div>
          <button className="btn btn-icon btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.5 }}>
          Creates a fresh timestamped session folder in Documents. Drop files into the window once
          it opens.
        </p>

        <div className="micro-label" style={{ marginBottom: 6 }}>
          Session Name (Optional)
        </div>
        <input
          className="input"
          autoFocus
          placeholder="e.g. Dec Trip, Camera Roll, Work Cleanup…"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
          style={{ width: '100%' }}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit}>
            Create Session
          </button>
        </div>
      </div>
    </div>
  );
};
