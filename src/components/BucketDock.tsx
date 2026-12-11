import React, { useMemo, useState } from 'react';
import { Plus, Check, X, GitBranch } from 'lucide-react';
import { BucketNode } from '../types';
import { flattenBuckets } from '../utils/format';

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

interface BucketDockProps {
  buckets: BucketNode[];
  activeBucket: string | null;
  hasCurrentFile: boolean;
  onSetActiveBucket: (bucketPath: string | null) => void;
  onQuickSaveToBucket: (bucketPath: string | null) => void;
  onCreateBucket: (relativePath: string, saveImmediately: boolean) => void;
  onMoveBucket: (sourceBucketPath: string, targetParentPath: string | null) => void;
  onOpenBucketGraph: () => void;
}

export const BucketDock: React.FC<BucketDockProps> = ({
  buckets,
  activeBucket,
  hasCurrentFile,
  onSetActiveBucket,
  onQuickSaveToBucket,
  onCreateBucket,
  onMoveBucket,
  onOpenBucketGraph,
}) => {
  const [creating, setCreating] = useState(false);
  const [parentPrefix, setParentPrefix] = useState<string>('');
  const [draftName, setDraftName] = useState('');
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | '__root__' | null>(null);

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

  const handleDragStart = (e: React.DragEvent, bucketPath: string) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(BUCKET_DRAG_MIME, bucketPath);
    e.dataTransfer.setData('text/plain', bucketPath);
    setDraggingPath(bucketPath);
  };

  const handleDragEnd = () => {
    setDraggingPath(null);
    setDropTarget(null);
  };

  const handleDragOver = (e: React.DragEvent, targetKey: string | '__root__') => {
    const targetParent = targetKey === '__root__' ? null : targetKey;
    if (!canDropBucket(draggingPath, targetParent)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget !== targetKey) setDropTarget(targetKey);
  };

  const handleDrop = (e: React.DragEvent, targetKey: string | '__root__') => {
    e.preventDefault();
    e.stopPropagation();
    const src = draggingPath || e.dataTransfer.getData(BUCKET_DRAG_MIME);
    const targetParent = targetKey === '__root__' ? null : targetKey;
    setDraggingPath(null);
    setDropTarget(null);
    if (canDropBucket(src, targetParent)) {
      onMoveBucket(src, targetParent);
    }
  };

  return (
    <div className="bucket-strip">
      <button
        className={`bucket-chip ${activeBucket === null ? 'active' : ''} ${
          dropTarget === '__root__' ? 'drop-over' : ''
        }`}
        onClick={(e) => {
          onSetActiveBucket(null);
          if (!e.altKey && hasCurrentFile) onQuickSaveToBucket(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onSetActiveBucket(null);
        }}
        onDragOver={(e) => handleDragOver(e, '__root__')}
        onDragLeave={() => {
          if (dropTarget === '__root__') setDropTarget(null);
        }}
        onDrop={(e) => handleDrop(e, '__root__')}
        title="Click (or 0) to save to _Saved · Drop any sub-bucket here to move it to root"
      >
        <span>_Saved</span>
        <span className="kbd">0</span>
      </button>

      {flatBuckets.map((b, idx) => {
        const isActive = activeBucket === b.path;
        const hotkey = idx < 9 ? idx + 1 : null;
        const isDragging = draggingPath === b.path;
        const isDropOver = dropTarget === b.path;
        return (
          <button
            key={b.path}
            draggable
            onDragStart={(e) => handleDragStart(e, b.path)}
            onDragEnd={handleDragEnd}
            onDragOver={(e) => handleDragOver(e, b.path)}
            onDragLeave={() => {
              if (dropTarget === b.path) setDropTarget(null);
            }}
            onDrop={(e) => handleDrop(e, b.path)}
            className={`bucket-chip ${isActive ? 'active' : ''} ${isDragging ? 'dragging' : ''} ${
              isDropOver ? 'drop-over' : ''
            }`}
            onClick={(e) => {
              onSetActiveBucket(b.path);
              if (!e.altKey && hasCurrentFile) onQuickSaveToBucket(b.path);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              onSetActiveBucket(b.path);
            }}
            title={`Click${hotkey ? ` (or ${hotkey})` : ''} to save · Drag onto _Saved or another bucket to move`}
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

      {flatBuckets.length > 0 && (
        <button
          className="bucket-chip"
          onClick={onOpenBucketGraph}
          title="Open interactive Bucket Map to organize & reparent buckets"
        >
          <GitBranch size={11} />
          <span>Map</span>
        </button>
      )}
    </div>
  );
};
