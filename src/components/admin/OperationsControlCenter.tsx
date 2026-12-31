import React, { useMemo, useState } from 'react';
import { formatProductCounts, projectProductCounts, bookingProductCounts } from '../../utils/productCounts';
import {
  Project,
  User,
  Ticket,
  InstallationTeamWithMembers,
  ScheduleChangeRequest,
  SystemSettings,
  MaterialRequest,
  SalesProjectBooking,
} from '../../types';
import { ManagerTab } from '../navigation/BottomNav';
import { CheckCircle2, ChevronLeft, Package, Phone, Plus, CalendarClock, ShieldCheck } from 'lucide-react';
import { backupAgeDays, getLastBackup } from '../../utils/backup';
import { toPersianDigits, formatJalali } from '../../utils/jalali';
import { getDisplayName } from '../../utils/technicianName';
import { getUserDisplayTitle } from '../../utils/roleLabels';
import { isProjectMultiDay, isProjectScheduledOnDate, compareProjectsByScheduleTime } from '../../utils/multiDay';
import { getHandoverEvidence } from '../../utils/qcWorkflow';
import {
  ACTION_GROUP,
  buildActionQueue,
  isBookingAwaitingAssignment,
  isBookingDueSoon,
  type ActionGroup,
  type ActionItem,
  type ActionKind,
} from '../../utils/actionQueue';
import { getWarehouseStage, warehouseAlert } from '../../utils/warehouseStatus';
import { WarehouseStageBadge } from '../warehouse/WarehouseStageBadge';
import { addDaysToKey } from '../../utils/warehouseLists';
import { missingBeforeDispatch, qcWaitingDays, stuckSla } from '../../utils/nextStep';
import { STUCK_CATEGORY_LABELS, stuckIncidentsOf } from '../../utils/projectsReport';
import { useToday } from '../../hooks/useToday';
import { calculateActivityProgress } from '../../utils/planProgress';
import { FigureLine, type FigureItem } from '../ui/FigureLine';
import { DashboardTitle } from '../ui/DashboardTitle';
import { UnresolvedTriageCard } from './UnresolvedTriageCard';
import { matchesFilter, openTicketsByProject, projectFlags, type ProjectFilter } from '../project/projectFilters';

// صفحه آرام است: رنگ فقط در خط باریک کنار هر کار («لت») و نقطه‌ی وضعیت. فقط اولین (فوری‌ترین) کار دکمه‌ی طلایی دارد.
const BTN_PRIMARY = 'bg-brand hover:bg-brand-hover text-on-brand';
const BTN_SECONDARY = 'bg-raised hover:bg-hover text-ink border border-line-strong';
const ACTION_META: Record<ActionKind, { label: string; color: string }> = {
  STUCK: { label: 'توقف کار', color: '#E0705F' },
  TICKET: { label: 'تیکت باز', color: '#D9A441' },
  QC: { label: 'منتظر QC', color: '#C9A45C' },
  OVERDUE: { label: 'عقب‌افتاده', color: '#E0705F' },
  INCOMING: { label: 'منتظر برنامه', color: '#7FA8D6' },
  BOOKING: { label: 'رزرو فروش', color: '#7FA8D6' },
};
const BAD_TEXT = 'text-rose-700 dark:text-[#EE8C7E]';
type Filter = 'ALL' | ActionGroup;

const GROUP_META: Record<ActionGroup, { label: string; chipLabel: string }> = {
  ISSUES: { label: 'موانع: توقف و تیکت', chipLabel: 'موانع' },
  QC: { label: 'منتظر بررسی QC', chipLabel: 'QC' },
  PLAN: { label: 'منتظر برنامه‌ریزی', chipLabel: 'منتظر برنامه' },
};
const GROUP_ORDER: ActionGroup[] = ['ISSUES', 'QC', 'PLAN'];

// وضعیت اکیپ: نقطه‌ی رنگی کوچک؛ متن خودش رنگ نمی‌گیرد. فقط کار در جریان (زنده) نبض دارد.
const TEAM_STATUS = {
  ON_MISSION: { label: 'در حال نصب', dot: 'bg-[#D9A441] animate-pulse' },
  EN_ROUTE: { label: 'در مسیر', dot: 'bg-[#7FA8D6] animate-pulse' },
  STANDBY: { label: 'برنامه دارد', dot: 'bg-[#7FA8D6]' },
  AVAILABLE: { label: 'آزاد', dot: 'bg-[#6FC29A]' },
  STUCK: { label: 'متوقف', dot: 'bg-[#E0705F]' },
} as const;

