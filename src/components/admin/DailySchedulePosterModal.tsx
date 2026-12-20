import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  Share2,
  Users,
  X,
} from 'lucide-react';
import type { Project, User } from '../../types';
import { LOGO_GOLD } from '../../assets/logo';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { localDateKey, toPersianDigits } from '../../utils/jalali';
import { getDisplayName } from '../../utils/technicianName';
import {
  buildDailyScheduleData,
  renderDailySchedulePng,
} from '../../utils/dailyScheduleSheet';
import { triggerToast } from '../Toast';

interface Props {
  projects: Project[];
  users: User[];
  initialDateKey?: string;
  issuerName?: string;
  onClose: () => void;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return localDateKey();
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export const DailySchedulePosterModal: React.FC<Props> = ({
  projects,
  users,
  initialDateKey,
  issuerName,
  onClose,
}) => {
  useEscapeKey(onClose, true);

  const todayKey = useMemo(() => localDateKey(), []);
  const tomorrowKey = useMemo(() => shiftDateKey(todayKey, 1), [todayKey]);
  const [dateKey, setDateKey] = useState<string>(() => initialDateKey || todayKey);
  const [includeAllTechs, setIncludeAllTechs] = useState(false);
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);

  const data = useMemo(
    () =>
      buildDailyScheduleData(projects, users, dateKey, {
        includeAllActiveTechnicians: includeAllTechs,
      }),
    [projects, users, dateKey, includeAllTechs]
  );

  useEffect(() => {
    document.body.classList.add('printing-referral-open');
    return () => document.body.classList.remove('printing-referral-open');
  }, []);

