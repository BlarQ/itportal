'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn, formatDateTime, formatFileSize } from '@/lib/utils';
import type { TicketAttachment } from '@/types';

type PreviewKind = 'image' | 'pdf' | 'text' | 'other';

const MAX_TEXT_PREVIEW_CHARS = 500_000;
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;

function getPreviewKind(att: TicketAttachment): PreviewKind {
  const mime = (att.file_type || '').toLowerCase();
  const ext = att.file_name.toLowerCase().split('.').pop() || '';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
    return 'image';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime.startsWith('text/') || ['txt', 'csv', 'log'].includes(ext)) {
    return 'text';
  }
  return 'other';
}

function getFileTypeLabel(att: TicketAttachment): string {
  const ext = att.file_name.toLowerCase().split('.').pop() || '';
  switch (ext) {
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
      return `${ext.toUpperCase()} Image`;
    case 'pdf':
      return 'PDF Document';
    case 'csv':
      return 'CSV Spreadsheet';
    case 'xlsx':
    case 'xls':
      return 'Excel Workbook';
    case 'docx':
    case 'doc':
      return 'Word Document';
    case 'pptx':
      return 'PowerPoint Presentation';
    case 'txt':
      return 'Text File';
    case 'log':
      return 'Log File';
    default:
      return att.file_type || 'Attachment';
  }
}

function isSpreadsheetFile(att: TicketAttachment): boolean {
  const ext = att.file_name.toLowerCase().split('.').pop() || '';
  return ['xlsx', 'xls', 'csv'].includes(ext);
}

function AttachmentBadgeIcon({
  attachment,
  size = 'sm',
}: {
  attachment: TicketAttachment;
  size?: 'sm' | 'lg';
}) {
  const kind = getPreviewKind(attachment);
  const spreadsheet = isSpreadsheetFile(attachment);
  const boxClass = size === 'lg' ? 'w-14 h-14 rounded-xl' : 'w-10 h-10 rounded-md';
  const iconClass = size === 'lg' ? 'w-7 h-7' : 'w-4 h-4';

  if (kind === 'image') {
    return (
      <div
        className={cn(
          boxClass,
          'border border-sky-200 bg-sky-50 text-sky-700 flex items-center justify-center shrink-0'
        )}
      >
        <ImageIcon className={iconClass} />
      </div>
    );
  }
  if (kind === 'pdf') {
    return (
      <div
        className={cn(
          boxClass,
          'border border-rose-200 bg-rose-50 text-rose-700 flex items-center justify-center shrink-0'
        )}
      >
        <FileText className={iconClass} />
      </div>
    );
  }
  if (spreadsheet) {
    return (
      <div
        className={cn(
          boxClass,
          'border border-emerald-200 bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0'
        )}
      >
        <FileSpreadsheet className={iconClass} />
      </div>
    );
  }
  return (
    <div
      className={cn(
        boxClass,
        'border border-slate-200 bg-slate-100 text-slate-600 flex items-center justify-center shrink-0'
      )}
    >
      <FileText className={iconClass} />
    </div>
  );
}

