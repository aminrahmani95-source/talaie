import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Search,
  Share2,
  Square,
  X,
} from 'lucide-react';
import type { InstallationReportStatus, Project } from '../../types';
import { Portal } from '../ui/Portal';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { formatJalali, getDayInfoFromDateKey, localDateKey, toPersianDigits } from '../../utils/jalali';
import { addDaysToKey } from '../../utils/warehouseLists';
import {
  buildGroupInstallationReportRows,
  buildInstallationReportWorkbook,
  INSTALLATION_REPORT_STATUS_LABELS,
  INSTALLATION_REPORT_TYPE_LABELS,
  printInstallationReportHtml,
  renderInstallationReportPng,
  SEVEN_REPORT_HEADERS,
} from '../../utils/installationReport';
import { triggerToast } from '../Toast';

interface Props {
  projects: Project[];
  initialDateKey?: string;
  issuerName?: string;
  onClose: () => void;
}

const STATUS_BADGE: Record<InstallationReportStatus, string> = {
  COMPLETED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  CONTINUING: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  STOPPED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

/**
 * پنجره‌ی خروجی گروهی گزارش‌های نصب (مخصوص مدیر QC).
 * فیلتر بر اساس یک روز مشخص، بازه تاریخ، اکیپ، جستجو و انتخاب تیکی پروژه‌ها + خروجی PNG / PDF / Excel.
 */
export const InstallationReportsExportModal: React.FC<Props> = ({
  projects,
  initialDateKey,
  issuerName,
  onClose,
}) => {
  useEscapeKey(onClose, true);

  const todayKey = useMemo(() => localDateKey(), []);
  const yesterdayKey = useMemo(() => addDaysToKey(todayKey, -1), [todayKey]);

  // لیست ۹۰ روز اخیر + ۷ روز آینده به صورت کاملاً شمسی برای انتخاب تاریخ
  const shamsiDateOptions = useMemo(() => {
    const list: { dateKey: string; label: string }[] = [];
    for (let offset = 7; offset >= -90; offset--) {
      const dk = addDaysToKey(todayKey, offset);
      const info = getDayInfoFromDateKey(dk);
      const dayLabel =
        offset === 0
          ? 'امروز'
          : offset === -1
            ? 'دیروز'
            : offset === 1
              ? 'فردا'
              : info?.persianDayName || '';
      const dateStr = info
        ? `${toPersianDigits(info.persianDayNum)} ${info.persianMonthName} (${toPersianDigits(formatJalali(dk))})`
        : toPersianDigits(formatJalali(dk));
      list.push({ dateKey: dk, label: dayLabel ? `${dayLabel} - ${dateStr}` : dateStr });
    }
    return list;
  }, [todayKey]);

  const [dateMode, setDateMode] = useState<'SINGLE' | 'RANGE' | 'ALL'>('SINGLE');
  const [singleDate, setSingleDate] = useState<string>(initialDateKey || todayKey);
  const [dateFrom, setDateFrom] = useState<string>(() => addDaysToKey(todayKey, -6));
  const [dateTo, setDateTo] = useState<string>(todayKey);
  const [teamKey, setTeamKey] = useState<string>('ALL');
  const [query, setQuery] = useState<string>('');
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(() => new Set());
  const [exporting, setExporting] = useState<'PNG' | 'SHARE' | 'XLSX' | null>(null);

  // همه‌ی گزارش‌ها برای استخراج لیست اکیپ‌ها
  const allRows = useMemo(
    () => buildGroupInstallationReportRows(projects, { dateMode: 'ALL' }),
    [projects]
  );

  const teamOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of allRows) {
      map.set(r.teamKey, r.teamName);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fa'));
  }, [allRows]);

  const filteredRows = useMemo(
    () =>
      buildGroupInstallationReportRows(projects, {
        dateMode,
        singleDate,
        dateFrom,
        dateTo,
        teamKey,
        query,
      }),
    [projects, dateMode, singleDate, dateFrom, dateTo, teamKey, query]
  );

  const selectedRows = useMemo(
    () => filteredRows.filter((r) => !deselectedIds.has(r.id)),
    [filteredRows, deselectedIds]
  );

  const allSelected = filteredRows.length > 0 && selectedRows.length === filteredRows.length;

  const toggleRow = (id: string) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setDeselectedIds(new Set(filteredRows.map((r) => r.id)));
    } else {
      setDeselectedIds((prev) => {
        const next = new Set(prev);
        for (const r of filteredRows) next.delete(r.id);
        return next;
      });
    }
  };

  const dateSubtitle =
    dateMode === 'SINGLE'
      ? `تاریخ: ${toPersianDigits(formatJalali(singleDate))}`
      : dateMode === 'RANGE'
        ? `بازه: ${toPersianDigits(formatJalali(dateFrom))} تا ${toPersianDigits(formatJalali(dateTo))}`
        : 'همه‌ی تاریخ‌ها';

  const teamSubtitle =
    teamKey !== 'ALL' ? `اکیپ: ${teamOptions.find(([k]) => k === teamKey)?.[1] || ''}` : 'همه‌ی اکیپ‌ها';

  const exportTitle = 'گزارش گروهی نصب پروژه‌ها — گالری طلایی';
  const exportSubtitle = `${dateSubtitle} · ${teamSubtitle} · ${toPersianDigits(selectedRows.length)} گزارش انتخاب‌شده`;
  const fileSlug =
    dateMode === 'SINGLE'
      ? singleDate
      : dateMode === 'RANGE'
        ? `${dateFrom}-to-${dateTo}`
        : todayKey;

  const handleDownloadPng = async () => {
    if (selectedRows.length === 0) {
      triggerToast('warning', 'حداقل یک گزارش را برای خروجی انتخاب کنید.');
      return;
    }
    setExporting('PNG');
    try {
      const blob = await renderInstallationReportPng({
        mode: 'group',
        title: exportTitle,
        subtitle: exportSubtitle,
        rows: selectedRows,
        issuerName,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gozaresh-nasb-goroohi-${fileSlug}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      triggerToast('success', 'تصویر گزارش گروهی دانلود شد.');
    } catch (err: any) {
      triggerToast('error', err?.message || 'خطا در ساخت تصویر.');
    } finally {
      setExporting(null);
    }
  };

  const handleSharePng = async () => {
    if (selectedRows.length === 0) {
      triggerToast('warning', 'حداقل یک گزارش را برای اشتراک‌گذاری انتخاب کنید.');
      return;
    }
    setExporting('SHARE');
    try {
      const blob = await renderInstallationReportPng({
        mode: 'group',
        title: exportTitle,
        subtitle: exportSubtitle,
        rows: selectedRows,
        issuerName,
      });
      const file = new File([blob], `gozaresh-nasb-goroohi-${fileSlug}.png`, { type: 'image/png' });
      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: exportTitle,
          text: exportSubtitle,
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
      setExporting(null);
    }
  };

  const handleExportExcel = async () => {
    if (selectedRows.length === 0) {
      triggerToast('warning', 'حداقل یک گزارش را برای خروجی اکسل انتخاب کنید.');
      return;
    }
    setExporting('XLSX');
    try {
      const { loadExcel, downloadWorkbook } = await import('../../utils/xlsxReports');
      const ExcelJS = await loadExcel();
      const wb = buildInstallationReportWorkbook(ExcelJS, {
        mode: 'group',
        title: exportTitle,
        subtitle: exportSubtitle,
        rows: selectedRows,
      });
      await downloadWorkbook(wb, `گزارش-نصب-گروهی-${fileSlug}`);
      triggerToast('success', 'فایل اکسل گزارش گروهی ساخته شد.');
    } catch (err: any) {
      triggerToast('error', err?.message || 'خطا در ساخت فایل اکسل.');
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    if (selectedRows.length === 0) {
      triggerToast('warning', 'حداقل یک گزارش را برای چاپ انتخاب کنید.');
      return;
    }
    const ok = printInstallationReportHtml({
      mode: 'group',
      title: exportTitle,
      subtitle: exportSubtitle,
      rows: selectedRows,
      issuerName,
    });
    if (!ok) {
      triggerToast('error', 'پنجره چاپ باز نشد. از خروجی تصویر یا اکسل استفاده کنید.');
    }
  };

  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="خروجی گروهی گزارش‌های نصب"
        className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="bg-surface text-ink w-full sm:max-w-6xl max-h-[94dvh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col overflow-hidden">
          {/* سربرگ */}
          <div className="px-4 py-3.5 border-b border-line bg-raised flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-brand/15 text-brand-ink flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-ink truncate">
                  خروجی گروهی گزارش‌های نصب
                </h3>
                <p className="text-xs text-ink-3">
                  {toPersianDigits(selectedRows.length)} از {toPersianDigits(filteredRows.length)} گزارش انتخاب‌شده
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canWebShare && (
                <button
                  type="button"
                  disabled={exporting !== null || selectedRows.length === 0}
                  onClick={() => void handleSharePng()}
                  className="min-h-[38px] px-3 rounded-lg bg-brand text-on-brand text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {exporting === 'SHARE' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>ارسال عکس</span>
                </button>
              )}
              <button
                type="button"
                disabled={exporting !== null || selectedRows.length === 0}
                onClick={() => void handleDownloadPng()}
                className="min-h-[38px] px-3 rounded-lg border border-brand/50 bg-brand/10 hover:bg-brand/20 text-brand-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {exporting === 'PNG' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>عکس PNG</span>
              </button>
              <button
                type="button"
                disabled={exporting !== null || selectedRows.length === 0}
                onClick={handlePrint}
                className="min-h-[38px] px-3 rounded-lg border border-line bg-canvas hover:bg-sunken text-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4 text-brand-ink" />
                <span>PDF / چاپ</span>
              </button>
              <button
                type="button"
                disabled={exporting !== null || selectedRows.length === 0}
                onClick={() => void handleExportExcel()}
                className="min-h-[38px] px-3 rounded-lg border border-emerald-600/40 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {exporting === 'XLSX' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4" />
                )}
                <span>اکسل</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
                className="min-h-[38px] min-w-[38px] rounded-lg border border-line hover:bg-sunken inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* نوار فیلترها */}
          <div className="px-4 py-3 border-b border-line bg-sunken/60 space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5">
                {(
                  [
                    { id: 'SINGLE', label: 'یک روز مشخص' },
                    { id: 'RANGE', label: 'بازه تاریخ' },
                    { id: 'ALL', label: 'همه تاریخ‌ها' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDateMode(m.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                      dateMode === m.id ? 'bg-brand text-on-brand' : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {dateMode === 'SINGLE' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSingleDate(todayKey)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      singleDate === todayKey
                        ? 'bg-brand/15 text-brand-ink border-brand'
                        : 'bg-canvas text-ink-2 border-line'
                    }`}
                  >
                    امروز
                  </button>
                  <button
                    type="button"
                    onClick={() => setSingleDate(yesterdayKey)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      singleDate === yesterdayKey
                        ? 'bg-brand/15 text-brand-ink border-brand'
                        : 'bg-canvas text-ink-2 border-line'
                    }`}
                  >
                    دیروز
                  </button>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line bg-canvas text-xs">
                    <Calendar className="w-3.5 h-3.5 text-ink-3 shrink-0" />
                    <select
                      value={singleDate}
                      onChange={(e) => setSingleDate(e.target.value)}
                      aria-label="انتخاب تاریخ شمسی"
                      className="bg-transparent text-ink text-xs focus:outline-none cursor-pointer"
                    >
                      {shamsiDateOptions.map((opt) => (
                        <option key={opt.dateKey} value={opt.dateKey}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {dateMode === 'RANGE' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line bg-canvas">
                    <span className="text-ink-3">از:</span>
                    <select
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      aria-label="از تاریخ شمسی"
                      className="bg-transparent text-ink text-xs focus:outline-none cursor-pointer"
                    >
                      {shamsiDateOptions.map((opt) => (
                        <option key={opt.dateKey} value={opt.dateKey}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line bg-canvas">
                    <span className="text-ink-3">تا:</span>
                    <select
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      aria-label="تا تاریخ شمسی"
                      className="bg-transparent text-ink text-xs focus:outline-none cursor-pointer"
                    >
                      {shamsiDateOptions.map((opt) => (
                        <option key={opt.dateKey} value={opt.dateKey}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={teamKey}
                onChange={(e) => setTeamKey(e.target.value)}
                aria-label="فیلتر اکیپ"
                className="text-xs px-3 py-2 rounded-lg border border-line bg-canvas text-ink min-h-[38px] sm:w-48"
              >
                <option value="ALL">همه‌ی اکیپ‌ها</option>
                {teamOptions.map(([k, name]) => (
                  <option key={k} value={k}>
                    {name}
                  </option>
                ))}
              </select>

              <div className="relative flex-1">
                <Search className="w-4 h-4 text-ink-3 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="جستجو در نام پروژه، کد، مشتری، اقدامات یا مشکلات..."
                  className="w-full text-xs pr-9 pl-3 py-2 rounded-lg border border-line bg-canvas text-ink placeholder-ink-3 focus:border-brand focus:outline-none min-h-[38px]"
                />
              </div>

              {filteredRows.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="min-h-[38px] px-3 rounded-lg border border-line bg-canvas hover:bg-raised text-xs font-bold text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  {allSelected ? (
                    <CheckSquare className="w-4 h-4 text-brand-ink" />
                  ) : (
                    <Square className="w-4 h-4 text-ink-3" />
                  )}
                  <span>{allSelected ? 'لغو انتخاب همه' : 'انتخاب همه'}</span>
                </button>
              )}
            </div>
          </div>

          {/* جدول پیش‌نمایش و انتخاب تیکی */}
          <div className="flex-1 overflow-auto p-4">
            {filteredRows.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <ClipboardList className="w-10 h-10 text-ink-3 mx-auto opacity-60" />
                <p className="text-sm font-bold text-ink-2">
                  در این فیلتر هنوز گزارش نصب ۷ ستونی ثبت نشده است.
                </p>
                <p className="text-xs text-ink-3">
                  بازه‌ی تاریخ را تغییر دهید یا گزینه‌ی «همه تاریخ‌ها» را انتخاب کنید.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-xs text-right border-collapse min-w-[960px]">
                  <thead>
                    <tr className="bg-sunken text-ink-2 border-b border-line">
                      <th className="p-2.5 w-10 text-center">انتخاب</th>
                      <th className="p-2.5 font-bold whitespace-nowrap">پروژه / اکیپ</th>
                      {SEVEN_REPORT_HEADERS.map((h) => (
                        <th key={h} className="p-2.5 font-bold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredRows.map((r) => {
                      const checked = !deselectedIds.has(r.id);
                      return (
                        <tr
                          key={r.id}
                          onClick={() => toggleRow(r.id)}
                          className={`align-top cursor-pointer transition ${
                            checked ? 'bg-surface hover:bg-raised/70' : 'bg-sunken/40 opacity-55 hover:opacity-80'
                          }`}
                        >
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRow(r.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 accent-brand cursor-pointer"
                            />
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            <div className="font-bold text-ink">
                              {r.projectTitle}
                              {r.projectCode ? (
                                <span className="text-[11px] font-mono text-ink-3 mr-1">
                                  ({r.projectCode})
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-ink-3 mt-0.5">
                              {r.dateJalali} · {r.teamName}
                            </div>
                          </td>
                          <td className="p-2.5 font-semibold text-ink">
                            <div>{r.report.installedItem}</div>
                            {r.report.unitOrFloor && (
                              <div className="text-[11px] font-medium text-brand-ink mt-0.5">{r.report.unitOrFloor}</div>
                            )}
                          </td>
                          <td className="p-2.5 text-ink whitespace-pre-wrap leading-relaxed max-w-[260px]">
                            {r.report.actionsTaken}
                          </td>
                          <td className="p-2.5 text-ink-2 whitespace-pre-wrap leading-relaxed max-w-[220px]">
                            {r.report.projectIssues}
                          </td>
                          <td className="p-2.5 text-ink-2 whitespace-pre-wrap leading-relaxed max-w-[160px]">
                            {r.report.leftoverItems}
                          </td>
                          <td className="p-2.5 text-ink-2 whitespace-pre-wrap leading-relaxed max-w-[220px]">
                            {r.report.nextActions}
                          </td>
                          <td className="p-2.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                                STATUS_BADGE[r.report.reportStatus]
                              }`}
                            >
                              {INSTALLATION_REPORT_STATUS_LABELS[r.report.reportStatus]}
                            </span>
                          </td>
                          <td className="p-2.5 text-center whitespace-nowrap font-medium text-ink-2">
                            {INSTALLATION_REPORT_TYPE_LABELS[r.report.projectType]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
};
