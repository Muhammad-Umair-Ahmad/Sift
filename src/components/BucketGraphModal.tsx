import React, { useEffect, useState } from 'react';
import {
  X,
  Folder,
  FolderRoot,
  GripVertical,
  ArrowUpLeft,
  Plus,
  Check,
  GitBranch,
} from 'lucide-react';
import { BucketNode } from '../types';
import { formatBytes } from '../utils/format';

interface BucketGraphModalProps {
  open: boolean;
  buckets: BucketNode[];
  activeBucket: string | null;
  onSetActiveBucket: (bucketPath: string | null) => void;
  onMoveBucket: (sourceBucketPath: string, targetParentPath: string | null) => void;
  onCreateBucket: (relativePath: string) => void;
  onClose: () => void;
}

const BUCKET_DRAG_MIME = 'application/x-sift-bucket';

function getParentPath(bucketPath: string): string | null {
  const idx = bucketPath.lastIndexOf('/');
  return idx === -1 ? null : bucketPath.slice(0, idx);
}

function isValidBucketDrop(sourcePath: string, targetParentPath: string | null): boolean {
  if (!sourcePath) return false;
  if (getParentPath(sourcePath) === targetParentPath) return false;
  if (targetParentPath === null) return true;
  if (targetParentPath === sourcePath) return false;
  if (targetParentPath.startsWith(`${sourcePath}/`)) return false;
  return true;
}

