import { LeaveRequest, LeaveStatus, LeaveType, Project, SystemSettings, UserRole } from '../types';
import { getDayInfoFromDateKey, localDateKey, toPersianDigits } from './jalali';
import { getProjectScheduleDays } from './multiDay';

export const DEFAULT_LEAVE_MONTHLY_QUOTA_DAYS = 2;
export const DEFAULT_LEAVE_MIN_NOTICE_DAYS = 2;

const PERSIAN_MONTH_NAMES = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  REGULAR: 'مرخصی عادی',
  EMERGENCY: 'مرخصی اضطراری',
  SICK: 'مرخصی استعلاجی',
};

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  PENDING: 'در انتظار بررسی',
  APPROVED: 'تأیید شده',
  REJECTED: 'رد شده',
  CANCELLED: 'لغو شده',
};

export function canRequestLeave(role?: UserRole | string | null): boolean {
  return role === 'LEAD_TECHNICIAN' || role === 'TECHNICIAN';
}

export function canReviewLeaveRequests(role?: UserRole | string | null): boolean {
  return role === 'QC_MANAGER' || role === 'CEO' || role === 'SCHEDULING_COORDINATOR';
}

export function getLeaveMonthlyQuota(settings?: Partial<SystemSettings> | null): number {
  const raw = settings?.leaveMonthlyQuotaDays;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 15) {
    return Math.floor(raw);
  }
  return DEFAULT_LEAVE_MONTHLY_QUOTA_DAYS;
}

export function getLeaveMinNoticeDays(settings?: Partial<SystemSettings> | null): number {
  const raw = settings?.leaveMinNoticeDays;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 30) {
    return Math.floor(raw);
  }
  return DEFAULT_LEAVE_MIN_NOTICE_DAYS;
}

/**
 * Converts YYYY-MM-DD (Gregorian dateKey) into Jalali month key "YYYY-MM" (e.g. "1405-10").
 */
export function getJalaliMonthKeyFromDateKey(dateKey: string): string {
  const info = getDayInfoFromDateKey(dateKey);
  if (!info) return '';
  const parts = info.persianDateStr.split('/');
  if (parts.length < 2) return '';
  return `${parts[0]}-${parts[1].padStart(2, '0')}`;
}

export function getJalaliMonthLabel(jalaliMonthKey: string): string {
  const m = jalaliMonthKey.match(/^(\d{4})-(\d{2})$/);
  if (!m) return toPersianDigits(jalaliMonthKey);
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  const monthName = PERSIAN_MONTH_NAMES[monthIdx] || m[2];
  return `${monthName} ${toPersianDigits(year)}`;
}

