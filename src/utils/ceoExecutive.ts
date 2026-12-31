import type { CeoDirective, Project, Ticket } from '../types';
import {
  PERSIAN_MONTH_NAMES,
  PERSIAN_WEEK_DAYS,
  formatJalali,
  gregorianToJalali,
  jalaliToGregorian,
  localDateKey,
  toEnglishDigits,
} from './jalali';
import { getProjectScheduleDays } from './multiDay';
import { isStuckOpen } from './navCounts';
import { stuckIncidentsOf } from './projectsReport';

export type CeoStatusTone = 'emerald' | 'brand' | 'sky' | 'amber' | 'rose' | 'neutral';

export interface CeoFriendlyStatus {
  label: string;
  shortLabel: string;
  tone: CeoStatusTone;
  group: 'APPROVED' | 'IN_PROGRESS' | 'SCHEDULED' | 'ATTENTION' | 'OTHER';
}

/**
 * تبدیل وضعیت فنی پروژه به برچسب شفاف، مدیریتی و کاملاً فارسی برای مدیرعامل
 */
export function getCeoFriendlyStatus(project: Project): CeoFriendlyStatus {
  if (project.status === 'CANCELLED') {
    return { label: 'لغوشده', shortLabel: 'لغو', tone: 'neutral', group: 'OTHER' };
  }
  if (isStuckOpen(project)) {
    return { label: 'متوقف · نیازمند پیگیری', shortLabel: 'متوقف', tone: 'rose', group: 'ATTENTION' };
  }
  if (project.status === 'COMPLETED' && project.qcStatus === 'APPROVED') {
    return { label: 'تکمیل و تأیید نهایی', shortLabel: 'تأیید نهایی', tone: 'emerald', group: 'APPROVED' };
  }
  if (project.status === 'COMPLETED' && project.qcStatus === 'REJECTED') {
    return { label: 'نیازمند اصلاح کیفی', shortLabel: 'اصلاحی', tone: 'rose', group: 'ATTENTION' };
  }
  if (project.status === 'COMPLETED') {
    return { label: 'نصب تمام‌شده · منتظر کنترل کیفیت', shortLabel: 'منتظر کنترل کیفیت', tone: 'amber', group: 'IN_PROGRESS' };
  }
  if (project.status === 'IN_PROGRESS') {
    return { label: 'در حال نصب در محل', shortLabel: 'در حال نصب', tone: 'brand', group: 'IN_PROGRESS' };
  }
  if (project.status === 'EN_ROUTE') {
    return { label: 'اکیپ در مسیر پروژه', shortLabel: 'در مسیر', tone: 'sky', group: 'IN_PROGRESS' };
  }
  if (project.status === 'PAUSED') {
    return { label: 'نیمه‌کاره · آماده ادامه اجرا', shortLabel: 'ادامه در نوبت بعد', tone: 'amber', group: 'IN_PROGRESS' };
  }
  if (project.status === 'MEASUREMENT_PENDING') {
    return { label: 'در انتظار اندازه‌گیری', shortLabel: 'اندازه‌گیری', tone: 'sky', group: 'SCHEDULED' };
  }
  return { label: 'برنامه‌ریزی‌شده', shortLabel: 'برنامه‌ریزی‌شده', tone: 'sky', group: 'SCHEDULED' };
}

/** نرمال‌سازی متن فارسی و اعداد برای جستجوی بی‌خطای مدیرعامل */
export function normalizePersianSearch(input: string): string {
  return toEnglishDigits(String(input || ''))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function searchCeoProjects(projects: Project[], query: string): Project[] {
  const q = normalizePersianSearch(query);
  if (!q) return projects;
  const tokens = q.split(' ').filter(Boolean);
  return projects.filter((p) => {
    const haystack = normalizePersianSearch(
      [
        p.customerName,
        p.title,
        p.code,
        p.customerPhone,
        p.address,
        p.assignedTeamName,
        p.salesRepName,
        p.scheduledDate ? formatJalali(p.scheduledDate) : '',
      ]
        .filter(Boolean)
        .join(' ')
    );
    return tokens.every((tok) => haystack.includes(tok));
  });
}

/** مرتب‌سازی پروژه‌های یک روز از زودترین ساعت به دیرترین ساعت */
export function sortProjectsByTime(list: Project[]): Project[] {
  return [...list].sort((a, b) => {
    const ta = (a.scheduledTime || '99:99').trim();
    const tb = (b.scheduledTime || '99:99').trim();
    if (ta !== tb) return ta.localeCompare(tb);
    return (a.code || '').localeCompare(b.code || '');
  });
}

/** نگاشت هر تاریخ میلادی YYYY-MM-DD به پروژه‌های فعال همان روز (شامل پروژه‌های چندروزه) */
export function groupProjectsByScheduleDate(projects: Project[]): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of projects) {
    if (p.status === 'CANCELLED') continue;
    const days = getProjectScheduleDays(p);
    const effectiveDays =
      days.length > 0
        ? days
        : p.scheduledDate && /^\d{4}-\d{2}-\d{2}/.test(p.scheduledDate)
          ? [p.scheduledDate.slice(0, 10)]
          : [];
    for (const dayKey of effectiveDays) {
      const existing = map.get(dayKey) || [];
      if (!existing.some((x) => x.id === p.id)) {
        existing.push(p);
        map.set(dayKey, existing);
      }
    }
  }
  for (const [key, list] of map.entries()) {
    map.set(key, sortProjectsByTime(list));
  }
  return map;
}

