import React, { useState, useEffect } from 'react';
import { Project, User, SystemSettings, ProjectStatus, MaterialRequest, Ticket, LeaveRequest, LeaveType } from '../../types';
import { ProjectCard, type ProjectSyncBadgeState } from './ProjectCard';
import { LeaveRequestModal } from './LeaveRequestModal';
import { Calendar, CalendarOff, Activity, Layers, AlertTriangle, CheckCircle2, PauseCircle, AlertOctagon, X } from 'lucide-react';
import { FigureLine } from '../ui/FigureLine';
import { DashboardTitle } from '../ui/DashboardTitle';
import { getUpcomingDays, toPersianDigits, localDateKey, getDayInfoFromDateKey } from '../../utils/jalali';
import { getJalaliMonthKeyFromDateKey, getUserMonthlyRegularLeaveUsage } from '../../utils/leaveRequests';
import {
  isProjectScheduledOnDate,
  isProjectMultiDay,
  getProjectScheduleDays,
  getCalendarDayDiff,
  scheduleDayLabel,
} from '../../utils/multiDay';
import {
  getLatestMissedVisitLog,
  isPausedProjectScheduledForTodayOrFuture,
} from '../../utils/triageAndDiscipline';

/**
 * Returns the YYYY-MM-DD date of the forgotten open session/start/schedule
 * if a project is still EN_ROUTE or IN_PROGRESS from a previous calendar day.
 */
export function getStaleOpenProjectDate(project: Project, todayKey: string): string | null {
  if (!todayKey) return null;
  if (project.status !== 'IN_PROGRESS' && project.status !== 'EN_ROUTE') return null;

  const sessions = project.workSessions || [];
  const openSession = [...sessions].reverse().find((s) => !s.endedAt && s.date);
  if (openSession?.date) {
    const normalized = openSession.date.replace(/\//g, '-').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized) && normalized < todayKey) {
      return normalized;
    }
    if (normalized >= todayKey) return null;
  }

  if (project.startedAt) {
    const startedDate = localDateKey(new Date(project.startedAt));
    if (startedDate && startedDate < todayKey) {
      return startedDate;
    }
    if (startedDate >= todayKey) return null;
  }

  if (project.scheduledDate) {
    const lastDay =
      project.endDate && project.endDate > project.scheduledDate
        ? project.endDate
        : project.scheduledDate;
    const normalized = lastDay.replace(/\//g, '-').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized) && normalized < todayKey) {
      return normalized;
    }
  }

  return null;
}

function formatStaleDateLabel(dateKey: string): string {
  const info = getDayInfoFromDateKey(dateKey);
  if (info) {
    return `${info.persianDayName} ${toPersianDigits(info.persianDayNum)} ${info.persianMonthName}`;
  }
  return toPersianDigits(scheduleDayLabel(dateKey));
}

