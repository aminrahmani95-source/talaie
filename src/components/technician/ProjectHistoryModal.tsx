import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  History,
  ClipboardCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  User as UserIcon,
} from 'lucide-react';
import type { Project, Ticket, InstallationReportStatus } from '../../types';
import {
  extractProjectInstallationReports,
  INSTALLATION_REPORT_STATUS_LABELS,
  INSTALLATION_REPORT_TYPE_LABELS,
} from '../../utils/installationReport';
import { formatJalaliDateTime, toPersianDigits } from '../../utils/jalali';
import { getDisplayName } from '../../utils/technicianName';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { CloudImage } from '../common/CloudImage';

interface Props {
  project: Project;
  tickets: Ticket[];
  onClose: () => void;
}

const REPORT_STATUS_STYLE: Record<InstallationReportStatus, string> = {
  COMPLETED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  CONTINUING: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  STOPPED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

const TICKET_STATUS_META: Record<string, { label: string; cls: string }> = {
  OPEN: {
    label: 'باز',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  IN_PROGRESS: {
    label: 'در حال پیگیری',
    cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  RESOLVED: {
    label: 'حل‌شده',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  CLOSED: {
    label: 'بسته',
    cls: 'bg-sunken text-ink-3 border-line',
  },
};

function hasMeaningfulValue(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return Boolean(trimmed) && trimmed !== '-' && trimmed !== '—';
}

export const ProjectHistoryModal: React.FC<Props> = ({ project, tickets, onClose }) => {
  useEscapeKey(onClose);

  const reports = useMemo(
    () => [...extractProjectInstallationReports(project)].reverse(),
    [project]
  );

  const projectTickets = useMemo(
    () =>
      tickets
        .filter((t) => t.projectId === project.id)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [tickets, project.id]
  );

  const hasBoth = reports.length > 0 && projectTickets.length > 0;
  const [activeTab, setActiveTab] = useState<'reports' | 'tickets'>(() =>
    reports.length > 0 ? 'reports' : 'tickets'
  );

  const effectiveTab: 'reports' | 'tickets' =
    hasBoth ? activeTab : reports.length > 0 ? 'reports' : 'tickets';

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`سوابق پروژه ${project.code}`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88dvh] bg-surface border border-line-strong rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-line flex items-center justify-between gap-3 shrink-0 bg-raised/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-brand-ink shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-black text-ink truncate">
                سوابق پروژه — {project.title}
              </h2>
            </div>
            <p className="text-[11px] text-ink-3 mt-0.5 truncate">
              {project.code} · {toPersianDigits(reports.length)} گزارش نصب · {toPersianDigits(projectTickets.length)} تیکت
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن سوابق"
            className="w-9 h-9 rounded-xl bg-sunken hover:bg-hover border border-line flex items-center justify-center text-ink-2 hover:text-ink transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar (when both sections exist) */}
        {hasBoth && (
          <div className="px-4 pt-3 pb-1 shrink-0">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-sunken border border-line">
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  effectiveTab === 'reports'
                    ? 'bg-surface text-brand-ink shadow-sm border border-line-strong'
                    : 'text-ink-3 hover:text-ink'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                <span>گزارش‌های نصب ({toPersianDigits(reports.length)})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tickets')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  effectiveTab === 'tickets'
                    ? 'bg-surface text-brand-ink shadow-sm border border-line-strong'
                    : 'text-ink-3 hover:text-ink'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>تیکت‌ها ({toPersianDigits(projectTickets.length)})</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {effectiveTab === 'reports' ? (
            reports.length === 0 ? (
              <div className="text-center py-8 text-xs text-ink-3">
                گزارش نصبی برای این پروژه ثبت نشده است.
              </div>
            ) : (
              reports.map((row) => {
                const r = row.report;
                return (
                  <div
                    key={row.id}
                    className="rounded-xl border border-line bg-canvas p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-ink">{row.dateJalali}</span>
                        {r.unitOrFloor && (
                          <span className="px-2 py-0.5 rounded bg-raised border border-line text-[11px] text-ink-2 font-semibold">
                            {r.unitOrFloor}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-sunken border border-line text-[11px] text-ink-3">
                          {INSTALLATION_REPORT_TYPE_LABELS[r.projectType]}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                          REPORT_STATUS_STYLE[r.reportStatus]
                        }`}
                      >
                        {INSTALLATION_REPORT_STATUS_LABELS[r.reportStatus]}
                      </span>
                    </div>

                    <div className="space-y-1.5 leading-relaxed">
                      {hasMeaningfulValue(r.installedItem) && (
                        <div>
                          <span className="text-ink-3 font-semibold">کالای نصب‌شده: </span>
                          <span className="text-ink">{r.installedItem}</span>
                        </div>
                      )}
                      {hasMeaningfulValue(r.actionsTaken) && (
                        <div>
                          <span className="text-ink-3 font-semibold">اقدامات انجام‌شده: </span>
                          <span className="text-ink whitespace-pre-wrap">{r.actionsTaken}</span>
                        </div>
                      )}
                      {hasMeaningfulValue(r.projectIssues) && (
                        <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5">
                          <span className="text-amber-700 dark:text-amber-300 font-bold">ایرادات پروژه: </span>
                          <span className="text-ink whitespace-pre-wrap">{r.projectIssues}</span>
                        </div>
                      )}
                      {hasMeaningfulValue(r.leftoverItems) && (
                        <div>
                          <span className="text-ink-3 font-semibold">اقلام باقی‌مانده: </span>
                          <span className="text-ink whitespace-pre-wrap">{r.leftoverItems}</span>
                        </div>
                      )}
                      {hasMeaningfulValue(r.nextActions) && (
                        <div className="rounded-lg bg-sky-500/10 border border-sky-500/25 px-2.5 py-1.5">
                          <span className="text-sky-700 dark:text-sky-300 font-bold">اقدامات بعدی: </span>
                          <span className="text-ink whitespace-pre-wrap">{r.nextActions}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-1.5 border-t border-dashed border-line flex items-center justify-between text-[11px] text-ink-3">
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="w-3 h-3" />
                        {getDisplayName(row.byUserName)}
                      </span>
                      {row.createdAt && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          {formatJalaliDateTime(row.createdAt)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : projectTickets.length === 0 ? (
            <div className="text-center py-8 text-xs text-ink-3">
              تیکتی برای این پروژه ثبت نشده است.
            </div>
          ) : (
            projectTickets.map((t) => {
              const st = TICKET_STATUS_META[t.status] || TICKET_STATUS_META.OPEN;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-line bg-canvas p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-line">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                      {t.isBlocking && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                          مسدودکننده
                        </span>
                      )}
                      {t.category && (
                        <span className="text-[11px] font-semibold text-ink-2">{t.category}</span>
                      )}
                    </div>
                    {t.createdAt && (
                      <span className="text-[11px] text-ink-3 tabular-nums">
                        {formatJalaliDateTime(t.createdAt)}
                      </span>
                    )}
                  </div>

                  {t.description && (
                    <p className="text-ink leading-relaxed whitespace-pre-wrap">{t.description}</p>
                  )}

                  {t.referralNote && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[11.5px]">
                      <span className="font-bold text-amber-700 dark:text-amber-300">ارجاع: </span>
                      <span className="text-ink whitespace-pre-wrap">{t.referralNote}</span>
                    </div>
                  )}

                  {t.resolutionNote && (
                    <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1.5 text-[11.5px] flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">پاسخ / نتیجه: </span>
                        <span className="text-ink whitespace-pre-wrap">{t.resolutionNote}</span>
                      </div>
                    </div>
                  )}

                  {t.photos && t.photos.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {t.photos.map((photoUrl, idx) => (
                        <CloudImage
                          key={`${t.id}-p-${idx}`}
                          src={photoUrl}
                          alt="تصویر تیکت"
                          className="w-16 h-16 rounded-lg object-cover border border-line"
                        />
                      ))}
                    </div>
                  )}

                  {t.authorName && (
                    <div className="pt-1 border-t border-dashed border-line text-[11px] text-ink-3 flex items-center gap-1">
                      <UserIcon className="w-3 h-3" />
                      <span>ثبت توسط {getDisplayName(t.authorName)}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-line bg-raised/40 shrink-0 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-surface hover:bg-hover border border-line-strong text-xs font-bold text-ink transition cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
