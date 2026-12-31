import {
  Activity,
  CalendarDays,
  CalendarOff,
  ShieldCheck,
  AlertOctagon,
  AlertTriangle,
  Package,
  Users,
  Settings,
  FileCheck2,
  Trophy,
  BarChart3,
  FolderKanban,
  FileText,
  type LucideIcon,
} from 'lucide-react';

/**
 * ساختار واحد ناوبری مدیران.
 * سایدبار دسکتاپ، نوار پایین موبایل و شیت «بیشتر» همه از همین فایل ساخته می‌شوند تا
 * برچسب‌ها، ترتیب و دسترسی نقش‌ها هیچ‌وقت با هم ناهماهنگ نشوند.
 */
export type ManagerTab =
  | 'control'
  | 'planner'
  | 'qc'
  | 'stuck'
  | 'tickets'
  | 'materials'
  | 'technicians'
  | 'settings'
  | 'registry'
  | 'sales'
  /** توقف‌ها + تیکت‌ها در یک صفحه («موانع») — 'stuck' و 'tickets' همچنان به همین صفحه می‌رسند */
  | 'issues'
  /** همه‌ی پروژه‌ها (شناسنامه) + گزارش دوره‌ای */
  | 'projects'
  /** همه‌ی تیکت‌ها و نامه‌های ارجاع به کارفرما (مدیرعامل؛ برای بقیه زبانه‌ای در «پروژه‌ها») */
  | 'letters'
  /** درخواست‌ها و تقویم مرخصی پرسنل نصب */
  | 'leaves'
  /** پنل اختصاصی و یکپارچه مدیرعامل (۴ تب ساده و ضدخطا) */
  | 'ceo_home'
  | 'ceo_calendar'
  | 'ceo_projects'
  | 'ceo_insights';

export interface NavCounts {
  pendingQcCount?: number;
  openStuckCount?: number;
  openTicketCount?: number;
  pendingMaterialCount?: number;
  /** ردیف‌های صف اقدام پیشخوان (همان عدد کاشی «نیازمند اقدام») */
  actionQueueCount?: number;
  /** پروژه‌های دارای توقف باز یا تیکت باز (هر پروژه یک بار) */
  issuesCount?: number;
  /** تعداد درخواست‌های مرخصی در انتظار بررسی */
  pendingLeaveCount?: number;
}

export type BadgeTone = 'danger' | 'brand' | 'info';

