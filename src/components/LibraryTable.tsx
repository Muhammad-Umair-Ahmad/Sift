import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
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
  List,
  LayoutGrid,
  Grid2x2,
  Film,
} from 'lucide-react';
import { BucketNode, FileItem, FileKind, FileZone } from '../types';
import { flattenBuckets, formatBytes, formatDate, KIND_META } from '../utils/format';

type SortCol = 'name' | 'kind' | 'zone' | 'bucket' | 'size' | 'mtimeMs';
type ViewMode = 'table' | 'grid' | 'large';

const VIEW_STORAGE_KEY = 'sift-library-view';
const TABLE_ROW_HEIGHT = 51;
const TABLE_OVERSCAN = 10;

const GRID_CONFIG = {
  grid: { minWidth: 196, cardHeight: 236, gap: 12, padding: 14, thumbPx: 360 },
  large: { minWidth: 304, cardHeight: 356, gap: 16, padding: 16, thumbPx: 640 },
} as const;

function buildThumbUrl(file: FileItem, thumbPx: number): string {
  const sep = file.mediaUrl.includes('?') ? '&' : '?';
  return `${file.mediaUrl}${sep}thumb=${thumbPx}&v=${Math.floor(file.mtimeMs)}-${file.size}`;
}

function canAttemptThumb(file: FileItem): boolean {
  return file.kind === 'image' || file.kind === 'video' || file.kind === 'pdf';
}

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

interface ThumbPreviewProps {
  file: FileItem;
  thumbPx: number;
  size: 'row' | 'grid' | 'large';
}

const ThumbPreview = React.memo<ThumbPreviewProps>(({ file, thumbPx, size }) => {
  const [failed, setFailed] = useState(false);
  const kindMeta = KIND_META[file.kind];
  const tryThumb = canAttemptThumb(file) && !failed;

  useEffect(() => {
    setFailed(false);
  }, [file.path, file.mtimeMs, thumbPx]);

  if (size === 'row') {
    if (file.kind === 'image' && !failed) {
      return (
        <img
          src={buildThumbUrl(file, thumbPx)}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          style={{
            width: 30,
            height: 30,
            borderRadius: 6,
            objectFit: 'cover',
            background: 'var(--bg-recessed)',
            flexShrink: 0,
          }}
        />
      );
    }
    return (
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
    );
  }

  if (tryThumb) {
    return (
      <>
        <img
          src={buildThumbUrl(file, thumbPx)}
          alt={file.name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
        {file.kind === 'video' && (
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: 8,
              padding: '2px 7px',
              borderRadius: 6,
              background: 'rgba(12, 12, 16, 0.76)',
              color: '#f4f4f6',
              fontSize: 10,
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              pointerEvents: 'none',
            }}
          >
            <Film size={10} />
            VIDEO
          </div>
        )}
      </>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        color: kindMeta.color,
        padding: 12,
      }}
    >
      <div
        style={{
          width: size === 'large' ? 56 : 44,
          height: size === 'large' ? 56 : 44,
          borderRadius: 12,
          background: `${kindMeta.color}20`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: size === 'large' ? 14 : 11.5,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {file.ext.replace('.', '').slice(0, 5) || 'FILE'}
      </div>
      <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{kindMeta.label}</span>
    </div>
  );
});

interface TableRowProps {
  file: FileItem;
  isSelected: boolean;
  isRenaming: boolean;
  renameDraft: string;
  onToggleRow: (id: string) => void;
  onRenameDraftChange: (val: string) => void;
  onStartRename: (id: string, name: string) => void;
  onCommitRename: (filePath: string) => void;
  onCancelRename: () => void;
  onSelectBucket: (bucketPath: string | null) => void;
  onQuickDelete: (filePath: string) => void;
  onReturnToRaw: (filePath: string) => void;
  onRestoreSingle: (filePath: string) => void;
}