export function TicketAttachmentsSection({
  attachments,
}: {
  attachments: TicketAttachment[];
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  /** null = Fit entire image inside the viewport at once; number = explicit zoom multiplier */
  const [zoomScale, setZoomScale] = useState<number | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const [textState, setTextState] = useState<{
    loading: boolean;
    content: string | null;
    truncated: boolean;
    error: string | null;
  }>({ loading: false, content: null, truncated: false, error: null });

  const activeAttachment =
    activeIndex !== null && activeIndex >= 0 && activeIndex < attachments.length
      ? attachments[activeIndex]
      : null;

  const activeKind = activeAttachment ? getPreviewKind(activeAttachment) : null;
  const canOpenInline =
    activeKind === 'image' || activeKind === 'pdf' || activeKind === 'text';

  function openPreview(index: number) {
    const target = attachments[index];
    if (!target) return;
    const kind = getPreviewKind(target);
    setZoomScale(null);
    setNaturalSize(null);
    setImageError(false);
    setImageLoading(kind === 'image');
    if (kind === 'text') {
      setTextState({ loading: true, content: null, truncated: false, error: null });
    } else {
      setTextState({ loading: false, content: null, truncated: false, error: null });
    }
    setActiveIndex(index);
  }

  function closePreview() {
    setActiveIndex(null);
    setZoomScale(null);
    setNaturalSize(null);
    setImageError(false);
    setImageLoading(false);
  }

  function goPrevious() {
    if (attachments.length <= 1 || activeIndex === null) return;
    const nextIdx = (activeIndex - 1 + attachments.length) % attachments.length;
    openPreview(nextIdx);
  }

  function goNext() {
    if (attachments.length <= 1 || activeIndex === null) return;
    const nextIdx = (activeIndex + 1) % attachments.length;
    openPreview(nextIdx);
  }

  function getDisplayedScale(): number {
    if (zoomScale !== null) return zoomScale;
    const img = previewImgRef.current;
    if (img && img.naturalWidth > 0 && img.clientWidth > 0) {
      return img.clientWidth / img.naturalWidth;
    }
    return 1;
  }

  function handleZoomIn() {
    const current = getDisplayedScale();
    const next = ZOOM_STEPS.find((step) => step > current + 0.04);
    setZoomScale(next ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  }

  function handleZoomOut() {
    const current = getDisplayedScale();
    const lower = [...ZOOM_STEPS].reverse().find((step) => step < current - 0.04);
    setZoomScale(lower ?? ZOOM_STEPS[0]);
  }

  function handleToggleFit() {
    setZoomScale((prev) => (prev === null ? 1 : null));
  }

  // Handle already-cached images when switching attachments
  useEffect(() => {
    if (!activeAttachment || activeKind !== 'image') return;
    const img = previewImgRef.current;
    if (!img || !img.complete || img.naturalWidth <= 0) return;

    const frame = window.requestAnimationFrame(() => {
      setImageLoading(false);
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeAttachment, activeKind]);

  // Lock page scroll & enable keyboard shortcuts while modal is open
  useEffect(() => {
    if (activeIndex === null) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setActiveIndex(null);
        setZoomScale(null);
        setNaturalSize(null);
        setImageError(false);
        setImageLoading(false);
      } else if (e.key === '0') {
        e.preventDefault();
        setZoomScale(null);
      } else if ((e.key === '+' || e.key === '=') && activeKind === 'image') {
        e.preventDefault();
        setZoomScale((prev) => {
          const img = previewImgRef.current;
          const current =
            prev !== null
              ? prev
              : img && img.naturalWidth > 0 && img.clientWidth > 0
                ? img.clientWidth / img.naturalWidth
                : 1;
          const next = ZOOM_STEPS.find((step) => step > current + 0.04);
          return next ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
        });
      } else if (e.key === '-' && activeKind === 'image') {
        e.preventDefault();
        setZoomScale((prev) => {
          const img = previewImgRef.current;
          const current =
            prev !== null
              ? prev
              : img && img.naturalWidth > 0 && img.clientWidth > 0
                ? img.clientWidth / img.naturalWidth
                : 1;
          const lower = [...ZOOM_STEPS].reverse().find((step) => step < current - 0.04);
          return lower ?? ZOOM_STEPS[0];
        });
      } else if (e.key === 'ArrowLeft' && attachments.length > 1 && activeIndex !== null) {
        e.preventDefault();
        const nextIdx = (activeIndex - 1 + attachments.length) % attachments.length;
        const target = attachments[nextIdx];
        if (!target) return;
        const kind = getPreviewKind(target);
        setZoomScale(null);
        setNaturalSize(null);
        setImageError(false);
        setImageLoading(kind === 'image');
        setTextState({
          loading: kind === 'text',
          content: null,
          truncated: false,
          error: null,
        });
        setActiveIndex(nextIdx);
      } else if (e.key === 'ArrowRight' && attachments.length > 1 && activeIndex !== null) {
        e.preventDefault();
        const nextIdx = (activeIndex + 1) % attachments.length;
        const target = attachments[nextIdx];
        if (!target) return;
        const kind = getPreviewKind(target);
        setZoomScale(null);
        setNaturalSize(null);
        setImageError(false);
        setImageLoading(kind === 'image');
        setTextState({
          loading: kind === 'text',
          content: null,
          truncated: false,
          error: null,
        });
        setActiveIndex(nextIdx);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, activeKind, attachments]);

  // Fetch plain-text / CSV / log file contents when previewing text files
  useEffect(() => {
    if (!activeAttachment || activeKind !== 'text') {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    fetch(`/api/attachments/${activeAttachment.id}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error('Could not load file contents.');
        }
        return res.text();
      })
      .then((rawText) => {
        if (cancelled) return;
        const truncated = rawText.length > MAX_TEXT_PREVIEW_CHARS;
        setTextState({
          loading: false,
          content: truncated ? rawText.slice(0, MAX_TEXT_PREVIEW_CHARS) : rawText,
          truncated,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setTextState({
          loading: false,
          content: null,
          truncated: false,
          error: 'Unable to load text preview. Use the Download button to save this file.',
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeAttachment, activeKind]);

  const modalContent =
    activeAttachment && activeIndex !== null ? (
      <div
        className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Viewing attachment ${activeAttachment.file_name}`}
        onClick={closePreview}
      >
        <div
          className="w-[96vw] h-[94vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <AttachmentBadgeIcon attachment={activeAttachment} />
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    {activeAttachment.file_name}
                  </h3>
                  {attachments.length > 1 && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600 shrink-0">
                      {activeIndex + 1} / {attachments.length}
                    </span>
                  )}
                </div>
                <p className="text-xs font-normal text-slate-500 truncate">
                  {getFileTypeLabel(activeAttachment)}
                  {naturalSize ? ` · ${naturalSize.width} × ${naturalSize.height} px` : ''} ·{' '}
                  {formatFileSize(activeAttachment.file_size)} · Uploaded by{' '}
                  {activeAttachment.uploader_name} · {formatDateTime(activeAttachment.created_at)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {attachments.length > 1 && (
                <div className="flex items-center gap-1 mr-1">
                  <button
                    type="button"
                    onClick={goPrevious}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors"
                    title="Previous attachment (Left Arrow)"
                    aria-label="Previous attachment"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors"
                    title="Next attachment (Right Arrow)"
                    aria-label="Next attachment"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {activeKind === 'image' && !imageError && (
                <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 overflow-hidden">
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={zoomScale !== null && zoomScale <= ZOOM_STEPS[0]}
                    className="p-1.5 hover:bg-slate-200/70 disabled:opacity-40 text-slate-700 transition-colors"
                    title="Zoom out (-)"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFit}
                    className={cn(
                      'px-2.5 py-1.5 border-x border-slate-200 text-xs font-semibold transition-colors inline-flex items-center gap-1',
                      zoomScale === null
                        ? 'bg-white text-slate-900'
                        : 'hover:bg-slate-200/70 text-slate-700'
                    )}
                    title={
                      zoomScale === null
                        ? 'Showing entire image (click for 100% actual pixels)'
                        : 'Click to fit entire image on screen (0)'
                    }
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{zoomScale === null ? 'Fit' : `${Math.round(zoomScale * 100)}%`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={
                      zoomScale !== null && zoomScale >= ZOOM_STEPS[ZOOM_STEPS.length - 1]
                    }
                    className="p-1.5 hover:bg-slate-200/70 disabled:opacity-40 text-slate-700 transition-colors"
                    title="Zoom in (+)"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {canOpenInline && (
                <a
                  href={`/api/attachments/${activeAttachment.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Tab</span>
                </a>
              )}

              <a
                href={`/api/attachments/${activeAttachment.id}?download=1`}
                download={activeAttachment.file_name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>

              <button
                type="button"
                onClick={closePreview}
                className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors"
                title="Close viewer (Esc)"
                aria-label="Close attachment preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Modal Preview Body */}
          <div
            className={cn(
              'flex-1 min-h-0 min-w-0 flex flex-col',
              activeKind === 'image'
                ? zoomScale === null
                  ? 'bg-slate-900 overflow-hidden p-3 sm:p-5'
                  : 'bg-slate-900 overflow-auto p-3 sm:p-5'
                : 'bg-slate-100 overflow-auto p-3 sm:p-5'
            )}
          >
            {activeKind === 'image' && (
              <div
                className={cn(
                  'relative flex flex-1 min-h-0 min-w-0',
                  zoomScale === null
                    ? 'w-full h-full items-center justify-center overflow-hidden'
                    : 'min-w-full min-h-full'
                )}
              >
                {imageLoading && !imageError && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-white border border-slate-200 shadow-xs text-xs font-normal text-slate-700">
                      <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                      <span>Loading image preview…</span>
                    </div>
                  </div>
                )}

                {imageError ? (
                  <div className="m-auto max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-900">
                      Unable to display image preview
                    </p>
                    <p className="text-xs font-normal text-slate-500">
                      The image could not be rendered inline. You can download it directly instead.
                    </p>
                    <div className="pt-1">
                      <a
                        href={`/api/attachments/${activeAttachment.id}?download=1`}
                        download={activeAttachment.file_name}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Image</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    key={activeAttachment.id}
                    ref={previewImgRef}
                    src={`/api/attachments/${activeAttachment.id}`}
                    alt={activeAttachment.file_name}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      setImageLoading(false);
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setNaturalSize({
                          width: img.naturalWidth,
                          height: img.naturalHeight,
                        });
                      }
                    }}
                    onError={() => {
                      setImageLoading(false);
                      setImageError(true);
                    }}
                    onClick={handleToggleFit}
                    style={
                      zoomScale !== null && naturalSize
                        ? {
                            width: `${Math.round(naturalSize.width * zoomScale)}px`,
                            height: `${Math.round(naturalSize.height * zoomScale)}px`,
                          }
                        : undefined
                    }
                    className={cn(
                      'block rounded-md bg-white shadow-2xl ring-1 ring-white/15 transition-opacity',
                      imageLoading ? 'opacity-0' : 'opacity-100',
                      zoomScale === null
                        ? 'max-w-full max-h-full w-auto h-auto object-contain cursor-zoom-in'
                        : 'max-w-none shrink-0 m-auto cursor-zoom-out'
                    )}
                  />
                )}
              </div>
            )}

            {activeKind === 'pdf' && (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                <iframe
                  key={activeAttachment.id}
                  src={`/api/attachments/${activeAttachment.id}`}
                  title={activeAttachment.file_name}
                  className="w-full flex-1 min-h-0 rounded-md border border-slate-200 bg-white"
                />
                <p className="shrink-0 text-xs font-normal text-slate-500 text-center">
                  If your browser blocks inline PDF viewing, use{' '}
                  <a
                    href={`/api/attachments/${activeAttachment.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    New Tab
                  </a>{' '}
                  or{' '}
                  <a
                    href={`/api/attachments/${activeAttachment.id}?download=1`}
                    download={activeAttachment.file_name}
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    Download
                  </a>
                  .
                </p>
              </div>
            )}

            {activeKind === 'text' && (
              <div className="flex-1 min-h-0 flex flex-col">
                {textState.loading ? (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-white border border-slate-200 shadow-xs text-xs font-normal text-slate-600">
                      <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                      <span>Loading file contents…</span>
                    </div>
                  </div>
                ) : textState.error ? (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-900">Preview Unavailable</p>
                      <p className="text-xs font-normal text-slate-500">{textState.error}</p>
                      <a
                        href={`/api/attachments/${activeAttachment.id}?download=1`}
                        download={activeAttachment.file_name}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download File</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 flex flex-col gap-2">
                    {textState.truncated && (
                      <div className="shrink-0 px-3 py-2 rounded-md bg-amber-50 border border-amber-200 text-xs font-normal text-amber-800">
                        Showing the first 500,000 characters. Download the file to view its complete contents.
                      </div>
                    )}
                    <pre className="w-full flex-1 min-h-0 overflow-auto rounded-md border border-slate-200 bg-white p-4 font-mono text-xs font-normal text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                      {textState.content || '(File is empty)'}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {activeKind === 'other' && (
              <div className="flex-1 flex items-center justify-center py-8">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3 shadow-xs">
                  <div className="flex justify-center">
                    <AttachmentBadgeIcon attachment={activeAttachment} size="lg" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900 break-all">
                      {activeAttachment.file_name}
                    </p>
                    <p className="text-xs font-normal text-slate-500">
                      {getFileTypeLabel(activeAttachment)} · {formatFileSize(activeAttachment.file_size)}
                    </p>
                  </div>
                  <p className="text-xs font-normal text-slate-600 leading-relaxed">
                    Direct in-browser preview is not supported for this document format. Download the
                    file to open it in its native application.
                  </p>
                  <div className="pt-2">
                    <a
                      href={`/api/attachments/${activeAttachment.id}?download=1`}
                      download={activeAttachment.file_name}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download File</span>
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Attachment Switcher (only when multiple attachments exist) */}
          {attachments.length > 1 && (
            <div className="shrink-0 px-4 py-2.5 border-t border-slate-200 bg-white flex items-center gap-2 overflow-x-auto">
              {attachments.map((att, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => openPreview(idx)}
                    className={cn(
                      'px-2.5 py-1.5 rounded-md border text-xs transition-colors shrink-0 max-w-[200px] truncate',
                      isCurrent
                        ? 'border-slate-900 bg-slate-900 text-white font-semibold'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-normal'
                    )}
                    title={att.file_name}
                  >
                    {att.file_name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    ) : null;

  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
        Supporting Attachments ({attachments.length})
      </h4>

      {attachments.length === 0 ? (
        <p className="text-xs font-normal text-slate-400">
          No attachments submitted with this ticket.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {attachments.map((att, index) => {
            const kind = getPreviewKind(att);
            const showThumb = kind === 'image' && !failedThumbIds[att.id];

            return (
              <div
                key={att.id}
                className="p-2.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors flex items-center justify-between gap-2.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => openPreview(index)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left group focus:outline-none"
                  title={`View ${att.file_name}`}
                >
                  {showThumb ? (
                    <div className="w-10 h-10 rounded-md overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/attachments/${att.id}`}
                        alt={att.file_name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        onError={() =>
                          setFailedThumbIds((prev) => ({ ...prev, [att.id]: true }))
                        }
                      />
                    </div>
                  ) : (
                    <AttachmentBadgeIcon attachment={att} />
                  )}

                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 group-hover:text-sky-700 truncate transition-colors">
                      {att.file_name}
                    </p>
                    <p className="text-xs font-normal text-slate-500 truncate">
                      {formatFileSize(att.file_size)} · {att.uploader_name}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openPreview(index)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-700 text-xs font-semibold transition-colors"
                    title={`View ${att.file_name}`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>

                  <a
                    href={`/api/attachments/${att.id}?download=1`}
                    download={att.file_name}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors"
                    title={`Download ${att.file_name}`}
                    aria-label={`Download ${att.file_name}`}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Render viewer directly into document.body so it always fits the full viewport */}
      {modalContent && typeof document !== 'undefined'
        ? createPortal(modalContent, document.body)
        : null}
    </div>
  );
}
