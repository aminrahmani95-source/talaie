import React, { useMemo, useState } from 'react';
import {
  X,
  FileOutput,
  Share2,
  Download,
  Printer,
  ShieldCheck,
  Lock,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import type { CeoDirective, Project, Ticket, User } from '../../types';
import { Portal } from '../ui/Portal';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { triggerToast } from '../Toast';
import { getDisplayName } from '../../utils/technicianName';
import { getUserDisplayTitle } from '../../utils/roleLabels';
import { toPersianDigits } from '../../utils/jalali';
import { getCombinedProjectPhotos } from '../../utils/workPhases';
import {
  DEFAULT_CLIENT_GREETING,
  buildCeoReportPayload,
  printCeoReportHtml,
  renderCeoReportPngBlob,
  type CeoReportAudience,
} from '../../utils/ceoClientReport';

interface Props {
  project: Project;
  currentUser: User;
  tickets?: Ticket[];
  directives?: CeoDirective[];
  onClose: () => void;
}

export const CeoClientReportModal: React.FC<Props> = ({
  project,
  currentUser,
  tickets = [],
  directives = [],
  onClose,
}) => {
  useEscapeKey(onClose);

  const [audience, setAudience] = useState<CeoReportAudience>('CLIENT');
  const [issuerName, setIssuerName] = useState(() => getDisplayName(currentUser.name || 'مدیریت عامل'));
  const [issuerTitle, setIssuerTitle] = useState(() => `${getUserDisplayTitle(currentUser)} گالری طلایی`);
  const [customNote, setCustomNote] = useState(DEFAULT_CLIENT_GREETING);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [busyMode, setBusyMode] = useState<'share' | 'download' | 'pdf' | null>(null);

  const availablePhotosCount = useMemo(() => {
    const combined = getCombinedProjectPhotos(project);
    return (combined.afterPhotos?.length || 0) + (combined.beforePhotos?.length || 0);
  }, [project]);

  const previewPayload = useMemo(
    () =>
      buildCeoReportPayload({
        project,
        tickets,
        directives,
        audience,
        issuerName,
        issuerTitle,
        customNote,
        includePhotos,
      }),
    [project, tickets, directives, audience, issuerName, issuerTitle, customNote, includePhotos]
  );

  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const makeFileName = () => {
    const safeCode = (project.code || 'project').replace(/[^a-zA-Z0-9_-]/g, '');
    const suffix = audience === 'CLIENT' ? 'client-report' : 'internal-report';
    return `talaei-${safeCode}-${suffix}.png`;
  };

  const handleDownloadPng = async () => {
    setBusyMode('download');
    try {
      const blob = await renderCeoReportPngBlob({
        project,
        tickets,
        directives,
        audience,
        issuerName,
        issuerTitle,
        customNote,
        includePhotos,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = makeFileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      triggerToast('success', 'تصویر گزارش باکیفیت آماده و دانلود شد.');
    } catch {
      triggerToast('error', 'خطا در تولید تصویر گزارش. لطفاً دوباره تلاش کنید.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleSharePng = async () => {
    setBusyMode('share');
    try {
      const blob = await renderCeoReportPngBlob({
        project,
        tickets,
        directives,
        audience,
        issuerName,
        issuerTitle,
        customNote,
        includePhotos,
      });
      const file = new File([blob], makeFileName(), { type: 'image/png' });
      const navAny = navigator as any;
      if (navAny.canShare && navAny.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${previewPayload.reportTitle} — ${previewPayload.customerName}`,
          text: `${previewPayload.reportTitle} (${previewPayload.projectCode})`,
        });
      } else {
        // Fallback به دانلود در صورت پشتیبانی نکردن مرورگر از اشتراک فایل
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = makeFileName();
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2500);
        triggerToast('info', 'مرورگر اشتراک مستقیم فایل را پشتیبانی نکرد؛ تصویر دانلود شد.');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        triggerToast('error', 'اشتراک‌گذاری انجام نشد. می‌توانید گزینه دانلود تصویر را بزنید.');
      }
    } finally {
      setBusyMode(null);
    }
  };

  const handlePrintPdf = async () => {
    setBusyMode('pdf');
    try {
      const ok = await printCeoReportHtml({
        project,
        tickets,
        directives,
        audience,
        issuerName,
        issuerTitle,
        customNote,
        includePhotos,
      });
      if (!ok) {
        triggerToast('error', 'پنجره چاپ باز نشد. لطفاً دوباره امتحان کنید.');
      }
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="خروجی گزارش رسمی مدیرعامل"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="my-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-brand/30 bg-surface shadow-2xl">
          {/* سربرگ مودال */}
          <div className="flex items-center justify-between gap-3 border-b border-line bg-sunken px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-brand/30 bg-brand/12 text-brand-ink">
                <FileOutput className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">خروجی گزارش رسمی به نام شما</h2>
                <p className="text-xs text-ink-3 mt-0.5">
                  {project.customerName || project.title} · <span className="font-mono text-brand-ink">{project.code}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="rounded-xl p-2 text-ink-3 hover:bg-hover hover:text-ink transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="max-h-[78vh] overflow-y-auto p-5 space-y-5">
            {/* انتخاب نوع نسخه */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-ink-2">مخاطب گزارش را انتخاب کنید</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAudience('CLIENT')}
                  className={`rounded-2xl border p-3.5 text-right transition cursor-pointer ${
                    audience === 'CLIENT'
                      ? 'border-brand bg-brand/12 ring-1 ring-brand/40'
                      : 'border-line bg-sunken hover:bg-hover/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">نسخه رسمی برای کارفرما</span>
                    <ShieldCheck className={`w-4 h-4 ${audience === 'CLIENT' ? 'text-brand-ink' : 'text-ink-3'}`} />
                  </div>
                  <p className="text-[11px] text-ink-3 mt-1 leading-relaxed">
                    تمیز و رسمی · تیکت‌ها، ایرادات و دستورات داخلی نمایش داده نمی‌شوند.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAudience('INTERNAL')}
                  className={`rounded-2xl border p-3.5 text-right transition cursor-pointer ${
                    audience === 'INTERNAL'
                      ? 'border-brand bg-brand/12 ring-1 ring-brand/40'
                      : 'border-line bg-sunken hover:bg-hover/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">نسخه کامل داخلی</span>
                    <Lock className={`w-4 h-4 ${audience === 'INTERNAL' ? 'text-brand-ink' : 'text-ink-3'}`} />
                  </div>
                  <p className="text-[11px] text-ink-3 mt-1 leading-relaxed">
                    شامل تمام جزئیات، تیکت‌ها، توقف‌ها و دستورات مدیریتی برای جلسات داخلی.
                  </p>
                </button>
              </div>
            </div>

            {/* امضای مدیرعامل */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-ink-2 mb-1.5">نام امضاکننده در پایین گزارش</label>
                <input
                  type="text"
                  value={issuerName}
                  onChange={(e) => setIssuerName(e.target.value)}
                  className="w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-2 mb-1.5">عنوان / سمت رسمی</label>
                <input
                  type="text"
                  value={issuerTitle}
                  onChange={(e) => setIssuerTitle(e.target.value)}
                  className="w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            {/* پیام کوتاه به کارفرما */}
            <div>
              <label className="block text-xs font-bold text-ink-2 mb-1.5">پیام کوتاه پیوست (اختیاری)</label>
              <textarea
                rows={2}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="مثلاً: کارفرمای گرامی، گزارش پیشرفت پروژه تقدیم حضور می‌گردد."
                className="w-full rounded-xl border border-line-strong bg-sunken px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none resize-none"
              />
            </div>

            {/* تیک عکس‌ها */}
            <label className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-sunken px-4 py-3 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <ImageIcon className="w-4 h-4 text-brand-ink" />
                <div>
                  <span className="text-xs sm:text-sm font-bold text-ink block">نمایش تصاویر پروژه در گزارش</span>
                  <span className="text-[11px] text-ink-3">
                    {availablePhotosCount > 0
                      ? `${toPersianDigits(availablePhotosCount)} تصویر موجود (تا ۴ تصویر برگزیده در خروجی)`
                      : 'هنوز تصویری برای این پروژه ثبت نشده است'}
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={includePhotos && availablePhotosCount > 0}
                disabled={availablePhotosCount === 0}
                onChange={(e) => setIncludePhotos(e.target.checked)}
                className="h-5 w-5 accent-brand cursor-pointer"
              />
            </label>

            {/* خلاصه محتوای آماده خروجی */}
            <div className="rounded-2xl border border-brand/25 bg-brand/5 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-brand-ink">
                <CheckCircle2 className="w-4 h-4" />
                <span>محتوای آماده در خروجی:</span>
              </div>
              <p className="text-ink-2 leading-relaxed">
                سربرگ رسمی گالری طلایی · وضعیت ({previewPayload.statusLabel}) ·{' '}
                {toPersianDigits(previewPayload.installations.length)} گزارش نصب ·{' '}
                {includePhotos && availablePhotosCount > 0
                  ? `${toPersianDigits(previewPayload.photoSources.length)} تصویر مستند`
                  : 'بدون تصویر'}{' '}
                · امضای «{previewPayload.issuerName} — {previewPayload.issuerTitle}».
              </p>
            </div>

            {/* دکمه‌های خروجی */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {canWebShare && (
                <button
                  type="button"
                  disabled={busyMode !== null}
                  onClick={handleSharePng}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-brand hover:bg-brand-hover text-on-brand px-4 py-3.5 text-sm font-bold transition shadow-md cursor-pointer disabled:opacity-60"
                >
                  {busyMode === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                  <span>ارسال مستقیم تصویر در واتساپ / تلگرام</span>
                </button>
              )}

              <button
                type="button"
                disabled={busyMode !== null}
                onClick={handleDownloadPng}
                className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60 ${
                  canWebShare
                    ? 'border border-line-strong bg-raised text-ink hover:bg-hover'
                    : 'bg-brand hover:bg-brand-hover text-on-brand shadow-md'
                }`}
              >
                {busyMode === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>دانلود تصویر آماده ارسال (PNG)</span>
              </button>

              <button
                type="button"
                disabled={busyMode !== null}
                onClick={handlePrintPdf}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-brand/35 bg-brand/12 text-brand-ink hover:bg-brand/20 px-4 py-3 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60"
              >
                {busyMode === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                <span>چاپ / ذخیره PDF رسمی A4</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
};
