import React, { useEffect, useMemo, useState } from 'react';
import { FolderOutput, X, FolderOpen } from 'lucide-react';
import { BucketNode, IngestMode } from '../types';
import { flattenBuckets } from '../utils/format';

interface ExportModalProps {
  open: boolean;
  buckets: BucketNode[];
  initialBucket: string | null;
  onExport: (destinationDir: string, mode: IngestMode, bucketPath: string | null) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  buckets,
  initialBucket,
  onExport,
  onClose,
}) => {
  const [selectedBucket, setSelectedBucket] = useState<string>(initialBucket || '');
  const [mode, setMode] = useState<IngestMode>('copy');
  const [destDir, setDestDir] = useState<string>('');

  const flatBuckets = useMemo(() => flattenBuckets(buckets), [buckets]);

  useEffect(() => {
    if (open) {
      setSelectedBucket(initialBucket || '');
    }
  }, [open, initialBucket]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pickDest = async () => {
    const picked = await window.sift.pickDirectory('Select Destination Folder for Export');
    if (picked) setDestDir(picked);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderOutput size={16} color="var(--accent-blue)" />
            <h3 style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em' }}>
              Export Organized Buckets
            </h3>
          </div>
          <button className="btn btn-icon btn-ghost" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          <div>
            <div className="micro-label" style={{ marginBottom: 6 }}>
              What to Export
            </div>
            <select
              className="select-clean"
              style={{ width: '100%' }}
              value={selectedBucket}
              onChange={(e) => setSelectedBucket(e.target.value)}
            >
              <option value="">All Saved Files &amp; Buckets (_Saved)</option>
              {flatBuckets.map((b) => (
                <option key={b.path} value={b.path}>
                  _Saved / {b.path} ({b.totalCount} files)
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="micro-label" style={{ marginBottom: 6 }}>
              Transfer Mode
            </div>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                style={{ flex: 1 }}
                className={mode === 'copy' ? 'active' : ''}
                onClick={() => setMode('copy')}
              >
                Copy (keep in session)
              </button>
              <button
                style={{ flex: 1 }}
                className={mode === 'move' ? 'active' : ''}
                onClick={() => setMode('move')}
              >
                Move out of session
              </button>
            </div>
          </div>

          <div>
            <div className="micro-label" style={{ marginBottom: 6 }}>
              Destination Folder
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                readOnly
                placeholder="Choose destination (e.g. ~/Pictures or external drive)…"
                value={destDir}
                style={{ flex: 1, fontSize: 12 }}
              />
              <button className="btn" onClick={pickDest}>
                <FolderOpen size={13} />
                Browse
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 22 }}>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!destDir}
            onClick={() => {
              onExport(destDir, mode, selectedBucket || null);
              onClose();
            }}
          >
            {mode === 'move' ? 'Move Buckets' : 'Copy Buckets'}
          </button>
        </div>
      </div>
    </div>
  );
};
