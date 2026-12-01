import React, { useRef, useState } from 'react';
import { Portal } from './ui/Portal';
import { ProposalImage } from '../types';
import { X, ZoomIn, ZoomOut, RotateCcw, Download, FileText, Loader2 } from 'lucide-react';
import { toPersianDigits } from '../utils/jalali';
import { CloudImage } from './common/CloudImage';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { SupabaseSyncService } from '../utils/supabase';
import { looksLikeHeic } from '../utils/imageCompressor';
import { triggerToast } from './Toast';

interface Props {
  images: ProposalImage[];
  projectTitle: string;
  onClose: () => void;
}

const MIN_SCALE = 0.6;
const MAX_SCALE = 4;

export const ProposalViewerModal: React.FC<Props> = ({ images, projectTitle, onClose }) => {
  useEscapeKey(onClose);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [isDownloading, setIsDownloading] = useState(false);
  const pinchRef = useRef<{ dist: number; startScale: number } | null>(null);

  const validImages = (images || []).filter((img) => Boolean(img && img.url && img.url.trim() !== ''));

  if (!validImages || validImages.length === 0) {
    return (
      <Portal>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="empty-proposal-title"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="bg-surface rounded-lg p-6 sm:p-8 max-w-md w-full text-center shadow-2xl border border-line">
            <div className="w-14 h-14 rounded-md bg-raised border border-line flex items-center justify-center mx-auto mb-4 text-brand-ink">
              <FileText className="w-7 h-7" aria-hidden="true" />
            </div>
            <h3 id="empty-proposal-title" className="text-base sm:text-lg font-bold text-ink">
              تصویر پروپوزال ثبت نشده است
            </h3>
            <p className="text-xs text-ink-2 mt-2 leading-relaxed">
              هنوز برای این پروژه عکسی از برگه فروش، نقشه‌ها یا مشخصات فنی ضمیمه نشده است.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 min-h-[44px] px-6 py-2.5 bg-brand hover:bg-brand-hover text-on-brand font-bold rounded-md transition w-full text-xs active:scale-[0.98] cursor-pointer"
            >
              بستن پنجره
            </button>
          </div>
        </div>
      </Portal>
    );
  }

  const current = validImages[selectedIndex] || validImages[0];

  const clampScale = (next: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(next.toFixed(2))));
  const handleZoomIn = () => setScale((s) => clampScale(s + 0.4));
  const handleZoomOut = () => setScale((s) => clampScale(s - 0.4));
  const handleResetZoom = () => setScale(1);

  const handleWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setScale((s) => clampScale(s + delta));
  };

  const handleTouchStart: React.TouchEventHandler<HTMLDivElement> = (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { dist: Math.hypot(dx, dy), startScale: scale };
    }
  };

  const handleTouchMove: React.TouchEventHandler<HTMLDivElement> = (e) => {
    if (e.touches.length === 2 && pinchRef.current && pinchRef.current.dist > 0) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const ratio = Math.hypot(dx, dy) / pinchRef.current.dist;
      setScale(clampScale(pinchRef.current.startScale * ratio));
    }
  };

  const handleTouchEnd: React.TouchEventHandler<HTMLDivElement> = (e) => {
    if (e.touches.length < 2) pinchRef.current = null;
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const raw = current.url.trim();
      const needsSigned =
        !raw.startsWith('data:') &&
        !raw.startsWith('blob:') &&
        (!(raw.startsWith('http://') || raw.startsWith('https://')) || raw.includes('talaie-photos'));
      const url = needsSigned ? await SupabaseSyncService.getSignedPhotoUrl(raw) : raw;
      if (!url) throw new Error('آدرس عکس در دسترس نیست.');

      const res = await fetch(url);
      if (!res.ok) throw new Error(`خطای دریافت فایل (${res.status})`);
      let blob = await res.blob();
      if (await looksLikeHeic(blob)) {
        const { heicTo } = await import('heic-to');
        blob = await heicTo({ blob, type: 'image/jpeg', quality: 0.9 });
      }
      const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
      const safeTitle = (current.title || `proposal-${selectedIndex + 1}`).replace(/[\\/:*?"<>|]+/g, '-');
      const filename = /\.(jpe?g|png|webp)$/i.test(safeTitle) ? safeTitle : `${safeTitle}.${ext}`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (err: any) {
      triggerToast('error', err?.message || 'دانلود تصویر ناموفق بود. اتصال اینترنت را بررسی کنید.');
    } finally {
      setIsDownloading(false);
    }
  };

  const zoomPercent = Math.round(scale * 100);

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="proposal-viewer-title"
        className="fixed inset-0 z-[70] flex flex-col bg-black/90 backdrop-blur-md text-white"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-canvas border-b border-line select-none shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-md bg-raised text-brand-ink border border-brand/30 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="proposal-viewer-title" className="font-bold text-sm sm:text-base text-ink truncate">
                {current.title || 'برگه پروپوزال و نقشه فنی'}
              </h2>
              <p className="text-xs text-brand-ink truncate max-w-[140px] sm:max-w-md mt-0.5">
                {projectTitle}
              </p>
            </div>
          </div>

          {/* Zoom & Action Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-md bg-sunken border border-line text-xs font-mono text-ink-2 ml-1 tabular-nums">
              {toPersianDigits(zoomPercent)}٪
            </div>

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={scale >= MAX_SCALE}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md bg-raised hover:bg-hover text-ink-2 hover:text-ink transition cursor-pointer disabled:opacity-40"
              aria-label="بزرگ‌نمایی تصویر"
              title="بزرگ‌نمایی"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={scale <= MIN_SCALE}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md bg-raised hover:bg-hover text-ink-2 hover:text-ink transition cursor-pointer disabled:opacity-40"
              aria-label="کوچک‌نمایی تصویر"
              title="کوچک‌نمایی"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md bg-raised hover:bg-hover text-ink-2 hover:text-ink transition cursor-pointer"
              aria-label="اندازه عادی تصویر"
              title="اندازه عادی (100%)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="min-w-[40px] min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-md bg-brand/15 hover:bg-brand/25 text-brand-ink border border-brand/30 transition cursor-pointer disabled:opacity-50 text-xs font-bold"
              aria-label="دانلود تصویر پروپوزال"
              title="دانلود تصویر"
            >
              {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span className="hidden sm:inline">دانلود</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md bg-rose-600/80 hover:bg-rose-600 text-white transition mr-0.5 cursor-pointer"
              aria-label="بستن پیش‌نمایش"
              title="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Preview Area: m-auto centers small images and keeps all 4 edges scrollable when zoomed */}
        <div
          className="flex-1 overflow-auto flex p-4 bg-canvas touch-pan-x touch-pan-y"
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <CloudImage
            src={current.url}
            alt={current.title || 'تصویر پروپوزال گالری طلایی'}
            onClick={() => setScale((s) => (s === 1 ? 2 : 1))}
            style={
              scale === 1
                ? { maxWidth: '95vw', maxHeight: 'calc(100vh - 11rem)', width: 'auto', height: 'auto' }
                : { width: `${Math.round(scale * 100)}%`, maxWidth: 'none', maxHeight: 'none', height: 'auto' }
            }
            className={`m-auto rounded-md shadow-2xl object-contain bg-white select-none transition-all duration-150 ${
              scale > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
            }`}
          />
        </div>

        {/* Bottom Thumbnail Bar (if multiple images) */}
        {validImages.length > 1 && (
          <div className="flex items-center justify-center gap-3 p-3 bg-canvas border-t border-line overflow-x-auto shrink-0">
            {validImages.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                onClick={() => {
                  setSelectedIndex(idx);
                  setScale(1);
                }}
                aria-label={`نمایش صفحه ${toPersianDigits(idx + 1)}`}
                className={`relative rounded-md overflow-hidden border-2 transition min-w-[64px] min-h-[64px] cursor-pointer ${
                  selectedIndex === idx
                    ? 'border-brand ring-1 ring-brand/50 opacity-100'
                    : 'border-line opacity-60 hover:opacity-90'
                }`}
              >
                <CloudImage src={img.url} alt="" className="w-16 h-16 object-cover" />
                <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[11px] text-center text-white py-0.5 font-bold">
                  صفحه {toPersianDigits(idx + 1)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Portal>
  );
};