export const BucketGraphModal: React.FC<BucketGraphModalProps> = ({
  open,
  buckets,
  activeBucket,
  onSetActiveBucket,
  onMoveBucket,
  onCreateBucket,
  onClose,
}) => {
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | '__root__' | null>(null);
  const [creatingRoot, setCreatingRoot] = useState(false);
  const [newBucketName, setNewBucketName] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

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

  const handleDragOverTarget = (e: React.DragEvent, targetKey: string | '__root__') => {
    const src = draggingPath;
    const targetParent = targetKey === '__root__' ? null : targetKey;
    if (!src || !isValidBucketDrop(src, targetParent)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget !== targetKey) setDropTarget(targetKey);
  };

  const handleDropOnTarget = (e: React.DragEvent, targetKey: string | '__root__') => {
    e.preventDefault();
    e.stopPropagation();
    const src = draggingPath || e.dataTransfer.getData(BUCKET_DRAG_MIME);
    const targetParent = targetKey === '__root__' ? null : targetKey;
    setDraggingPath(null);
    setDropTarget(null);
    if (src && isValidBucketDrop(src, targetParent)) {
      onMoveBucket(src, targetParent);
    }
  };

  const submitNewRoot = () => {
    const clean = newBucketName.trim();
    if (clean) {
      onCreateBucket(clean);
    }
    setNewBucketName('');
    setCreatingRoot(false);
  };

  const renderNode = (node: BucketNode, depth: number) => {
    const isDragging = draggingPath === node.path;
    const isDropOver = dropTarget === node.path;
    const canDropHere = draggingPath !== null && isValidBucketDrop(draggingPath, node.path);
    const isActive = activeBucket === node.path;
    const isNested = depth > 0;

    return (
      <div key={node.path} className="graph-branch">
        <div
          draggable
          onDragStart={(e) => handleDragStart(e, node.path)}
          onDragEnd={handleDragEnd}
          onDragOver={(e) => handleDragOverTarget(e, node.path)}
          onDragLeave={(e) => {
            e.stopPropagation();
            if (dropTarget === node.path) setDropTarget(null);
          }}
          onDrop={(e) => handleDropOnTarget(e, node.path)}
          onClick={() => onSetActiveBucket(node.path)}
          className={[
            'graph-node',
            isActive ? 'active' : '',
            isDragging ? 'dragging' : '',
            isDropOver ? 'drop-over' : '',
            canDropHere && !isDropOver ? 'drop-candidate' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          title={`Drag "${node.name}" onto _Saved to move to root, or onto another bucket to nest it`}
        >
          <GripVertical
            size={13}
            color="var(--text-tertiary)"
            style={{ flexShrink: 0, cursor: 'grab' }}
          />
          <Folder
            size={14}
            color={isActive ? 'var(--accent-blue)' : 'var(--text-secondary)'}
            style={{ flexShrink: 0 }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {node.name}
            </div>
            <div
              style={{
                fontSize: 10.5,
                color: 'var(--text-tertiary)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {node.totalCount} {node.totalCount === 1 ? 'file' : 'files'}
              {node.totalBytes > 0 ? ` · ${formatBytes(node.totalBytes)}` : ''}
            </div>
          </div>

          {isNested && (
            <button
              className="btn btn-icon btn-ghost"
              style={{ width: 24, height: 24, flexShrink: 0 }}
              title="Move out to main (_Saved root)"
              onClick={(e) => {
                e.stopPropagation();
                onMoveBucket(node.path, null);
              }}
            >
              <ArrowUpLeft size={13} />
            </button>
          )}
        </div>

        {node.children.length > 0 && (
          <div className="graph-children">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const rootCanAccept = draggingPath !== null && isValidBucketDrop(draggingPath, null);
  const rootDropOver = dropTarget === '__root__';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet bucket-graph-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            paddingBottom: 14,
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                background: 'var(--bg-active)',
                color: 'var(--accent-blue)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <GitBranch size={15} />
            </div>
            <div>
              <h2 style={{ fontSize: 14.5, fontWeight: 600, letterSpacing: '-0.015em' }}>
                Bucket Map
              </h2>
              <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Drag any bucket onto <strong>_Saved</strong> to move it to root, or onto another
                bucket to nest it.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {creatingRoot ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <input
                  className="input"
                  autoFocus
                  placeholder="New bucket name…"
                  value={newBucketName}
                  onChange={(e) => setNewBucketName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitNewRoot();
                    if (e.key === 'Escape') setCreatingRoot(false);
                  }}
                  style={{ width: 170, fontSize: 12, padding: '5px 8px' }}
                />
                <button className="btn btn-icon" style={{ width: 28, height: 28 }} onClick={submitNewRoot}>
                  <Check size={12} />
                </button>
              </div>
            ) : (
              <button
                className="btn"
                style={{ fontSize: 12, padding: '5px 10px' }}
                onClick={() => setCreatingRoot(true)}
              >
                <Plus size={12.5} />
                New Bucket
              </button>
            )}
            <button className="btn btn-icon btn-ghost" onClick={onClose} title="Close (Esc)">
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Graph Canvas */}
        <div
          className="bucket-graph-canvas"
          onDragOver={(e) => handleDragOverTarget(e, '__root__')}
          onDrop={(e) => handleDropOnTarget(e, '__root__')}
        >
          {/* Root Anchor Node */}
          <div
            onDragOver={(e) => handleDragOverTarget(e, '__root__')}
            onDragLeave={() => {
              if (dropTarget === '__root__') setDropTarget(null);
            }}
            onDrop={(e) => handleDropOnTarget(e, '__root__')}
            onClick={() => onSetActiveBucket(null)}
            className={[
              'graph-root-node',
              activeBucket === null ? 'active' : '',
              rootDropOver ? 'drop-over' : '',
              rootCanAccept && !rootDropOver ? 'drop-candidate' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <FolderRoot size={15} color="var(--accent-blue)" />
            <span style={{ fontWeight: 600, fontSize: 13 }}>_Saved (Main Root)</span>
            {rootCanAccept && (
              <span
                style={{
                  fontSize: 11,
                  color: 'var(--accent-blue)',
                  marginLeft: 6,
                  fontWeight: 500,
                }}
              >
                Drop here to move out to root
              </span>
            )}
          </div>

          {buckets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--text-tertiary)' }}>
              No buckets yet. Click <strong>New Bucket</strong> to create one.
            </div>
          ) : (
            <div className="graph-root-grid">
              {buckets.map((b) => renderNode(b, 0))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
