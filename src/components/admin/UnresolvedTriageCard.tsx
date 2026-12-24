import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  CalendarArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
} from 'lucide-react';
import type { Project } from '../../types';
import { getUpcomingDays, toPersianDigits } from '../../utils/jalali';
import { addDaysToKey } from '../../utils/warehouseLists';
import {
  getUnresolvedTriageItems,
  type TriageReason,
  type UnresolvedTriageItem,
} from '../../utils/triageAndDiscipline';

interface Props {
  projects: Project[];
  todayKey: string;
  onOpenProject: (project: Project) => void;
  onRescheduleProject: (project: Project, targetDateKey: string) => Promise<void>;
  onQuickCloseProject: (project: Project) => Promise<void>;
  onReturnToBooking?: (project: Project) => Promise<void>;
}

const REASON_META: Record<TriageReason, { label: string; badgeClass: string }> = {
  STALE_OPEN: {
    label: 'بازمانده (فراموشی پایان)',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  },
  MISSED_VISIT: {
    label: 'اعلام سرپرست: نرسیدن برن',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
  },
  OVERDUE_SCHEDULED: {
    label: 'شروع‌نشده از روز قبل',
    badgeClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/35',
  },
};

/**
 * «میز تصفیه کارهای بلاتکلیف» برای مدیر (پیشخوان و تقویم):
 * همه‌ی پروژه‌های شروع‌نشده یا بازمانده از روزهای قبل را یکجا نشان می‌دهد تا با ۱ کلیک
 * به فردا منتقل، سریع بسته یا به رزرو برگردانده شوند.
 */
export const UnresolvedTriageCard: React.FC<Props> = ({
  projects,
  todayKey,
  onOpenProject,
  onRescheduleProject,
  onQuickCloseProject,
  onReturnToBooking,
}) => {
  const items = useMemo(
    () => getUnresolvedTriageItems(projects, todayKey),
    [projects, todayKey]
  );
  const tomorrowKey = useMemo(() => addDaysToKey(todayKey, 1), [todayKey]);
  const upcomingDays = useMemo(() => getUpcomingDays(60), [todayKey]);

  const [expanded, setExpanded] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [customDates, setCustomDates] = useState<Record<string, string>>({});

  if (items.length === 0) return null;

  const staleCount = items.filter((i) => i.reason === 'STALE_OPEN').length;
  const missedCount = items.filter((i) => i.reason === 'MISSED_VISIT').length;
  const overdueCount = items.filter((i) => i.reason === 'OVERDUE_SCHEDULED').length;

  const runAction = async (item: UnresolvedTriageItem, fn: () => Promise<void>) => {
    if (busyId) return;
    setBusyId(item.project.id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label="میز تصفیه کارهای بلاتکلیف"
      className="rounded-2xl border border-amber-500/45 bg-amber-500/[0.06] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-right cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-black text-ink flex items-center gap-2">
              <span>میز تصفیه کارهای بلاتکلیف</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-[#14110B] text-xs font-black">
                {toPersianDigits(items.length)}
              </span>
            </div>
            <div className="text-[11px] text-ink-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
              {staleCount > 0 && (
                <span className="text-rose-700 dark:text-rose-300 font-bold">
                  {toPersianDigits(staleCount)} بازمانده
                </span>
              )}
              {missedCount > 0 && (
                <span className="text-amber-800 dark:text-amber-300 font-bold">
                  {toPersianDigits(missedCount)} نرسیدن برن
                </span>
              )}
              {overdueCount > 0 && (
                <span>{toPersianDigits(overdueCount)} شروع‌نشده</span>
              )}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs font-bold text-ink-2 hover:text-ink inline-flex items-center gap-1 cursor-pointer"
        >
          <span>{expanded ? 'جمع‌کردن' : 'بازکردن'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {expanded && (
        <div className="space-y-2">
          {items.map((item) => {
            const meta = REASON_META[item.reason];
            const isBusy = busyId === item.project.id;
            const targetDate = customDates[item.project.id] || tomorrowKey;

            return (
              <div
                key={item.project.id}
                className="rounded-xl border border-line bg-surface p-3 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProject(item.project)}
                    className="text-right min-w-0 flex-1 cursor-pointer group"
                  >
                    <div className="text-sm font-black text-ink group-hover:text-brand-ink transition truncate">
                      {item.project.title || item.project.customerName}
                      {item.project.code ? (
                        <span className="text-xs font-mono text-ink-3 mr-1.5">
                          ({item.project.code})
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-ink-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      <span>{item.teamName}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {item.referenceDateLabel}
                        {item.daysOld > 0 ? ` (${toPersianDigits(item.daysOld)} روز قبل)` : ''}
                      </span>
                      {item.missedVisitBy && (
                        <>
                          <span>·</span>
                          <span>اعلام: {item.missedVisitBy}</span>
                        </>
                      )}
                    </div>
                  </button>

                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-bold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>

                {/* دکمه‌های ۱-کلیکی تصفیه */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-dashed border-line">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runAction(item, () => onRescheduleProject(item.project, tomorrowKey))
                    }
                    className="min-h-[36px] px-2.5 rounded-lg bg-brand text-on-brand text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CalendarArrowUp className="w-3.5 h-3.5" />
                    )}
                    <span>انتقال به فردا</span>
                  </button>

                  <div className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2 min-h-[36px]">
                    <select
                      value={targetDate}
                      onChange={(e) =>
                        setCustomDates((prev) => ({ ...prev, [item.project.id]: e.target.value }))
                      }
                      aria-label="انتخاب تاریخ شمسی انتقال"
                      className="bg-transparent text-xs text-ink focus:outline-none max-w-[175px] cursor-pointer"
                    >
                      {upcomingDays.map((d) => (
                        <option key={d.dateKey} value={d.dateKey}>
                          {d.isToday ? 'امروز' : d.dayOffset === 1 ? 'فردا' : d.persianDayName} - {toPersianDigits(d.persianDayNum)} {d.persianMonthName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(item, () => onRescheduleProject(item.project, targetDate))
                      }
                      className="text-[11px] font-bold text-brand-ink hover:underline cursor-pointer px-1 shrink-0"
                    >
                      انتقال
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      if (
                        !confirm(
                          `پروژه «${item.project.title || item.project.customerName}» به عنوان «انجام‌شده» بسته شود و به QC برود؟`
                        )
                      ) {
                        return;
                      }
                      void runAction(item, () => onQuickCloseProject(item.project));
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg border border-emerald-600/45 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>انجام شد (بستن سریع)</span>
                  </button>

                  {onReturnToBooking && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        if (
                          !confirm(
                            `پروژه «${item.project.title || item.project.customerName}» از برنامه نصب به رزرو فروش برگردد؟`
                          )
                        ) {
                          return;
                        }
                        void runAction(item, () => onReturnToBooking(item.project));
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg border border-line bg-canvas hover:bg-raised text-ink-2 hover:text-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>برگشت به رزرو</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