export function parseDateKeyNoon(dateKey: string): Date | null {
  const m = dateKey?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function getCalendarDayDiffKeys(fromKey: string, toKey: string): number {
  const a = parseDateKeyNoon(fromKey);
  const b = parseDateKeyNoon(toKey);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Enumerates all YYYY-MM-DD dates from startDate to endDate inclusive (capped at 31 days).
 */
export function enumerateDateRange(startDate: string, endDate: string): string[] {
  const start = parseDateKeyNoon(startDate);
  const end = parseDateKeyNoon(endDate);
  if (!start || !end || end < start) return [];
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (diff > 30) return [];
  const out: string[] = [];
  for (let i = 0; i <= diff; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    out.push(localDateKey(d));
  }
  return out;
}

export function formatLeaveDateRangeJalali(startDate: string, endDate: string): string {
  const s = getDayInfoFromDateKey(startDate);
  const e = getDayInfoFromDateKey(endDate);
  if (!s) return toPersianDigits(startDate);
  const sLabel = `${s.persianDayName} ${toPersianDigits(s.persianDayNum)} ${s.persianMonthName}`;
  if (!e || startDate === endDate) return sLabel;
  const eLabel = `${e.persianDayName} ${toPersianDigits(e.persianDayNum)} ${e.persianMonthName}`;
  return `${sLabel} تا ${eLabel}`;
}

export interface MonthlyQuotaSummary {
  jalaliMonthKey: string;
  monthLabel: string;
  quotaDays: number;
  approvedDays: number;
  pendingDays: number;
  usedDays: number;
  remainingDays: number;
  isQuotaExhausted: boolean;
}

/**
 * Computes a user's REGULAR leave usage in a specific Jalali month (e.g. "1405-10").
 * Both APPROVED and PENDING regular requests count against remaining quota to prevent over-booking.
 * REJECTED and CANCELLED requests do not consume quota.
 */
export function getUserMonthlyRegularLeaveUsage(
  requests: LeaveRequest[],
  userId: string,
  jalaliMonthKey: string,
  settings?: Partial<SystemSettings> | null
): MonthlyQuotaSummary {
  const quotaDays = getLeaveMonthlyQuota(settings);
  let approvedDays = 0;
  let pendingDays = 0;

  for (const req of requests) {
    if (req.userId !== userId) continue;
    if (req.leaveType !== 'REGULAR') continue;
    if (req.status !== 'APPROVED' && req.status !== 'PENDING') continue;

    const dates = enumerateDateRange(req.startDate, req.endDate);
    let daysInMonth = 0;
    for (const dk of dates) {
      if (getJalaliMonthKeyFromDateKey(dk) === jalaliMonthKey) {
        daysInMonth += 1;
      }
    }
    if (daysInMonth <= 0 && req.jalaliMonthKey === jalaliMonthKey) {
      daysInMonth = req.daysCount || 1;
    }

    if (req.status === 'APPROVED') approvedDays += daysInMonth;
    else if (req.status === 'PENDING') pendingDays += daysInMonth;
  }

  const usedDays = approvedDays + pendingDays;
  const remainingDays = Math.max(0, quotaDays - usedDays);

  return {
    jalaliMonthKey,
    monthLabel: getJalaliMonthLabel(jalaliMonthKey),
    quotaDays,
    approvedDays,
    pendingDays,
    usedDays,
    remainingDays,
    isQuotaExhausted: remainingDays === 0,
  };
}

export interface LeaveValidationInput {
  userId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  existingRequests: LeaveRequest[];
  settings?: Partial<SystemSettings> | null;
  todayKey?: string;
}

export interface LeaveValidationResult {
  ok: boolean;
  error?: string;
  daysCount: number;
  jalaliMonthKey: string;
}

/**
 * Validates all business rules before allowing a technician/supervisor to submit a leave request:
 *  - Valid dates, not in the past, max 10 consecutive days
 *  - No overlap with user's existing PENDING or APPROVED requests
 *  - REGULAR: requires >= leaveMinNoticeDays advance notice AND monthly quota availability
 *  - EMERGENCY / SICK: only unlocked when user's REGULAR monthly quota is exhausted, and requires reason
 */
export function validateLeaveRequestSubmission(input: LeaveValidationInput): LeaveValidationResult {
  const todayKey = input.todayKey || localDateKey(new Date());
  const dates = enumerateDateRange(input.startDate, input.endDate);

  if (!input.startDate || !input.endDate || dates.length === 0) {
    return { ok: false, error: 'بازه تاریخ انتخاب‌شده معتبر نیست.', daysCount: 0, jalaliMonthKey: '' };
  }
  if (dates.length > 10) {
    return { ok: false, error: 'در هر درخواست حداکثر ۱۰ روز متوالی قابل ثبت است.', daysCount: dates.length, jalaliMonthKey: '' };
  }

  const daysUntilStart = getCalendarDayDiffKeys(todayKey, input.startDate);
  if (daysUntilStart < 0) {
    return { ok: false, error: 'برای تاریخ‌های گذشته امکان ثبت درخواست مرخصی وجود ندارد.', daysCount: dates.length, jalaliMonthKey: '' };
  }

  const startMonthKey = getJalaliMonthKeyFromDateKey(input.startDate);

  // Check overlap with existing PENDING / APPROVED requests for this user
  const activeOwn = input.existingRequests.filter(
    (r) => r.userId === input.userId && (r.status === 'PENDING' || r.status === 'APPROVED')
  );
  for (const r of activeOwn) {
    if (r.startDate <= input.endDate && r.endDate >= input.startDate) {
      return {
        ok: false,
        error: `با درخواست قبلی شما (${formatLeaveDateRangeJalali(r.startDate, r.endDate)}) تداخل تاریخ دارد.`,
        daysCount: dates.length,
        jalaliMonthKey: startMonthKey,
      };
    }
  }

  if (input.leaveType === 'REGULAR') {
    const minNotice = getLeaveMinNoticeDays(input.settings);
    if (daysUntilStart < minNotice) {
      return {
        ok: false,
        error: `مرخصی عادی باید حداقل ${toPersianDigits(minNotice)} روز زودتر ثبت شود.`,
        daysCount: dates.length,
        jalaliMonthKey: startMonthKey,
      };
    }

    // Group requested days by Jalali month and verify quota in each touched month
    const byMonth = new Map<string, number>();
    for (const dk of dates) {
      const mk = getJalaliMonthKeyFromDateKey(dk);
      byMonth.set(mk, (byMonth.get(mk) || 0) + 1);
    }

    for (const [mk, reqDays] of byMonth.entries()) {
      const summary = getUserMonthlyRegularLeaveUsage(input.existingRequests, input.userId, mk, input.settings);
      if (reqDays > summary.remainingDays) {
        if (summary.remainingDays === 0) {
          return {
            ok: false,
            error: `سهمیه‌ی مرخصی عادی شما در ${summary.monthLabel} (${toPersianDigits(summary.quotaDays)} روز) تکمیل شده است. در صورت ضرورت می‌توانید «مرخصی اضطراری / استعلاجی» ثبت کنید.`,
            daysCount: dates.length,
            jalaliMonthKey: startMonthKey,
          };
        }
        return {
          ok: false,
          error: `در ${summary.monthLabel} فقط ${toPersianDigits(summary.remainingDays)} روز سهمیه‌ی عادی باقی مانده است (درخواست شما ${toPersianDigits(reqDays)} روز است).`,
          daysCount: dates.length,
          jalaliMonthKey: startMonthKey,
        };
      }
    }

    return { ok: true, daysCount: dates.length, jalaliMonthKey: startMonthKey };
  }

  // EMERGENCY or SICK
  const monthSummary = getUserMonthlyRegularLeaveUsage(
    input.existingRequests,
    input.userId,
    startMonthKey,
    input.settings
  );
  if (!monthSummary.isQuotaExhausted) {
    return {
      ok: false,
      error: `هنوز ${toPersianDigits(monthSummary.remainingDays)} روز از سهمیه‌ی مرخصی عادی شما در ${monthSummary.monthLabel} باقی مانده است. درخواست اضطراری/استعلاجی پس از اتمام سهمیه‌ی ماهانه باز می‌شود.`,
      daysCount: dates.length,
      jalaliMonthKey: startMonthKey,
    };
  }

  if (input.reason.trim().length < 5) {
    return {
      ok: false,
      error: 'برای مرخصی اضطراری یا استعلاجی نوشتن علت/توضیحات (حداقل ۵ حرف) الزامی است.',
      daysCount: dates.length,
      jalaliMonthKey: startMonthKey,
    };
  }

  return { ok: true, daysCount: dates.length, jalaliMonthKey: startMonthKey };
}

/**
 * Returns all APPROVED leave requests covering a specific Gregorian YYYY-MM-DD dateKey.
 */
export function getApprovedLeavesOnDate(requests: LeaveRequest[], dateKey: string): LeaveRequest[] {
  if (!dateKey) return [];
  return requests.filter(
    (r) => r.status === 'APPROVED' && r.startDate <= dateKey && r.endDate >= dateKey
  );
}

/**
 * Returns the approved leave record if `userId` is on approved leave on `dateKey`.
 */
export function isUserOnApprovedLeaveOnDate(
  requests: LeaveRequest[],
  userId: string,
  dateKey: string
): LeaveRequest | null {
  if (!userId || !dateKey) return null;
  return (
    requests.find(
      (r) =>
        r.userId === userId &&
        r.status === 'APPROVED' &&
        r.startDate <= dateKey &&
        r.endDate >= dateKey
    ) || null
  );
}

export interface AssignmentLeaveConflict {
  userId: string;
  userName: string;
  dateKey: string;
  leave: LeaveRequest;
}

/**
 * Finds all soft conflicts where any of `userIds` has an APPROVED leave on any of `dateKeys`.
 */
export function getConflictingApprovedLeavesForAssignment(
  requests: LeaveRequest[],
  userIds: string[],
  dateKeys: string[]
): AssignmentLeaveConflict[] {
  if (!userIds.length || !dateKeys.length) return [];
  const idSet = new Set(userIds.filter(Boolean));
  const conflicts: AssignmentLeaveConflict[] = [];
  const seen = new Set<string>();

  for (const dk of dateKeys) {
    if (!dk) continue;
    for (const r of requests) {
      if (r.status !== 'APPROVED') continue;
      if (!idSet.has(r.userId)) continue;
      if (r.startDate <= dk && r.endDate >= dk) {
        const key = `${r.userId}:${dk}`;
        if (!seen.has(key)) {
          seen.add(key);
          conflicts.push({ userId: r.userId, userName: r.userName, dateKey: dk, leave: r });
        }
      }
    }
  }
  return conflicts;
}

/**
 * Finds active projects assigned to a user that overlap with a leave request date range.
 */
export function getProjectConflictsForLeave(
  leave: Pick<LeaveRequest, 'userId' | 'startDate' | 'endDate'>,
  projects: Project[]
): Project[] {
  const leaveDates = new Set(enumerateDateRange(leave.startDate, leave.endDate));
  if (leaveDates.size === 0) return [];

  return projects.filter((p) => {
    if (p.status === 'COMPLETED' || p.status === 'CANCELLED') {
      return false;
    }
    const isAssigned =
      p.leadTechnicianId === leave.userId ||
      (Array.isArray(p.assignedTechnicianIds) && p.assignedTechnicianIds.includes(leave.userId));
    if (!isAssigned) return false;

    const projectDays = getProjectScheduleDays(p);
    return projectDays.some((d) => leaveDates.has(d));
  });
}

/**
 * Finds other staff members who have APPROVED or PENDING leaves overlapping with `leave`.
 */
export function getCoWorkerLeavesOverlapping(
  leave: Pick<LeaveRequest, 'id' | 'userId' | 'startDate' | 'endDate'>,
  allRequests: LeaveRequest[]
): LeaveRequest[] {
  return allRequests.filter(
    (r) =>
      r.id !== leave.id &&
      r.userId !== leave.userId &&
      (r.status === 'APPROVED' || r.status === 'PENDING') &&
      r.startDate <= leave.endDate &&
      r.endDate >= leave.startDate
  );
}