export interface JalaliCalendarCell {
  dateKey: string; // YYYY-MM-DD
  jy: number;
  jm: number;
  jd: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFriday: boolean;
  dayName: string;
}

/**
 * تولید ماتریس کامل تقویم ماهانه شمسی (شنبه تا جمعه) برای هر سال و ماه گذشته یا آینده.
 * کبیسه بودن اسفند از طریق تبدیل رفت‌وبرگشتی jalaliToGregorian/gregorianToJalali دقیقاً محاسبه می‌شود.
 */
export function getJalaliMonthGrid(jy: number, jm: number, todayKey: string = localDateKey()): JalaliCalendarCell[] {
  const daysInMonth = getJalaliMonthLength(jy, jm);
  const firstGreg = jalaliToGregorian(jy, jm, 1);
  const firstDate = new Date(firstGreg.gy, firstGreg.gm - 1, firstGreg.gd, 12, 0, 0, 0);
  // Saturday = 0, Sunday = 1, ..., Friday = 6
  const startOffset = (firstDate.getDay() + 1) % 7;

  const cells: JalaliCalendarCell[] = [];

  // روزهای انتهای ماه قبل برای پر کردن ردیف اول
  for (let i = startOffset; i > 0; i--) {
    const d = new Date(firstDate);
    d.setDate(firstDate.getDate() - i);
    cells.push(buildCalendarCell(d, false, todayKey));
  }

  // روزهای ماه جاری
  for (let jd = 1; jd <= daysInMonth; jd++) {
    const g = jalaliToGregorian(jy, jm, jd);
    const d = new Date(g.gy, g.gm - 1, g.gd, 12, 0, 0, 0);
    cells.push(buildCalendarCell(d, true, todayKey));
  }

  // روزهای ابتدای ماه بعد تا مضرب ۷
  const remainder = cells.length % 7;
  if (remainder > 0) {
    const lastGreg = jalaliToGregorian(jy, jm, daysInMonth);
    const lastDate = new Date(lastGreg.gy, lastGreg.gm - 1, lastGreg.gd, 12, 0, 0, 0);
    const trailing = 7 - remainder;
    for (let i = 1; i <= trailing; i++) {
      const d = new Date(lastDate);
      d.setDate(lastDate.getDate() + i);
      cells.push(buildCalendarCell(d, false, todayKey));
    }
  }

  return cells;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  // بررسی کبیسه برای اسفند (روز ۳۰ اسفند اگر دوباره به ۱۲/۳۰ برگردد یعنی کبیسه است)
  const g30 = jalaliToGregorian(jy, 12, 30);
  const back = gregorianToJalali(g30.gy, g30.gm, g30.gd);
  return back.jy === jy && back.jm === 12 && back.jd === 30 ? 30 : 29;
}

function buildCalendarCell(d: Date, isCurrentMonth: boolean, todayKey: string): JalaliCalendarCell {
  const gy = d.getFullYear();
  const gm = d.getMonth() + 1;
  const gd = d.getDate();
  const dateKey = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
  const j = gregorianToJalali(gy, gm, gd);
  return {
    dateKey,
    jy: j.jy,
    jm: j.jm,
    jd: j.jd,
    isCurrentMonth,
    isToday: dateKey === todayKey,
    isFriday: d.getDay() === 5,
    dayName: PERSIAN_WEEK_DAYS[d.getDay()],
  };
}

export function shiftJalaliMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const total = jy * 12 + (jm - 1) + delta;
  const nextJy = Math.floor(total / 12);
  const nextJm = ((total % 12) + 12) % 12 + 1;
  return { jy: nextJy, jm: nextJm };
}

export function getJalaliMonthLabel(jy: number, jm: number): string {
  return `${PERSIAN_MONTH_NAMES[jm - 1] || ''} ${jy}`;
}

export interface MonthlyTrendPoint {
  key: string; // YYYY-MM شمسی
  label: string; // نام ماه
  year: number;
  total: number;
  completed: number;
  qcApproved: number;
}