export interface NavItem {
  id: ManagerTab;
  label: string; // برچسب کوتاه (سایدبار و شیت)
  shortLabel: string; // برچسب خیلی کوتاه نوار پایین موبایل
  hint: string; // یک خط توضیح در شیت «بیشتر»
  icon: LucideIcon;
  badge?: number;
  badgeTone?: BadgeTone;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

const ITEM: Record<ManagerTab, Omit<NavItem, 'badge' | 'badgeTone'>> = {
  control: { id: 'control', label: 'پیشخوان', shortLabel: 'پیشخوان', hint: 'صف اقدام و وضعیت امروز', icon: Activity },
  planner: { id: 'planner', label: 'تقویم نصب', shortLabel: 'تقویم', hint: 'برنامه و ظرفیت اکیپ‌ها', icon: CalendarDays },
  qc: { id: 'qc', label: 'کنترل کیفیت', shortLabel: 'QC', hint: 'بازرسی و تایید نهایی کارها', icon: ShieldCheck },
  stuck: { id: 'stuck', label: 'پروژه‌های متوقف', shortLabel: 'متوقف', hint: 'رفع موانع زیر 72 ساعت', icon: AlertOctagon },
  tickets: { id: 'tickets', label: 'تیکت‌ها', shortLabel: 'تیکت', hint: 'شکایات و موارد SLA', icon: AlertTriangle },
  sales: { id: 'sales', label: 'فروش و ظرفیت', shortLabel: 'فروش', hint: 'رزرو لت و تقویم 3 ماهه', icon: Trophy },
  materials: { id: 'materials', label: 'انبار و متریال', shortLabel: 'انبار', hint: 'درخواست، بسته‌بندی و ارسال', icon: Package },
  technicians: { id: 'technicians', label: 'پرسنل و اکیپ‌ها', shortLabel: 'پرسنل', hint: 'نصابان، سرپرستان و تیم‌ها', icon: Users },
  registry: { id: 'registry', label: 'شناسنامه پروژه‌ها', shortLabel: 'شناسنامه', hint: 'سوابق کامل و چاپ شناسنامه', icon: FileCheck2 },
  issues: { id: 'issues', label: 'توقف و تیکت', shortLabel: 'موانع', hint: 'رفع توقف‌ها (72 ساعت) و تیکت‌ها', icon: AlertOctagon },
  projects: { id: 'projects', label: 'پروژه‌ها', shortLabel: 'پروژه‌ها', hint: 'همه‌ی پروژه‌ها، موانع، QC و گزارش دوره‌ای', icon: FolderKanban },
  letters: { id: 'letters', label: 'تیکت‌ها و نامه‌ها', shortLabel: 'نامه‌ها', hint: 'همه‌ی تیکت‌ها و نامه‌های ارجاع به کارفرما', icon: FileText },
  leaves: { id: 'leaves', label: 'مرخصی پرسنل', shortLabel: 'مرخصی‌ها', hint: 'بررسی و تأیید درخواست‌های مرخصی نصب', icon: CalendarOff },
  settings: { id: 'settings', label: 'تنظیمات', shortLabel: 'تنظیمات', hint: 'پیکربندی و ابزارهای سیستم', icon: Settings },
  ceo_home: { id: 'ceo_home', label: 'پیشخوان', shortLabel: 'پیشخوان', hint: 'جستجوی فوری کارفرما و نبض امروز شرکت', icon: Activity },
  ceo_calendar: { id: 'ceo_calendar', label: 'تقویم', shortLabel: 'تقویم', hint: 'تقویم گذشته و آینده پروژه‌های نصب', icon: CalendarDays },
  ceo_projects: { id: 'ceo_projects', label: 'پروژه‌ها', shortLabel: 'پروژه‌ها', hint: 'پرونده کامل، دستور پیگیری و خروجی گزارش', icon: FolderKanban },
  ceo_insights: { id: 'ceo_insights', label: 'گزارش مدیریت', shortLabel: 'گزارش مدیریت', hint: 'عملکرد اکیپ‌ها، رضایت و شاخص‌های کیفیت', icon: BarChart3 },
};

function withBadges(id: ManagerTab, c: NavCounts): NavItem {
  const base = { ...ITEM[id] } as NavItem;
  const urgent = (c.openStuckCount || 0) + (c.pendingQcCount || 0) + (c.openTicketCount || 0);
  const set = (n: number | undefined, tone: BadgeTone) => {
    if (n && n > 0) {
      base.badge = n;
      base.badgeTone = tone;
    }
  };
  if (id === 'control') set(c.actionQueueCount ?? urgent, 'danger');
  if (id === 'qc') set(c.pendingQcCount, 'brand');
  if (id === 'stuck') set(c.openStuckCount, 'danger');
  if (id === 'tickets') set(c.openTicketCount, 'danger');
  if (id === 'materials') set(c.pendingMaterialCount, 'info');
  if (id === 'issues') set(c.issuesCount ?? (c.openStuckCount || 0) + (c.openTicketCount || 0), 'danger');
  if (id === 'leaves') set(c.pendingLeaveCount, 'brand');
  return base;
}

/** بخش‌های منو بر اساس نقش */
export function getNavSections(role: string | undefined, counts: NavCounts): NavSection[] {
  const mk = (ids: ManagerTab[]) => ids.map((id) => withBadges(id, counts));
  if (role === 'CEO') {
    return [{ title: 'مدیریت عامل', items: mk(['ceo_home', 'ceo_calendar', 'ceo_projects', 'ceo_insights']) }];
  }
  if (role === 'WAREHOUSE') {
    const items = mk(['materials', 'planner']).map((it) =>
      it.id === 'planner'
        ? { ...it, label: 'برنامه روزانه', shortLabel: 'برنامه روزانه', hint: 'مشاهده برنامه روزانه و تقویم اکیپ‌ها (فقط دیدن)' }
        : it
    );
    return [{ title: 'انبار و برنامه', items }];
  }
  // هماهنگ‌کننده‌ی جدا: فقط کار اکیپ‌های خودش؛ انبار و فروش فقط دیدن (utils/coordinatorScope)
  if (role === 'SCHEDULING_COORDINATOR') {
    const items = mk(['materials', 'sales']).map((it) =>
      it.id === 'materials'
        ? { ...it, label: 'وضعیت انبار', shortLabel: 'انبار', hint: 'بار پروژه‌های اکیپ‌های شما (فقط دیدن)' }
        : { ...it, label: 'رزروهای فروش', shortLabel: 'فروش', hint: 'برنامه‌ی فروشنده‌ها (دیدن)' }
    );
    return [
      { title: 'کار روزانه', items: mk(['control', 'projects', 'planner', 'leaves']) },
      { title: 'انبار و فروش', items },
    ];
  }
  // مدیر QC: کار روزانه (پیشخوان، پروژه‌ها، تقویم)، بعد تدارکات، بعد سازمان.
  // QC و موانع دیگر منوی جدا نیستند: فیلتر «پروژه‌ها» و زبانه‌های صفحه‌ی هر پروژه‌اند.
  return [
    { title: 'کار روزانه', items: mk(['control', 'projects', 'planner']) },
    { title: 'تدارکات و فروش', items: mk(['materials', 'sales']) },
    { title: 'سازمان', items: mk(['leaves', 'technicians', 'settings']) },
  ];
}

/** شناسه‌های قدیمی که حالا داخل یک صفحه‌ی ادغام‌شده‌اند */
export function canonicalTab(tab: ManagerTab): ManagerTab {
  if (tab === 'stuck' || tab === 'tickets' || tab === 'issues' || tab === 'qc') return 'projects';
  return tab;
}

/** آیتم‌های ثابت نوار پایین موبایل؛ بقیه در شیت «بیشتر» قرار می‌گیرند */
export function getBottomBarIds(role: string | undefined): ManagerTab[] {
  if (role === 'CEO') return ['ceo_home', 'ceo_calendar', 'ceo_projects', 'ceo_insights'];
  if (role === 'WAREHOUSE') return ['materials', 'planner'];
  return ['control', 'projects', 'planner', 'materials'];
}

export const BADGE_TONE_CLASS: Record<BadgeTone, string> = {
  // فقط «خطر» رنگ دارد؛ بقیه‌ی شمارنده‌ها آرام‌اند تا نوار کناری با کار اصلی رقابت نکند
  danger: 'bg-rose-600 text-white',
  brand: 'bg-ink text-canvas',
  info: 'bg-raised text-ink border border-line-strong',
};

export function formatBadge(n: number): string {
  return n > 99 ? '99+' : String(n);
}
