import { BucketNode, FileKind } from '../types';

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(Math.abs(bytes)) / Math.log(k));
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function flattenBuckets(nodes: BucketNode[], depth = 0): Array<BucketNode & { depth: number }> {
  const out: Array<BucketNode & { depth: number }> = [];
  for (const node of nodes) {
    out.push({ ...node, depth });
    if (node.children.length > 0) {
      out.push(...flattenBuckets(node.children, depth + 1));
    }
  }
  return out;
}

export const KIND_META: Record<FileKind, { label: string; color: string }> = {
  image: { label: 'Images', color: '#007AFF' },
  video: { label: 'Videos', color: '#AF52DE' },
  audio: { label: 'Audio', color: '#FF9500' },
  pdf: { label: 'PDFs', color: '#FF3B30' },
  text: { label: 'Text & Code', color: '#34C759' },
  document: { label: 'Documents', color: '#5856D6' },
  archive: { label: 'Archives', color: '#8E8E93' },
  other: { label: 'Other', color: '#64748B' },
};
