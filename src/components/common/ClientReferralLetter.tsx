import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Printer, RotateCcw, X } from 'lucide-react';
import { LOGO_GOLD } from '../../assets/logo';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { getTodayPersianString } from '../../utils/jalali';
import {
  buildClientLetterDraft,
  clearLetterDraft,
  faDigits,
  loadLetterDraft,
  saveLetterDraft,
  splitActions,
  type ClientLetterDraft,
  type ClientLetterSource,
} from '../../utils/clientLetter';
import { CloudImage } from './CloudImage';

interface Props {
  source: ClientLetterSource;
  signerName?: string;
  signerTitle?: string;
  onClose: () => void;
  /** ثبت ارجاع (مثلاً بستن تیکت)؛ اگر نباشد فقط نامه ساخته می‌شود */
  onConfirmReferral?: (draft: ClientLetterDraft) => void | Promise<void>;
  /** متن دکمه‌ی ثبت، مثلاً «ثبت ارجاع و بستن تیکت» */
  confirmLabel?: string;
  /** توضیح کوتاه زیر دکمه‌ی تأیید */
  confirmHint?: string;
  /** نامه‌ی صادرشده: همان متن ثبت‌شده فقط نمایش و چاپ می‌شود (بدون ویرایش) */
  issued?: ClientLetterDraft;
  /** یک خط توضیح بالای نامه‌ی صادرشده، مثلاً «صادرشده ۱۴۰۵/۰۹/۲۰ توسط …» */
  issuedNote?: string;
}

const inputCls =
  'w-full text-sm p-2.5 rounded-md border border-line bg-sunken text-ink focus:outline-none focus:ring-2 focus:ring-brand/40';
const labelCls = 'block text-xs font-bold text-ink-2 mb-1';

/**
 * «ارجاع به کارفرما»: نامه‌ی رسمی با سربرگ گالری طلایی از روی یک تیکت یا توقف.
 * همه‌ی متن قابل ویرایش است؛ با «چاپ / ذخیره PDF» از پنجره‌ی چاپ مرورگر فایل PDF گرفته می‌شود.
 * پیش‌نویس روی همین دستگاه می‌ماند تا اگر پنجره بسته شد، متن ویرایش‌شده از دست نرود.
 */
