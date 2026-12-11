import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Folder,
  FolderOpen,
  Eye,
  Pencil,
  Check,
  X,
  Trash2,
  Clock,
  RotateCcw,
  Undo2,
  ArrowUpDown,
  FolderPlus,
  FolderOutput,
} from 'lucide-react';
import { BucketNode, FileItem, FileKind, FileZone } from '../types';
import { flattenBuckets, formatBytes, formatDate, KIND_META } from '../utils/format';

type SortCol = 'name' | 'kind' | 'zone' | 'bucket' | 'size' | 'mtimeMs';

interface LibraryTableProps {
  files: FileItem[];
  buckets: BucketNode[];
  selectedBucket: string | null;
  onSelectBucket: (bucketPath: string | null) => void;
  onBulkMove: (filePaths: string[], targetZone: FileZone, bucket?: string | null) => void;
  onRestoreToOrigin: (filePaths: string[]) => void;
  onRename: (filePath: string, newName: string) => void;
  onCreateBucket: (relativePath: string) => void;
  onRevealDeleted: () => void;
  onOpenExport: (bucketPath: string | null) => void;
}

export const LibraryTable: React.FC<LibraryTableProps> = ({
  files,
  buckets,
  selectedBucket,
  onSelectBucket,
  onBulkMove,
  onRestoreToOrigin,
  onRename,
  onCreateBucket,
  onRevealDeleted,
  onOpenExport,
}) => {
  const [zoneFilter, setZoneFilter] = useState<'all' | FileZone>('all');
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<SortCol>('mtimeMs');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [targetBucket, setTargetBucket] = useState<string>('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [creatingSub, setCreatingSub] = useState(false);
  const [newBucketName, setNewBucketName] = useState('');

  const flatBuckets = useMemo(() => flattenBuckets(buckets), [buckets]);

  // Clear selection when switching bucket/filter/search so hidden rows aren't silently targeted
  useEffect(() => {
    setSelectedIds(new Set());
  }, [selectedBucket, kindFilter, search]);

  // Prune stale IDs whenever files change on disk
  useEffect(() => {
    const validIds = new Set(files.map((f) => f.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [files]);

  const subBuckets = useMemo(() => {
    if (!selectedBucket) return buckets;
    const findNode = (nodes: BucketNode[]): BucketNode | null => {
      for (const n of nodes) {
        if (n.path === selectedBucket) return n;
        const found = findNode(n.children);
        if (found) return found;
      }
      return null;
    };
    return findNode(buckets)?.children || [];
  }, [buckets, selectedBucket]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((f) => {
        if (selectedBucket) {
          if (f.zone !== 'saved') return false;
          if (f.bucket !== selectedBucket && !f.bucket?.startsWith(`${selectedBucket}/`)) {
            return false;
          }
        } else if (zoneFilter !== 'all' && f.zone !== zoneFilter) {
          return false;
        }
        if (kindFilter !== 'all' && f.kind !== kindFilter) return false;
        if (q) {
          const hit =
            f.name.toLowerCase().includes(q) ||
            (f.bucket || '').toLowerCase().includes(q) ||
            f.ext.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortCol === 'name') cmp = a.name.localeCompare(b.name);
        else if (sortCol === 'kind') cmp = a.kind.localeCompare(b.kind);
        else if (sortCol === 'zone') cmp = a.zone.localeCompare(b.zone);
        else if (sortCol === 'bucket') cmp = (a.bucket || '').localeCompare(b.bucket || '');
        else if (sortCol === 'size') cmp = a.size - b.size;
        else cmp = a.mtimeMs - b.mtimeMs;
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [files, selectedBucket, zoneFilter, kindFilter, search, sortCol, sortDir]);

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'name' ? 'asc' : 'desc');
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedFiles = filteredFiles.filter((f) => selectedIds.has(f.id));
  const selectedRestorablePaths = selectedFiles.filter((f) => f.originalPath).map((f) => f.path);

  const toggleAll = () => {
    if (selectedFiles.length === filteredFiles.length && filteredFiles.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredFiles.map((f) => f.id)));
    }
  };

  const handleBulkAction = (zone: FileZone, bucket?: string | null) => {
    const paths = selectedFiles.map((f) => f.path);
    if (paths.length === 0) return;
    onBulkMove(paths, zone, bucket);
    setSelectedIds(new Set());
  };

  const submitNewSubBucket = () => {
    const trimmed = newBucketName.trim();
    if (!trimmed) {
      setCreatingSub(false);
      return;
    }
    const rel = selectedBucket ? `${selectedBucket}/${trimmed}` : trimmed;
    onCreateBucket(rel);
    setNewBucketName('');
    setCreatingSub(false);
  };

  const deletedCount = files.filter((f) => f.zone === 'deleted').length;

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        padding: '16px 22px',
        gap: 12,
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {/* Top Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        {selectedBucket ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => onSelectBucket(null)}
            >
              All Files
            </button>
            <span style={{ color: 'var(--text-tertiary)' }}>/</span>
            <span style={{ fontWeight: 600, fontSize: 13.5 }}>
              {selectedBucket.replace(/\//g, ' › ')}
            </span>
            <button
              className="btn btn-ghost"
              style={{ padding: '4px 8px', fontSize: 12 }}
              onClick={() => setCreatingSub(true)}
            >
              <FolderPlus size={13} />
              Sub-bucket
            </button>
            <button
              className="btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => onOpenExport(selectedBucket)}
            >
              <FolderOutput size={13} />
              Export Bucket…
            </button>
          </div>
        ) : (
          <div className="segmented">
            {(
              [
                ['all', `All (${files.length})`],
                ['raw', `Raw (${files.filter((f) => f.zone === 'raw').length})`],
                ['saved', `Saved (${files.filter((f) => f.zone === 'saved').length})`],
                ['think', `Think (${files.filter((f) => f.zone === 'think').length})`],
                ['deleted', `Deleted (${deletedCount})`],
              ] as Array<['all' | FileZone, string]>
            ).map(([z, label]) => (
              <button
                key={z}
                className={zoneFilter === z ? 'active' : ''}
                onClick={() => {
                  setZoneFilter(z);
                  setSelectedIds(new Set());
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={13}
              color="var(--text-tertiary)"
              style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}
            />
            <input
              className="input"
              placeholder="Search files or buckets…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 29, width: 210, fontSize: 12 }}
            />
          </div>

          <select
            className="select-clean"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | FileKind)}
            style={{ fontSize: 12, padding: '6px 9px' }}
          >
            <option value="all">All Types</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="audio">Audio</option>
            <option value="pdf">PDFs</option>
            <option value="text">Text &amp; Code</option>
            <option value="document">Documents</option>
            <option value="archive">Archives</option>
            <option value="other">Other</option>
          </select>

          {zoneFilter === 'deleted' && deletedCount > 0 && !selectedBucket && (
            <button
              className="btn"
              style={{ fontSize: 12, padding: '6px 10px' }}
              onClick={onRevealDeleted}
            >
              <FolderOpen size={13} color="var(--accent-delete)" />
              Open _Deleted in Finder
            </button>
          )}

          {zoneFilter === 'saved' && !selectedBucket && (
            <button
              className="btn"
              style={{ fontSize: 12, padding: '6px 10px' }}
              onClick={() => onOpenExport(null)}
            >
              <FolderOutput size={13} color="var(--accent-blue)" />
              Export _Saved…
            </button>
          )}
        </div>
      </div>

      {/* Inline Sub-bucket Creator */}
      {creatingSub && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            className="input"
            autoFocus
            placeholder={
              selectedBucket ? `New sub-bucket inside ${selectedBucket}…` : 'New bucket name…'
            }
            value={newBucketName}
            onChange={(e) => setNewBucketName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitNewSubBucket();
              if (e.key === 'Escape') setCreatingSub(false);
            }}
            style={{ maxWidth: 300, fontSize: 12 }}
          />
          <button className="btn btn-primary" style={{ fontSize: 12 }} onClick={submitNewSubBucket}>
            Create
          </button>
          <button className="btn" style={{ fontSize: 12 }} onClick={() => setCreatingSub(false)}>
            Cancel
          </button>
        </div>
      )}

      {/* Sub-buckets Strip */}
      {(selectedBucket || zoneFilter === 'saved') && subBuckets.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
          {subBuckets.map((b) => (
            <button
              key={b.path}
              className="btn"
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => onSelectBucket(b.path)}
            >
              <Folder size={13} color="var(--text-tertiary)" />
              <span>{b.name}</span>
              <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                {b.totalCount} · {formatBytes(b.totalBytes)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Bulk Selection Bar with Move Back */}
      {selectedFiles.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '8px 14px',
            borderRadius: 10,
            background: 'var(--bg-surface)',
            border: '1px solid var(--accent-blue)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent-blue)' }}>
            {selectedFiles.length} selected
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <select
              className="select-clean"
              value={targetBucket}
              onChange={(e) => setTargetBucket(e.target.value)}
              style={{ fontSize: 12, padding: '4px 8px' }}
            >
              <option value="">_Saved (Root)</option>
              {flatBuckets.map((b) => (
                <option key={b.path} value={b.path}>
                  _Saved / {b.path}
                </option>
              ))}
            </select>
            <button
              className="btn btn-primary"
              style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => handleBulkAction('saved', targetBucket || null)}
            >
              Move to Bucket
            </button>
            <button
              className="btn"
              style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => handleBulkAction('think')}
            >
              <Clock size={12.5} />
              Think
            </button>
            <button
              className="btn"
              style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => handleBulkAction('raw')}
            >
              <RotateCcw size={12.5} />
              Return to _Raw
            </button>
            {selectedRestorablePaths.length > 0 && (
              <button
                className="btn"
                style={{ fontSize: 12, padding: '5px 10px' }}
                onClick={() => {
                  onRestoreToOrigin(selectedRestorablePaths);
                  setSelectedIds(new Set());
                }}
              >
                <Undo2 size={12.5} />
                Move Back to Origin ({selectedRestorablePaths.length})
              </button>
            )}
            <button
              className="btn"
              style={{ fontSize: 12, padding: '5px 10px', color: 'var(--accent-delete)' }}
              onClick={() => handleBulkAction('deleted')}
            >
              <Trash2 size={12.5} />
              _Deleted
            </button>
          </div>
        </div>
      )}

      {/* Main Data Table */}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 36, cursor: 'default' }}>
                <input
                  type="checkbox"
                  checked={filteredFiles.length > 0 && selectedFiles.length === filteredFiles.length}
                  onChange={toggleAll}
                  style={{ accentColor: 'var(--accent-blue)' }}
                />
              </th>
              <th onClick={() => toggleSort('name')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  File {sortCol === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : <ArrowUpDown size={11} />}
                </span>
              </th>
              <th onClick={() => toggleSort('kind')}>
                Type {sortCol === 'kind' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th onClick={() => toggleSort('zone')}>
                Zone {sortCol === 'zone' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th onClick={() => toggleSort('bucket')}>
                Bucket {sortCol === 'bucket' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th onClick={() => toggleSort('size')} style={{ textAlign: 'right' }}>
                Size {sortCol === 'size' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th onClick={() => toggleSort('mtimeMs')}>
                Modified {sortCol === 'mtimeMs' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
              </th>
              <th style={{ textAlign: 'right', cursor: 'default' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredFiles.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--text-tertiary)' }}
                >
                  No files match the current filter.
                </td>
              </tr>
            ) : (
              filteredFiles.map((file) => {
                const isSelected = selectedIds.has(file.id);
                const isRenaming = renamingId === file.id;
                const kindMeta = KIND_META[file.kind];

                return (
                  <tr key={file.id} className={isSelected ? 'selected' : ''}>
                    <td>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(file.id)}
                        style={{ accentColor: 'var(--accent-blue)' }}
                      />
                    </td>
                    <td style={{ maxWidth: 300 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {file.kind === 'image' ? (
                          <img
                            src={file.mediaUrl}
                            alt=""
                            loading="lazy"
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 6,
                              objectFit: 'cover',
                              background: 'var(--bg-recessed)',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 6,
                              background: `${kindMeta.color}18`,
                              color: kindMeta.color,
                              fontSize: 9.5,
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              textTransform: 'uppercase',
                            }}
                          >
                            {file.ext.replace('.', '').slice(0, 4) || 'FILE'}
                          </div>
                        )}

                        {isRenaming ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
                            <input
                              className="input"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  onRename(file.path, renameDraft);
                                  setRenamingId(null);
                                }
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              style={{ padding: '3px 7px', fontSize: 12, flex: 1 }}
                            />
                            <button
                              className="btn btn-icon"
                              style={{ width: 24, height: 24 }}
                              onClick={() => {
                                onRename(file.path, renameDraft);
                                setRenamingId(null);
                              }}
                            >
                              <Check size={11} />
                            </button>
                            <button
                              className="btn btn-icon"
                              style={{ width: 24, height: 24 }}
                              onClick={() => setRenamingId(null)}
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ) : (
                          <span
                            style={{
                              fontWeight: 500,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={file.name}
                          >
                            {file.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{kindMeta.label}</td>
                    <td>
                      <span className={`zone-dot ${file.zone}`}>
                        {file.zone === 'raw'
                          ? 'Raw'
                          : file.zone === 'saved'
                            ? 'Saved'
                            : file.zone === 'think'
                              ? 'Think'
                              : 'Deleted'}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                      {file.zone === 'saved' ? (
                        file.bucket ? (
                          <button
                            className="btn-ghost"
                            style={{
                              border: 'none',
                              padding: '2px 6px',
                              borderRadius: 5,
                              cursor: 'pointer',
                              color: 'var(--accent-blue)',
                              fontSize: 12,
                              fontWeight: 500,
                            }}
                            onClick={() => onSelectBucket(file.bucket)}
                          >
                            {file.bucket.replace(/\//g, ' › ')}
                          </button>
                        ) : (
                          <span style={{ opacity: 0.6 }}>_Saved</span>
                        )
                      ) : (
                        <span style={{ opacity: 0.35 }}>—</span>
                      )}
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontVariantNumeric: 'tabular-nums',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {formatBytes(file.size)}
                    </td>
                    <td style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>
                      {formatDate(file.mtimeMs)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
                        {file.zone !== 'raw' && (
                          <button
                            className="btn btn-icon btn-ghost"
                            style={{ width: 26, height: 26 }}
                            title="Return to _Raw queue"
                            onClick={() => onBulkMove([file.path], 'raw')}
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                        {file.originalPath && (
                          <button
                            className="btn btn-icon btn-ghost"
                            style={{ width: 26, height: 26 }}
                            title={`Move back to original folder: ${file.originalPath}`}
                            onClick={() => onRestoreToOrigin([file.path])}
                          >
                            <Undo2 size={13} />
                          </button>
                        )}
                        <button
                          className="btn btn-icon btn-ghost"
                          style={{ width: 26, height: 26 }}
                          title="Quick Look"
                          onClick={() => window.sift.quickLook(file.path)}
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          className="btn btn-icon btn-ghost"
                          style={{ width: 26, height: 26 }}
                          title="Rename"
                          onClick={() => {
                            setRenamingId(file.id);
                            setRenameDraft(file.name);
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          className="btn btn-icon btn-ghost"
                          style={{ width: 26, height: 26 }}
                          title="Reveal in Finder"
                          onClick={() => window.sift.revealInFinder(file.path)}
                        >
                          <FolderOpen size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
