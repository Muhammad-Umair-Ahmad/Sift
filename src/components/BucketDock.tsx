import React, { useMemo, useState } from 'react';
import { Plus, Check, X } from 'lucide-react';
import { BucketNode } from '../types';
import { flattenBuckets } from '../utils/format';

interface BucketDockProps {
  buckets: BucketNode[];
  activeBucket: string | null;
  hasCurrentFile: boolean;
  onSetActiveBucket: (bucketPath: string | null) => void;
  onQuickSaveToBucket: (bucketPath: string | null) => void;
  onCreateBucket: (relativePath: string, saveImmediately: boolean) => void;
}

export const BucketDock: React.FC<BucketDockProps> = ({
  buckets,
  activeBucket,
  hasCurrentFile,
  onSetActiveBucket,
  onQuickSaveToBucket,
  onCreateBucket,
}) => {
  const [creating, setCreating] = useState(false);
  const [parentPrefix, setParentPrefix] = useState<string>('');
  const [draftName, setDraftName] = useState('');

  const flatBuckets = useMemo(() => flattenBuckets(buckets), [buckets]);

  const handleCreate = (saveNow: boolean) => {
    const clean = draftName.trim();
    if (!clean) {
      setCreating(false);
      return;
    }
    const target = parentPrefix ? `${parentPrefix}/${clean}` : clean;
    onCreateBucket(target, saveNow && hasCurrentFile);
    setDraftName('');
    setParentPrefix('');
    setCreating(false);
  };

  if (creating) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          width: '100%',
          maxWidth: 520,
        }}
      >
        {parentPrefix && (
          <span
            style={{
              fontSize: 12,
              color: 'var(--text-secondary)',
              padding: '4px 8px',
              borderRadius: 6,
              background: 'var(--bg-recessed)',
              whiteSpace: 'nowrap',
            }}
          >
            {parentPrefix} /
          </span>
        )}
        <input
          className="input"
          autoFocus
          placeholder={
            parentPrefix ? 'Sub-bucket name…' : 'Bucket or path (e.g. Trips/Skardu)…'
          }
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleCreate(true);
            if (e.key === 'Escape') {
              setCreating(false);
              setParentPrefix('');
            }
          }}
          style={{ flex: 1, padding: '5px 10px', fontSize: 12 }}
        />
        {hasCurrentFile && (
          <button
            className="btn btn-primary"
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => handleCreate(true)}
          >
            Create &amp; Save
          </button>
        )}
        <button
          className="btn btn-icon"
          style={{ width: 28, height: 28 }}
          title="Create only"
          onClick={() => handleCreate(false)}
        >
          <Check size={13} />
        </button>
        <button
          className="btn btn-icon btn-ghost"
          style={{ width: 28, height: 28 }}
          onClick={() => {
            setCreating(false);
            setParentPrefix('');
          }}
        >
          <X size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="bucket-strip">
      <button
        className={`bucket-chip ${activeBucket === null ? 'active' : ''}`}
        onClick={(e) => {
          onSetActiveBucket(null);
          if (!e.altKey && hasCurrentFile) onQuickSaveToBucket(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onSetActiveBucket(null);
        }}
        title="Click (or 0) to save to _Saved · Right-click or Option-click to set default target"
      >
        <span>_Saved</span>
        <span className="kbd">0</span>
      </button>

      {flatBuckets.map((b, idx) => {
        const isActive = activeBucket === b.path;
        const hotkey = idx < 9 ? idx + 1 : null;
        return (
          <button
            key={b.path}
            className={`bucket-chip ${isActive ? 'active' : ''}`}
            onClick={(e) => {
              onSetActiveBucket(b.path);
              if (!e.altKey && hasCurrentFile) onQuickSaveToBucket(b.path);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              onSetActiveBucket(b.path);
            }}
            title={`Click${hotkey ? ` (or ${hotkey})` : ''} to save to _Saved/${b.path} · Right-click or Option-click to set default target`}
          >
            <span>{b.path.replace(/\//g, ' › ')}</span>
            {hotkey && <span className="kbd">{hotkey}</span>}
          </button>
        );
      })}

      {activeBucket && (
        <button
          className="bucket-chip"
          style={{ borderStyle: 'dashed' }}
          onClick={() => {
            setParentPrefix(activeBucket);
            setCreating(true);
          }}
          title={`Create sub-bucket inside ${activeBucket}`}
        >
          <Plus size={11} />
          <span>Sub-bucket</span>
        </button>
      )}

      <button
        className="bucket-chip"
        style={{ borderStyle: 'dashed' }}
        onClick={() => {
          setParentPrefix('');
          setCreating(true);
        }}
        title="Create a new bucket"
      >
        <Plus size={11} />
        <span>Bucket</span>
      </button>
    </div>
  );
};