const LibraryTableRow = React.memo<TableRowProps>(
  ({
    file,
    isSelected,
    isRenaming,
    renameDraft,
    onToggleRow,
    onRenameDraftChange,
    onStartRename,
    onCommitRename,
    onCancelRename,
    onSelectBucket,
    onQuickDelete,
    onReturnToRaw,
    onRestoreSingle,
  }) => {
    const kindMeta = KIND_META[file.kind];

    return (
      <tr className={isSelected ? 'selected' : ''} style={{ height: TABLE_ROW_HEIGHT }}>
        <td>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleRow(file.id)}
            style={{ accentColor: 'var(--accent-blue)' }}
          />
        </td>
        <td style={{ maxWidth: 300 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ThumbPreview file={file} thumbPx={96} size="row" />

            {isRenaming ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
                <input
                  className="input"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => onRenameDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onCommitRename(file.path);
                    if (e.key === 'Escape') onCancelRename();
                  }}
                  style={{ padding: '3px 7px', fontSize: 12, flex: 1 }}
                />
                <button
                  className="btn btn-icon"
                  style={{ width: 24, height: 24 }}
                  onClick={() => onCommitRename(file.path)}
                >
                  <Check size={11} />
                </button>
                <button
                  className="btn btn-icon"
                  style={{ width: 24, height: 24 }}
                  onClick={onCancelRename}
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
            {file.zone !== 'deleted' && (
              <button
                className="btn btn-icon btn-ghost row-delete-btn"
                style={{ width: 26, height: 26 }}
                title="Quick delete (move to _Deleted)"
                onClick={() => onQuickDelete(file.path)}
              >
                <Trash2 size={13} />
              </button>
            )}
            {file.zone !== 'raw' && (
              <button
                className="btn btn-icon btn-ghost"
                style={{ width: 26, height: 26 }}
                title="Return to _Raw queue"
                onClick={() => onReturnToRaw(file.path)}
              >
                <RotateCcw size={13} />
              </button>
            )}
            {file.originalPath && (
              <button
                className="btn btn-icon btn-ghost"
                style={{ width: 26, height: 26 }}
                title={`Move back to original folder: ${file.originalPath}`}
                onClick={() => onRestoreSingle(file.path)}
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
              onClick={() => onStartRename(file.id, file.name)}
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
  }
);

interface GridCardProps {
  file: FileItem;
  size: 'grid' | 'large';
  thumbPx: number;
  cardHeight: number;
  isSelected: boolean;
  onToggleRow: (id: string) => void;
  onQuickDelete: (filePath: string) => void;
  onReturnToRaw: (filePath: string) => void;
  onSelectBucket: (bucketPath: string | null) => void;
}

const LibraryGridCard = React.memo<GridCardProps>(
  ({
    file,
    size,
    thumbPx,
    cardHeight,
    isSelected,
    onToggleRow,
    onQuickDelete,
    onReturnToRaw,
    onSelectBucket,
  }) => {
    return (
      <div className={`library-card ${isSelected ? 'selected' : ''}`} style={{ height: cardHeight }}>
        <div
          className="library-card-media"
          onClick={() => onToggleRow(file.id)}
          onDoubleClick={() => window.sift.quickLook(file.path)}
          title="Click to select · Double-click for Quick Look"
        >
          <ThumbPreview file={file} thumbPx={thumbPx} size={size} />

          <label
            className="library-card-check"
            onClick={(e) => e.stopPropagation()}
            title="Select file"
          >
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleRow(file.id)}
              style={{ accentColor: 'var(--accent-blue)', cursor: 'pointer' }}
            />
          </label>

          <div className="library-card-actions" onClick={(e) => e.stopPropagation()}>
            <button
              className="card-pill-btn subtle"
              title="Quick Look"
              onClick={() => window.sift.quickLook(file.path)}
            >
              <Eye size={13} />
            </button>
            <button
              className="card-pill-btn subtle"
              title="Reveal in Finder"
              onClick={() => window.sift.revealInFinder(file.path)}
            >
              <FolderOpen size={13} />
            </button>
            {file.zone !== 'deleted' ? (
              <button
                className="card-pill-btn quick-delete"
                title="Quick delete (move to _Deleted)"
                onClick={() => onQuickDelete(file.path)}
              >
                <Trash2 size={13} />
              </button>
            ) : (
              <button
                className="card-pill-btn"
                title="Restore to _Raw"
                onClick={() => onReturnToRaw(file.path)}
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="library-card-meta">
          <div
            style={{
              fontSize: size === 'large' ? 12.5 : 11.5,
              fontWeight: 500,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={file.name}
          >
            {file.name}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              fontSize: 11,
              color: 'var(--text-tertiary)',
            }}
          >
            <span className={`zone-dot ${file.zone}`} style={{ fontSize: 11 }}>
              {file.zone === 'saved' && file.bucket ? (
                <button
                  className="btn-ghost"
                  style={{
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'var(--accent-blue)',
                    fontSize: 11,
                    fontWeight: 500,
                    maxWidth: size === 'large' ? 170 : 95,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  onClick={() => onSelectBucket(file.bucket)}
                >
                  {file.bucket.replace(/\//g, ' › ')}
                </button>
              ) : file.zone === 'raw' ? (
                'Raw'
              ) : file.zone === 'saved' ? (
                'Saved'
              ) : file.zone === 'think' ? (
                'Think'
              ) : (
                'Deleted'
              )}
            </span>
            <span style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
              {formatBytes(file.size)}
            </span>
          </div>
        </div>
      </div>
    );
  }
);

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
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === 'table' || saved === 'grid' || saved === 'large') return saved;
    return 'table';
  });
  const [zoneFilter, setZoneFilter] = useState<'all' | FileZone>('all');
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [sortCol, setSortCol] = useState<SortCol>('mtimeMs');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [targetBucket, setTargetBucket] = useState<string>('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [creatingSub, setCreatingSub] = useState(false);
  const [newBucketName, setNewBucketName] = useState('');

  // Virtualization state
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState({ width: 960, height: 640 });

  useEffect(() => {
    localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
  }, [viewMode]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewport((prev) =>
        prev.width === el.clientWidth && prev.height === el.clientHeight
          ? prev
          : { width: el.clientWidth, height: el.clientHeight }
      );
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Reset scroll to top when changing major filters/view
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [viewMode, zoneFilter, selectedBucket, kindFilter, sortCol, sortDir]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const nextTop = e.currentTarget.scrollTop;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setScrollTop(nextTop);
    });
  }, []);

  const flatBuckets = useMemo(() => flattenBuckets(buckets), [buckets]);

  // Single-pass zone counts instead of 4x filter() on every render
  const zoneCounts = useMemo(() => {
    let raw = 0;
    let saved = 0;
    let think = 0;
    let deleted = 0;
    for (const f of files) {
      if (f.zone === 'raw') raw++;
      else if (f.zone === 'saved') saved++;
      else if (f.zone === 'think') think++;
      else deleted++;
    }
    return { raw, saved, think, deleted };
  }, [files]);

  // Clear selection when switching bucket/filter/search so hidden rows aren't silently targeted
  useEffect(() => {
    setSelectedIds(new Set());
  }, [selectedBucket, kindFilter, deferredSearch]);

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
    const q = deferredSearch.trim().toLowerCase();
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
  }, [files, selectedBucket, zoneFilter, kindFilter, deferredSearch, sortCol, sortDir]);

  const toggleSort = useCallback((col: SortCol) => {
    setSortCol((prevCol) => {
      if (prevCol === col) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        return prevCol;
      }
      setSortDir(col === 'name' ? 'asc' : 'desc');
      return col;
    });
  }, []);

  const toggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectedFiles = useMemo(
    () => filteredFiles.filter((f) => selectedIds.has(f.id)),
    [filteredFiles, selectedIds]
  );

  const selectedRestorablePaths = useMemo(
    () => selectedFiles.filter((f) => f.originalPath).map((f) => f.path),
    [selectedFiles]
  );

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => {
      if (filteredFiles.length > 0 && prev.size === filteredFiles.length) {
        return new Set();
      }
      return new Set(filteredFiles.map((f) => f.id));
    });
  }, [filteredFiles]);

  const handleBulkAction = useCallback(
    (zone: FileZone, bucket?: string | null) => {
      const paths = selectedFiles.map((f) => f.path);
      if (paths.length === 0) return;
      onBulkMove(paths, zone, bucket);
      setSelectedIds(new Set());
    },
    [selectedFiles, onBulkMove]
  );

  const handleQuickDelete = useCallback(
    (filePath: string) => {
      onBulkMove([filePath], 'deleted');
    },
    [onBulkMove]
  );

  const handleReturnToRaw = useCallback(
    (filePath: string) => {
      onBulkMove([filePath], 'raw');
    },
    [onBulkMove]
  );

  const handleRestoreSingle = useCallback(
    (filePath: string) => {
      onRestoreToOrigin([filePath]);
    },
    [onRestoreToOrigin]
  );

  const handleStartRename = useCallback((id: string, name: string) => {
    setRenamingId(id);
    setRenameDraft(name);
  }, []);

  const renameDraftRef = useRef(renameDraft);
  renameDraftRef.current = renameDraft;

  const handleCommitRename = useCallback(
    (filePath: string) => {
      onRename(filePath, renameDraftRef.current);
      setRenamingId(null);
    },
    [onRename]
  );

  const handleCancelRename = useCallback(() => {
    setRenamingId(null);
  }, []);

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

  // Table virtualization calculations
  const tableWindow = useMemo(() => {
    const total = filteredFiles.length;
    if (total === 0) return { start: 0, end: 0, topPad: 0, bottomPad: 0 };
    const visibleCount = Math.ceil(viewport.height / TABLE_ROW_HEIGHT);
    const start = Math.max(0, Math.floor(scrollTop / TABLE_ROW_HEIGHT) - TABLE_OVERSCAN);
    const end = Math.min(total, start + visibleCount + TABLE_OVERSCAN * 2);
    return {
      start,
      end,
      topPad: start * TABLE_ROW_HEIGHT,
      bottomPad: Math.max(0, (total - end) * TABLE_ROW_HEIGHT),
    };
  }, [filteredFiles.length, scrollTop, viewport.height]);

  // Grid / Large virtualization calculations
  const gridLayout = useMemo(() => {
    if (viewMode === 'table') return null;
    const cfg = GRID_CONFIG[viewMode];
    const innerWidth = Math.max(cfg.minWidth, viewport.width - cfg.padding * 2);
    const columns = Math.max(1, Math.floor((innerWidth + cfg.gap) / (cfg.minWidth + cfg.gap)));
    const rowCount = Math.ceil(filteredFiles.length / columns);
    const stride = cfg.cardHeight + cfg.gap;
    const totalHeight =
      rowCount === 0 ? 0 : rowCount * cfg.cardHeight + (rowCount - 1) * cfg.gap + cfg.padding * 2;
    const overscanRows = 3;
    const visibleRows = Math.ceil(viewport.height / stride);
    const startRow = Math.max(0, Math.floor(Math.max(0, scrollTop - cfg.padding) / stride) - overscanRows);
    const endRow = Math.min(rowCount, startRow + visibleRows + overscanRows * 2);

    return { cfg, columns, stride, totalHeight, startRow, endRow };
  }, [viewMode, viewport.width, viewport.height, filteredFiles.length, scrollTop]);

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
                ['raw', `Raw (${zoneCounts.raw})`],
                ['saved', `Saved (${zoneCounts.saved})`],
                ['think', `Think (${zoneCounts.think})`],
                ['deleted', `Deleted (${zoneCounts.deleted})`],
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

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
              style={{ paddingLeft: 29, width: 200, fontSize: 12 }}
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

          {viewMode !== 'table' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <select
                className="select-clean"
                value={sortCol}
                onChange={(e) => setSortCol(e.target.value as SortCol)}
                style={{ fontSize: 12, padding: '6px 8px' }}
                title="Sort by"
              >
                <option value="mtimeMs">Modified</option>
                <option value="size">Size</option>
                <option value="name">Name</option>
                <option value="kind">Type</option>
                <option value="zone">Zone</option>
              </select>
              <button
                className="btn btn-icon"
                style={{ width: 28, height: 28, fontSize: 12 }}
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                title={`Sort ${sortDir === 'asc' ? 'Ascending' : 'Descending'}`}
              >
                {sortDir === 'asc' ? '↑' : '↓'}
              </button>
            </div>
          )}

          {/* View Mode Switcher */}
          <div className="segmented" title="Switch view mode">
            <button
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => setViewMode('table')}
              title="List view"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
            >
              <List size={13} />
            </button>
            <button
              className={viewMode === 'grid' ? 'active' : ''}
              onClick={() => setViewMode('grid')}
              title="Grid view"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
            >
              <LayoutGrid size={13} />
            </button>
            <button
              className={viewMode === 'large' ? 'active' : ''}
              onClick={() => setViewMode('large')}
              title="Large preview grid (quick delete)"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
            >
              <Grid2x2 size={13} />
              <span>Large</span>
            </button>
          </div>

          {zoneFilter === 'deleted' && zoneCounts.deleted > 0 && !selectedBucket && (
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent-blue)' }}>
              {selectedFiles.length} selected
            </span>
            <button
              className="btn btn-ghost"
              style={{ fontSize: 11.5, padding: '2px 7px' }}
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </button>
          </div>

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

      {/* Virtualized Table View */}
      {viewMode === 'table' ? (
        <div className="data-table-wrap" ref={scrollRef} onScroll={handleScroll}>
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
                <>
                  {tableWindow.topPad > 0 && (
                    <tr aria-hidden="true">
                      <td colSpan={8} style={{ height: tableWindow.topPad, padding: 0, border: 'none' }} />
                    </tr>
                  )}
                  {filteredFiles.slice(tableWindow.start, tableWindow.end).map((file) => (
                    <LibraryTableRow
                      key={file.id}
                      file={file}
                      isSelected={selectedIds.has(file.id)}
                      isRenaming={renamingId === file.id}
                      renameDraft={renamingId === file.id ? renameDraft : ''}
                      onToggleRow={toggleRow}
                      onRenameDraftChange={setRenameDraft}
                      onStartRename={handleStartRename}
                      onCommitRename={handleCommitRename}
                      onCancelRename={handleCancelRename}
                      onSelectBucket={onSelectBucket}
                      onQuickDelete={handleQuickDelete}
                      onReturnToRaw={handleReturnToRaw}
                      onRestoreSingle={handleRestoreSingle}
                    />
                  ))}
                  {tableWindow.bottomPad > 0 && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={8}
                        style={{ height: tableWindow.bottomPad, padding: 0, border: 'none' }}
                      />
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Virtualized Grid / Large Preview View */
        <div className="library-grid-wrap" ref={scrollRef} onScroll={handleScroll}>
          {filteredFiles.length === 0 || !gridLayout ? (
            <div
              style={{
                textAlign: 'center',
                padding: '64px 16px',
                color: 'var(--text-tertiary)',
              }}
            >
              No files match the current filter.
            </div>
          ) : (
            <div style={{ position: 'relative', height: gridLayout.totalHeight, width: '100%' }}>
              {Array.from(
                { length: gridLayout.endRow - gridLayout.startRow },
                (_, offset) => {
                  const rowIndex = gridLayout.startRow + offset;
                  const rowStart = rowIndex * gridLayout.columns;
                  const rowItems = filteredFiles.slice(rowStart, rowStart + gridLayout.columns);
                  const top = gridLayout.cfg.padding + rowIndex * gridLayout.stride;

                  return (
                    <div
                      key={rowIndex}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: gridLayout.cfg.padding,
                        right: gridLayout.cfg.padding,
                        transform: `translateY(${top}px)`,
                        display: 'grid',
                        gridTemplateColumns: `repeat(${gridLayout.columns}, minmax(0, 1fr))`,
                        gap: gridLayout.cfg.gap,
                      }}
                    >
                      {rowItems.map((file) => (
                        <LibraryGridCard
                          key={file.id}
                          file={file}
                          size={viewMode}
                          thumbPx={gridLayout.cfg.thumbPx}
                          cardHeight={gridLayout.cfg.cardHeight}
                          isSelected={selectedIds.has(file.id)}
                          onToggleRow={toggleRow}
                          onQuickDelete={handleQuickDelete}
                          onReturnToRaw={handleReturnToRaw}
                          onSelectBucket={onSelectBucket}
                        />
                      ))}
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
