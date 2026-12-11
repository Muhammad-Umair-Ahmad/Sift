import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  HardDrive,
  CheckCircle2,
  Clock,
  Activity,
  Eye,
  FolderOpen,
  Trash2,
} from 'lucide-react';
import { FileItem, FileKind, WorkspaceSnapshot } from '../types';
import { flattenBuckets, formatBytes, KIND_META } from '../utils/format';

interface AnalyticsDashboardProps {
  snapshot: WorkspaceSnapshot;
  onQuickDelete: (file: FileItem) => void;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  snapshot,
  onQuickDelete,
}) => {
  const { stats, files, buckets, history } = snapshot;

  const triagedCount = stats.savedCount + stats.thinkCount + stats.deletedCount;
  const progressPct =
    stats.totalFiles > 0 ? Math.round((triagedCount / stats.totalFiles) * 100) : 0;

  // 1. Zone Storage Donut Data
  const zoneData = useMemo(() => {
    return [
      { name: 'Saved', value: stats.savedBytes, count: stats.savedCount, color: '#16a34a' },
      { name: 'Think', value: stats.thinkBytes, count: stats.thinkCount, color: '#d97706' },
      { name: 'Staged _Deleted', value: stats.deletedBytes, count: stats.deletedCount, color: '#e11d48' },
      { name: 'Raw Queue', value: stats.rawBytes, count: stats.rawCount, color: '#007aff' },
    ].filter((d) => d.value > 0);
  }, [stats]);

  // 2. File Type Breakdown
  const kindData = useMemo(() => {
    const map = new Map<FileKind, { count: number; bytes: number }>();
    for (const f of files) {
      const cur = map.get(f.kind) || { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += f.size;
      map.set(f.kind, cur);
    }
    return Array.from(map.entries())
      .map(([kind, v]) => ({
        kind,
        name: KIND_META[kind].label,
        color: KIND_META[kind].color,
        count: v.count,
        mb: Number((v.bytes / (1024 * 1024)).toFixed(2)),
        bytes: v.bytes,
      }))
      .sort((a, b) => b.bytes - a.bytes);
  }, [files]);

  // 3. Bucket Distribution
  const bucketData = useMemo(() => {
    const flat = flattenBuckets(buckets);
    const rootSaved = files.filter((f) => f.zone === 'saved' && !f.bucket);
    const rows = flat.map((b) => ({
      name: b.path.length > 18 ? `…${b.path.slice(-16)}` : b.path,
      fullPath: b.path,
      count: b.totalCount,
      mb: Number((b.totalBytes / (1024 * 1024)).toFixed(2)),
    }));
    if (rootSaved.length > 0) {
      rows.unshift({
        name: '_Saved Root',
        fullPath: '_Saved Root',
        count: rootSaved.length,
        mb: Number(
          (rootSaved.reduce((a, f) => a + f.size, 0) / (1024 * 1024)).toFixed(2)
        ),
      });
    }
    return rows.slice(0, 10);
  }, [buckets, files]);

  // 4. Session Velocity / Activity Timeline (grouped by 1-minute slots)
  const timelineData = useMemo(() => {
    const valid = history.filter(
      (h) => h.action === 'save' || h.action === 'think' || h.action === 'delete'
    );
    if (valid.length === 0) return [];

    const bucketMs = 60 * 1000; // per-minute activity
    const grouped = new Map<
      number,
      { time: string; save: number; think: number; delete: number }
    >();

    for (const ev of valid) {
      const slot = Math.floor(ev.timestamp / bucketMs) * bucketMs;
      const d = new Date(slot);
      const label = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const row = grouped.get(slot) || { time: label, save: 0, think: 0, delete: 0 };
      if (ev.action === 'save') row.save += 1;
      else if (ev.action === 'think') row.think += 1;
      else if (ev.action === 'delete') row.delete += 1;
      grouped.set(slot, row);
    }

    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(-20)
      .map(([, v]) => v);
  }, [history]);

  // 5. Largest Space Hogs
  const largestFiles = useMemo(() => {
    return [...files].sort((a, b) => b.size - a.size).slice(0, 8);
  }, [files]);

  return (
    <div
      style={{
        flex: 1,
        overflowY: 'auto',
        padding: '18px 22px 28px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      {/* KPI Cards */}
      <div className="metric-grid">
        <div className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="micro-label">Staged _Deleted</span>
            <HardDrive size={14} color="var(--text-tertiary)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 600, marginTop: 10, letterSpacing: '-0.025em', fontVariantNumeric: 'tabular-nums' }}>
            {formatBytes(stats.deletedBytes)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 4 }}>
            {stats.deletedCount} ready to delete manually
          </div>
        </div>

        <div className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="micro-label">Saved</span>
            <CheckCircle2 size={14} color="var(--text-tertiary)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 600, marginTop: 10, letterSpacing: '-0.025em', fontVariantNumeric: 'tabular-nums' }}>
            {stats.savedCount}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 4 }}>
            {formatBytes(stats.savedBytes)} · {flattenBuckets(buckets).length} buckets
          </div>
        </div>

        <div className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="micro-label">Think Queue</span>
            <Clock size={14} color="var(--text-tertiary)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 600, marginTop: 10, letterSpacing: '-0.025em', fontVariantNumeric: 'tabular-nums' }}>
            {stats.thinkCount}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 4 }}>
            {formatBytes(stats.thinkBytes)} pending
          </div>
        </div>

        <div className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="micro-label">Progress</span>
            <Activity size={14} color="var(--text-tertiary)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 600, marginTop: 10, letterSpacing: '-0.025em', fontVariantNumeric: 'tabular-nums' }}>
            {progressPct}%
          </div>
          <div
            style={{
              height: 4,
              borderRadius: 99,
              background: 'var(--bg-recessed)',
              marginTop: 10,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: 'var(--accent-blue)',
                borderRadius: 99,
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="chart-grid">
        {/* 1. Storage Breakdown Donut */}
        <div className="studio-card" style={{ height: 300, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
            Storage Allocation by Zone
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>
            Saved vs Think vs Staged _Deleted vs _Raw
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            {zoneData.length === 0 ? (
              <div
                style={{
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-tertiary)',
                  fontSize: 13,
                }}
              >
                Add files to see storage allocation
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={zoneData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {zoneData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => formatBytes(val)}
                    contentStyle={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 10,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 2. File Type Breakdown */}
        <div className="studio-card" style={{ height: 300, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
            Storage by File Type (MB)
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>
            Videos, Images, Audio, PDFs, Documents &amp; more
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            {kindData.length === 0 ? (
              <div
                style={{
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-tertiary)',
                  fontSize: 13,
                }}
              >
                No files scanned yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={kindData} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip
                    formatter={(val: number, _name, props) => [
                      `${val} MB (${props.payload.count} files)`,
                      'Storage',
                    ]}
                    contentStyle={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 10,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                  />
                  <Bar dataKey="mb" radius={[6, 6, 0, 0]}>
                    {kindData.map((entry) => (
                      <Cell key={entry.kind} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 3. Bucket Distribution */}
        <div className="studio-card" style={{ height: 300, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
            Saved Buckets &amp; Sub-buckets
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>
            Files organized per bucket
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            {bucketData.length === 0 ? (
              <div
                style={{
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-tertiary)',
                  fontSize: 13,
                }}
              >
                Save files into buckets to visualize distribution
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bucketData} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip
                    formatter={(val: number, _name, props) => [
                      `${val} files (${props.payload.mb} MB)`,
                      props.payload.fullPath,
                    ]}
                    contentStyle={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 10,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                  />
                  <Bar dataKey="count" fill="#007aff" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 4. Session Decision Velocity */}
        <div className="studio-card" style={{ height: 300, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
            Decision Velocity Timeline
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>
            Saves, Thinks, and Deletes per minute
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            {timelineData.length === 0 ? (
              <div
                style={{
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-tertiary)',
                  fontSize: 13,
                }}
              >
                Start swiping to track your triage velocity
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData} margin={{ top: 6, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                  <XAxis dataKey="time" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 10,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-secondary)' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11.5 }} />
                  <Area
                    type="monotone"
                    dataKey="save"
                    stackId="1"
                    stroke="#16a34a"
                    fill="#16a34a"
                    fillOpacity={0.35}
                    name="Saved"
                  />
                  <Area
                    type="monotone"
                    dataKey="think"
                    stackId="1"
                    stroke="#d97706"
                    fill="#d97706"
                    fillOpacity={0.35}
                    name="Think"
                  />
                  <Area
                    type="monotone"
                    dataKey="delete"
                    stackId="1"
                    stroke="#e11d48"
                    fill="#e11d48"
                    fillOpacity={0.35}
                    name="Deleted"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Largest Space Hogs */}
      <div className="studio-card" style={{ padding: '16px 18px' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
          Largest Files (Space Hogs)
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 12 }}>
          Quickly spot oversized videos, archives, or media taking up the most space
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>File</th>
                <th>Type</th>
                <th>Zone</th>
                <th style={{ textAlign: 'right' }}>Size</th>
                <th style={{ textAlign: 'right' }}>Quick Actions</th>
              </tr>
            </thead>
            <tbody>
              {largestFiles.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 24 }}>
                    No files in workspace.
                  </td>
                </tr>
              ) : (
                largestFiles.map((f) => (
                  <tr key={f.id}>
                    <td style={{ fontWeight: 500, maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.name}
                    </td>
                    <td style={{ color: KIND_META[f.kind].color, fontWeight: 600, fontSize: 12 }}>
                      {KIND_META[f.kind].label}
                    </td>
                    <td>
                      <span className={`zone-dot ${f.zone}`}>
                        {f.zone === 'raw'
                          ? 'Raw'
                          : f.zone === 'saved'
                            ? 'Saved'
                            : f.zone === 'think'
                              ? 'Think'
                              : 'Deleted'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      {formatBytes(f.size)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                        <button
                          className="btn btn-icon btn-ghost"
                          style={{ width: 26, height: 26 }}
                          onClick={() => window.sift.quickLook(f.path)}
                          title="Quick Look"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          className="btn btn-icon btn-ghost"
                          style={{ width: 26, height: 26 }}
                          onClick={() => window.sift.revealInFinder(f.path)}
                          title="Reveal in Finder"
                        >
                          <FolderOpen size={13} />
                        </button>
                        {f.zone !== 'deleted' && (
                          <button
                            className="btn btn-icon btn-ghost"
                            style={{ width: 26, height: 26, color: 'var(--accent-delete)' }}
                            onClick={() => onQuickDelete(f)}
                            title="Move to _Deleted"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
