import React, { useMemo, useState } from 'react';
import { ClipboardList, Download, FileSpreadsheet, Loader2, Printer, Share2 } from 'lucide-react';
import type { InstallationReportStatus, Project } from '../../types';
import { toPersianDigits } from '../../utils/jalali';
import {
  buildInstallationReportWorkbook,
  extractProjectInstallationReports,
  INSTALLATION_REPORT_STATUS_LABELS,
  INSTALLATION_REPORT_TYPE_LABELS,
  printInstallationReportHtml,
  renderInstallationReportPng,
  SEVEN_REPORT_HEADERS,
} from '../../utils/installationReport';
import { triggerToast } from '../Toast';

interface Props {
  project: Project;
  /** فقط مدیر QC (امین رحمانی) اجازه‌ی خروجی گرفتن دارد؛ سایر نقش‌ها فقط مشاهده می‌کنند */
  canExport?: boolean;
  issuerName?: string;
  /** حالت فشرده (مثلاً داخل برگه مدیریت پروژه) */
  compact?: boolean;
}

const STATUS_BADGE: Record<InstallationReportStatus, string> = {
  COMPLETED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  CONTINUING: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  STOPPED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export const InstallationReportSection: React.FC<Props> = ({
  project,
  canExport = false,
  issuerName,
  compact = false,
}) => {
  const rows = useMemo(() => extractProjectInstallationReports(project), [project]);
  const [exporting, setExporting] = useState<'PNG' | 'SHARE' | 'XLSX' | null>(null);

  if (rows.length === 0) {
    return null;
  }

  const reportTitle = `گزارش نصب پروژه ${project.title || project.customerName || ''}`;
  const reportSubtitle = [
    project.code ? `کد: ${project.code}` : '',
    project.customerName ? `کارفرما: ${project.customerName}` : '',
    project.assignedTeamName ? `اکیپ: ${project.assignedTeamName}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const safeSlug = (project.code || project.id || 'project').replace(/[^\w-]+/g, '-');

  const handleDownloadPng = async () => {
    setExporting('PNG');
    try {
      const blob = await renderInstallationReportPng({
        mode: 'single',
        title: reportTitle,
        subtitle: reportSubtitle,
        rows,
        issuerName,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gozaresh-nasb-${safeSlug}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      triggerToast('success', 'تصویر گزارش نصب دانلود شد.');
    } catch (err: any) {
      triggerToast('error', err?.message || 'خطا در ساخت تصویر گزارش.');
    } finally {
      setExporting(null);
    }
  };

  const handleSharePng = async () => {
    setExporting('SHARE');
    try {
      const blob = await renderInstallationReportPng({
        mode: 'single',
        title: reportTitle,
        subtitle: reportSubtitle,
        rows,
        issuerName,
      });
      const file = new File([blob], `gozaresh-nasb-${safeSlug}.png`, { type: 'image/png' });
      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: reportTitle,
          text: reportSubtitle,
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
    setExporting('XLSX');
    try {
      const { loadExcel, downloadWorkbook } = await import('../../utils/xlsxReports');
      const ExcelJS = await loadExcel();
      const wb = buildInstallationReportWorkbook(ExcelJS, {
        mode: 'single',
        title: `${reportTitle} — گالری طلایی`,
        subtitle: reportSubtitle,
        rows,
      });
      await downloadWorkbook(wb, `گزارش-نصب-${project.code || project.title || 'پروژه'}`);
      triggerToast('success', 'فایل اکسل گزارش نصب ساخته شد.');
    } catch (err: any) {
      triggerToast('error', err?.message || 'خطا در ساخت فایل اکسل.');
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    const ok = printInstallationReportHtml({
      mode: 'single',
      title: reportTitle,
      subtitle: reportSubtitle,
      rows,
      issuerName,
    });
    if (!ok) {
      triggerToast('error', 'پنجره چاپ باز نشد. از خروجی تصویر یا اکسل استفاده کنید.');
    }
  };

  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className={`rounded-xl border border-line bg-surface ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-brand-ink shrink-0" />
          <h4 className="text-sm font-black text-ink">
            گزارش نصب سرپرست ({toPersianDigits(rows.length)} ثبت)
          </h4>
        </div>

        {canExport && (
          <div className="no-print flex flex-wrap items-center gap-1.5">
            {canWebShare && (
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleSharePng()}
                className="min-h-[34px] px-2.5 rounded-lg bg-brand text-on-brand text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                {exporting === 'SHARE' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>ارسال عکس</span>
              </button>
            )}
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleDownloadPng()}
              className="min-h-[34px] px-2.5 rounded-lg border border-brand/50 bg-brand/10 hover:bg-brand/20 text-brand-ink text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              {exporting === 'PNG' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>عکس PNG</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={handlePrint}
              className="min-h-[34px] px-2.5 rounded-lg border border-line bg-canvas hover:bg-raised text-ink text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5 text-brand-ink" />
              <span>PDF / چاپ</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExportExcel()}
              className="min-h-[34px] px-2.5 rounded-lg border border-emerald-600/40 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              {exporting === 'XLSX' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              <span>اکسل</span>
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-xs text-right border-collapse min-w-[780px]">
          <thead>
            <tr className="bg-sunken text-ink-2 border-b border-line">
              <th className="p-2.5 font-bold whitespace-nowrap text-center w-[96px]">تاریخ</th>
              {SEVEN_REPORT_HEADERS.map((h) => (
                <th key={h} className="p-2.5 font-bold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-raised/60 align-top">
                <td className="p-2.5 text-center whitespace-nowrap">
                  <div className="font-bold text-ink">{r.dateJalali}</div>
                  {r.byUserName && <div className="text-[11px] text-ink-3 mt-0.5">{r.byUserName}</div>}
                </td>
                <td className="p-2.5 font-semibold text-ink">
                  <div>{r.report.installedItem}</div>
                  {r.report.unitOrFloor && (
                    <div className="text-[11px] font-medium text-brand-ink mt-0.5">{r.report.unitOrFloor}</div>
                  )}
                </td>
                <td className="p-2.5 text-ink whitespace-pre-wrap leading-relaxed">{r.report.actionsTaken}</td>
                <td className="p-2.5 text-ink-2 whitespace-pre-wrap leading-relaxed">{r.report.projectIssues}</td>
                <td className="p-2.5 text-ink-2 whitespace-pre-wrap leading-relaxed">{r.report.leftoverItems}</td>
                <td className="p-2.5 text-ink-2 whitespace-pre-wrap leading-relaxed">{r.report.nextActions}</td>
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