/** درصد انجام اقلام پروژه */
function projectPercent(p: Project): number | null {
  try {
    const prog = calculateActivityProgress(p);
    const planned = prog.reduce((s, a) => s + a.effectivePlannedQuantity, 0);
    if (!planned) return null;
    const done = prog.reduce((s, a) => s + Math.min(a.totalCompletedQuantity, a.effectivePlannedQuantity), 0);
    return Math.round((done / planned) * 100);
  } catch {
    return null;
  }
}

export interface OperationsControlCenterProps {
  currentUser: User;
  projects: Project[];
  users: User[];
  tickets: Ticket[];
  teamsWithMembers: InstallationTeamWithMembers[];
  scheduleChangeRequests: ScheduleChangeRequest[];
  materialRequests?: MaterialRequest[];
  /** sales bookings (so bookings waiting for a team show up in the action queue) */
  salesBookings?: SalesProjectBooking[];
  /** false برای هماهنگ‌کننده: رزروی که به پروژه‌ای (حتی بیرون از فهرست او) متصل است، برنامه‌ریزی‌شده است */
  allProjectsVisible?: boolean;
  settings?: SystemSettings | null;
  onNavigateTab: (tab: ManagerTab) => void;
  /** برگه‌ی مدیریت پروژه */
  onOpenProject: (project: Project) => void;
  onOpenQcProject?: (project: Project) => void;
  /** «رفع توقف» / «رسیدگی»: صفحه‌ی توقف و تیکت با همین پروژه */
  onOpenIssue?: (tab: 'stuck' | 'tickets', projectId?: string | null) => void;
  /** «تخصیص اکیپ و تاریخ»: فرم ویرایش پروژه */
  onEditProject?: (project: Project) => void;
  onOpenScheduleRequests?: () => void;
  /** «تخصیص در تقویم»: تقویم با فرم تخصیص همین رزرو */
  onOpenBooking?: (bookingId: string) => void;
  onNewProject?: () => void;
  /** کاشی‌های عدد: فهرست پروژه‌ها با همان فیلتر */
  onOpenProjectsFilter?: (filter: ProjectFilter) => void;
  /** میز تصفیه کارهای بلاتکلیف: انتقال سریع تاریخ، بستن سریع و برگشت به رزرو */
  onRescheduleProject?: (project: Project, targetDateKey: string) => Promise<void>;
  onQuickCloseProject?: (project: Project) => Promise<void>;
  onReturnToBooking?: (project: Project) => Promise<void>;
}

/**
 * پیشخوان مدیر: یک صف اقدام (هر پروژه یک ردیف) به ترتیب فوریت، و کنارش اکیپ‌های امروز و فردا
 * و هشدارهای انبار. هر دکمه دقیقاً همان کاری را باز می‌کند که رویش نوشته شده.
 */
