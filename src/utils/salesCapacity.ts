import {
  SalesProjectBooking,
  DailyLathCapacity,
  BookingOption,
  SalesRepProfile,
  TeamDayAllocation,
  User,
  Project,
} from '../types';
import { getUpcomingDays, formatToPersianDateString } from './jalali';
import { PermanentError } from './offlineQueue';
import { STORAGE_KEYS as APP_STORAGE_KEYS } from './storage';

const USERS_STORAGE_KEY = APP_STORAGE_KEYS.USERS;

// مقادیر پیش‌فرض (فقط وقتی مدیر QC در تنظیمات چیزی تعیین نکرده باشد)
export const MAX_LATHS_PER_TEAM = 20;
export const TOTAL_INSTALLATION_TEAMS = 2;
export const MAX_DAILY_COMPANY_LATHS = 40; // 2 اکیپ × 20 لت

export const INSTALLATION_TEAMS = [
  { id: 'TEAM_1', name: 'اکیپ نصب 1', lead: '' },
  { id: 'TEAM_2', name: 'اکیپ نصب 2', lead: '' },
];

// ============================================================================
// ظرفیت قابل تنظیم (تعداد اکیپ و لت هر اکیپ) — تعیین توسط مدیر QC در تنظیمات
// ============================================================================
export const SALES_CAPACITY_LIMITS = { minTeams: 1, maxTeams: 12, minLaths: 1, maxLaths: 200, minJobs: 1, maxJobs: 50 } as const;
/** پیش‌فرض سقف تعداد نصب در روز وقتی مبنا «تعداد کار» است */
export const DEFAULT_MAX_JOBS_PER_DAY = 5;
/** بیشترین تعداد روزی که یک رزرو در حالت «تعداد کار» می‌گیرد */
export const MAX_JOB_DAYS = 10;

/**
 * مبنای ظرفیت تقویم رزرو فروش:
 * - LATHS: تعداد اکیپ × لت هر اکیپ (روش قبلی)
 * - JOBS: سقف تعداد نصب در روز؛ هر روزِ هر رزرو یک کار حساب می‌شود و تعداد لت مهم نیست
 */
export type SalesCapacityMode = 'LATHS' | 'JOBS';
const CAPACITY_CONFIG_KEY = 'talaei_sales_capacity_config_v1';
export const SALES_CAPACITY_CHANGED_EVENT = 'talaei_sales_capacity_changed';

export interface SalesCapacityConfig {
  teamCount: number;
  lathsPerTeam: number;
  /** نام نمایشی اکیپ‌ها بر اساس شناسه (اختیاری؛ از فهرست اکیپ‌های واقعی) */
  teamNames?: Record<string, string>;
  /** روزهای کاری هفته به شماره Date.getDay() (5 = جمعه). همان تنظیمی که برنامه‌ریزی نصب استفاده می‌کند */
  workingDays?: number[];
  mode?: SalesCapacityMode;
  maxJobsPerDay?: number;
  /** روزهایی که مدیر QC دستی برای رزرو فروش بسته است: تاریخ → علت (می‌تواند خالی باشد). تقویم نصب را نمی‌بندد. */
  closedDates?: Record<string, string>;
}

/** پیش‌فرض: همه روزها به جز جمعه — مطابق برنامه‌ریز نصب (capacity.ts) */
export const DEFAULT_WORKING_DAYS = [0, 1, 2, 3, 4, 6];

export interface ResolvedSalesCapacity {
  teamCount: number;
  lathsPerTeam: number;
  /** سقف روزانه به واحد فعال (لت یا کار) */
  dailyTotal: number;
  teams: { id: string; name: string }[];
  mode: SalesCapacityMode;
  maxJobsPerDay: number;
  /** برچسب واحد ظرفیت برای نمایش: «لت» یا «کار» */
  unitLabel: string;
}

// ارقام برنامه لاتین است (تصمیم سپهر)
const PERSIAN_NUM = (n: number) => String(n);

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeSalesCapacityConfig(cfg?: Partial<SalesCapacityConfig> | null): SalesCapacityConfig {
  return {
    teamCount: clampInt(cfg?.teamCount, SALES_CAPACITY_LIMITS.minTeams, SALES_CAPACITY_LIMITS.maxTeams, TOTAL_INSTALLATION_TEAMS),
    lathsPerTeam: clampInt(cfg?.lathsPerTeam, SALES_CAPACITY_LIMITS.minLaths, SALES_CAPACITY_LIMITS.maxLaths, MAX_LATHS_PER_TEAM),
    teamNames: cfg?.teamNames || {},
    workingDays: normalizeWorkingDays(cfg?.workingDays),
    mode: cfg?.mode === 'JOBS' ? 'JOBS' : 'LATHS',
    maxJobsPerDay: clampInt(cfg?.maxJobsPerDay, SALES_CAPACITY_LIMITS.minJobs, SALES_CAPACITY_LIMITS.maxJobs, DEFAULT_MAX_JOBS_PER_DAY),
    closedDates: normalizeClosedDates(cfg?.closedDates),
  };
}

function normalizeClosedDates(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, reason] of Object.entries(v as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) out[k] = typeof reason === 'string' ? reason.trim().slice(0, 120) : '';
  }
  return out;
}

function normalizeWorkingDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [...DEFAULT_WORKING_DAYS];
  const clean = Array.from(new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort();
  return clean.length > 0 ? clean : [...DEFAULT_WORKING_DAYS];
}

function dateFromKey(dateKey: string): Date {
  const [gy, gm, gd] = dateKey.split('-').map(Number);
  return new Date(gy, gm - 1, gd, 12, 0, 0);
}

function keyFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** آیا در این تاریخ نصب انجام می‌شود؟ (جمعه و روزهای غیرکاری: خیر) */
export function isSalesWorkingDay(dateKey: string): boolean {
  const days = capacityConfig.workingDays || DEFAULT_WORKING_DAYS;
  return days.includes(dateFromKey(dateKey).getDay());
}

/** روزی که مدیر QC دستی برای رزرو فروش بسته است؟ */
export function isSalesDayManuallyClosed(dateKey: string): boolean {
  return Object.prototype.hasOwnProperty.call(capacityConfig.closedDates || {}, dateKey);
}

/** آیا کارشناس فروش می‌تواند برای این روز رزرو ثبت کند؟ (روز کاری و دستی بسته نشده) */
export function isSalesBookingOpenDay(dateKey: string): boolean {
  return isSalesWorkingDay(dateKey) && !isSalesDayManuallyClosed(dateKey);
}

/** علت بسته بودن روز برای نمایش به فروش؛ برای روز باز null */
export function getSalesClosedReason(dateKey: string): string | null {
  if (isSalesDayManuallyClosed(dateKey)) return (capacityConfig.closedDates || {})[dateKey] || 'بسته برای رزرو';
  if (!isSalesWorkingDay(dateKey)) return 'تعطیل';
  return null;
}