  const fileName = `barname-nasb-${data.dateKey}.png`;

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const blob = await renderDailySchedulePng(data, customNotes, issuerName);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      triggerToast('success', 'تصویر برنامه‌ی نصب روزانه دانلود شد و آماده‌ی ارسال در واتساپ/تلگرام است.');
    } catch (err: any) {
      triggerToast('error', err?.message || 'خطا در ساخت تصویر برنامه.');
    } finally {
      setExporting(false);
    }
  };

  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleSharePng = async () => {
    setExporting(true);
    try {
      const blob = await renderDailySchedulePng(data, customNotes, issuerName);
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `برنامه‌ی نصب ${data.jalaliDateLabel} — گالری طلایی`,
          text: `برنامه‌ی نصب ${data.jalaliDateLabel} (${toPersianDigits(data.totals.projects)} پروژه)`,
          files: [file],
        });
      } else {
        await handleDownloadPng();
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        triggerToast('error', err?.message || 'اشتراک‌گذاری انجام نشد.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    const prev = document.title;
    document.title = `برنامه-نصب-${data.dateKey}`;
    const restore = () => {
      document.title = prev;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 4000);
  };

  const summaryParts = [
    `${toPersianDigits(data.totals.projects)} پروژه`,
    `${toPersianDigits(data.totals.activeTechs)} نفر اعزامی`,
    data.totals.shades > 0 ? `${toPersianDigits(data.totals.shades)} شید` : '',
    data.totals.curtains > 0 ? `${toPersianDigits(data.totals.curtains)} پرده` : '',
    data.totals.rails > 0 ? `${toPersianDigits(data.totals.rails)} ریل` : '',
  ].filter(Boolean);

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="برنامه‌ی نصب روزانه قابل اشتراک‌گذاری"
      className="referral-print-overlay fixed inset-0 z-[75] flex justify-center items-start bg-black/80 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto"
    >
      <div className="referral-print-container bg-surface text-ink rounded-2xl w-full max-w-[1280px] shadow-2xl border border-line overflow-hidden my-auto">
        {/* نوار ابزار بالا */}
        <div className="no-print sticky top-0 z-10 bg-raised px-4 py-3 border-b border-line space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar className="w-5 h-5 text-brand-ink shrink-0" />
              <div className="min-w-0">
                <h3 className="font-black text-sm sm:text-base truncate">
                  برنامه‌ی نصب روزانه — {data.jalaliDateLabel}
                </h3>
                <p className="text-[11px] text-ink-3">
                  ماتریس نفرات خودکار بر اساس نفرات انتخاب‌شده برای هر پروژه ساخته شده است.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadPng}
                className="min-h-[42px] px-4 rounded-xl bg-brand hover:opacity-95 text-[#14110B] font-black text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>دانلود عکس PNG</span>
              </button>

              {canWebShare && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleSharePng}
                  className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-4 h-4" />
                  <span>اشتراک‌گذاری</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[42px] px-3.5 rounded-xl border border-line-strong bg-surface hover:bg-hover text-ink font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>چاپ / PDF</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-line inline-flex items-center justify-center cursor-pointer hover:bg-hover"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* انتخاب روز و تنظیمات */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line/60">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setDateKey((d) => shiftDateKey(d, -1))}
                aria-label="روز قبل"
                className="h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-hover text-ink inline-flex items-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDateKey(todayKey)}
                className={`h-9 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                  dateKey === todayKey
                    ? 'bg-ink text-canvas border-ink'
                    : 'bg-surface border-line text-ink-2 hover:text-ink'
                }`}
              >
                امروز
              </button>
              <button
                type="button"
                onClick={() => setDateKey(tomorrowKey)}
                className={`h-9 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                  dateKey === tomorrowKey
                    ? 'bg-ink text-canvas border-ink'
                    : 'bg-surface border-line text-ink-2 hover:text-ink'
                }`}
              >
                فردا
              </button>
              <button
                type="button"
                onClick={() => setDateKey((d) => shiftDateKey(d, 1))}
                aria-label="روز بعد"
                className="h-9 px-2.5 rounded-lg border border-line bg-surface hover:bg-hover text-ink inline-flex items-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-ink-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAllTechs}
                onChange={(e) => setIncludeAllTechs(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <Users className="w-3.5 h-3.5 text-ink-3" />
              <span>نمایش همه‌ی نفرات فعال (حتی بدون پروژه در این روز)</span>
            </label>
          </div>
        </div>

        {/* پیش‌نمایش زنده (قابل چاپ افقی) */}
        <div className="p-3 sm:p-5 overflow-x-auto bg-[#F4F1EA]">
          <div
            className="mx-auto bg-[#FCFBF8] text-[#181612] rounded-2xl shadow-lg border border-[#E5DCC5] overflow-hidden"
            style={{ minWidth: '960px', fontFamily: "'Vazirmatn', sans-serif" }}
            dir="rtl"
          >
            {/* نوار طلایی بالا */}
            <div
              className="h-1.5 w-full"
              style={{ background: 'linear-gradient(90deg, #A67C2E 0%, #D4AF37 50%, #A67C2E 100%)' }}
            />

            <div className="p-5 sm:p-6 space-y-4">
              {/* سربرگ گالری طلایی */}
              <div className="bg-white border border-[#E5DCC5] rounded-xl px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <img src={LOGO_GOLD} alt="گالری طلایی" className="w-14 h-14 object-contain shrink-0" />
                  <div>
                    <div className="text-xl font-black text-[#7A5B14] leading-tight">
                      برنامه‌ی نصب روزانه — گالری طلایی
                    </div>
                    <div className="text-xs font-semibold text-[#5C574D] mt-1">
                      {summaryParts.join('  •  ')}
                    </div>
                  </div>
                </div>

                <div className="bg-[#1E1B16] text-center rounded-xl px-5 py-2.5 shrink-0 min-w-[175px]">
                  <div className="text-base font-extrabold text-[#E6C267]">{data.dayName}</div>
                  <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                    {data.jalaliDateNumeric}
                  </div>
                </div>
              </div>

              {/* جدول اصلی */}
              <div className="border-[1.5px] border-[#9C7821] overflow-hidden rounded-sm">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#D4A838] text-[#1A160D]">
                      <th
                        rowSpan={Math.max(data.rows.length + 2, 2)}
                        className="w-[74px] bg-[#D4A838] border-l border-[#9C7821] text-center align-middle px-1.5"
                      >
                        <div className="font-black text-sm">{data.dayName}</div>
                        <div className="font-extrabold text-xs tabular-nums mt-1">
                          {data.jalaliDateNumeric}
                        </div>
                      </th>
                      <th className="py-3 px-2.5 border-l border-[#9C7821] font-extrabold text-center min-w-[190px]">
                        نام پروژه
                      </th>
                      <th className="py-3 px-2 border-l border-[#9C7821] font-extrabold text-center w-[110px]">
                        مورد نصب
                      </th>
                      <th className="py-3 px-2.5 border-l border-[#9C7821] font-extrabold text-center min-w-[220px]">
                        توضیحات نصب
                      </th>
                      <th className="py-3 px-2 border-l border-[#9C7821] font-extrabold text-center w-[58px]">
                        ساعت
                      </th>
                      <th className="py-3 px-2 border-l border-[#9C7821] font-extrabold text-center w-[118px]">
                        سرپرست نصب
                      </th>
                      {data.technicians.map((tech) => (
                        <th
                          key={tech.id}
                          title={tech.fullName}
                          className="py-2 px-1 border-l border-[#9C7821] font-extrabold text-center text-[11px] leading-tight min-w-[44px] max-w-[58px]"
                        >
                          {tech.shortName}
                        </th>
                      ))}
                      <th className="py-3 px-2 font-extrabold text-center min-w-[140px]">
                        توضیحات
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.length === 0 ? (
                      <tr className="bg-white">
                        <td
                          colSpan={6 + data.technicians.length}
                          className="py-10 text-center text-sm font-semibold text-[#6B665C]"
                        >
                          برای این روز پروژه‌ای برنامه‌ریزی نشده است.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {data.rows.map((row, idx) => {
                          const assignedSet = new Set(row.assignedIds);
                          const noteVal = customNotes[row.projectId] ?? row.defaultNote;
                          return (
                            <tr
                              key={row.projectId}
                              className={idx % 2 === 0 ? 'bg-white' : 'bg-[#FAF7F0]'}
                            >
                              <td className="py-2.5 px-2.5 border-t border-l border-[#DDD5C3] align-middle">
                                <div className="font-bold text-[13px] text-[#181612] leading-snug">
                                  {row.title}
                                </div>
                                {(row.multiDayBadge || row.phaseBadge) && (
                                  <div className="text-[11px] font-bold text-[#0F766E] mt-0.5">
                                    {[row.multiDayBadge, row.phaseBadge].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-2 border-t border-l border-[#DDD5C3] text-center font-bold text-[#332F28]">
                                {row.installType}
                              </td>
                              <td className="py-2.5 px-2.5 border-t border-l border-[#DDD5C3] text-[#2B2823] leading-relaxed">
                                {row.installDetails || '—'}
                              </td>
                              <td className="py-2.5 px-2 border-t border-l border-[#DDD5C3] text-center font-extrabold text-sm tabular-nums">
                                {toPersianDigits(row.time)}
                              </td>
                              <td className="py-2.5 px-2 border-t border-l border-[#DDD5C3] text-center font-bold">
                                {row.leadName}
                              </td>
                              {data.technicians.map((tech) => (
                                <td
                                  key={tech.id}
                                  className="py-2 px-1 border-t border-l border-[#E5DEC9] text-center align-middle"
                                >
                                  {assignedSet.has(tech.id) && (
                                    <span
                                      aria-label={`${tech.fullName} حاضر`}
                                      className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#1E1B16]"
                                    >
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#E6C267]" />
                                    </span>
                                  )}
                                </td>
                              ))}
                              <td className="py-1.5 px-2 border-t border-[#DDD5C3] align-middle">
                                <input
                                  type="text"
                                  value={noteVal}
                                  onChange={(e) =>
                                    setCustomNotes((prev) => ({
                                      ...prev,
                                      [row.projectId]: e.target.value,
                                    }))
                                  }
                                  placeholder="یادداشت..."
                                  className="no-print w-full bg-transparent text-xs font-semibold text-[#5C4A1C] placeholder:text-[#B8AE9A] focus:outline-none focus:bg-[#FFFDF5] rounded px-1 py-1"
                                />
                                <span className="hidden print:inline text-xs font-semibold text-[#5C4A1C]">
                                  {noteVal}
                                </span>
                              </td>
                            </tr>
                          );
                        })}

                        {/* ردیف جمع مأموریت هر نصاب */}
                        <tr className="bg-[#F3ECD8] border-t border-[#C9B789]">
                          <td colSpan={4} className="py-2 px-3 text-[11px] font-bold text-[#6B5A28]">
                            مجموع پروژه‌ها: {toPersianDigits(data.totals.projects)}
                          </td>
                          <td className="py-2 px-2 text-center font-extrabold text-[#5C4510] border-l border-[#DDD3B8]">
                            جمع مأموریت‌ها
                          </td>
                          {data.technicians.map((tech) => (
                            <td
                              key={tech.id}
                              className={`py-2 px-1 text-center font-extrabold tabular-nums border-l border-[#DDD3B8] ${
                                tech.jobCount > 1
                                  ? 'text-[#B45309]'
                                  : tech.jobCount === 1
                                    ? 'text-[#1E1B16]'
                                    : 'text-[#A8A29E]'
                              }`}
                            >
                              {tech.jobCount > 0 ? toPersianDigits(tech.jobCount) : '—'}
                            </td>
                          ))}
                          <td className="py-2 px-2" />
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>

              {/* پاورقی */}
              <div className="flex items-center justify-between text-[11px] text-[#6B665C] pt-1">
                <span className="font-semibold">
                  {issuerName ? `تنظیم‌کننده: ${getDisplayName(issuerName)}` : 'واحد برنامه‌ریزی و کنترل کیفیت'} · گالری طلایی
                </span>
                <span className="text-[#8C8578]">سامانه‌ی عملیات فنی گالری طلایی | talaei.ir</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
};

export default DailySchedulePosterModal;