export const OperationsControlCenter: React.FC<OperationsControlCenterProps> = ({
  currentUser,
  projects,
  tickets,
  teamsWithMembers,
  scheduleChangeRequests = [],
  salesBookings = [],
  allProjectsVisible = true,
  onNavigateTab,
  onOpenProject,
  onOpenQcProject,
  onOpenIssue,
  onEditProject,
  onOpenScheduleRequests,
  onOpenBooking,
  onNewProject,
  onOpenProjectsFilter,
  onRescheduleProject,
  onQuickCloseProject,
  onReturnToBooking,
}) => {
  const [filter, setFilter] = useState<Filter>('ALL');
  const todayKey = useToday();
  const tomorrowKey = addDaysToKey(todayKey, 1);
  const roleLabel = getUserDisplayTitle(currentUser);
  // یادآوری پشتیبان: فقط مدیر QC (تنها کسی که پشتیبان کامل از سرور می‌گیرد)، اگر هیچ‌وقت یا بیش از 7 روز پیش
  const backupReminder = useMemo(() => {
    if (currentUser.role !== 'QC_MANAGER') return '';
    const age = backupAgeDays(getLastBackup());
    if (age === null) return 'هنوز از اطلاعات سرور پشتیبان نگرفته‌اید. یک کلیک در تنظیمات.';
    if (age >= 7) return `${toPersianDigits(age)} روز از آخرین پشتیبان گذشته است.`;
    return '';
  }, [currentUser.role]);

  // ---------------------------------------------------------------- صف اقدام
  const actionQueue = useMemo(() => buildActionQueue(projects, tickets, salesBookings, allProjectsVisible), [projects, tickets, salesBookings, allProjectsVisible, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupCounts = useMemo(() => {
    const c: Record<ActionGroup, number> = { ISSUES: 0, QC: 0, PLAN: 0 };
    for (const i of actionQueue) c[ACTION_GROUP[i.kind]]++;
    return c;
  }, [actionQueue]);
  const pendingScheduleRequests = scheduleChangeRequests.filter((r) => r.status === 'PENDING').length;
  const laterBookings = useMemo(
    () => salesBookings.filter((b) => isBookingAwaitingAssignment(b, projects, allProjectsVisible) && !isBookingDueSoon(b)),
    [salesBookings, projects, allProjectsVisible]
  );

  // داخل هر گروه: عقب‌افتاده‌ترین اول
  const sortedQueue = useMemo(() => {
    const urgency = (i: ActionItem): number => {
      const p = i.project;
      if (i.kind === 'STUCK' && p) return stuckSla(p)?.hoursLeft ?? 999;
      if (i.kind === 'QC' && p) return -(qcWaitingDays(p, todayKey) ?? 0);
      if (i.kind === 'TICKET') return i.tickets[0]?.isBlocking ? -1 : 0;
      return 0;
    };
    return GROUP_ORDER.flatMap((g) =>
      actionQueue
        .filter((i) => ACTION_GROUP[i.kind] === g)
        .map((i, idx) => ({ i, idx, u: urgency(i) }))
        .sort((a, b) => a.u - b.u || a.idx - b.idx)
        .map((x) => x.i)
    );
  }, [actionQueue, todayKey]);
  const visibleQueue = filter === 'ALL' ? sortedQueue : sortedQueue.filter((i) => ACTION_GROUP[i.kind] === filter);

  // ---------------------------------------------------------------- عددهای امروز
  const kpi = useMemo(() => {
    const tmap = openTicketsByProject(tickets);
    const rows = projects.map((p) => ({ p, f: projectFlags(p, tmap, todayKey) }));
    const count = (f: ProjectFilter) => rows.filter((r) => matchesFilter(r.p, r.f, f)).length;
    const stuckRows = rows.filter((r) => r.f.stuck);
    const overdueStuck = stuckRows.filter((r) => stuckSla(r.p)?.overdue).length;
    const qcRows = rows.filter((r) => r.f.awaitingQc);
    const oldestQc = qcRows.reduce((m, r) => Math.max(m, qcWaitingDays(r.p, todayKey) ?? 0), 0);
    const working = rows.filter((r) => r.p.status === 'IN_PROGRESS' || r.p.status === 'EN_ROUTE').length;
    const blocking = tickets.filter(
      (t) => t.status === 'OPEN' && t.isBlocking && projects.some((p) => p.id === t.projectId)
    ).length;
    return {
      today: count('TODAY'),
      working,
      stuck: stuckRows.length,
      overdueStuck,
      tickets: tickets.filter((t) => t.status === 'OPEN' && projects.some((p) => p.id === t.projectId)).length,
      blocking,
      qc: qcRows.length,
      oldestQc,
    };
  }, [projects, tickets, todayKey]);

  // ---------------------------------------------------------------- اکیپ‌ها امروز و فردا
  const liveTeams = useMemo(() => {
    const targetTeams: InstallationTeamWithMembers[] =
      teamsWithMembers && teamsWithMembers.length > 0
        ? teamsWithMembers
        : [
            { id: 'TEAM_1', name: 'اکیپ نصب 1', code: 'TEAM_1', technicians: [], totalMembers: 0, createdAt: '', updatedAt: '' },
            { id: 'TEAM_2', name: 'اکیپ نصب 2', code: 'TEAM_2', technicians: [], totalMembers: 0, createdAt: '', updatedAt: '' },
          ];
    const rank = (p: Project) =>
      p.status === 'STUCK' ? 0 : p.status === 'IN_PROGRESS' || p.status === 'EN_ROUTE' ? 1 : p.status === 'PAUSED' ? 2 : 3;

    return targetTeams.map((team) => {
      const open = projects.filter(
        (p) => p.assignedTeamId === team.id && p.status !== 'COMPLETED' && p.status !== 'CANCELLED'
      );
      const today = open
        .filter(
          (p) =>
            p.scheduledDate === todayKey ||
            isProjectScheduledOnDate(p, todayKey) ||
            p.status === 'IN_PROGRESS' ||
            p.status === 'EN_ROUTE' ||
            p.status === 'STUCK'
        )
        .sort((a, b) => rank(a) - rank(b) || compareProjectsByScheduleTime(a, b));
      const tomorrow = open
        .filter((p) => p.scheduledDate === tomorrowKey || isProjectScheduledOnDate(p, tomorrowKey))
        .sort(compareProjectsByScheduleTime);
      const activeProject = today[0] || null;
      const status: keyof typeof TEAM_STATUS = !activeProject
        ? 'AVAILABLE'
        : activeProject.status === 'STUCK'
          ? 'STUCK'
          : activeProject.status === 'IN_PROGRESS'
            ? 'ON_MISSION'
            : activeProject.status === 'EN_ROUTE'
              ? 'EN_ROUTE'
              : 'STANDBY';
      const teamName = team.supervisorName ? `اکیپ ${getDisplayName(team.supervisorName)}` : team.name;
      return { team, teamName, activeProject, todayCount: today.length, tomorrow, status };
    });
  }, [teamsWithMembers, projects, todayKey, tomorrowKey]);

  const warehouseAlerts = useMemo(
    () =>
      projects
        .map((p) => ({ p, alert: warehouseAlert(p, todayKey) }))
        .filter((x) => x.alert.level)
        .sort(
          (a, b) =>
            (a.alert.level === 'urgent' ? 0 : 1) - (b.alert.level === 'urgent' ? 0 : 1) ||
            String(a.p.scheduledDate || '9999').localeCompare(String(b.p.scheduledDate || '9999'))
        ),
    [projects, todayKey]
  );

  // ---------------------------------------------------------------- یک ردیف صف
  const renderRow = (item: ActionItem, index: number) => {
    const p = item.project;
    const meta = ACTION_META[item.kind];
    const b = item.booking;
    const code = p?.code || item.tickets[0]?.projectCode || '';
    const title = p?.title || item.tickets[0]?.projectTitle || b?.customerName || '';
    const phone = item.kind === 'BOOKING' ? b?.customerPhone : p?.customerPhone;
    const isWarehouse = item.tickets.some((t) => t.assignedRole === 'WAREHOUSE' || Boolean(t.referralNote));

    let detail: React.ReactNode = null;
    let timing: { text: string; tone: string } | null = null;
    let primary: { label: string; onClick: () => void } = { label: 'باز کردن', onClick: () => p && onOpenProject(p) };

    if (item.kind === 'STUCK' && p) {
      const list = stuckIncidentsOf(p);
      const inc = list[list.length - 1];
      detail = (
        <>
          {inc ? STUCK_CATEGORY_LABELS[inc.category] || 'توقف' : 'توقف'}
          {inc?.description ? `: ${inc.description}` : ''}
          {item.tickets.length > 0 && <span className="text-ink-3"> · {toPersianDigits(item.tickets.length)} تیکت مرتبط</span>}
        </>
      );
      const sla = stuckSla(p);
      if (sla) {
        timing = {
          text: sla.text,
          tone: sla.overdue ? BAD_TEXT : 'text-ink-2',
        };
      }
      primary = { label: 'رفع توقف', onClick: () => (onOpenIssue ? onOpenIssue('stuck', p.id) : onNavigateTab('stuck')) };
    } else if (item.kind === 'TICKET') {
      const first = item.tickets[0];
      detail = (
        <>
          {first?.blockingReason || first?.description}
          {item.tickets.length > 1 && <span className="text-ink-3"> · {toPersianDigits(item.tickets.length - 1)} تیکت دیگر</span>}
        </>
      );
      if (first?.isBlocking) timing = { text: 'مسدودکننده‌ی کار', tone: BAD_TEXT };
      primary = {
        label: 'رسیدگی',
        onClick: () => (onOpenIssue ? onOpenIssue('tickets', first?.projectId) : onNavigateTab('tickets')),
      };
    } else if (item.kind === 'QC' && p) {
      const ev = getHandoverEvidence(p);
      const ok = ev.exempt || (ev.hasPhotos && ev.hasAcceptance);
      detail = (
        <>
          {p.assignedTeamName || 'اکیپ نامشخص'} ·{' '}
          <span>
            {ok ? (ev.pendingSalesSignoff ? 'عکس ثبت شده · امضا با فروش' : 'عکس و امضا ثبت شده') : [!ev.hasPhotos && 'بدون عکس', !ev.hasAcceptance && 'بدون امضا'].filter(Boolean).join(' و ')}
          </span>
        </>
      );
      const days = qcWaitingDays(p, todayKey);
      if (days !== null) {
        timing = {
          text: days === 0 ? 'امروز تمام شد' : `${toPersianDigits(days)} روز منتظر QC`,
          tone: days >= 3 ? BAD_TEXT : 'text-ink-2',
        };
      }
      primary = { label: 'بررسی QC', onClick: () => (onOpenQcProject ? onOpenQcProject(p) : onNavigateTab('qc')) };
    } else if (item.kind === 'OVERDUE' && p) {
      detail = (
        <>
          {p.assignedTeamName || 'بدون اکیپ'} · {formatProductCounts(projectProductCounts(p)) || '—'}
        </>
      );
      timing = { text: `تاریخ ${formatJalali(p.scheduledDate)} گذشته و کار شروع نشده`, tone: BAD_TEXT };
      primary = { label: 'برنامه‌ریزی دوباره', onClick: () => (onEditProject ? onEditProject(p) : onOpenProject(p)) };
    } else if (item.kind === 'BOOKING' && b) {
      detail = (
        <>
          {formatProductCounts(bookingProductCounts(b)) || `${toPersianDigits(b.lathsCount)} لت`}
          {b.isSmart ? ' · هوشمند' : ''}
          {b.salesRepName ? ` · فروش: ${b.salesRepName}` : ''}
        </>
      );
      if (b.jalaliDate || b.requestedDate) {
        timing = {
          text: `درخواست برای ${b.jalaliDate ? toPersianDigits(b.jalaliDate) : formatJalali(b.requestedDate)}`,
          tone: 'text-ink-2',
        };
      }
      primary = { label: 'تخصیص در تقویم', onClick: () => (onOpenBooking ? onOpenBooking(b.id) : onNavigateTab('planner')) };
    } else if (item.kind === 'INCOMING' && p) {
      const missing = missingBeforeDispatch(p);
      const onlyWarehouse = missing.length === 1 && missing[0] === 'ورود کالا به انبار';
      detail = (
        <>
          {formatProductCounts(projectProductCounts(p)) || '—'}
          {p.salesRepName ? ` · ${p.salesRepName}` : ''}
        </>
      );
      if (missing.length) timing = { text: `مانده: ${missing.join('، ')}`, tone: 'text-ink-2' };
      primary = onlyWarehouse
        ? { label: 'پرونده', onClick: () => onOpenProject(p) }
        : { label: 'تخصیص اکیپ و تاریخ', onClick: () => (onEditProject ? onEditProject(p) : onOpenProject(p)) };
    }

    const kindLabel = item.kind === 'TICKET' && item.tickets[0]?.isBlocking ? 'تیکت مسدودکننده' : meta.label;
    const body = (
      <>
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="text-[15px] font-medium text-ink truncate">{title}</span>
          {code && <span className="font-mono text-xs text-ink-3 shrink-0">{code}</span>}
        </div>
        <p className="mt-1 flex items-center gap-x-1.5 gap-y-0.5 flex-wrap text-[13px] text-ink-2">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: meta.color }} aria-hidden="true" />
          <span>{kindLabel}</span>
          {timing && (
            <>
              <span className="text-ink-3" aria-hidden="true">·</span>
              <span className={timing.tone}>{timing.text}</span>
            </>
          )}
          {isWarehouse && (
            <>
              <span className="text-ink-3" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-ink-3" aria-hidden="true" />
                در دست انبار
              </span>
            </>
          )}
        </p>
        {detail && <p className="text-[13px] text-ink-3 mt-1 line-clamp-2 leading-6">{detail}</p>}
      </>
    );

    return (
      <li
        key={item.key}
        style={{ '--k': meta.color } as React.CSSProperties}
        className="relative py-4 ps-4 flex flex-col @min-[560px]:flex-row @min-[560px]:items-center gap-3 @min-[560px]:gap-4 before:absolute before:start-0 before:top-4 before:bottom-4 before:w-[3px] before:rounded-full before:bg-[var(--k)]"
      >
        {p ? (
          <button
            type="button"
            onClick={() => onOpenProject(p)}
            className="min-w-0 grow text-start cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            aria-label={`پرونده‌ی ${code} ${title}`}
          >
            {body}
          </button>
        ) : (
          <div className="min-w-0 grow">{body}</div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={primary.onClick}
            className={`h-10 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-1 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              index === 0 ? BTN_PRIMARY : BTN_SECONDARY
            }`}
          >
            {primary.label}
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          {phone && (
            <a
              href={`tel:${phone}`}
              aria-label={`تماس با ${p?.customerName || b?.customerName || 'کارفرما'}`}
              className="w-10 h-10 rounded-lg border border-line text-ink-2 hover:text-ink hover:bg-raised transition-colors flex items-center justify-center"
            >
              <Phone className="w-4 h-4" />
            </a>
          )}
        </div>
      </li>
    );
  };

  const freeTeams = liveTeams.filter((t) => t.status === 'AVAILABLE').length;

  // عددهای امروز در یک خط؛ هر عدد فهرست همان پروژه‌ها را باز می‌کند. رنگ فقط برای «متوقف» وقتی صفر نیست.
  const figures: FigureItem[] = [
    { key: 'today', value: toPersianDigits(kpi.today), label: 'کار امروز', muted: kpi.today === 0, onClick: onOpenProjectsFilter ? () => onOpenProjectsFilter('TODAY') : undefined },
    {
      key: 'stuck',
      value: toPersianDigits(kpi.stuck),
      label: kpi.overdueStuck ? `متوقف (${toPersianDigits(kpi.overdueStuck)} از مهلت گذشته)` : 'متوقف',
      bad: kpi.stuck > 0,
      muted: kpi.stuck === 0,
      onClick: onOpenProjectsFilter ? () => onOpenProjectsFilter('STUCK') : undefined,
    },
    {
      key: 'tickets',
      value: toPersianDigits(kpi.tickets),
      label: kpi.blocking ? `تیکت (${toPersianDigits(kpi.blocking)} مسدودکننده)` : 'تیکت',
      bad: kpi.blocking > 0,
      muted: kpi.tickets === 0,
      onClick: onOpenProjectsFilter ? () => onOpenProjectsFilter('TICKETS') : undefined,
    },
    { key: 'qc', value: toPersianDigits(kpi.qc), label: 'منتظر QC', muted: kpi.qc === 0, onClick: onOpenProjectsFilter ? () => onOpenProjectsFilter('QC') : undefined },
    { key: 'free', value: `${toPersianDigits(freeTeams)} از ${toPersianDigits(liveTeams.length)}`, label: 'اکیپ آزاد', onClick: () => onNavigateTab('planner') },
  ];

  return (
    <div className="space-y-5">
      {/* سربرگ: نام صفحه و تاریخ */}
      <DashboardTitle
        title="پیشخوان"
        meta={roleLabel}
        action={
          onNewProject ? (
            <button
              type="button"
              onClick={() => onNewProject()}
              className="shrink-0 h-10 px-4 rounded-xl bg-raised hover:bg-hover text-ink border border-line-strong font-medium text-sm transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Plus className="w-4 h-4" />
              پروژه جدید
            </button>
          ) : undefined
        }
      />

      {/* عددهای امروز در یک خط */}
      <FigureLine items={figures} ariaLabel="عددهای امروز" className="-mt-1" />

      {/* میز تصفیه ۱-کلیکی کارهای بلاتکلیف (بازمانده، نرسیدن برن، شروع‌نشده) */}
      {onRescheduleProject && onQuickCloseProject && (
        <UnresolvedTriageCard
          projects={projects}
          todayKey={todayKey}
          onOpenProject={onOpenProject}
          onRescheduleProject={onRescheduleProject}
          onQuickCloseProject={onQuickCloseProject}
          onReturnToBooking={onReturnToBooking}
        />
      )}

      {pendingScheduleRequests > 0 && onOpenScheduleRequests && (
        <button
          type="button"
          onClick={onOpenScheduleRequests}
          className="w-full rounded-xl bg-surface border border-line px-4 py-3 flex items-center justify-between gap-3 text-start cursor-pointer hover:bg-hover transition-colors min-h-[48px]"
        >
          <span className="flex items-center gap-2 text-sm font-medium text-ink">
            <CalendarClock className="w-4 h-4 text-ink-3" aria-hidden="true" />
            {toPersianDigits(pendingScheduleRequests)} درخواست تغییر برنامه منتظر بررسی
          </span>
          <span className="text-sm text-ink-2 flex items-center gap-1 shrink-0">
            تقویم
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </span>
        </button>
      )}

      <div className="grid grid-cols-1 @min-[900px]:grid-cols-3 gap-4 items-start">
        {/* ================= صف اقدام ================= */}
        <section className="@min-[900px]:col-span-2 rounded-2xl border border-line bg-surface" aria-label="کارهای فوری">
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-1">
            <h2 className="text-lg font-semibold text-ink">کارهای فوری</h2>
            <span className="text-[13px] text-ink-3">به ترتیب فوریت</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-5 pb-2 pt-2">
            {(
              [
                { key: 'ALL', label: 'همه', count: actionQueue.length },
                { key: 'ISSUES', label: GROUP_META.ISSUES.chipLabel, count: groupCounts.ISSUES },
                { key: 'QC', label: GROUP_META.QC.chipLabel, count: groupCounts.QC },
                { key: 'PLAN', label: GROUP_META.PLAN.chipLabel, count: groupCounts.PLAN },
              ] as Array<{ key: Filter; label: string; count: number }>
            ).map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={filter === c.key}
                onClick={() => setFilter(c.key)}
                className={`shrink-0 h-8 px-3 rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors border ${
                  filter === c.key ? 'bg-ink text-canvas border-ink' : 'bg-raised/60 border-line text-ink-2 hover:text-ink'
                }`}
              >
                {c.label}
                <span className="tabular-nums opacity-80">{toPersianDigits(c.count)}</span>
              </button>
            ))}
          </div>

          <div className="px-5 pb-3">
            {visibleQueue.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 py-6">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-ink-3 shrink-0" />
                  <p className="text-sm text-ink-2">
                    {actionQueue.length === 0 ? 'همه‌چیز مرتب است؛ کار فوری‌ای در صف نیست.' : 'در این دسته موردی نیست.'}
                  </p>
                </div>
                {filter !== 'ALL' ? (
                  <button
                    type="button"
                    onClick={() => setFilter('ALL')}
                    className="h-9 px-3 rounded-xl border border-line bg-raised hover:bg-hover text-xs font-medium text-ink transition-colors cursor-pointer"
                  >
                    نمایش همه
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('planner')}
                    className="h-9 px-3 rounded-xl border border-line bg-raised hover:bg-hover text-xs font-medium text-ink transition-colors cursor-pointer"
                  >
                    مشاهده تقویم
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-line cv-auto">{visibleQueue.map(renderRow)}</ul>
            )}

            {laterBookings.length > 0 && (filter === 'ALL' || filter === 'PLAN') && (
              <button
                type="button"
                onClick={() => onNavigateTab('planner')}
                className="w-full mt-1 rounded-xl border border-line px-4 py-3 flex items-center justify-between gap-3 text-start cursor-pointer hover:bg-hover transition-colors min-h-[48px]"
              >
                <span className="text-[13px] text-ink-2">
                  {toPersianDigits(laterBookings.length)} رزرو فروش برای روزهای بعد در تقویم منتظر تخصیص است
                </span>
                <ChevronLeft className="w-4 h-4 text-ink-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>

        {/* ================= ستون کناری: امروز و فردا، انبار ================= */}
        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-surface" aria-label="اکیپ‌ها امروز و فردا">
            <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
              <h2 className="text-lg font-semibold text-ink">اکیپ‌ها امروز و فردا</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('planner')}
                className="text-[13px] text-ink-2 hover:text-ink transition-colors flex items-center gap-1 cursor-pointer min-h-[32px] px-1"
              >
                تقویم
                <ChevronLeft className="w-4 h-4" />
              </button>
            </header>
            <div className="pb-2">
              {liveTeams.map(({ team, teamName, activeProject, todayCount, tomorrow, status }) => {
                const st = TEAM_STATUS[status];
                const pct = activeProject && status === 'ON_MISSION' ? projectPercent(activeProject) : null;
                return (
                  <div key={team.id} className="px-5 py-3 space-y-1 border-t border-line first:border-t-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-medium text-ink truncate">{teamName}</span>
                      <span className="text-[13px] text-ink-2 shrink-0 inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${st.dot}`} aria-hidden="true" />
                        {st.label}
                        {pct ? <span className="tabular-nums text-ink-3">{`· ${toPersianDigits(pct)}٪`}</span> : null}
                      </span>
                    </div>
                    {activeProject ? (
                      <button
                        type="button"
                        onClick={() => onOpenProject(activeProject)}
                        className="w-full text-start text-[13px] text-ink-2 rounded-md hover:bg-raised transition-colors px-1 -mx-1 py-0.5 cursor-pointer"
                      >
                        <span className="font-mono text-ink-3">{activeProject.code}</span> · {activeProject.title}
                        {isProjectMultiDay(activeProject) && <span className="text-ink-3"> · چندروزه</span>}
                        {todayCount > 1 && <span className="text-ink-3"> · +{toPersianDigits(todayCount - 1)} کار دیگر</span>}
                        {getWarehouseStage(activeProject) !== 'NONE' && (
                          <WarehouseStageBadge project={activeProject} size="xs" withPrefix className="ms-1.5 align-middle" />
                        )}
                      </button>
                    ) : (
                      <p className="text-[13px] text-ink-3">امروز کاری ندارد</p>
                    )}
                    <p className="text-xs text-ink-3">
                      فردا:{' '}
                      {tomorrow.length === 0 ? (
                        'کاری ندارد'
                      ) : (
                        <>
                          {tomorrow.map((t) => t.code).join('، ')}
                          {tomorrow.some((t) => {
                            const s = getWarehouseStage(t);
                            return s === 'AWAITING' || s === 'PARTIAL';
                          }) && <span className={BAD_TEXT}> · کالا نرسیده</span>}
                        </>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {backupReminder && (
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.setItem('talaie_focus_backup', '1');
                } catch {
                  /* ignore */
                }
                onNavigateTab('settings');
              }}
              className="w-full rounded-2xl border border-line bg-surface px-4 py-3 flex items-center gap-3 text-start cursor-pointer hover:bg-hover transition-colors min-h-[48px]"
            >
              <ShieldCheck className="w-5 h-5 text-ink-3 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">پشتیبان اطلاعات</span>
                <span className="block text-[13px] text-ink-2">{backupReminder}</span>
              </span>
              <ChevronLeft className="w-4 h-4 text-ink-3 shrink-0" aria-hidden="true" />
            </button>
          )}

          {warehouseAlerts.length > 0 && (
            <section className="rounded-2xl bg-surface border border-line p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[15px] font-medium text-ink">
                  <Package className="w-4 h-4 text-ink-3" aria-hidden="true" />
                  {toPersianDigits(warehouseAlerts.length)} هشدار انبار
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('materials')}
                  className="text-[13px] text-ink-2 hover:text-ink transition-colors flex items-center gap-1 cursor-pointer min-h-[40px] px-1"
                >
                  انبار
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <ul className="space-y-1">
                {warehouseAlerts.slice(0, 5).map(({ p, alert }) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => onOpenProject(p)}
                      className="w-full text-start text-[13px] rounded-lg px-2 py-1.5 hover:bg-raised transition-colors cursor-pointer min-h-[40px] space-y-0.5"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${alert.level === 'urgent' ? 'bg-[#E0705F]' : 'bg-[#D9A441]'}`}
                          aria-hidden="true"
                        />
                        <span className="font-mono text-ink-3 shrink-0">{p.code}</span>
                        <span className="font-medium text-ink truncate">{p.title}</span>
                        {p.scheduledDate && <span className="text-ink-3 shrink-0 ms-auto">{formatJalali(p.scheduledDate)}</span>}
                      </span>
                      <span
                        className={`block ps-4 ${alert.level === 'urgent' ? BAD_TEXT : 'text-ink-2'}`}
                      >
                        {alert.text}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};