export const ClientReferralLetter: React.FC<Props> = ({
  source,
  signerName,
  signerTitle,
  onClose,
  onConfirmReferral,
  confirmLabel = 'ثبت ارجاع',
  confirmHint,
  issued,
  issuedNote,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  useEscapeKey(onClose);
  const fresh = useMemo(
    () => buildClientLetterDraft(source, { today: getTodayPersianString(), signerName, signerTitle }),
    [source, signerName, signerTitle]
  );
  const [draft, setDraft] = useState<ClientLetterDraft>(() => issued || loadLetterDraft(source.key) || fresh);

  useEffect(() => {
    if (!issued) saveLetterDraft(source.key, draft);
  }, [source.key, draft, issued]);

  useEffect(() => {
    document.body.classList.add('printing-referral-open');
    return () => document.body.classList.remove('printing-referral-open');
  }, []);

  // روی صفحه‌ی کوچک، برگه‌ی A4 کوچک‌نمایی می‌شود تا کامل دیده شود (در چاپ اندازه‌ی واقعی)
  const previewRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = previewRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const A4_PX = 794; // 210mm
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      setZoom(w > 0 ? Math.min(1, w / A4_PX) : 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const set = <K extends keyof ClientLetterDraft>(k: K, v: ClientLetterDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const actions = splitActions(draft.actions);
  const photos = draft.includePhotos ? (source.photos || []).slice(0, 4) : [];

  const handlePrint = () => {
    // نام فایل PDF از عنوان صفحه گرفته می‌شود
    const prevTitle = document.title;
    document.title = `نامه-ارجاع-به-کارفرما-${source.projectCode || 'پروژه'}`;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 4000);
  };

  const field = (k: keyof ClientLetterDraft, label: string, rows = 0, placeholder = '') => (
    <div>
      <label className={labelCls} htmlFor={`cl-${String(k)}`}>
        {label}
      </label>
      {rows > 0 ? (
        <textarea
          id={`cl-${String(k)}`}
          rows={rows}
          className={inputCls}
          value={String(draft[k] ?? '')}
          placeholder={placeholder}
          onChange={(e) => set(k, e.target.value as never)}
        />
      ) : (
        <input
          id={`cl-${String(k)}`}
          className={inputCls}
          value={String(draft[k] ?? '')}
          placeholder={placeholder}
          onChange={(e) => set(k, e.target.value as never)}
        />
      )}
    </div>
  );

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="نامه‌ی ارجاع به کارفرما"
      className="referral-print-overlay fixed inset-0 z-[70] flex justify-center items-start bg-black/80 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto"
    >
      <div className="referral-print-container bg-surface text-ink rounded-2xl w-full max-w-7xl shadow-2xl border border-line overflow-hidden my-auto">
        {/* نوار بالا (چاپ نمی‌شود) */}
        <div className="no-print sticky top-0 z-10 bg-raised px-4 py-3 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-brand-ink shrink-0" />
            <div className="min-w-0">
              <h3 className="font-black text-sm sm:text-base truncate">
                {issued ? `نامه‌ی صادرشده — شماره‌ی ${faDigits(draft.letterNo)}` : 'ارجاع به کارفرما — نامه‌ی رسمی'}
              </h3>
              <p className="text-[11px] text-ink-3 truncate">
                {issued
                  ? issuedNote || 'متن همان نامه‌ای است که صادر شد؛ برای PDF «چاپ / ذخیره PDF» را بزنید.'
                  : 'متن را ویرایش کنید؛ بعد «چاپ / ذخیره PDF» و در پنجره‌ی چاپ «ذخیره به‌صورت PDF» را انتخاب کنید.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] px-4 rounded-lg bg-brand text-white font-bold text-sm inline-flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">چاپ / ذخیره PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="min-h-[44px] min-w-[44px] rounded-lg border border-line inline-flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className={`grid gap-4 p-3 sm:p-4 ${issued ? '' : 'lg:grid-cols-[minmax(0,380px)_1fr]'}`}>
          {/* فرم ویرایش (چاپ نمی‌شود) */}
          {!issued && (
          <div className="no-print space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {field('letterNo', 'شماره نامه')}
              {field('date', 'تاریخ')}
            </div>
            {field('recipient', 'گیرنده')}
            {field('recipientAddress', 'نشانی محل پروژه')}
            {field('subject', 'موضوع', 2)}
            {field('intro', 'متن آغاز نامه', 5)}
            {field('issue', 'شرح موارد مشاهده‌شده', 4)}
            {field('actions', 'اقدامات لازم از سوی کارفرما (هر خط یک مورد)', 5)}
            {field('deadline', 'مهلت انجام (اختیاری)', 0, 'مثلاً: حداکثر تا تاریخ ۱۴۰۵/۰۹/۲۰')}
            {field('closing', 'متن پایانی', 5)}
            <div className="grid grid-cols-2 gap-2">
              {field('signerName', 'نام امضاکننده')}
              {field('signerTitle', 'سمت')}
            </div>
            {onConfirmReferral && (
              <div className="rounded-lg border border-brand/40 bg-brand/5 p-3 space-y-2">
                {!confirming ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirming(true)}
                      className="w-full min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
                    >
                      {confirmLabel}
                    </button>
                    {confirmHint && <p className="text-[11px] text-ink-3 leading-relaxed">{confirmHint}</p>}
                  </>
                ) : (
                  <>
                    <p className="text-xs font-bold">
                      مطمئن هستید؟ ارجاع با شماره‌ی {draft.letterNo} ثبت می‌شود. اول PDF نامه را بگیرید.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={async () => {
                          setSaving(true);
                          try {
                            await onConfirmReferral(draft);
                            clearLetterDraft(source.key);
                            onClose();
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="flex-1 min-h-[44px] rounded-lg bg-emerald-600 text-white font-bold text-sm disabled:opacity-60"
                      >
                        بله، ثبت شود
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(false)}
                        className="flex-1 min-h-[44px] rounded-lg border border-line font-bold text-sm"
                      >
                        انصراف
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            {(source.photos || []).length > 0 && (
              <label className="flex items-center gap-2 text-sm font-bold cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  className="w-5 h-5 accent-[var(--color-brand,#C5A059)]"
                  checked={draft.includePhotos}
                  onChange={(e) => set('includePhotos', e.target.checked)}
                />
                پیوست کردن عکس‌های ثبت‌شده ({faDigits(Math.min(4, (source.photos || []).length))} عکس)
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                clearLetterDraft(source.key);
                setDraft(fresh);
              }}
              className="text-xs font-bold text-ink-3 hover:text-ink inline-flex items-center gap-1.5 min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> بازگرداندن متن پیش‌فرض
            </button>
          </div>
          )}

          {/* برگه‌ی A4 نامه (همین چاپ می‌شود) */}
          <div ref={previewRef} className="referral-preview min-w-0">
            <div
              className="referral-a4-sheet mx-auto bg-white text-black shadow-lg"
              style={{ zoom, width: '210mm', minHeight: '297mm', padding: '14mm 18mm 10mm', boxSizing: 'border-box', fontFamily: "'Vazirmatn', sans-serif" }}
              dir="rtl"
            >
              {/* سربرگ */}
              <div className="flex items-start justify-between gap-4 pb-3" style={{ borderBottom: '2px solid #C5A059' }}>
                <div className="flex items-center gap-3">
                  <img src={LOGO_GOLD} alt="" style={{ width: '18mm', height: '18mm', objectFit: 'contain' }} />
                  <div>
                    <div style={{ fontSize: '20pt', fontWeight: 900, color: '#8a6a1f', lineHeight: 1.2 }}>گالری طلایی</div>
                    <div style={{ fontSize: '9.5pt', color: '#555' }}>طراحی، پرده و شید</div>
                  </div>
                </div>
                <div style={{ fontSize: '10pt', lineHeight: 2, minWidth: '45mm' }}>
                  <div>شماره: {faDigits(draft.letterNo)}</div>
                  <div>تاریخ: {faDigits(draft.date)}</div>
                  <div>پیوست: {photos.length > 0 ? `${faDigits(photos.length)} برگ تصویر` : 'ندارد'}</div>
                </div>
              </div>

              <div style={{ fontSize: '11.5pt', lineHeight: 1.95, marginTop: '6mm' }}>
                <div style={{ fontWeight: 800 }}>{draft.recipient}</div>
                {draft.recipientAddress && <div style={{ fontSize: '10pt', color: '#333' }}>نشانی: {draft.recipientAddress}</div>}
                <div style={{ marginTop: '4mm', fontWeight: 800 }}>موضوع: {draft.subject}</div>

                <p style={{ marginTop: '5mm', whiteSpace: 'pre-line', textAlign: 'justify' }}>{faDigits(draft.intro)}</p>

                {draft.issue.trim() && (
                  <div
                    style={{
                      margin: '3mm 0',
                      padding: '3mm 4mm',
                      border: '1px solid #d9c9a0',
                      background: '#fbf7ee',
                      borderRadius: '2mm',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {faDigits(draft.issue)}
                  </div>
                )}

                {actions.length > 0 && (
                  <>
                    <div style={{ fontWeight: 800, marginTop: '4mm' }}>اقدامات لازم از سوی کارفرمای محترم:</div>
                    <ol style={{ margin: '1mm 6mm 0 0', paddingRight: '4mm', listStyle: 'none' }}>
                      {actions.map((a, i) => (
                        <li key={i}>
                          {faDigits(i + 1)}. {faDigits(a)}
                        </li>
                      ))}
                    </ol>
                  </>
                )}

                {draft.deadline.trim() && (
                  <div style={{ marginTop: '3mm', fontWeight: 700 }}>مهلت انجام: {faDigits(draft.deadline)}</div>
                )}

                <p style={{ marginTop: '5mm', whiteSpace: 'pre-line', textAlign: 'justify' }}>{faDigits(draft.closing)}</p>
              </div>

              {/* امضاها (صورت‌جلسه) */}
              <div
                className="grid grid-cols-2 gap-6"
                style={{ marginTop: '8mm', fontSize: '10.5pt', lineHeight: 1.8, breakInside: 'avoid' }}
              >
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 800 }}>گالری طلایی</div>
                  <div>{draft.signerName}</div>
                  <div style={{ color: '#555' }}>{draft.signerTitle}</div>
                  <div style={{ marginTop: '12mm', borderTop: '1px dashed #999', paddingTop: '1mm', color: '#777', fontSize: '9pt' }}>
                    مهر و امضا
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 800 }}>رسید کارفرما</div>
                  <div style={{ color: '#555' }}>این نامه را دریافت کردم و از موارد آن آگاه شدم.</div>
                  <div style={{ marginTop: '12mm', borderTop: '1px dashed #999', paddingTop: '1mm', color: '#777', fontSize: '9pt' }}>
                    نام، تاریخ و امضای کارفرما
                  </div>
                </div>
              </div>

              {photos.length > 0 && (
                <div style={{ marginTop: '8mm', breakInside: 'avoid' }}>
                  <div style={{ fontWeight: 800, fontSize: '10.5pt', marginBottom: '2mm' }}>
                    پیوست: تصاویر ثبت‌شده در محل پروژه
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {photos.map((p, i) => (
                      <div key={i} style={{ height: '55mm', border: '1px solid #ddd', borderRadius: '2mm', overflow: 'hidden' }}>
                        <CloudImage src={p} alt={`تصویر ${i + 1}`} className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div
                style={{
                  marginTop: '6mm',
                  paddingTop: '2mm',
                  borderTop: '1px solid #e5dcc5',
                  fontSize: '8.5pt',
                  color: '#888',
                  textAlign: 'center',
                }}
              >
                گالری طلایی | talaei.ir
                {source.projectCode ? ` | پروژه‌ی ${source.projectCode}` : ''}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
};

export default ClientReferralLetter;
