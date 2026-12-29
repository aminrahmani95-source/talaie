/**
 * شناسایی کارهای بلاتکلیف (شروع‌نشده، نرسیدن برن، یا بازمانده از روزهای قبل)
 * و محاسبه‌ی آمار و امتیاز «انضباط ثبت» برای هر اکیپ/سرپرست.
 */
import type { Project, User } from '../types';
import { getDayInfoFromDateKey, localDateKey, toPersianDigits } from './jalali';
import { getCalendarDayDiff, getProjectScheduleDays, scheduleDayLabel } from './multiDay';
import { getDisplayName } from './technicianName';

export type TriageReason = 'STALE_OPEN' | 'MISSED_VISIT' | 'OVERDUE_SCHEDULED';

export interface UnresolvedTriageItem {
  project: Project;
  reason: TriageReason;
  /** YYYY-MM-DD of the missed/stale date */
  referenceDate: string;
  referenceDateLabel: string;
  daysOld: number;
  teamName: string;
  missedVisitBy?: string;
}

function normalizeDateKey(raw?: string | null): string | null {
  if (!raw) return null;
  const s = raw.replace(/\//g, '-').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function formatDateBadge(dateKey: string): string {
  const info = getDayInfoFromDateKey(dateKey);
  if (info) {
    return `${info.persianDayName} ${toPersianDigits(info.persianDayNum)} ${info.persianMonthName}`;
  }
  return toPersianDigits(scheduleDayLabel(dateKey));
}

/** آخرین تاریخ برنامه‌ریزی‌شده‌ی پروژه */
export function getLastScheduledDateKey(project: Project): string | null {
  const days = getProjectScheduleDays(project);
  const candidate = days.length > 0 ? days[days.length - 1] : project.scheduledDate;
  return normalizeDateKey(candidate);
}

/** آیا سرپرست برای تاریخ فعلی این پروژه قبلاً «نرسیدیم بریم» ثبت کرده؟ */
export function getLatestMissedVisitLog(project: Project) {
  const logs = Array.isArray(project.dailyLogs) ? project.dailyLogs : [];
  const lastScheduled = getLastScheduledDateKey(project) || '';
  for (let i = logs.length - 1; i >= 0; i--) {
    const log = logs[i];
    if (log?.disciplineFlag === 'MISSED_VISIT') {
      const logDate = normalizeDateKey(log.date) || '';
      // اگر بعد از این ثبت، تاریخ پروژه به روز جدیدتری منتقل شده باشد، دیگر این برچسب منقضی است
      if (!lastScheduled || logDate >= lastScheduled) {
        return log;
      }
    }
  }
  return null;
}

/** آیا برای تاریخ مشخص‌شده یا بعد از آن، گزارش نصب / تأیید سرپرست ثبت شده است؟ */
function hasSubmittedReportOnOrAfter(project: Project, dateKey: string): boolean {
  const logs = Array.isArray(project.dailyLogs) ? project.dailyLogs : [];
  return logs.some((log) => {
    if (!log || log.disciplineFlag === 'MISSED_VISIT') return false;
    const hasReport = Boolean(log.installationReport || log.supervisorConfirmed);
    if (!hasReport) return false;
    const ld = normalizeDateKey(log.date);
    return Boolean(ld && ld >= dateKey);
  });
}

/** تاریخ باز ماندن پروژه‌ی EN_ROUTE یا IN_PROGRESS از روزهای قبل */
export function getStaleOpenDateKey(project: Project, todayKey: string): string | null {
  if (!todayKey) return null;
  if (project.status !== 'IN_PROGRESS' && project.status !== 'EN_ROUTE') return null;

  const sessions = project.workSessions || [];
  const openSession = [...sessions].reverse().find((s) => !s.endedAt && s.date);
  if (openSession?.date) {
    const d = normalizeDateKey(openSession.date);
    if (d && d >= todayKey) return null;
    if (d && d < todayKey) {
      if (hasSubmittedReportOnOrAfter(project, d)) return null;
      return d;
    }
  }

  // پروژه‌ی چندروزه که دیروز گزارشش ثبت و شیفتش بسته شده و امروز دوباره «در مسیر» شده است
  const hasClosedPriorSession = sessions.some((s) => Boolean(s.endedAt));
  const scheduledDays = getProjectScheduleDays(project);
  const isScheduledTodayOrFuture = scheduledDays.some((d) => d >= todayKey);
  if (
    project.status === 'EN_ROUTE' &&
    isScheduledTodayOrFuture &&
    (hasClosedPriorSession || hasSubmittedReportOnOrAfter(project, '1900-01-01'))
  ) {
    return null;
  }

  if (project.startedAt) {
    const started = localDateKey(new Date(project.startedAt));
    if (started && started >= todayKey) return null;
    if (started && started < todayKey) {
      if (hasSubmittedReportOnOrAfter(project, started)) return null;
      return started;
    }
  }

  const lastScheduled = getLastScheduledDateKey(project);
  if (lastScheduled && lastScheduled < todayKey) {
    if (hasSubmittedReportOnOrAfter(project, lastScheduled)) return null;
    return lastScheduled;
  }
  return null;
}

/**
 * فهرست همه‌ی پروژه‌های بلاتکلیف برای «میز تصفیه کارهای بلاتکلیف» مدیر:
 * 1. بازمانده از روز قبل (در حال نصب / در مسیر که یادشون رفت پایان بزنن)
 * 2. اعلام سرپرست: نرسیدیم بریم (نیاز به انتقال تاریخ یا برگشت به رزرو)
 * 3. شروع‌نشده از روز قبل تا ۱۴ روز گذشته (SCHEDULED)
 */
export function getUnresolvedTriageItems(
  projects: Project[],
  todayKey: string = localDateKey()
): UnresolvedTriageItem[] {
  const items: UnresolvedTriageItem[] = [];

  for (const p of projects) {
    if (p.status === 'COMPLETED' || p.status === 'CANCELLED' || p.status === 'MEASUREMENT_PENDING') {
      continue;
    }

    const teamName = p.assignedTeamName || 'بدون اکیپ';

    // 1. بازمانده از روز قبل (یادشون رفت پایان بزنن)
    const staleDate = getStaleOpenDateKey(p, todayKey);
    if (staleDate) {
      const daysOld = Math.max(1, getCalendarDayDiff(staleDate, todayKey));
      if (daysOld <= 30) {
        items.push({
          project: p,
          reason: 'STALE_OPEN',
          referenceDate: staleDate,
          referenceDateLabel: formatDateBadge(staleDate),
          daysOld,
          teamName,
        });
      }
      continue;
    }

    // 2. اعلام سرپرست: نرسیدیم بریم
    if (p.status === 'SCHEDULED') {
      const missedLog = getLatestMissedVisitLog(p);
      const lastScheduled = getLastScheduledDateKey(p);
      if (missedLog) {
        const refDate = lastScheduled || normalizeDateKey(missedLog.date) || todayKey;
        const daysOld = Math.max(0, getCalendarDayDiff(refDate, todayKey));
        items.push({
          project: p,
          reason: 'MISSED_VISIT',
          referenceDate: refDate,
          referenceDateLabel: formatDateBadge(refDate),
          daysOld,
          teamName,
          missedVisitBy: getDisplayName(missedLog.byUserName || ''),
        });
        continue;
      }

      // 3. شروع‌نشده از روز قبل (تا ۱۴ روز گذشته)
      if (lastScheduled && lastScheduled < todayKey) {
        const daysOld = getCalendarDayDiff(lastScheduled, todayKey);
        if (daysOld > 0 && daysOld <= 14) {
          items.push({
            project: p,
            reason: 'OVERDUE_SCHEDULED',
            referenceDate: lastScheduled,
            referenceDateLabel: formatDateBadge(lastScheduled),
            daysOld,
            teamName,
          });
        }
      }
    }
  }

  const rank: Record<TriageReason, number> = {
    STALE_OPEN: 1,
    MISSED_VISIT: 2,
    OVERDUE_SCHEDULED: 3,
  };

  return items.sort(
    (a, b) => rank[a.reason] - rank[b.reason] || b.daysOld - a.daysOld
  );
}

export interface TeamDisciplineStat {
  teamKey: string;
  teamName: string;
  leadName: string;
  totalTracked: number;
  forgotStartCount: number;
  forgotEndCount: number;
  missedVisitCount: number;
  cleanCount: number;
  scorePercent: number; // 0..100
}

/**
 * محاسبه آمار و امتیاز انضباط ثبت برای هر اکیپ (تعداد فراموشی شروع، فراموشی پایان، و نرسیدن به محل)
 */
export function computeTeamDisciplineStats(
  projects: Project[],
  users: User[] = [],
  todayKey: string = localDateKey()
): TeamDisciplineStat[] {
  const userMap = new Map(users.map((u) => [u.id, getDisplayName(u.name)]));
  const buckets = new Map<
    string,
    {
      teamKey: string;
      teamName: string;
      leadName: string;
      totalTracked: number;
      forgotStartCount: number;
      forgotEndCount: number;
      missedVisitCount: number;
      cleanCount: number;
    }
  >();

  for (const p of projects) {
    if (p.status === 'CANCELLED' || p.status === 'MEASUREMENT_PENDING') continue;
    if (!p.assignedTeamId && !p.assignedTeamName) continue;

    // فقط پروژه‌هایی که یا تمام شده‌اند، یا بازمانده‌اند، یا فراموشی/نرسیدن ثبت شده دارند
    const logs = Array.isArray(p.dailyLogs) ? p.dailyLogs : [];
    const hasForgotStartLog = logs.some((l) => l.disciplineFlag === 'FORGOT_START');
    const hasForgotEndLog = logs.some((l) => l.disciplineFlag === 'FORGOT_END');
    const hasMissedVisitLog = logs.some((l) => l.disciplineFlag === 'MISSED_VISIT');
    const isStaleOpen = Boolean(getStaleOpenDateKey(p, todayKey));

    // تشخیص خودکار فراموشی شروع در پروژه‌های تمام‌شده (اگر فاصله شروع و اتمام زیر ۲ دقیقه باشد)
    let inferredForgotStart = false;
    if (p.status === 'COMPLETED' && p.startedAt && p.completedAt) {
      const diffMs = new Date(p.completedAt).getTime() - new Date(p.startedAt).getTime();
      if (!Number.isNaN(diffMs) && diffMs >= 0 && diffMs < 2 * 60 * 1000) {
        inferredForgotStart = true;
      }
    }

    const isCompleted = p.status === 'COMPLETED';
    const isTracked = isCompleted || isStaleOpen || hasForgotStartLog || hasForgotEndLog || hasMissedVisitLog;
    if (!isTracked) continue;

    const teamKey = p.assignedTeamId || p.assignedTeamName || 'UNASSIGNED';
    const teamName = p.assignedTeamName || teamKey;
    const leadName = p.leadTechnicianId ? userMap.get(p.leadTechnicianId) || '' : '';

    const cur = buckets.get(teamKey) || {
      teamKey,
      teamName,
      leadName,
      totalTracked: 0,
      forgotStartCount: 0,
      forgotEndCount: 0,
      missedVisitCount: 0,
      cleanCount: 0,
    };
    if (!cur.leadName && leadName) cur.leadName = leadName;

    cur.totalTracked += 1;
    const forgotStart = hasForgotStartLog || inferredForgotStart;
    const forgotEnd = hasForgotEndLog || isStaleOpen;
    if (forgotStart) cur.forgotStartCount += 1;
    if (forgotEnd) cur.forgotEndCount += 1;
    if (hasMissedVisitLog) cur.missedVisitCount += 1;
    if (!forgotStart && !forgotEnd && !hasMissedVisitLog) cur.cleanCount += 1;

    buckets.set(teamKey, cur);
  }

  return [...buckets.values()]
    .map((b) => ({
      ...b,
      scorePercent: b.totalTracked > 0 ? Math.round((b.cleanCount / b.totalTracked) * 100) : 100,
    }))
    .sort((a, b) => a.scorePercent - b.scorePercent || b.totalTracked - a.totalTracked);
}

/**
 * وقتی مدیر تاریخ یک پروژه‌ی بازمانده از روزهای قبل (IN_PROGRESS / EN_ROUTE) را به امروز یا روز جدیدی
 * منتقل می‌کند، جلسه‌ی کاری باز قبلی را می‌بندد و وضعیت را به SCHEDULED برمی‌گرداند تا پروژه برای روز جدید
 * تمیز شروع شود و دیگر در «میز تصفیه» به عنوان بازمانده گیر نکند.
 */
export function buildRescheduleCleanupPatch(
  project: Project,
  targetDateKey: string,
  todayKey: string = localDateKey(),
  nowIso: string = new Date().toISOString(),
  forceResetToScheduled = false
): Partial<Project> {
  const normalizedTarget = normalizeDateKey(targetDateKey);
  const isStaleOpen = Boolean(getStaleOpenDateKey(project, todayKey));
  const shouldReset =
    forceResetToScheduled ||
    (isStaleOpen && Boolean(normalizedTarget && normalizedTarget >= todayKey));

  if (!shouldReset) return {};

  const existingSessions = Array.isArray(project.workSessions) ? project.workSessions : [];
  const hasOpenSession = existingSessions.some((s) => !s.endedAt);
  const closedSessions = hasOpenSession
    ? existingSessions.map((s) => (s.endedAt ? s : { ...s, endedAt: nowIso }))
    : existingSessions;

  return {
    status: 'SCHEDULED',
    ...(hasOpenSession ? { workSessions: closedSessions } : {}),
  };
}

/**
 * آیا یک پروژه‌ی نیمه‌کاره (PAUSED) برای امروز یا روزهای آینده تاریخ برنامه‌ریزی‌شده دارد؟
 * اگر تاریخ آخرین روزش گذشته باشد (مثل کار یک‌روزه‌ی نیمه‌کاره‌ای که هنوز روز ادامه نگرفته)،
 * نباید در داشبورد سرپرست مزاحم باشد تا مدیر از «ادامه‌ی کار» تقویم برایش روز جدید ثبت کند.
 */
export function isPausedProjectScheduledForTodayOrFuture(
  project: Project,
  todayKey: string = localDateKey()
): boolean {
  const days = getProjectScheduleDays(project);
  if (days.length > 0) {
    return days.some((d) => d >= todayKey);
  }
  const last = getLastScheduledDateKey(project);
  return Boolean(last && last >= todayKey);
}

/**
 * افزودن یک روز ادامه‌ی جدید به پروژه‌ی نیمه‌کاره (PAUSED) از تقویم نصب (۱ کلیک):
 * تاریخ روز اول را حفظ می‌کند، روز جدید را به scheduledDays اضافه می‌کند و endDate را به‌روز می‌کند
 * بدون اینکه پروژه بسته شود یا نیاز به QC داشته باشد.
 */
export function buildPausedContinuationDayPatch(
  project: Project,
  targetDateKey: string,
  team?: {
    id: string;
    name: string;
    leadTechnicianId?: string;
    assignedTechnicianIds?: string[];
  },
  nowIso: string = new Date().toISOString()
): Partial<Project> {
  const normalizedTarget = normalizeDateKey(targetDateKey) || localDateKey();
  const existingDays = getProjectScheduleDays(project)
    .map((d) => normalizeDateKey(d))
    .filter((d): d is string => Boolean(d));
  const mergedDays = Array.from(new Set([...existingDays, normalizedTarget])).sort();

  const firstDay = mergedDays[0] || normalizedTarget;
  const lastDay = mergedDays[mergedDays.length - 1] || normalizedTarget;

  const teamPatch: Partial<Project> =
    team && team.id && team.id !== project.assignedTeamId
      ? {
          assignedTeamId: team.id,
          assignedTeamName: team.name,
          ...(team.leadTechnicianId ? { leadTechnicianId: team.leadTechnicianId } : {}),
          ...(team.assignedTechnicianIds && team.assignedTechnicianIds.length > 0
            ? { assignedTechnicianIds: team.assignedTechnicianIds }
            : {}),
        }
      : {};

  return {
    scheduledDate: firstDay,
    endDate: lastDay,
    scheduledDays: mergedDays.length > 1 ? mergedDays : null,
    status: 'PAUSED',
    ...teamPatch,
    updatedAt: nowIso,
  };
}
