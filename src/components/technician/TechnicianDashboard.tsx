import React, { useState, useEffect } from 'react';
import { Project, User, SystemSettings, ProjectStatus, MaterialRequest, Ticket } from '../../types';
import { ProjectCard, type ProjectSyncBadgeState } from './ProjectCard';
import { Calendar, Activity } from 'lucide-react';
import { FigureLine } from '../ui/FigureLine';
import { DashboardTitle } from '../ui/DashboardTitle';
import { getUpcomingDays, toPersianDigits } from '../../utils/jalali';
import { isProjectScheduledOnDate } from '../../utils/multiDay';

interface Props {
  currentUser: User;
  settings: SystemSettings;
  projects: Project[];
  onViewProposal: (project: Project) => void;
  onOpenToolChecklist: (project: Project) => void;
  onOpenTicketModal: (project: Project) => void;
  onOpenCompletionModal: (project: Project) => void;
  onOpenDailyLogModal?: (project: Project) => void;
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
}) => {
  const isLead = currentUser.role === 'LEAD_TECHNICIAN';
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

  // PRIORITY JOBS: In-Flight, Stuck, Paused, or QC Rejected that need immediate attention
  const openProjects = activeProjects.filter((p) => {
    if (!isProjectAssignedToMe(p)) return false;
    const isEnRouteOrInProgress = p.status === 'EN_ROUTE' || p.status === 'IN_PROGRESS';
    const isStuck = p.status === 'STUCK';
    const isPaused = p.status === 'PAUSED';
    const isQcRejected = p.qcStatus === 'REJECTED';
    const hasUnresolvedDefects = Boolean(
      p.qcDefects && p.qcDefects.some((d) => d.status !== 'RESOLVED' && d.status !== 'VERIFIED')
    );
    return isEnRouteOrInProgress || isStuck || isPaused || isQcRejected || hasUnresolvedDefects;
  });

  // فقط وقتی چیزی واقعاً گیر دارد (توقف، رد QC، ایراد باز) بخش بالا قرمز و چشمک‌زن می‌شود؛
  // کار عادی در جریان نباید مثل هشدار به نظر برسد.
  const needsAttention = openProjects.some(
    (p) =>
      p.status === 'STUCK' ||
      p.qcStatus === 'REJECTED' ||
      Boolean(p.qcDefects && p.qcDefects.some((d) => d.status !== 'RESOLVED' && d.status !== 'VERIFIED'))
  );

  // OPEN PROJECT IDS for deduplication so no job ever appears twice!
  const openProjectIds = new Set(openProjects.map((p) => p.id));
  // a job this crew is already driving to / working on (used to warn before starting another one)
  const busyProjects = activeProjects.filter(
    (p) => isProjectAssignedToMe(p) && (p.status === 'IN_PROGRESS' || p.status === 'EN_ROUTE')
  );

  // TODAY'S JOBS (for greeting summary)
  const todayKey = visibleDays.find((d) => d.isToday)?.dateKey;
  const todayProjectsCount = todayKey
    ? activeProjects.filter(
        (p) => isProjectScheduledOnDate(p, todayKey) && isProjectAssignedToMe(p)
      ).length
    : 0;

  // SCHEDULED JOBS for selected date (strictly excluding open projects already displayed above)
  const filteredScheduledProjects = activeProjects.filter((p) => {
    if (!isProjectScheduledOnDate(p, selectedDateKey)) return false;
    // DEDUPLICATION: if already shown in priority open projects, skip here!
    if (openProjectIds.has(p.id)) return false;
    if (isLead && viewScope === 'ALL_DAY_JOBS') return true;
    return isProjectAssignedToMe(p);
  });

  const selectedDayInfo = visibleDays.find((d) => d.dateKey === selectedDateKey);
  const weekCount = activeProjects.filter(
    (p) => isProjectAssignedToMe(p) && visibleDays.some((d) => isProjectScheduledOnDate(p, d.dateKey))
  ).length;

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
            value: toPersianDigits(openProjects.length),
            label: needsAttention ? 'نیاز به پیگیری' : 'کار در جریان',
            bad: needsAttention,
            muted: openProjects.length === 0,
          },
          { key: 'week', value: toPersianDigits(weekCount), label: `کار در ${toPersianDigits(visibleDays.length)} روز آینده`, muted: weekCount === 0 },
        ]}
      />

      {/* PRIORITY JOBS: Open, in-flight, stuck, or QC-rejected jobs (Show FIRST) */}
      {openProjects.length > 0 && (
        <section
          className={`space-y-3 sm:bg-surface sm:p-4 sm:rounded-[20px] sm:border ${
            needsAttention ? 'sm:border-rose-500/40' : 'sm:border-line'
          }`}
        >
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
              <span className="text-base font-semibold">{needsAttention ? 'نیاز به پیگیری' : 'کار در جریان'}</span>
            </div>
            {openProjects.length > 1 && (
              <span className="text-xs bg-raised text-ink px-2 py-0.5 rounded font-bold tabular-nums">
                {toPersianDigits(openProjects.length)}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {openProjects.map((proj) => (
              <ProjectCard
                key={`open-${proj.id}`}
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
              />
            ))}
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
            const count = activeProjects.filter(
              (p) =>
                isProjectScheduledOnDate(p, day.dateKey) &&
                (viewScope === 'ALL_DAY_JOBS' && isLead ? true : isProjectAssignedToMe(p))
            ).length;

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
                  <span
                    className={`mt-1 text-[12px] px-1.5 py-0.2 rounded font-bold tabular-nums ${
                      isSelected
                        ? 'bg-brand text-on-brand'
                        : 'bg-raised text-brand-ink border border-brand/30'
                    }`}
                  >
                    {toPersianDigits(count)}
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
            {openProjects.length > 0 && selectedDateKey === todayKey
              ? 'کار امروز شما در بخش بالا نمایش داده شده است.'
              : 'برای این روز مأموریتی ثبت نشده است.'}
          </div>
        ) : (
          filteredScheduledProjects.map((proj) => (
            <ProjectCard
              key={proj.id}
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
            />
          ))
        )}
      </div>
    </div>
  );
};