/** روند ماهانه تعداد پروژه‌ها در N ماه شمسی اخیر برای نمودار گزارش مدیریت */
export function computeMonthlyTrend(
  projects: Project[],
  monthsCount = 6,
  nowDate: Date = new Date()
): MonthlyTrendPoint[] {
  const nowJ = gregorianToJalali(nowDate.getFullYear(), nowDate.getMonth() + 1, nowDate.getDate());
  const buckets: MonthlyTrendPoint[] = [];
  const byKey = new Map<string, MonthlyTrendPoint>();

  for (let i = monthsCount - 1; i >= 0; i--) {
    const { jy, jm } = shiftJalaliMonth(nowJ.jy, nowJ.jm, -i);
    const key = `${jy}-${String(jm).padStart(2, '0')}`;
    const point: MonthlyTrendPoint = {
      key,
      label: PERSIAN_MONTH_NAMES[jm - 1] || String(jm),
      year: jy,
      total: 0,
      completed: 0,
      qcApproved: 0,
    };
    buckets.push(point);
    byKey.set(key, point);
  }

  for (const p of projects) {
    if (p.status === 'CANCELLED') continue;
    const rawDate =
      p.scheduledDate && /^\d{4}-\d{2}-\d{2}/.test(p.scheduledDate)
        ? p.scheduledDate.slice(0, 10)
        : p.createdAt && /^\d{4}-\d{2}-\d{2}/.test(p.createdAt)
          ? p.createdAt.slice(0, 10)
          : '';
    if (!rawDate) continue;
    const m = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) continue;
    const j = gregorianToJalali(Number(m[1]), Number(m[2]), Number(m[3]));
    const key = `${j.jy}-${String(j.jm).padStart(2, '0')}`;
    const bucket = byKey.get(key);
    if (!bucket) continue;
    bucket.total++;
    if (p.status === 'COMPLETED') {
      bucket.completed++;
      if (p.qcStatus === 'APPROVED') bucket.qcApproved++;
    }
  }

  return buckets;
}

export interface CeoAttentionItem {
  project: Project;
  kind: 'STUCK' | 'BLOCKING_TICKET' | 'QC_REJECTED' | 'OPEN_DIRECTIVE';
  reason: string;
  severity: 'high' | 'medium';
}

export function getCeoAttentionItems(
  projects: Project[],
  tickets: Ticket[],
  directives: CeoDirective[]
): CeoAttentionItem[] {
  const items: CeoAttentionItem[] = [];
  const seen = new Set<string>();
  const projectById = new Map(projects.map((p) => [p.id, p]));

  // ۱. پروژه‌های متوقف
  for (const p of projects) {
    if (p.status === 'CANCELLED') continue;
    if (isStuckOpen(p)) {
      seen.add(p.id);
      const activeStuck =
        stuckIncidentsOf(p).find((s) => s.resolutionStatus !== 'RESOLVED') || stuckIncidentsOf(p)[0];
      items.push({
        project: p,
        kind: 'STUCK',
        reason: activeStuck?.description?.trim() || 'پروژه متوقف شده و نیازمند پیگیری است',
        severity: 'high',
      });
    }
  }

  // ۲. تیکت‌های باز مسدودکننده
  for (const t of tickets) {
    if (t.status === 'RESOLVED') continue;
    if (!t.isBlocking) continue;
    if (seen.has(t.projectId)) continue;
    const p = projectById.get(t.projectId);
    if (!p || p.status === 'CANCELLED') continue;
    seen.add(p.id);
    items.push({
      project: p,
      kind: 'BLOCKING_TICKET',
      reason: t.blockingReason?.trim() || t.description?.trim() || 'تیکت باز مسدودکننده',
      severity: 'high',
    });
  }

  // ۳. پروژه‌های ردشده در کنترل کیفیت
  for (const p of projects) {
    if (p.status === 'CANCELLED' || seen.has(p.id)) continue;
    if (p.status === 'COMPLETED' && p.qcStatus === 'REJECTED') {
      seen.add(p.id);
      items.push({
        project: p,
        kind: 'QC_REJECTED',
        reason: 'نیازمند اصلاح و بازبینی کنترل کیفیت',
        severity: 'medium',
      });
    }
  }

  // ۴. پروژه‌های دارای دستور باز مدیرعامل
  for (const d of directives) {
    if (d.resolvedAt || seen.has(d.projectId)) continue;
    const p = projectById.get(d.projectId);
    if (!p || p.status === 'CANCELLED') continue;
    seen.add(p.id);
    items.push({
      project: p,
      kind: 'OPEN_DIRECTIVE',
      reason: `دستور باز شما: ${d.message}`,
      severity: d.priority === 'URGENT' ? 'high' : 'medium',
    });
  }

  return items;
}
