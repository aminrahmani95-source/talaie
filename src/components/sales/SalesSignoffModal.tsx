import React, { useState } from 'react';
import { CheckCircle2, Landmark, Loader2 } from 'lucide-react';
import type { Project } from '../../types';
import { Sheet } from '../ui/Sheet';
import { SignaturePad } from '../SignaturePad';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import { type SalesSignoffInput, validateSalesSignoff } from '../../utils/salesSignoff';

interface Props {
  project: Project;
  onClose: () => void;
  /** true یعنی ثبت شد و پنجره بسته می‌شود */
  onSubmit: (input: SalesSignoffInput) => Promise<boolean>;
}

const ROLE_PRESETS = ['مدیر اداره', 'نماینده کارفرما', 'مسئول امور اداری', 'مهندس ناظر', 'کارپرداز'];

/** گرفتن امضا و تاییدیه‌ی تحویل کار از کارفرما (کارهای دولتی/اداری) توسط کارشناس فروش */
export const SalesSignoffModal: React.FC<Props> = ({ project, onClose, onSubmit }) => {
  const [signerName, setSignerName] = useState(project.representativeName || '');
  const [signerRole, setSignerRole] = useState(project.representativeRole || '');
  const [signerPhone, setSignerPhone] = useState(project.representativePhone || '');
  const [signature, setSignature] = useState<string | undefined>();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const input: SalesSignoffInput = { signerName, signerRole, signerPhone, signature: signature || '', notes };
    const err = validateSalesSignoff(input);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const ok = await onSubmit(input);
      if (ok) onClose();
      else setError('ثبت امضا انجام نشد؛ لطفاً دوباره تلاش کنید.');
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت امضای کارفرما.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full min-h-[44px] px-3 rounded-lg border border-line bg-canvas text-ink text-sm focus:border-brand outline-none';
  const lead = project.assignedTeamName || '';

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="امضا و تاییدیه‌ی تحویل کار"
      subtitle={`${project.code} · ${project.customerName || project.title}`}
      size="lg"
      footer={
        <div className="flex gap-2 w-full">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 min-h-[48px] rounded-xl bg-brand text-[#14110B] font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            ثبت امضا و تحویل کار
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
        <div className="p-3 rounded-xl bg-sunken border border-line text-sm space-y-1">
          <div className="flex items-center gap-2 font-bold text-ink">
            <Landmark className="w-4 h-4 text-brand-ink" />
            {project.title}
          </div>
          <div className="text-xs text-ink-2 leading-relaxed">
            {project.address ? `${project.address} · ` : ''}
            پایان نصب: {formatJalali(project.completedAt || project.scheduledDate)}
            {lead ? ` · ${lead}` : ''}
            {project.afterPhotos?.length ? ` · ${toPersianDigits(project.afterPhotos.length)} عکس بعد از نصب` : ''}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="block text-xs font-bold text-ink-2 mb-1">نام و نام خانوادگی تحویل‌گیرنده *</span>
            <input value={signerName} onChange={(e) => setSignerName(e.target.value)} className={inputCls} placeholder="مثلاً آقای محمدی" />
          </label>
          <label className="block">
            <span className="block text-xs font-bold text-ink-2 mb-1">سمت *</span>
            <input value={signerRole} onChange={(e) => setSignerRole(e.target.value)} className={inputCls} placeholder="مثلاً مدیر اداره" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5 -mt-1">
          {ROLE_PRESETS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setSignerRole(r)}
              className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                signerRole === r ? 'border-brand bg-brand/15 text-brand-ink font-bold' : 'border-line bg-surface text-ink-2'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="block text-xs font-bold text-ink-2 mb-1">شماره تماس (اختیاری)</span>
          <input
            value={signerPhone}
            onChange={(e) => setSignerPhone(e.target.value)}
            className={`${inputCls} text-left`}
            dir="ltr"
            inputMode="tel"
            placeholder="09xxxxxxxxx"
          />
        </label>

        <div className="p-3 rounded-xl bg-brand/10 border border-brand/30 text-xs leading-relaxed text-ink">
          «اینجانب به نمایندگی از کارفرما، نصب و عملکرد پرده‌ها و شیدهای این پروژه را تحویل گرفته و تایید می‌نمایم.»
        </div>

        <div>
          <span className="block text-xs font-bold text-ink-2 mb-1">امضای تحویل‌گیرنده روی صفحه *</span>
          <SignaturePad value={signature} onChange={(v) => setSignature(v || undefined)} />
        </div>

        <label className="block">
          <span className="block text-xs font-bold text-ink-2 mb-1">توضیح (اختیاری)</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full p-3 rounded-lg border border-line bg-canvas text-ink text-sm"
            placeholder="مثلاً شماره نامه یا تاریخ صورت‌جلسه‌ی اداره"
          />
        </label>

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-sm font-bold">
            {error}
          </div>
        )}
      </div>
    </Sheet>
  );
};

export default SalesSignoffModal;