/** روزهای بسته‌ی دستی (برای فهرست تنظیمات)، مرتب از نزدیک به دور */
export function getManualClosedDates(): { date: string; reason: string }[] {
  return Object.entries(capacityConfig.closedDates || {})
    .map(([date, reason]) => ({ date, reason }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** چند روز پشت‌سرهمِ قابل رزرو از تاریخ شروع (تعطیل و بسته‌ی دستی رد می‌شوند) */
export function bookingDaysFrom(startKey: string, count: number): string[] {
  if (!isSalesBookingOpenDay(startKey)) return [];
  const out: string[] = [];
  const d = dateFromKey(startKey);
  for (let guard = 0; out.length < count && guard < count * 7 + 60; guard++) {
    const key = keyFromDate(d);
    if (isSalesBookingOpenDay(key)) out.push(key);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/**
 * چند روز کاری پشت‌سرهم از تاریخ شروع (روزهای تعطیل رد می‌شوند).
 * اگر خود تاریخ شروع تعطیل باشد، فهرست خالی برمی‌گردد.
 */
export function workingDaysFrom(startKey: string, count: number): string[] {
  if (!isSalesWorkingDay(startKey)) return [];
  const out: string[] = [];
  const d = dateFromKey(startKey);
  for (let guard = 0; out.length < count && guard < count * 7 + 7; guard++) {
    const key = keyFromDate(d);
    if (isSalesWorkingDay(key)) out.push(key);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** وضعیت یک روز در تقویم فروش؛ «محدود» یعنی کمتر از ظرفیت یک اکیپ باقی مانده */
export type SalesDayStatus = 'CLOSED' | 'FULL' | 'LIMITED' | 'FREE';
export function getSalesDayStatus(day: DailyLathCapacity): SalesDayStatus {
  if (day.isClosed) return 'CLOSED';
  if (day.remainingLaths <= 0) return 'FULL';
  const limited = day.unit === 'JOB' ? 1 : getSalesCapacity().lathsPerTeam;
  if (day.remainingLaths <= limited) return 'LIMITED';
  return 'FREE';
}

function loadCapacityConfig(): SalesCapacityConfig {
  if (typeof window === 'undefined') return normalizeSalesCapacityConfig(null);
  try {
    const raw = localStorage.getItem(CAPACITY_CONFIG_KEY);
    return normalizeSalesCapacityConfig(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeSalesCapacityConfig(null);
  }
}

let capacityConfig: SalesCapacityConfig = loadCapacityConfig();

/** ظرفیت فعلی (تعداد اکیپ، لت هر اکیپ، سقف کل روزانه و فهرست اکیپ‌ها) */
export function getSalesCapacity(): ResolvedSalesCapacity {
  const { teamCount, lathsPerTeam, teamNames = {} } = capacityConfig;
  const mode: SalesCapacityMode = capacityConfig.mode === 'JOBS' ? 'JOBS' : 'LATHS';
  const maxJobsPerDay = capacityConfig.maxJobsPerDay || DEFAULT_MAX_JOBS_PER_DAY;
  const teams = Array.from({ length: teamCount }, (_, i) => {
    const id = `TEAM_${i + 1}`;
    return { id, name: teamNames[id] || `اکیپ نصب ${PERSIAN_NUM(i + 1)}` };
  });
  return {
    teamCount,
    lathsPerTeam,
    dailyTotal: mode === 'JOBS' ? maxJobsPerDay : teamCount * lathsPerTeam,
    teams,
    mode,
    maxJobsPerDay,
    unitLabel: mode === 'JOBS' ? 'کار' : 'لت',
  };
}

/** به‌روزرسانی ظرفیت (از تنظیمات سامانه). تقویم‌های باز بلافاصله دوباره محاسبه می‌شوند. */
export function setSalesCapacityConfig(cfg: Partial<SalesCapacityConfig>): void {
  const next = normalizeSalesCapacityConfig({ ...capacityConfig, ...cfg });
  const changed = JSON.stringify(next) !== JSON.stringify(capacityConfig);
  capacityConfig = next;
  if (!changed || typeof window === 'undefined') return;
  try {
    localStorage.setItem(CAPACITY_CONFIG_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors; in-memory config still applies
  }
  window.dispatchEvent(new Event(SALES_CAPACITY_CHANGED_EVENT));
  window.dispatchEvent(new Event('talaei_sales_bookings_updated'));
}

export const SALES_REPS_SEED: SalesRepProfile[] = [];

const STORAGE_KEY = 'talaei_sales_bookings_v1';
const PENDING_SYNC_KEY = 'talaei_sales_bookings_pending_sync_v1';

/** رویدادی که ماژول همگام‌سازی سرور به آن گوش می‌دهد تا تغییرات محلی را به Supabase ارسال کند. */
export const SALES_BOOKINGS_DIRTY_EVENT = 'talaei_sales_bookings_dirty';

export interface PendingSalesSync {
  upserts: string[];
  deletes: string[];
}

// In-memory mirrors when localStorage hits QuotaExceededError on mobile (iOS Safari / Android PWA)
let memoryPendingSync: PendingSalesSync | null = null;
let pendingSyncWriteFailed = false;

export function getPendingSalesSync(): PendingSalesSync {
  if (typeof window === 'undefined') return memoryPendingSync || { upserts: [], deletes: [] };
  if (pendingSyncWriteFailed && memoryPendingSync) {
    return { upserts: [...memoryPendingSync.upserts], deletes: [...memoryPendingSync.deletes] };
  }
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      upserts: Array.isArray(parsed?.upserts) ? parsed.upserts : [],
      deletes: Array.isArray(parsed?.deletes) ? parsed.deletes : [],
    };
  } catch {
    return memoryPendingSync || { upserts: [], deletes: [] };
  }
}

export function savePendingSalesSync(pending: PendingSalesSync): void {
  memoryPendingSync = { upserts: [...pending.upserts], deletes: [...pending.deletes] };
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(pending));
    pendingSyncWriteFailed = false;
  } catch {
    pendingSyncWriteFailed = true;
  }
}

/** علامت‌گذاری یک رزرو برای ارسال به سرور (ایجاد/ویرایش یا حذف). */
function markSalesBookingForSync(bookingId: string, kind: 'upsert' | 'delete'): void {
  if (typeof window === 'undefined') return;
  const pending = getPendingSalesSync();
  const upserts = new Set(pending.upserts);
  const deletes = new Set(pending.deletes);
  if (kind === 'upsert') {
    upserts.add(bookingId);
    deletes.delete(bookingId);
  } else {
    upserts.delete(bookingId);
    deletes.add(bookingId);
  }
  savePendingSalesSync({ upserts: [...upserts], deletes: [...deletes] });
  window.dispatchEvent(new Event(SALES_BOOKINGS_DIRTY_EVENT));
}

function getSeedBookings(): SalesProjectBooking[] {
  // Empty seed bookings for clean production environment (no mock/test data)
  return [];
}

// In-memory cache so fresh server/new bookings are never lost when localStorage hits quota on mobile
let memoryBookings: SalesProjectBooking[] | null = null;
let bookingsWriteFailed = false;

export function getStoredBookings(): SalesProjectBooking[] {
  if (typeof window === 'undefined') return memoryBookings || [];
  if (bookingsWriteFailed && memoryBookings !== null) {
    return memoryBookings;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      if (memoryBookings !== null && bookingsWriteFailed) return memoryBookings;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      } catch {
        // ignore quota error
      }
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return memoryBookings || [];
    // Automatically purge any dummy seed or test bookings
    const cleaned = (parsed as SalesProjectBooking[]).filter(
      (b) =>
        b &&
        b.id &&
        !b.id.startsWith('book-seed-') &&
        !b.id.startsWith('b-demo-') &&
        !b.id.startsWith('test-')
    );
    if (cleaned.length !== parsed.length) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      } catch {
        // ignore quota error
      }
    }
    return cleaned;
  } catch (err) {
    console.error('Failed to read sales bookings from localStorage:', err);
    return memoryBookings || [];
  }
}

export function saveStoredBookings(bookings: SalesProjectBooking[]): void {
  memoryBookings = bookings;
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
    bookingsWriteFailed = false;
  } catch (err) {
    // QuotaExceededError (commonly from base64 proposal photos): keep full data in memory and try writing lightweight copy
    bookingsWriteFailed = true;
    try {
      const lightweight = bookings.map((b) =>
        b.proposalImages?.some((img) => img.url?.startsWith('data:'))
          ? { ...b, proposalImages: b.proposalImages.filter((img) => !img.url?.startsWith('data:')) }
          : b
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
    } catch {
      console.error('Failed to save sales bookings to localStorage (kept in memory):', err);
    }
  }
  window.dispatchEvent(new Event('talaei_sales_bookings_updated'));
}

/**
 * محاسبه وضعیت و ظرفیت لت‌های یک روز مشخص برای همه اکیپ‌ها
 * با امکان مستثنی کردن یک رزرو خاص جهت سناریوی ویرایش
 */
export function getDailyCapacity(
  dateKey: string,
  customBookings?: SalesProjectBooking[],
  excludeBookingId?: string
): DailyLathCapacity {
  const allBookings = customBookings || getStoredBookings();
  const bookings = excludeBookingId
    ? allBookings.filter((b) => b.id !== excludeBookingId)
    : allBookings;

  // فیلتر رزروهایی که این روز خاص را تحت پوشش قرار می‌دهند
  const dayBookings = bookings.filter((b) => {
    if (b.daysDetails && b.daysDetails.length > 0) {
      return b.daysDetails.some((d) => d.date === dateKey);
    }
    return b.requestedDate === dateKey;
  });

  // ظرفیت هر اکیپ طبق تنظیمات مدیر QC؛ روز تعطیل یا بسته‌ی دستی ظرفیت ندارد
  const cap = getSalesCapacity();
  const isClosed = !isSalesBookingOpenDay(dateKey);
  const closedReason = getSalesClosedReason(dateKey) || undefined;

  // استخراج نام روز جلالی
  const [gy0, gm0, gd0] = dateKey.split('-').map(Number);
  const d0 = new Date(gy0, gm0 - 1, gd0);
  const jalali0 = formatToPersianDateString(d0);
  const dayName0 = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'][d0.getDay()] || 'شنبه';

  // مبنای «تعداد کار»: هر رزروی که این روز را پوشش می‌دهد یک کار است؛ لت و اکیپ مهم نیست
  if (cap.mode === 'JOBS') {
    const maxJobs = isClosed ? 0 : cap.maxJobsPerDay;
    const booked = dayBookings.length;
    return {
      date: dateKey,
      jalaliDate: jalali0,
      dayName: dayName0,
      maxLaths: maxJobs,
      bookedLaths: booked,
      remainingLaths: Math.max(0, maxJobs - booked),
      teams: [],
      bookingsCount: booked,
      isClosed,
      closedReason,
      manualClosed: isSalesDayManuallyClosed(dateKey),
      unit: 'JOB',
    };
  }
  const teamAllocations: TeamDayAllocation[] = cap.teams.map((t) => ({
    teamId: t.id,
    teamName: t.name,
    bookedLaths: 0,
    maxLaths: isClosed ? 0 : cap.lathsPerTeam,
  }));

  dayBookings.forEach((booking) => {
    const dayDetail = booking.daysDetails?.find((d) => d.date === dateKey);
    if (dayDetail && dayDetail.teams && dayDetail.teams.length > 0) {
      dayDetail.teams.forEach((t) => {
        const teamAlloc = teamAllocations.find((item) => item.teamId === t.teamId);
        if (teamAlloc) {
          teamAlloc.bookedLaths = Math.min(cap.lathsPerTeam, teamAlloc.bookedLaths + t.laths);
        }
      });
      return;
    }

    // حالت پشتیبان برای داده‌های بدون daysDetails (از جمله رزروهای ثبت‌شده در حالت JOBS پس از تغییر مبنا به LATHS)
    const allocList =
      Array.isArray(booking.allocatedTeams) && booking.allocatedTeams.length > 0
        ? booking.allocatedTeams
        : teamAllocations.map((t) => t.teamId);
    const teamsCount = Math.max(1, allocList.length);
    const lathsPerTeam = Math.ceil(Math.min(booking.lathsCount || 0, cap.dailyTotal) / teamsCount);

    allocList.forEach((tId) => {
      const teamAlloc = teamAllocations.find((item) => item.teamId === tId);
      if (teamAlloc) {
        teamAlloc.bookedLaths = Math.min(cap.lathsPerTeam, teamAlloc.bookedLaths + lathsPerTeam);
      }
    });
  });

  const totalBookedLaths = teamAllocations.reduce((sum, t) => sum + t.bookedLaths, 0);
  const maxLaths = isClosed ? 0 : cap.dailyTotal;
  const remainingLaths = Math.max(0, maxLaths - totalBookedLaths);

  // استخراج نام روز جلالی
  const [gy, gm, gd] = dateKey.split('-').map(Number);
  const d = new Date(gy, gm - 1, gd);
  const jalaliDateStr = formatToPersianDateString(d);
  const dayName = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'][d.getDay()] || 'شنبه';

  return {
    date: dateKey,
    jalaliDate: jalaliDateStr,
    dayName,
    maxLaths,
    bookedLaths: totalBookedLaths,
    remainingLaths,
    teams: teamAllocations,
    bookingsCount: dayBookings.length,
    isClosed,
    closedReason,
    manualClosed: isSalesDayManuallyClosed(dateKey),
    unit: 'LATH',
  };
}

/**
 * وضعیت ظرفیت روزانه از امروز تا 90 روز آینده
 */
export function getThreeMonthCapacities(daysCount = 90): DailyLathCapacity[] {
  const upcomingDays = getUpcomingDays(daysCount);
  const bookings = getStoredBookings();

  return upcomingDays.slice(0, daysCount).map((day) => {
    return getDailyCapacity(day.dateKey, bookings);
  });
}

/**
 * پیشنهاد دو حالت رزرو شناور به کارشناس فروش بر اساس تعداد لت درخواستی
 * با امکان مستثنی کردن رزرو در حال ویرایش جهت جلوگیری از اشغال کاذب ظرفیت
 */
export function calculateBookingOptions(
  lathsCount: number,
  requestedDateKey: string,
  excludeBookingId?: string,
  /** فقط در مبنای «تعداد کار»: چند روز کاری این کار طول می‌کشد */
  jobDays = 1
): {
  spreadOption: BookingOption;
  consecutiveOption: BookingOption;
} {
  const allBookings = getStoredBookings();
  const bookings = excludeBookingId
    ? allBookings.filter((b) => b.id !== excludeBookingId)
    : allBookings;
  const currentCapacity = getDailyCapacity(requestedDateKey, bookings);

  if (getSalesCapacity().mode === 'JOBS') {
    return calculateJobBookingOptions(requestedDateKey, bookings, jobDays);
  }


  // --------------------------------------------------------------------------
  // حالت اول: پخش بین چند اکیپ (SPREAD_DAILY)
  // اگر تعداد لت <= 40 باشد: در 1 روز انجام می‌شود.
  // اگر تعداد لت > 40 باشد (مانند 115 لت): بین اکیپ‌ها با سقف 40 لت در روز پخش می‌شود.
  // --------------------------------------------------------------------------
  let spreadOption: BookingOption;

  const cap = getSalesCapacity();
  const dailyTotalFa = PERSIAN_NUM(cap.dailyTotal);

  if (lathsCount <= cap.dailyTotal) {
    const availableTeams = currentCapacity.teams.filter(
      (t) => t.maxLaths - t.bookedLaths > 0
    );

    let remainingToSpread = lathsCount;
    const spreadTeams: { teamId: string; teamName: string; laths: number }[] = [];

    for (const team of availableTeams) {
      if (remainingToSpread <= 0) break;
      const freeCapacity = team.maxLaths - team.bookedLaths;
      const allocated = Math.min(freeCapacity, remainingToSpread);
      spreadTeams.push({
        teamId: team.teamId,
        teamName: team.teamName,
        laths: allocated,
      });
      remainingToSpread -= allocated;
    }

    const isSpreadAvailable = currentCapacity.remainingLaths >= lathsCount && remainingToSpread === 0;

    spreadOption = {
      mode: 'SPREAD_DAILY',
      title: `پخش همزمان بین ${spreadTeams.length > 1 ? `${spreadTeams.length} اکیپ` : 'اکیپ نصب'} در 1 روز`,
      description: isSpreadAvailable
        ? `انجام کامل کار در روز ${currentCapacity.dayName} با همکاری ${spreadTeams.map((t) => t.teamName).join(' و ')}`
        : `ظرفیت خالی این روز (${currentCapacity.remainingLaths} لت) کمتر از ${lathsCount} لت درخواستی است.`,
      isAvailable: isSpreadAvailable,
      requiredDays: 1,
      allocatedTeams: spreadTeams.map((t) => t.teamId),
      daysDetails: [
        {
          date: requestedDateKey,
          jalaliDate: currentCapacity.jalaliDate,
          teams: spreadTeams,
        },
      ],
    };
  } else {
    // سناریوی لت‌های بالا (> 40 لت، مانند 115 لت) با بسیج اکیپ‌ها و سقف روزانه 40 لت
    const spreadDaysNeeded = Math.ceil(lathsCount / cap.dailyTotal);
    let remLaths = lathsCount;
    let spreadMultiFit = true;
    const spreadDaysDetails: BookingOption['daysDetails'] = [];
    const allAllocatedTeamsSet = new Set<string>();

    const spreadDayKeys = bookingDaysFrom(requestedDateKey, spreadDaysNeeded);
    if (spreadDayKeys.length < spreadDaysNeeded) spreadMultiFit = false;
    for (let i = 0; i < spreadDayKeys.length; i++) {
      const checkDateKey = spreadDayKeys[i];
      const persianDateStr = formatToPersianDateString(dateFromKey(checkDateKey));
      const dayCap = getDailyCapacity(checkDateKey, bookings);

      const dayAllocatedTeams: { teamId: string; teamName: string; laths: number }[] = [];
      let neededForToday = Math.min(remLaths, cap.dailyTotal);

      if (dayCap.remainingLaths < neededForToday) {
        spreadMultiFit = false;
        break;
      }

      for (const t of dayCap.teams) {
        if (neededForToday <= 0) break;
        const freeInTeam = t.maxLaths - t.bookedLaths;
        if (freeInTeam > 0) {
          const alloc = Math.min(freeInTeam, neededForToday);
          dayAllocatedTeams.push({ teamId: t.teamId, teamName: t.teamName, laths: alloc });
          allAllocatedTeamsSet.add(t.teamId);
          neededForToday -= alloc;
        }
      }

      if (neededForToday > 0) {
        spreadMultiFit = false;
        break;
      }

      spreadDaysDetails.push({
        date: checkDateKey,
        jalaliDate: persianDateStr,
        teams: dayAllocatedTeams,
      });
      remLaths -= Math.min(remLaths, cap.dailyTotal);
    }

    spreadOption = {
      mode: 'SPREAD_DAILY',
      title: `بسیج همزمان اکیپ‌ها (سقف ${dailyTotalFa} لت/روز) در ${spreadDaysNeeded} روز`,
      description: spreadMultiFit
        ? `تحویل سریع ${lathsCount} لت ظرف ${spreadDaysNeeded} روز با حداکثر توان روزانه ${dailyTotalFa} لت`
        : `ظرفیت روزانه اکیپ‌ها در بازه ${spreadDaysNeeded} روزه پاسخگوی ${lathsCount} لت نیست.`,
      isAvailable: spreadMultiFit,
      requiredDays: spreadDaysNeeded,
      allocatedTeams: Array.from(allAllocatedTeamsSet),
      daysDetails: spreadDaysDetails,
    };
  }

  // --------------------------------------------------------------------------
  // حالت دوم: تخصیص یک اکیپ برای چند روز متوالی (CONSECUTIVE_DAYS)
  // تولید مستقیم روزهای متوالی از requestedDateKey تا هرگز به اشتباه خاموش نباشد!
  // --------------------------------------------------------------------------
  const consecutiveDaysNeeded = Math.ceil(lathsCount / cap.lathsPerTeam);
  let consecutiveAvailable = false;
  let chosenTeamId = 'TEAM_1';
  let chosenTeamName = cap.teams[0]?.name || 'اکیپ نصب';
  let consecutiveDaysDetails: BookingOption['daysDetails'] = [];

  for (const team of cap.teams) {
    let teamFit = true;
    const tempDetails: BookingOption['daysDetails'] = [];
    let remLaths = lathsCount;

    const teamDayKeys = bookingDaysFrom(requestedDateKey, consecutiveDaysNeeded);
    if (teamDayKeys.length < consecutiveDaysNeeded) teamFit = false;
    for (let i = 0; teamFit && i < teamDayKeys.length; i++) {
      const checkDateKey = teamDayKeys[i];
      const persianDateStr = formatToPersianDateString(dateFromKey(checkDateKey));

      const dayCap = getDailyCapacity(checkDateKey, bookings);
      const teamAlloc = dayCap.teams.find((t) => t.teamId === team.id);
      const freeInTeam = teamAlloc ? teamAlloc.maxLaths - teamAlloc.bookedLaths : 0;
      const neededToday = Math.min(cap.lathsPerTeam, remLaths);

      if (freeInTeam < neededToday) {
        teamFit = false;
        break;
      }

      tempDetails.push({
        date: checkDateKey,
        jalaliDate: persianDateStr,
        teams: [{ teamId: team.id, teamName: team.name, laths: neededToday }],
      });
      remLaths -= neededToday;
    }

    if (teamFit && remLaths === 0) {
      consecutiveAvailable = true;
      chosenTeamId = team.id;
      chosenTeamName = team.name;
      consecutiveDaysDetails = tempDetails;
      break;
    }
  }

  const consecutiveOption: BookingOption = {
    mode: 'CONSECUTIVE_DAYS',
    title: `رزرو اختصاصی یک اکیپ در ${consecutiveDaysNeeded} روز متوالی`,
    description: consecutiveAvailable
      ? `اختصاص ${chosenTeamName} به مدت ${consecutiveDaysNeeded} روز کاری متوالی (روزانه تا ${PERSIAN_NUM(cap.lathsPerTeam)} لت)`
      : `امکان رزرو ${consecutiveDaysNeeded} روز متوالی با یک اکیپ در این تاریخ وجود ندارد.`,
    isAvailable: consecutiveAvailable,
    requiredDays: consecutiveDaysNeeded,
    allocatedTeams: [chosenTeamId],
    daysDetails: consecutiveDaysDetails,
  };

  if (!isSalesBookingOpenDay(requestedDateKey)) {
    const closedText = closedDayText(requestedDateKey);
    spreadOption.isAvailable = false;
    spreadOption.description = closedText;
    consecutiveOption.isAvailable = false;
    consecutiveOption.description = closedText;
  }

  return { spreadOption, consecutiveOption };
}

function closedDayText(dateKey: string): string {
  return isSalesDayManuallyClosed(dateKey)
    ? `این روز برای رزرو بسته شده است${getSalesClosedReason(dateKey) && getSalesClosedReason(dateKey) !== 'بسته برای رزرو' ? ` (${getSalesClosedReason(dateKey)})` : ''}؛ روز دیگری انتخاب کنید.`
    : 'این روز تعطیل است و نصب انجام نمی‌شود؛ یک روز کاری انتخاب کنید.';
}

/** مبنای «تعداد کار»: کار N روزه، هر روزش یک جا از سقف همان روز می‌گیرد */
function calculateJobBookingOptions(
  requestedDateKey: string,
  bookings: SalesProjectBooking[],
  jobDaysRaw: number
): { spreadOption: BookingOption; consecutiveOption: BookingOption } {
  const jobDays = Math.min(MAX_JOB_DAYS, Math.max(1, Math.round(jobDaysRaw || 1)));
  const dayKeys = bookingDaysFrom(requestedDateKey, jobDays);
  const fullDays: string[] = [];
  const details: BookingOption['daysDetails'] = dayKeys.map((key) => {
    const cap = getDailyCapacity(key, bookings);
    if (cap.remainingLaths < 1) fullDays.push(`${cap.dayName} ${cap.jalaliDate}`);
    return { date: key, jalaliDate: cap.jalaliDate, teams: [] };
  });
  const open = isSalesBookingOpenDay(requestedDateKey);
  const available = open && dayKeys.length === jobDays && fullDays.length === 0;
  const daysText = jobDays === 1 ? 'یک روز' : `${PERSIAN_NUM(jobDays)} روز کاری`;
  const spreadOption: BookingOption = {
    mode: 'SPREAD_DAILY',
    title: `رزرو ${daysText}`,
    description: !open
      ? closedDayText(requestedDateKey)
      : available
        ? jobDays === 1
          ? 'یک جا از سقف نصب همین روز رزرو می‌شود.'
          : `از همین روز، ${daysText} (روزهای تعطیل و بسته رد می‌شوند): ${details.map((d) => d.jalaliDate).join('، ')}`
        : fullDays.length > 0
          ? `ظرفیت این روزها پر است: ${fullDays.join('، ')}`
          : 'روز کاری کافی در ادامه‌ی تقویم پیدا نشد.',
    isAvailable: available,
    requiredDays: jobDays,
    allocatedTeams: [],
    daysDetails: details,
  };
  const consecutiveOption: BookingOption = {
    ...spreadOption,
    mode: 'CONSECUTIVE_DAYS',
    isAvailable: false,
    description: 'در مبنای «تعداد کار» فقط یک روش رزرو هست.',
  };
  return { spreadOption, consecutiveOption };
}

/**
 * روش رزرو به‌صورت خودکار؛ کارشناس فروش نه نام اکیپ می‌بیند و نه اکیپ انتخاب می‌کند.
 * - کاری که در ظرفیت روزانه‌ی یک اکیپ جا می‌شود: همان روز.
 * - کار بزرگ‌تر از ظرفیت روزانه‌ی یک اکیپ (مثلاً ۳۰ لت با سقف ۱۵ لت): یک اکیپ چند روز پشت‌سرهم،
 *   پس از ظرفیت روزهای بعد هم کم می‌شود (قبلاً بین دو اکیپ در همان یک روز پخش می‌شد).
 * - فقط کاری بزرگ‌تر از کل ظرفیت یک روز، اگر یک اکیپ نتواند، با همه‌ی اکیپ‌ها در چند روز پخش می‌شود.
 */
export function pickBookingOption(
  opts: { spreadOption: BookingOption; consecutiveOption: BookingOption },
  jobsMode: boolean
): BookingOption {
  if (jobsMode) return opts.spreadOption;
  const { spreadOption, consecutiveOption } = opts;
  if (consecutiveOption.requiredDays <= 1) {
    if (spreadOption.isAvailable) return spreadOption;
    if (consecutiveOption.isAvailable) return consecutiveOption;
    return spreadOption;
  }
  if (consecutiveOption.isAvailable) return consecutiveOption;
  if (spreadOption.requiredDays > 1 && spreadOption.isAvailable) return spreadOption;
  return consecutiveOption;
}

/**
 * ثبت نهایی سفارش فروش و رزرو ظرفیت
 */
export function createSalesBooking(
  bookingInput: Omit<SalesProjectBooking, 'id' | 'createdAt'>
): SalesProjectBooking {
  const bookings = getStoredBookings();
  const id = `book-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const newBooking: SalesProjectBooking = {
    ...bookingInput,
    id,
    createdAt: new Date().toISOString(),
  };

  const updated = [newBooking, ...bookings];
  saveStoredBookings(updated);
  markSalesBookingForSync(newBooking.id, 'upsert');
  return newBooking;
}

/**
 * بررسی دسترسی ویرایش رزرو فروش:
 * 1. مدیرعامل دسترسی کامل دارد.
 * 2. کارشناس فروش فقط مجاز به ویرایش رزروهای ثبت‌شده توسط خودش می‌باشد.
 */
export function canEditSalesBooking(user: User, booking: SalesProjectBooking): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'CEO' || user.role === 'QC_MANAGER') return true;
  if (user.role === 'SALES_REP' || (user.role as string) === 'SALES') {
    // Ownership is decided by ID. Fuzzy name matching (substring) allowed one rep
    // to edit another rep's bookings when names overlapped (e.g. "علی" ⊂ "علی رضایی").
    if (booking.salesRepId) return booking.salesRepId === user.id;
    // Legacy bookings without an ID: exact (trimmed) name match only.
    return Boolean(booking.salesRepName && booking.salesRepName.trim() === user.name.trim());
  }
  return false;
}

/**
 * بررسی دسترسی حذف رزرو فروش:
 * منحصراً در اختیار مدیر اپ و QC (QC_MANAGER) می‌باشد.
 */
export function canDeleteSalesBooking(user: User): boolean {
  return Boolean(user && user.role === 'QC_MANAGER' && user.active);
}

/**
 * به‌روزرسانی اطلاعات پروژه یا تغییر تاریخ/تعداد لت‌های رزرو
 */
export function updateSalesBooking(
  bookingId: string,
  updates: Partial<Omit<SalesProjectBooking, 'id' | 'createdAt'>>,
  user?: User
): SalesProjectBooking {
  const bookings = getStoredBookings();
  const index = bookings.findIndex((b) => b.id === bookingId);
  if (index === -1) {
    throw new Error('رزرو مورد نظر یافت نشد.');
  }

  if (user && !canEditSalesBooking(user, bookings[index])) {
    throw new PermanentError('دسترسی غیرمجاز: کارشناس فروش فقط مجاز به ویرایش پروژه‌های ثبت‌شده توسط خود می‌باشد.');
  }

  const updatedBooking: SalesProjectBooking = {
    ...bookings[index],
    ...updates,
  };

  const updatedList = [...bookings];
  updatedList[index] = updatedBooking;
  saveStoredBookings(updatedList);
  markSalesBookingForSync(updatedBooking.id, 'upsert');
  return updatedBooking;
}

/**
 * انتساب رزرو فروش به پروژه اجرایی نصاب‌ها (توسط مدیر اپ و QC)
 */
export function linkBookingToInstallationProject(
  bookingId: string,
  projectId: string,
  scheduledDate: string,
  assignedTeamId: string,
  byName?: string
): boolean {
  const bookings = getStoredBookings();
  const index = bookings.findIndex((b) => b.id === bookingId);
  if (index === -1) return false;

  bookings[index] = {
    ...bookings[index],
    convertedToProjectId: projectId,
    scheduledInstallationDate: scheduledDate,
    assignedInstallationTeamId: assignedTeamId,
    ...(byName ? { convertedByName: byName } : {}),
    convertedAt: new Date().toISOString(),
  };

  saveStoredBookings(bookings);
  markSalesBookingForSync(bookingId, 'upsert');
  return true;
}

/** رزرو فروشی که این پروژه از آن ساخته شده (اگر باشد) */
export function findBookingForProject(projectId: string, bookings?: SalesProjectBooking[]): SalesProjectBooking | undefined {
  return (bookings || getStoredBookings()).find((b) => b.convertedToProjectId === projectId);
}

/** کاری که هنوز شروع نشده و از رزرو فروش آمده، می‌تواند به رزروها برگردد */
export function canReturnProjectToBooking(
  project: Pick<Project, 'id' | 'status' | 'startedAt' | 'workSessions'>,
  bookings?: SalesProjectBooking[]
): boolean {
  if (project.status !== 'SCHEDULED' && project.status !== 'MEASUREMENT_PENDING') return false;
  if (project.startedAt || (project.workSessions || []).length > 0) return false;
  return Boolean(findBookingForProject(project.id, bookings));
}

/**
 * آیا مدیر می‌تواند این پروژه را به سینی «رزرو شده» منتقل کند؟
 * شامل پروژه‌هایی که خود مدیر دستی ثبت یا لغو (CANCELLED) کرده و هنوز به رزرو منتقل نشده‌اند.
 */
export function canSendProjectToBooking(
  project: Pick<Project, 'status' | 'returnedToBookingId'>
): boolean {
  if (project.status === 'COMPLETED') return false;
  // فقط پروژه‌ای که هم لغو شده و هم قبلاً به رزرو منتقل شده دیگر نمایش داده نمی‌شود
  if (project.status === 'CANCELLED' && project.returnedToBookingId) return false;
  return true;
}

/**
 * برگرداندن رزرو به سینی «منتظر تخصیص»: پیوند با پروژه‌ی نصب برداشته می‌شود.
 * ظرفیت فروش همان روزها هم‌چنان برای این رزرو نگه داشته می‌شود.
 */
export function unlinkBookingFromProject(bookingId: string): boolean {
  const bookings = getStoredBookings();
  const index = bookings.findIndex((b) => b.id === bookingId);
  if (index === -1) return false;
  const {
    convertedToProjectId: _p,
    scheduledInstallationDate: _d,
    assignedInstallationTeamId: _t,
    convertedByName: _n,
    convertedAt: _a,
    ...rest
  } = bookings[index];
  bookings[index] = rest;
  saveStoredBookings(bookings);
  markSalesBookingForSync(bookingId, 'upsert');
  return true;
}

/**
 * حذف رزرو پروژه و آزادسازی ظرفیت لت‌ها (انحصاراً در پنل مدیر اپ و QC)
 */
export function deleteSalesBooking(bookingId: string, user?: User): boolean {
  if (user && !canDeleteSalesBooking(user)) {
    throw new PermanentError('دسترسی غیرمجاز: حذف پروژه منحصراً در اختیار مدیریت اپ و QC می‌باشد.');
  }

  const bookings = getStoredBookings();
  const filtered = bookings.filter((b) => b.id !== bookingId);
  if (filtered.length === bookings.length) {
    return false;
  }
  saveStoredBookings(filtered);
  markSalesBookingForSync(bookingId, 'delete');
  return true;
}

function getNonSalesUserIds(): Set<string> {
  const ids = new Set<string>([
    'u-ceo',
    'u-qc-manager',
    'u-real-technician',
    'u-coordinator',
    'u-measurement',
    'u-warehouse',
  ]);
  if (typeof window !== 'undefined') {
    try {
      // the people list the app actually keeps (an old, wrong key meant nobody was ever excluded)
      const raw = localStorage.getItem(USERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((u: any) => {
            if (u && u.id && u.role && u.role !== 'SALES_REP' && u.role !== 'SALES') {
              ids.add(u.id);
            }
          });
        }
      }
    } catch {
      // ignore
    }
  }
  return ids;
}

export function isExcludedFromSalesLeaderboard(
  repId: string,
  repName?: string,
  excludedUserIds?: string[]
): boolean {
  if (excludedUserIds && excludedUserIds.includes(repId)) return true;
  const nonSalesIds = getNonSalesUserIds();
  if (nonSalesIds.has(repId)) return true;
  if (repName) {
    const clean = repName.trim().toLowerCase();
    if (
      clean.includes('رحمانی') ||
      clean.includes('طلایی') ||
      clean.includes('مدیر') ||
      clean.includes('سرپرست') ||
      clean.includes('تکنسین') ||
      clean.includes('انبار') ||
      clean.includes('هماهنگی') ||
      clean.includes('متراژ') ||
      clean.includes('qc')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * محاسبه جدول رده‌بندی زنده کارشناسان فروش با منطق گیمیفیکیشن
 * مدیران سامانه، مدیرعامل و پرسنل غیرفروش از این جدول مستثنی هستند
 */
export function getSalesRepLeaderboard(
  customReps?: SalesRepProfile[],
  excludedUserIds?: string[]
): SalesRepProfile[] {
  const bookings = getStoredBookings();
  const baseReps = customReps || SALES_REPS_SEED;

  let candidateReps: SalesRepProfile[] = [];

  if (baseReps.length > 0) {
    candidateReps = baseReps.filter(
      (r) => !isExcludedFromSalesLeaderboard(r.id, r.name, excludedUserIds)
    );
  } else {
    // If no seeded reps, compute dynamically from existing bookings
    const repsMap = new Map<string, SalesRepProfile>();
    bookings.forEach((b) => {
      if (
        b.salesRepId &&
        !isExcludedFromSalesLeaderboard(b.salesRepId, b.salesRepName, excludedUserIds)
      ) {
        const existing = repsMap.get(b.salesRepId) || {
          id: b.salesRepId,
          name: b.salesRepName || 'کارشناس فروش',
          phone: '',
          avatarIcon: '🎯',
          caricatureTag: '',
          rankBadge: 'STANDARD' as const,
          monthlyProjectsCount: 0,
          monthlyLathsCount: 0,
          activeBookingDays: 0,
          winStreak: 0,
        };
        repsMap.set(b.salesRepId, existing);
      }
    });
    candidateReps = Array.from(repsMap.values());
  }

  return candidateReps
    .map((rep) => {
      const repBookings = bookings.filter((b) => b.salesRepId === rep.id);
      const projectsCount = rep.monthlyProjectsCount + repBookings.length;
      const lathsCount = rep.monthlyLathsCount + repBookings.reduce((sum, b) => sum + b.lathsCount, 0);
      const uniqueDays = new Set(repBookings.map((b) => b.requestedDate)).size;

      return {
        ...rep,
        monthlyProjectsCount: projectsCount,
        monthlyLathsCount: lathsCount,
        activeBookingDays: Math.min(30, rep.activeBookingDays + uniqueDays),
      };
    })
    .sort((a, b) => b.monthlyProjectsCount - a.monthlyProjectsCount)
    .map((rep, idx) => {
      let rankBadge: SalesRepProfile['rankBadge'] = 'STANDARD';
      let caricatureTag = rep.caricatureTag;

      if (idx === 0) {
        rankBadge = 'GOLD';
        caricatureTag = 'شکارچی لت و شید 🥇';
      } else if (idx === 1) {
        rankBadge = 'SILVER';
        caricatureTag = 'تیرانداز سرعت رزرو 🥈';
      } else if (idx === 2) {
        rankBadge = 'BRONZE';
        caricatureTag = 'فرمانده روزهای طلایی 🥉';
      }

      return {
        ...rep,
        rankBadge,
        caricatureTag,
      };
    });
}
