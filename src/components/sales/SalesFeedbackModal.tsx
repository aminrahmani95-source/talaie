import React, { useState } from 'react';
import { Camera, Loader2, Send, Upload } from 'lucide-react';
import type { Project } from '../../types';
import { Sheet } from '../ui/Sheet';
import { CloudImage } from '../common/CloudImage';
import { compressImageFile, snapshotImageFiles } from '../../utils/imageCompressor';
import {
  SALES_FEEDBACK_KINDS,
  type SalesFeedbackInput,
  type SalesFeedbackKind,
  validateSalesFeedback,
} from '../../utils/salesFeedback';

interface Props {
  project: Project;
  onClose: () => void;
  /** true یعنی ثبت شد */
  onSubmit: (input: SalesFeedbackInput) => Promise<boolean>;
}

/** کارشناس فروش: بازخورد یا ایرادی که کارفرما بعد از تحویل کار گفته، برای مدیریت ثبت می‌شود */
export const SalesFeedbackModal: React.FC<Props> = ({ project, onClose, onSubmit }) => {
  const [kind, setKind] = useState<SalesFeedbackKind>('ISSUE');
  const [description, setDescription] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setProcessing(true);
    try {
      const snapped = await snapshotImageFiles(Array.from(files).slice(0, 4));
      for (const f of snapped) {
        try {
          const c = await compressImageFile(f, 1280, 1280, 0.75);
          setPhotos((p) => [...p, c].slice(0, 4));
        } catch {
          setError('یکی از عکس‌ها آماده نشد؛ دوباره امتحان کنید.');
        }
      }
    } finally {
      setProcessing(false);
      e.target.value = '';
    }
  };

  const submit = async () => {
    const input: SalesFeedbackInput = { kind, description, urgent, photos };
    const err = validateSalesFeedback(input);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (await onSubmit(input)) onClose();
      else setError('ثبت بازخورد انجام نشد؛ لطفاً دوباره تلاش کنید.');
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت بازخورد کارفرما.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="بازخورد یا ایراد کارفرما"
      subtitle={`${project.code} · ${project.title}`}
      size="lg"
      footer={
        <div className="flex gap-2 w-full">
          <button
            type="button"
            onClick={submit}
            disabled={busy || processing}
            className="flex-1 min-h-[48px] rounded-xl bg-brand text-[#14110B] font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            ارسال برای مدیریت
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 min-h-[48px] rounded-xl border border-line bg-surface text-ink-2 font-bold text-sm cursor-pointer"
          >
            انصراف
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-ink-2 leading-relaxed">
          هر چیزی که کارفرما بعد از نصب درباره‌ی این پروژه گفته را بنویسید. برای مدیریت تیکت ثبت می‌شود و هر اقدامی لازم باشد
          (مثلاً اعزام اکیپ) از همان‌جا انجام می‌شود. نتیجه را در گزارش همین پروژه می‌بینید.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {SALES_FEEDBACK_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`text-right p-3 rounded-xl border cursor-pointer ${
                kind === k.id ? 'border-brand bg-brand/10' : 'border-line bg-surface hover:border-line-strong'
              }`}
            >
              <span className="block text-sm font-bold text-ink">{k.label}</span>
              <span className="block text-[11px] text-ink-3 mt-0.5 leading-relaxed">{k.hint}</span>
            </button>
          ))}
        </div>
        <label className="block">
          <span className="block text-xs font-bold text-ink-2 mb-1">شرح (چه گفته و کجای کار) *</span>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3 rounded-lg border border-line bg-canvas text-ink text-sm"
            placeholder="مثلاً: موتور شید اتاق خواب از دیروز با ریموت بالا نمی‌رود"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-bold cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="w-5 h-5 accent-[#C9A45C]" />
          فوری است (کارفرما منتظر پاسخ است)
        </label>
        <div className="space-y-2">
          <span className="block text-xs font-bold text-ink-2">عکس (اختیاری، حداکثر ۴)</span>
          <div className="flex items-center gap-2 flex-wrap">
            {photos.map((p, i) => (
              <div key={i} className="relative w-16 h-16 rounded-md overflow-hidden border border-line">
                <CloudImage src={p} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  aria-label="حذف عکس"
                  onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))}
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-rose-600 text-white text-xs"
                >
                  ×
                </button>
              </div>
            ))}
            {photos.length < 4 && (
              <>
                <label className="flex flex-col items-center justify-center w-16 h-16 rounded-md border border-dashed border-line-strong bg-sunken cursor-pointer text-ink-2">
                  <Camera className="w-4 h-4 text-brand-ink" />
                  <span className="text-[11px] font-semibold">دوربین</span>
                  <input type="file" accept="image/*" capture="environment" onChange={addPhotos} className="hidden" />
                </label>
                <label className="flex flex-col items-center justify-center w-16 h-16 rounded-md border border-dashed border-line-strong bg-sunken cursor-pointer text-ink-2">
                  <Upload className="w-4 h-4 text-brand-ink" />
                  <span className="text-[11px] font-semibold">گالری</span>
                  <input type="file" accept="image/*" multiple onChange={addPhotos} className="hidden" />
                </label>
              </>
            )}
            {processing && <Loader2 className="w-4 h-4 animate-spin text-ink-3" />}
          </div>
        </div>
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-sm font-bold">
            {error}
          </div>
        )}
      </div>
    </Sheet>
  );
};

export default SalesFeedbackModal;