interface Props {
  currentUser: User;
  settings: SystemSettings;
  projects: Project[];
  onViewProposal: (project: Project) => void;
  onOpenToolChecklist: (project: Project) => void;
  onOpenTicketModal: (project: Project) => void;
  onOpenCompletionModal: (project: Project) => void;
  onOpenDailyLogModal?: (project: Project) => void;
  /** دیروز انجام دادیم (یادمون رفت شروع بزنیم) ← باز کردن مستقیم گزارش نصب با ثبت فراموشی شروع */
  onOpenForgotStartReport?: (project: Project) => void;
  /** اعلام سرپرست: نرسیدیم به محل پروژه برویم (رفع قفل و نمایش در میز تصفیه مدیر) */
  onReportMissedVisit?: (project: Project) => Promise<void> | void;
  onUpdateStatus: (projectId: string, from: ProjectStatus, to: ProjectStatus) => void;
  onSavePreInstallPhotosAndStart?: (projectId: string, photos: string[]) => Promise<void> | void;
  onOpenCertificate?: (project: Project) => void;
  onReportStuck?: (project: Project) => void;
  onConfirmTransfer?: (project: Project) => void;
  materialRequests?: MaterialRequest[];
  onOpenMaterialModal?: (project: Project) => void;
  onResolveDefect?: (projectId: string, defectId: string, resolutionNotes: string, photos?: string[]) => void;
  tickets?: Ticket[];
  /** پرسنل، برای نمایش سرپرست و نفرات هر پروژه */
  users?: User[];
  inFlightTransitions?: Set<string>;
  projectSyncStates?: Map<string, ProjectSyncBadgeState>;
  onRetryProjectSync?: (projectId: string) => Promise<void> | void;
  /** درخواست‌های مرخصی */
  leaveRequests?: LeaveRequest[];
  onSubmitLeave?: (payload: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    daysCount: number;
    jalaliMonthKey: string;
    reason: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCancelPendingLeave?: (leaveId: string) => Promise<{ ok: boolean; error?: string }>;
}

export const TechnicianDashboard: React.FC<Props> = ({
  currentUser,
  settings,
  projects,
  onViewProposal,
  onOpenToolChecklist,
  onOpenTicketModal,
  onOpenCompletionModal,
  onOpenDailyLogModal,
  onOpenForgotStartReport,
  onReportMissedVisit,
  onUpdateStatus,
  onSavePreInstallPhotosAndStart,
  onOpenCertificate,
  onReportStuck,
  onConfirmTransfer,
  materialRequests = [],
  onOpenMaterialModal,
  onResolveDefect,
  tickets = [],
  users = [],
  inFlightTransitions,
  projectSyncStates,
  onRetryProjectSync,
  leaveRequests = [],
  onSubmitLeave,
  onCancelPendingLeave,
}) => {
  const isLead = currentUser.role === 'LEAD_TECHNICIAN';
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const currentMonthKey = getJalaliMonthKeyFromDateKey(localDateKey(new Date()));
  const ownLeaves = leaveRequests.filter((r) => r.userId === currentUser.id);
  const ownPendingCount = ownLeaves.filter((r) => r.status === 'PENDING').length;
  const ownQuota = getUserMonthlyRegularLeaveUsage(ownLeaves, currentUser.id, currentMonthKey, settings);
  // پروژه‌های لغوشده یا برگشت‌خورده به رزرو فروش نباید در برنامه‌ی نصب سرپرست‌ها و تکنسین‌ها بمانند
  const activeProjects = projects.filter((p) => p.status !== 'CANCELLED');

  // Helper to check if a project belongs to current user
  const isProjectAssignedToMe = (p: Project) => {
    const techIds = p.assignedTechnicianIds || [];
    const isDirectTech = techIds.includes(currentUser.id);
    const isLead = p.leadTechnicianId === currentUser.id;
    const isTeamMatch = Boolean(
      currentUser.teamId &&
      p.assignedTeamId &&
      (p.assignedTeamId === currentUser.teamId ||
        p.assignedTeamId.toUpperCase() === currentUser.teamId.toUpperCase())
    );
    return isDirectTech || isLead || isTeamMatch;
  };

  const [visibleDays, setVisibleDays] = useState(() =>
    getUpcomingDays(Math.max(60, settings.visibilityWindowDays)).slice(0, settings.visibilityWindowDays)
  );

  // Find the first day with assigned jobs or fallback to first visible day
  const defaultDayKey =
    visibleDays.find((day) =>
      activeProjects.some((p) => isProjectScheduledOnDate(p, day.dateKey) && isProjectAssignedToMe(p))
    )?.dateKey || visibleDays[0]?.dateKey || '';

  const [selectedDateKey, setSelectedDateKey] = useState<string>(defaultDayKey);
  const [viewScope, setViewScope] = useState<'MY_JOBS' | 'ALL_DAY_JOBS'>('MY_JOBS');
  const [staleModalProject, setStaleModalProject] = useState<Project | null>(null);

  useEffect(() => {
    const updateDays = () => {
      const freshVisible = getUpcomingDays(Math.max(60, settings.visibilityWindowDays)).slice(0, settings.visibilityWindowDays);
      setVisibleDays(freshVisible);
      setSelectedDateKey((prev) => {
        if (freshVisible.some((d) => d.dateKey === prev)) {
          return prev;
        }
        const assignedDay = freshVisible.find((day) =>
          activeProjects.some((p) => isProjectScheduledOnDate(p, day.dateKey) && isProjectAssignedToMe(p))
        );
        return assignedDay?.dateKey || freshVisible[0]?.dateKey || '';
      });
    };

    const interval = setInterval(updateDays, 60000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        updateDays();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [settings.visibilityWindowDays, projects, currentUser.id, currentUser.teamId]);

  // TODAY KEY
  const todayKey = visibleDays.find((d) => d.isToday)?.dateKey || localDateKey();

  // Helper: unresolved defects / QC rejected
  const hasUrgentIssue = (p: Project) =>
    p.status === 'STUCK' ||
    p.qcStatus === 'REJECTED' ||
    Boolean(p.qcDefects && p.qcDefects.some((d) => d.status !== 'RESOLVED' && d.status !== 'VERIFIED'));

  // 1) کارهای فوری / فعال امروز (در مسیر، در حال نصب، متوقف، رد QC، ایراد باز)
  const activeTodayProjects = activeProjects.filter((p) => {
    if (!isProjectAssignedToMe(p)) return false;
    const isEnRouteOrInProgress = p.status === 'EN_ROUTE' || p.status === 'IN_PROGRESS';
    return isEnRouteOrInProgress || hasUrgentIssue(p);
  });

  // 2) ادامه کارهای چندروزه (نیمه‌کاره / PAUSED) — فقط اگر برای امروز برنامه‌ریزی داشته باشند.
  // پروژه‌های یک‌روزه‌ی نیمه‌کاره‌ای که تاریخشان گذشته و هنوز روز ادامه‌ای از طرف مدیر نگرفته‌اند
  // (مثل PRJ-1110 و PRJ-1108) در داشبورد سرپرست نمایش داده نمی‌شوند تا مدیر در تقویم برایشان تاریخ بگذارد.
  const pausedMultiDayProjects = activeProjects.filter((p) => {
    if (!isProjectAssignedToMe(p)) return false;
    if (hasUrgentIssue(p)) return false;
    if (p.status !== 'PAUSED') return false;
    return isPausedProjectScheduledForTodayOrFuture(p, todayKey) && isProjectScheduledOnDate(p, todayKey);
  });

  const openProjectIds = new Set([
    ...activeTodayProjects.map((p) => p.id),
    ...pausedMultiDayProjects.map((p) => p.id),
  ]);

  // 3) کارهای عقب‌افتاده (شروع‌نشده از روزهای قبل تا ۱۴ روز گذشته — بدون قفل کردن کار جدید امروز)
  const overdueScheduledProjects = activeProjects.filter((p) => {
    if (!isProjectAssignedToMe(p)) return false;
    if (openProjectIds.has(p.id)) return false;
    if (p.status !== 'SCHEDULED') return false;
    const days = getProjectScheduleDays(p);
    const lastDay = days.length > 0 ? days[days.length - 1] : p.scheduledDate;
    if (!lastDay) return false;
    const normalized = lastDay.replace(/\//g, '-').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
    const diff = getCalendarDayDiff(normalized, todayKey);
    return diff > 0 && diff <= 14;
  });

  const topListedIds = new Set([
    ...openProjectIds,
    ...overdueScheduledProjects.map((p) => p.id),
  ]);

  // کارهای باز فراموش‌شده از روزهای قبل (برای قفل الزامی پیش از شروع پروژه جدید)
  const staleOpenEntries = activeTodayProjects
    .map((p) => ({ project: p, staleDate: getStaleOpenProjectDate(p, todayKey) }))
    .filter((entry): entry is { project: Project; staleDate: string } => Boolean(entry.staleDate));
  // کارهای شروع‌نشده‌ی روز قبل که هنوز توسط سرپرست تعیین تکلیف («نرسیدیم بریم») نشده‌اند
  const unresolvedOverdueScheduled = overdueScheduledProjects.filter(
    (p) => !getLatestMissedVisitLog(p)
  );
  const primaryStaleJob = staleOpenEntries[0]?.project || unresolvedOverdueScheduled[0];
  const staleDateByProjectId = new Map(staleOpenEntries.map((e) => [e.project.id, e.staleDate]));
  const [missedVisitSubmitting, setMissedVisitSubmitting] = useState(false);

  // فقط وقتی چیزی واقعاً گیر دارد (توقف، رد QC، ایراد باز) بخش بالا قرمز می‌شود؛
  const needsAttention = activeTodayProjects.some(hasUrgentIssue);

  // a job this crew is already driving to / working on (used to warn before starting another one)
  const busyProjects = activeProjects.filter(
    (p) => isProjectAssignedToMe(p) && (p.status === 'IN_PROGRESS' || p.status === 'EN_ROUTE')
  );

  // TODAY'S JOBS (for greeting summary)
  const todayProjectsCount = todayKey
    ? activeProjects.filter(
        (p) => isProjectScheduledOnDate(p, todayKey) && isProjectAssignedToMe(p)
      ).length
    : 0;

  // SCHEDULED JOBS for selected date — شامل کارهای باز/بازمانده‌ای که تاریخشان همین روز است
  // تا بخش «مأموریت‌های امروز» هیچ‌وقت خالی و گمراه‌کننده نشود.
  const filteredScheduledProjects = activeProjects.filter((p) => {
    if (!isProjectScheduledOnDate(p, selectedDateKey)) return false;
    if (isLead && viewScope === 'ALL_DAY_JOBS') return true;
    return isProjectAssignedToMe(p);
  });

  // برای جلوگیری از نمایش تکراری کارت، پروژه‌هایی که همین الان در بخش «مأموریت‌های روز انتخاب‌شده»
  // نمایش داده می‌شوند، از لیست کارت‌های بخش بالا حذف می‌شوند (ولی هشدار بازماندگی و قفل الزامی حفظ می‌شود).
  const shownInSelectedDayIds = new Set(filteredScheduledProjects.map((p) => p.id));
  const visibleTopActiveProjects = activeTodayProjects.filter((p) => !shownInSelectedDayIds.has(p.id));
  const visibleTopPausedProjects = pausedMultiDayProjects.filter((p) => !shownInSelectedDayIds.has(p.id));
  const visibleTopOverdueProjects = overdueScheduledProjects.filter((p) => !shownInSelectedDayIds.has(p.id));

  const openProjectsCount = activeTodayProjects.length + pausedMultiDayProjects.length;
  const selectedDayInfo = visibleDays.find((d) => d.dateKey === selectedDateKey);
  const weekCount = activeProjects.filter(
    (p) => isProjectAssignedToMe(p) && visibleDays.some((d) => isProjectScheduledOnDate(p, d.dateKey))
  ).length;

  const staleModalDate = staleModalProject ? staleDateByProjectId.get(staleModalProject.id) : null;

  const renderProjectCard = (
    proj: Project,
    options: {
      key: string;
      viewDateKey?: string;
      isOverdue?: boolean;
      staleDateLabel?: string;
    }
  ) => (
    <ProjectCard
      key={options.key}
      project={proj}
      currentUser={currentUser}
      onViewProposal={onViewProposal}
      onOpenToolChecklist={onOpenToolChecklist}
      onOpenTicketModal={onOpenTicketModal}
      onOpenCompletionModal={onOpenCompletionModal}
      onOpenDailyLogModal={onOpenDailyLogModal}
      onUpdateStatus={onUpdateStatus}
      onSavePreInstallPhotosAndStart={onSavePreInstallPhotosAndStart}
      onOpenCertificate={onOpenCertificate}
      onReportStuck={onReportStuck}
      onConfirmTransfer={onConfirmTransfer}
      materialRequests={materialRequests}
      onOpenMaterialModal={onOpenMaterialModal}
      onResolveDefect={onResolveDefect}
      tickets={tickets}
      users={users}
      isTransitioning={inFlightTransitions?.has(proj.id)}
      syncState={projectSyncStates?.get(proj.id)}
      onRetrySync={onRetryProjectSync}
      busyWith={busyProjects.find((b) => b.id !== proj.id)}
      viewDateKey={options.viewDateKey}
      isOverdue={options.isOverdue}
      staleDateLabel={options.staleDateLabel}
      staleBlockingJob={primaryStaleJob}
      onBlockedByStaleJob={(staleJob) => setStaleModalProject(staleJob)}
    />
  );

  return (
    <div className="space-y-4 max-w-xl mx-auto pb-12">
      {/* سربرگ: نام صفحه و تاریخ، و (برای سرپرست) انتخاب نمایش */}
      <DashboardTitle
        title="کارهای من"
        meta={isLead ? 'سرپرست' : 'تکنسین'}
        action={
          isLead ? (
          <div role="group" aria-label="نمایش" className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-line text-[13px] shrink-0">
            {(
              [
                ['MY_JOBS', 'اکیپ من'],
                ['ALL_DAY_JOBS', 'همه'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={viewScope === id}
                onClick={() => setViewScope(id)}
                className={`min-h-[36px] px-3 rounded-lg font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  viewScope === id ? 'bg-ink text-canvas' : 'text-ink-2 hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          ) : undefined
        }
      />

      <FigureLine
        ariaLabel="خلاصه‌ی کارها"
        className="-mt-1"
        items={[
          { key: 'today', value: toPersianDigits(todayProjectsCount), label: 'مأموریت امروز', muted: todayProjectsCount === 0 },
          {
            key: 'open',
            value: toPersianDigits(openProjectsCount),
            label: needsAttention ? 'نیاز به پیگیری' : 'کار در جریان',
            bad: needsAttention,
            muted: openProjectsCount === 0,
          },
          { key: 'week', value: toPersianDigits(weekCount), label: `کار در ${toPersianDigits(visibleDays.length)} روز آینده`, muted: weekCount === 0 },
        ]}
      />

      {/* نوار ثابت سهمیه و درخواست مرخصی */}
      {onSubmitLeave && (
        <div className="rounded-2xl border border-line bg-surface px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-brand/15 text-brand flex items-center justify-center shrink-0">
              <CalendarOff className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-ink truncate">
                مانده سهمیه مرخصی ({ownQuota.monthLabel}):{' '}
                <span className={ownQuota.isQuotaExhausted ? 'text-amber-500' : 'text-emerald-500'}>
                  {toPersianDigits(ownQuota.remainingDays)} از {toPersianDigits(ownQuota.quotaDays)} روز
                </span>
              </div>
              {ownPendingCount > 0 && (
                <div className="text-[11px] text-amber-500 font-medium">
                  {toPersianDigits(ownPendingCount)} درخواست در انتظار بررسی مدیریت
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLeaveModalOpen(true)}
            className="px-3 py-2 rounded-xl bg-raised hover:bg-brand hover:text-canvas border border-line text-xs font-bold text-ink transition shrink-0 cursor-pointer"
          >
            ثبت / پیگیری مرخصی
          </button>
        </div>
      )}

      {/* 1) کارهای فوری / فعال امروز */}
      {(visibleTopActiveProjects.length > 0 || staleOpenEntries.length > 0) && (
        <section
          className={`space-y-3 sm:bg-surface sm:p-4 sm:rounded-[20px] sm:border ${
            needsAttention ? 'sm:border-rose-500/40' : 'sm:border-line'
          }`}
        >
          {visibleTopActiveProjects.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <div
                className={`flex items-center gap-2 text-xs font-bold ${
                  needsAttention ? 'text-rose-600 dark:text-rose-300' : 'text-ink'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${needsAttention ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  ></span>
                </span>
                <span className="text-base font-semibold">
                  {needsAttention ? 'نیاز به پیگیری و کارهای فعال' : 'کارهای فوری / فعال'}
                </span>
              </div>
              {visibleTopActiveProjects.length > 1 && (
                <span className="text-xs bg-raised text-ink px-2 py-0.5 rounded font-bold tabular-nums">
                  {toPersianDigits(visibleTopActiveProjects.length)}
                </span>
              )}
            </div>
          )}

          {staleOpenEntries.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {toPersianDigits(staleOpenEntries.length)} کار از روزهای قبل هنوز باز مانده است. پیش از شروع کار جدید باید تکلیف آن را مشخص کنید.
                </span>
              </div>
              {primaryStaleJob && (
                <button
                  type="button"
                  onClick={() => setStaleModalProject(primaryStaleJob)}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shrink-0"
                >
                  تعیین تکلیف
                </button>
              )}
            </div>
          )}

          {visibleTopActiveProjects.length > 0 && (
            <div className="space-y-3">
              {visibleTopActiveProjects.map((proj) => {
                const staleDate = staleDateByProjectId.get(proj.id);
                return renderProjectCard(proj, {
                  key: `active-${proj.id}`,
                  staleDateLabel: staleDate ? formatStaleDateLabel(staleDate) : undefined,
                });
              })}
            </div>
          )}
        </section>
      )}

      {/* 2) ادامه کارهای چندروزه (نیمه‌کاره / PAUSED) */}
      {visibleTopPausedProjects.length > 0 && (
        <section className="space-y-3 sm:bg-surface sm:p-4 sm:rounded-[20px] sm:border sm:border-indigo-500/35">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
              <Layers className="w-4 h-4 shrink-0" />
              <span className="text-base font-semibold">ادامه کارهای چندروزه (نیمه‌کاره)</span>
            </div>
            <span className="text-xs bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded font-bold tabular-nums">
              {toPersianDigits(visibleTopPausedProjects.length)}
            </span>
          </div>
          <div className="space-y-3">
            {visibleTopPausedProjects.map((proj) =>
              renderProjectCard(proj, {
                key: `paused-${proj.id}`,
                viewDateKey: todayKey,
              })
            )}
          </div>
        </section>
      )}

      {/* 3) کارهای عقب‌افتاده (شروع‌نشده از روزهای قبل) */}
      {visibleTopOverdueProjects.length > 0 && (
        <section className="space-y-3 sm:bg-surface sm:p-4 sm:rounded-[20px] sm:border sm:border-amber-500/35">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="text-base font-semibold">کارهای عقب‌افتاده (شروع‌نشده از روزهای قبل)</span>
            </div>
            <span className="text-xs bg-amber-500/15 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded font-bold tabular-nums">
              {toPersianDigits(visibleTopOverdueProjects.length)}
            </span>
          </div>
          <div className="space-y-3">
            {visibleTopOverdueProjects.map((proj) =>
              renderProjectCard(proj, {
                key: `overdue-${proj.id}`,
                isOverdue: true,
              })
            )}
          </div>
        </section>
      )}

      {/* Horizontal Day Tabs */}
      <div>
        <div className="text-[15px] font-semibold text-ink mb-2.5 px-1 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-ink-3" />
            <span>برنامه‌ی روزهای آینده</span>
          </span>
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
          role="tablist"
          aria-label="روزهای کاری"
        >
          {visibleDays.map((day) => {
            const isSelected = day.dateKey === selectedDateKey;
            const dayProjects = activeProjects.filter(
              (p) =>
                isProjectScheduledOnDate(p, day.dateKey) &&
                (viewScope === 'ALL_DAY_JOBS' && isLead ? true : isProjectAssignedToMe(p))
            );
            const count = dayProjects.length;
            const hasMultiDay = dayProjects.some((p) => isProjectMultiDay(p));

            return (
              <button
                key={day.dateKey}
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDateKey(day.dateKey)}
                className={`flex-shrink-0 flex flex-col items-center justify-center min-w-[74px] min-h-[76px] py-2 px-2.5 rounded-2xl border transition-colors text-center active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  isSelected
                    ? 'bg-raised text-ink border-brand ring-1 ring-brand/30 font-semibold'
                    : 'bg-surface text-ink-2 border-line hover:border-line-strong hover:text-ink'
                }`}
              >
                <span className="text-xs font-medium">
                  {day.isToday ? 'امروز' : day.dayOffset === 1 ? 'فردا' : day.persianDayName}
                </span>
                <span className="text-sm font-bold my-0.5 tabular-nums">
                  {toPersianDigits(day.persianDayNum)}
                </span>
                <span className="text-[12px] opacity-75">{day.persianMonthName}</span>

                {count > 0 && (
                  <span className="mt-1 inline-flex items-center gap-1">
                    {hasMultiDay && (
                      <span
                        className="w-2 h-2 rounded-full bg-teal-500 shrink-0"
                        title="دارای پروژه چندروزه"
                        aria-label="دارای پروژه چندروزه"
                      />
                    )}
                    <span
                      className={`text-[12px] px-1.5 py-0.2 rounded font-bold tabular-nums ${
                        isSelected
                          ? 'bg-brand text-on-brand'
                          : 'bg-raised text-brand-ink border border-brand/30'
                      }`}
                    >
                      {toPersianDigits(count)}
                    </span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Scheduled Jobs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="text-[15px] font-semibold text-ink flex items-center gap-2">
            <Activity className="w-4 h-4 text-ink-3" />
            مأموریت‌های {selectedDayInfo?.persianDayName} {selectedDayInfo?.persianDayNum ? toPersianDigits(selectedDayInfo.persianDayNum) : ''}{' '}
            {selectedDayInfo?.persianMonthName}
          </div>
          {filteredScheduledProjects.length > 0 && (
            <span className="text-xs text-ink-2 font-medium tabular-nums">
              {toPersianDigits(filteredScheduledProjects.length)} مأموریت
            </span>
          )}
        </div>

        {filteredScheduledProjects.length === 0 ? (
          <div className="bg-surface rounded-2xl px-5 py-8 text-center border border-dashed border-line text-sm text-ink-2">
            {openProjectsCount > 0 && selectedDateKey === todayKey
              ? 'کار امروز شما در بخش بالا نمایش داده شده است.'
              : 'برای این روز مأموریتی ثبت نشده است.'}
          </div>
        ) : (
          filteredScheduledProjects.map((proj) => {
            const staleDate = staleDateByProjectId.get(proj.id);
            return renderProjectCard(proj, {
              key: proj.id,
              viewDateKey: selectedDateKey,
              staleDateLabel: staleDate ? formatStaleDateLabel(staleDate) : undefined,
            });
          })
        )}
      </div>

      {/* پنجره الزامی تعیین تکلیف پروژه باز فراموش‌شده از روز قبل */}
      {staleModalProject && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تعیین تکلیف کار فراموش‌شده"
        >
          <div className="w-full sm:max-w-md bg-surface rounded-t-2xl sm:rounded-2xl border border-amber-500/40 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-ink">
                    ابتدا تکلیف کار روز قبل را مشخص کنید
                  </h3>
                  <p className="text-xs text-ink-2 leading-relaxed">
                    پروژه <span className="font-bold text-ink">«{staleModalProject.customerName || staleModalProject.title}»</span> ({staleModalProject.code})
                    {staleModalDate ? ` از ${formatStaleDateLabel(staleModalDate)}` : ''} هنوز در وضعیت{' '}
                    <span className="font-bold text-amber-700 dark:text-amber-300">
                      {staleModalProject.status === 'SCHEDULED'
                        ? 'شروع‌نشده (برنامه‌ریزی‌شده از روز قبل)'
                        : staleModalProject.status === 'EN_ROUTE'
                          ? 'در مسیر'
                          : 'در حال نصب'}
                    </span>{' '}
                    مانده است. برای شروع کار جدید یکی از گزینه‌های زیر را انتخاب کنید:
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStaleModalProject(null)}
                aria-label="بستن"
                className="p-1.5 rounded-lg text-ink-3 hover:text-ink hover:bg-raised cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {staleModalProject.status === 'SCHEDULED' ? (
                <>
                  <button
                    type="button"
                    disabled={missedVisitSubmitting}
                    onClick={() => {
                      const target = staleModalProject;
                      setStaleModalProject(null);
                      if (onOpenForgotStartReport) onOpenForgotStartReport(target);
                      else onOpenCompletionModal(target);
                    }}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>دیروز انجام دادیم (یادمون رفت شروع بزنیم)</span>
                  </button>

                  {onReportMissedVisit && (
                    <button
                      type="button"
                      disabled={missedVisitSubmitting}
                      onClick={async () => {
                        const target = staleModalProject;
                        setMissedVisitSubmitting(true);
                        try {
                          await onReportMissedVisit(target);
                          setStaleModalProject(null);
                        } finally {
                          setMissedVisitSubmitting(false);
                        }
                      }}
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-500/40 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {missedVisitSubmitting
                          ? 'در حال ثبت...'
                          : 'نرسیدیم بریم (اعلام به مدیر برای انتقال تاریخ)'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={missedVisitSubmitting}
                    onClick={() => {
                      const target = staleModalProject;
                      setStaleModalProject(null);
                      onUpdateStatus(target.id, 'SCHEDULED', 'EN_ROUTE');
                    }}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-brand hover:opacity-95 text-[#14110B] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <span>امروز میریم (شروع حرکت برای همین کار)</span>
                  </button>
                </>
              ) : staleModalProject.status === 'EN_ROUTE' ? (
                <>
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 leading-relaxed">
                    این پروژه هنوز در وضعیت <strong>در مسیر</strong> است و پیش از شروع نصب نمی‌توان اتمام یا توقف موقت برایش ثبت کرد. اگر به محل رسیده‌اید، روی کارت همین پروژه در بخش بالا دکمه‌ی <strong>«رسیدم / شروع نصب»</strong> را بزنید.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStaleModalProject(null)}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-brand hover:opacity-95 text-[#14110B] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>بازگشت به کارت کار برای شروع نصب</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = staleModalProject;
                      setStaleModalProject(null);
                      onOpenCompletionModal(target);
                    }}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>تمام شد (ثبت اتمام و ارسال به QC)</span>
                  </button>

                  {onOpenDailyLogModal && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = staleModalProject;
                        setStaleModalProject(null);
                        onOpenDailyLogModal(target);
                      }}
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <PauseCircle className="w-4 h-4 shrink-0" />
                      <span>هنوز تمام نشده / ادامه دارد (ثبت گزارش و توقف موقت)</span>
                    </button>
                  )}
                </>
              )}

              {onReportStuck && staleModalProject.status !== 'SCHEDULED' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = staleModalProject;
                    setStaleModalProject(null);
                    onReportStuck(target);
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-700 dark:text-rose-300 border border-rose-500/40 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <AlertOctagon className="w-4 h-4 shrink-0" />
                  <span>متوقف شد / مشکل خورد</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {onSubmitLeave && onCancelPendingLeave && (
        <LeaveRequestModal
          isOpen={leaveModalOpen}
          onClose={() => setLeaveModalOpen(false)}
          currentUser={currentUser}
          settings={settings}
          leaveRequests={ownLeaves}
          onSubmitLeave={onSubmitLeave}
          onCancelPendingLeave={onCancelPendingLeave}
        />
      )}
    </div>
  );
};
