import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Music,
  Image as ImageIcon,
  Archive,
  File,
  Eye,
  ExternalLink,
  FolderOpen,
  ZoomIn,
  ZoomOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FileItem } from '../types';
import { formatBytes, formatDate, KIND_META } from '../utils/format';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import ePub from 'epubjs';

const QL_THUMB_EXTS = new Set([
  '.pages', '.numbers', '.key', '.pptx', '.ppt', '.doc', '.odt', '.odp', '.rtf',
]);
const SHEET_EXTS = new Set(['.xlsx', '.xls', '.ods']);

interface FilePreviewProps {
  file: FileItem;
  mediaToggleSignal: number;
}

export const FilePreview: React.FC<FilePreviewProps> = ({ file, mediaToggleSignal }) => {
  const [textData, setTextData] = useState<{ content: string; truncated: boolean } | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [docHtml, setDocHtml] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const epubContainerRef = useRef<HTMLDivElement | null>(null);
  const lastSignalRef = useRef<number>(mediaToggleSignal);

  useEffect(() => {
    setImageError(false);
    setZoomed(false);
    setTextData(null);
    setTextError(null);
    setDocHtml(null);
    setDocError(null);
    setIsPlaying(false);

    if (file.kind === 'text') {
      let cancelled = false;
      window.sift
        .readTextPreview(file.path)
        .then((res) => {
          if (!cancelled) setTextData(res);
        })
        .catch((err) => {
          if (!cancelled) setTextError(String(err));
        });
      return () => {
        cancelled = true;
      };
    }

    if (file.kind === 'document') {
      const ext = file.ext.toLowerCase();
      let cancelled = false;

      if (ext === '.docx' || SHEET_EXTS.has(ext)) {
        fetch(file.mediaUrl)
          .then((r) => r.arrayBuffer())
          .then(async (buf) => {
            if (cancelled) return;
            if (ext === '.docx') {
              const res = await mammoth.convertToHtml({ arrayBuffer: buf });
              if (!cancelled) setDocHtml(res.value || '<p>(Empty document)</p>');
            } else {
              const wb = XLSX.read(buf, { type: 'array' });
              const sheetsHtml = wb.SheetNames.slice(0, 3)
                .map((name) => `<h4>${name}</h4>${XLSX.utils.sheet_to_html(wb.Sheets[name])}`)
                .join('');
              if (!cancelled) setDocHtml(sheetsHtml || '<p>(Empty spreadsheet)</p>');
            }
          })
          .catch((err) => {
            if (!cancelled) setDocError(String(err));
          });
        return () => {
          cancelled = true;
        };
      }

      if (ext === '.epub' && epubContainerRef.current) {
        const container = epubContainerRef.current;
        container.innerHTML = '';
        let rendition: ReturnType<ReturnType<typeof ePub>['renderTo']> | null = null;
        fetch(file.mediaUrl)
          .then((r) => r.arrayBuffer())
          .then((buf) => {
            if (cancelled) return;
            const book = ePub(buf);
            rendition = book.renderTo(container, { width: '100%', height: '100%' });
            rendition.display();
          })
          .catch((err) => {
            if (!cancelled) setDocError(String(err));
          });
        return () => {
          cancelled = true;
          try {
            rendition?.destroy();
          } catch {
            // ignore
          }
        };
      }
    }
  }, [file.path, file.kind, file.ext, file.mediaUrl]);

  useEffect(() => {
    if (mediaToggleSignal === lastSignalRef.current) return;
    lastSignalRef.current = mediaToggleSignal;

    if (file.kind === 'video' && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
    } else if (file.kind === 'audio' && audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    } else {
      window.sift.quickLook(file.path);
    }
  }, [mediaToggleSignal, file.kind, file.path]);

  const stopDrag = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  if (file.kind === 'image' && !imageError) {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          background: 'var(--bg-media)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <img
          src={file.mediaUrl}
          alt={file.name}
          draggable={false}
          onError={() => setImageError(true)}
          style={{
            maxWidth: zoomed ? 'none' : '100%',
            maxHeight: zoomed ? 'none' : '100%',
            width: zoomed ? '145%' : 'auto',
            height: zoomed ? 'auto' : 'auto',
            objectFit: 'contain',
            transition: 'transform 0.2s ease',
            pointerEvents: 'none',
          }}
        />
        <div
          onPointerDown={stopDrag}
          style={{
            position: 'absolute',
            bottom: 12,
            right: 12,
            display: 'flex',
            gap: 6,
          }}
        >
          <button
            className="btn btn-icon"
            style={{
              background: 'rgba(20,20,24,0.72)',
              color: '#fff',
              borderColor: 'rgba(255,255,255,0.16)',
            }}
            onClick={() => setZoomed((z) => !z)}
            title={zoomed ? 'Fit to card' : 'Zoom in'}
          >
            {zoomed ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
          </button>
          <button
            className="btn btn-icon"
            style={{
              background: 'rgba(20,20,24,0.72)',
              color: '#fff',
              borderColor: 'rgba(255,255,255,0.16)',
            }}
            onClick={() => window.sift.quickLook(file.path)}
            title="macOS Quick Look"
          >
            <Eye size={15} />
          </button>
        </div>
      </div>
    );
  }

  if (file.kind === 'video') {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          background: '#050507',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <video
          ref={videoRef}
          key={file.path}
          src={file.mediaUrl}
          controls
          muted={muted}
          playsInline
          tabIndex={-1}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            // Only block card-drag in the bottom native controls bar so the video body remains swipeable
            if (rect.bottom - e.clientY <= 68) {
              e.stopPropagation();
            }
          }}
          onPointerUp={(e) => e.currentTarget.blur()}
          onSeeked={(e) => e.currentTarget.blur()}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            outline: 'none',
          }}
        />
        <button
          onPointerDown={stopDrag}
          onClick={() => setMuted((m) => !m)}
          className="btn btn-icon"
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'rgba(20,20,24,0.72)',
            color: '#fff',
            borderColor: 'rgba(255,255,255,0.16)',
          }}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
      </div>
    );
  }

  if (file.kind === 'audio') {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
          gap: 20,
          background:
            'radial-gradient(circle at 50% 35%, rgba(255, 149, 0, 0.14), transparent 65%)',
        }}
      >
        <div
          style={{
            width: 88,
            height: 88,
            borderRadius: 24,
            background: 'rgba(255, 149, 0, 0.16)',
            color: '#FF9500',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: isPlaying ? '0 0 0 12px rgba(255, 149, 0, 0.09)' : 'none',
            transition: 'box-shadow 0.3s ease',
          }}
        >
          <Music size={40} />
        </div>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4, wordBreak: 'break-word' }}>
            {file.name}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {file.ext.toUpperCase().replace('.', '')} Audio · {formatBytes(file.size)} · Press Space
            to Play/Pause
          </div>
        </div>
        <audio
          ref={audioRef}
          key={file.path}
          src={file.mediaUrl}
          controls
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onPointerDown={stopDrag}
          style={{ width: '100%', maxWidth: 460 }}
        />
      </div>
    );
  }

  if (file.kind === 'pdf') {
    return (
      <div
        onPointerDown={stopDrag}
        style={{ width: '100%', height: '100%', position: 'relative', background: '#525659' }}
      >
        <iframe
          key={file.path}
          src={`${file.mediaUrl}#toolbar=1&navpanes=0`}
          title={file.name}
          style={{ width: '100%', height: '100%', border: 'none' }}
        />
      </div>
    );
  }

  if (file.kind === 'text') {
    return (
      <div
        onPointerDown={stopDrag}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-surface)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '8px 14px',
            borderBottom: '1px solid var(--border-hairline)',
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>Text / Code Preview ({file.ext || 'plain'})</span>
          {textData?.truncated && <span>Showing first 64 KB</span>}
        </div>
        <pre
          style={{
            flex: 1,
            overflow: 'auto',
            padding: 16,
            fontFamily: 'var(--font-mono)',
            fontSize: 12.5,
            lineHeight: 1.55,
            color: 'var(--text-primary)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            userSelect: 'text',
          }}
        >
          {textError ? `Unable to preview: ${textError}` : textData ? textData.content : 'Loading…'}
        </pre>
      </div>
    );
  }

  if (file.kind === 'document') {
    const ext = file.ext.toLowerCase();

    if (ext === '.docx' || SHEET_EXTS.has(ext)) {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg-surface)',
          }}
        >
          <div
            style={{
              padding: '8px 14px',
              borderBottom: '1px solid var(--border-hairline)',
              fontSize: 12,
              color: 'var(--text-secondary)',
            }}
          >
            Document Preview ({file.ext})
          </div>
          <div
            style={{
              flex: 1,
              overflow: 'auto',
              padding: 20,
              color: 'var(--text-primary)',
              fontSize: 13.5,
              lineHeight: 1.6,
              userSelect: 'text',
            }}
            dangerouslySetInnerHTML={{
              __html: docError
                ? `<p>Unable to preview: ${docError}</p>`
                : docHtml ?? '<p>Loading…</p>',
            }}
          />
        </div>
      );
    }

    if (ext === '.epub') {
      return (
        <div style={{ width: '100%', height: '100%', background: '#fff', position: 'relative' }}>
          {docError ? (
            <div style={{ padding: 24, color: '#333' }}>Unable to preview EPUB: {docError}</div>
          ) : (
            <div ref={epubContainerRef} style={{ width: '100%', height: '100%' }} />
          )}
        </div>
      );
    }

    if (QL_THUMB_EXTS.has(ext) && !imageError) {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--bg-media)',
          }}
        >
          <img
            src={file.mediaUrl}
            alt={file.name}
            onError={() => setImageError(true)}
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
          />
        </div>
      );
    }
  }

  // Fallback / Generic / Office / Archive / Unsupported Image (HEIC/RAW)
  const meta = KIND_META[file.kind];
  const IconComp =
    file.kind === 'image'
      ? ImageIcon
      : file.kind === 'document'
        ? FileText
        : file.kind === 'archive'
          ? Archive
          : File;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        gap: 16,
        textAlign: 'center',
      }}
    >
      <div
        style={{
          width: 82,
          height: 82,
          borderRadius: 22,
          background: `${meta.color}1A`,
          color: meta.color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <IconComp size={38} />
      </div>

      <div style={{ maxWidth: 460 }}>
        <div
          style={{
            display: 'inline-block',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            padding: '3px 9px',
            borderRadius: 99,
            background: `${meta.color}1F`,
            color: meta.color,
            marginBottom: 8,
          }}
        >
          {file.ext ? file.ext.replace('.', '') : meta.label}
        </div>
        <h3 style={{ fontSize: 17, fontWeight: 600, marginBottom: 6, wordBreak: 'break-word' }}>
          {file.name}
        </h3>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {formatBytes(file.size)} · Modified {formatDate(file.mtimeMs)}
        </p>
      </div>

      <div onPointerDown={stopDrag} style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <button className="btn btn-primary" onClick={() => window.sift.quickLook(file.path)}>
          <Eye size={14} />
          Quick Look
        </button>
        <button className="btn" onClick={() => window.sift.openExternal(file.path)}>
          <ExternalLink size={14} />
          Open App
        </button>
        <button className="btn" onClick={() => window.sift.revealInFinder(file.path)}>
          <FolderOpen size={14} />
          Finder
        </button>
      </div>
    </div>
  );
};
