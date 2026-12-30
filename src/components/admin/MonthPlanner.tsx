import React, { useState, useMemo } from 'react';
import { WarehouseStageBadge } from '../warehouse/WarehouseStageBadge';
import { Portal } from '../ui/Portal';
import { formatProductCounts, projectProductCounts, capacityUnits, bookingProductCounts } from '../../utils/productCounts';
import {
  Project,
  User,
  SystemSettings,
  InstallationTeam,
  ScheduleChangeRequest,
  LeaveRequest,
} from '../../types';
import { getApprovedLeavesOnDate } from '../../utils/leaveRequests';
import {
  Plus,
  Edit2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Users,
  CheckCircle2,
  XCircle,
  Send,
  ArrowRightLeft,
  Phone,
  ShieldCheck,
  CalendarPlus,
  CalendarDays,
  Undo2,
  Share2,
} from 'lucide-react';
import { getUpcomingDays, toPersianDigits, localDateKey, formatJalali } from '../../utils/jalali';
import { getDisplayName } from '../../utils/technicianName';
import { DashboardTitle } from '../ui/DashboardTitle';
import { OverflowMenu } from '../ui/OverflowMenu';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatusPill } from '../ui/StatusPill';
import { isProjectScheduledOnDate, getMultiDayProgress, isProjectMultiDay, isContiguousDays, hasCustomScheduleDays, getProjectScheduleDays, scheduleDayLabel, compareProjectsByScheduleTime } from '../../utils/multiDay';
import {
  detectScheduleConflicts,
  calculateTeamDayLoad,
  getProjectDailyDurationHours,
  getTeamDailyCapacity,
} from '../../utils/capacity';
import { linkBookingToInstallationProject, isSalesWorkingDay, workingDaysFrom, getStoredBookings, canSendProjectToBooking } from '../../utils/salesCapacity';
import { syncSalesBookings } from '../../utils/salesBookingSync';
import { useToday } from '../../hooks/useToday';
import type { ScheduleConflict } from '../../utils/capacity';
import { useSalesBookings } from '../../hooks/useSalesBookings';
import { isBookingAwaitingAssignment } from '../../utils/actionQueue';
import { AssignSalesBookingModal } from './AssignSalesBookingModal';
import { DailySchedulePosterModal } from './DailySchedulePosterModal';
import { InstallationReportsExportModal } from './InstallationReportsExportModal';
import { triggerToast } from '../Toast';
import { SalesProjectBooking } from '../../types';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { getProjectPhaseNumber, getProjectTotalPhases } from '../../utils/workPhases';

interface Props {
  projects: Project[];
  users: User[];
  teams?: InstallationTeam[];
  currentUser?: User;
  settings: SystemSettings;
  scheduleChangeRequests?: ScheduleChangeRequest[];
  leaveRequests?: LeaveRequest[];
  onUpdateSettings?: (settings: SystemSettings) => void;
  onNewProject?: (
    dateKey?: string,
    initialData?: Partial<Project>,
    onCreated?: (project: Project) => void
  ) => void;
  onEditProject?: (project: Project) => void;
  /** «ادامه کار» یک پروژه‌ی تمام‌شده در این روز (و این اکیپ) */
  onContinueProject?: (dateKey?: string, teamId?: string) => void;
  onManageProject: (project: Project) => void;
  onMoveProjectDate?: (projectId: string, newDateKey: string) => void;
  onViewProposal: (project: Project) => void;
  onOpenPreInspection?: (project: Project) => void;
  onProposeScheduleChange?: (
    projectId: string,
    proposedDate: string,
    proposedEndDate?: string,
    proposedTeamId?: string,
    reason?: string
  ) => Promise<void>;
  onReviewScheduleChange?: (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ) => Promise<void>;
  /** از پیشخوان: فرم تخصیص همین رزرو فوراً باز شود */
  focusBookingId?: string | null;
  /** از پیشخوان: فهرست هشدارها و درخواست‌های تغییر برنامه باز باشد */
  openAlertsOnMount?: boolean;
  /** false برای هماهنگ‌کننده: همه‌ی پروژه‌ها را نمی‌بیند (رزرو متصل‌شده = برنامه‌ریزی‌شده) */
  allProjectsVisible?: boolean;
  /** کاری که از رزرو فروش آمده و هنوز شروع نشده، به رزروهای منتظر تخصیص برمی‌گردد */
  onReturnToBooking?: (project: Project) => Promise<void> | void;
}

/** رنگ خط کنار کارت و نشان وضعیت در تقویم: هر وضعیت رنگ مشخص و متمایز دارد */
function planCardTone(p: Project): { color: string; label: string; bad: boolean; pillClass: string } {
  if (p.status === 'STUCK') {
    return {
      color: '#E05545',
      label: 'متوقف',
      bad: true,
      pillClass: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/35',
    };
  }
  if (p.status === 'IN_PROGRESS') {
    return {
      color: '#D97706',
      label: 'در حال نصب',
      bad: false,
      pillClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35',
    };
  }
  if (p.status === 'EN_ROUTE') {
    return {
      color: '#0284C7',
      label: 'در مسیر',
      bad: false,
      pillClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border border-sky-500/35',
    };
  }
  if (p.status === 'PAUSED') {
    return {
      color: '#6366F1',
      label: 'نیمه‌کاره',
      bad: false,
      pillClass: 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border border-indigo-500/35',
    };
  }
  if (p.status === 'COMPLETED') {
    if (p.qcStatus === 'APPROVED') {
      return {
        color: '#10B981',
        label: 'تمام و تأییدشده',
        bad: false,
        pillClass: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/35',
      };
    }
    if (p.qcStatus === 'REJECTED') {
      return {
        color: '#E05545',
        label: 'رد در QC',
        bad: true,
        pillClass: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/35',
      };
    }
    return {
      color: '#CA8A04',
      label: 'منتظر QC',
      bad: false,
      pillClass: 'bg-yellow-500/15 text-yellow-800 dark:text-yellow-300 border border-yellow-500/35',
    };
  }
  if (p.status === 'MEASUREMENT_PENDING') {
    return {
      color: '#8F897B',
      label: 'منتظر اندازه‌گیری',
      bad: false,
      pillClass: 'bg-raised text-ink-3 border border-line',
    };
  }
  if (p.status === 'CANCELLED') {
    return {
      color: '#8F897B',
      label: 'لغوشده',
      bad: false,
      pillClass: 'bg-raised text-ink-3 border border-line',
    };
  }
  return {
    color: '#64748B',
    label: 'برنامه‌ریزی‌شده',
    bad: false,
    pillClass: 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border border-slate-500/30',
  };
}

export const MonthPlanner: React.FC<Props> = ({
  projects: allProjects,
  users,
  teams = [],
  currentUser,
  settings,
  scheduleChangeRequests = [],
  leaveRequests = [],
  onNewProject,
  onEditProject,
  onContinueProject,
  onManageProject,
  onViewProposal,
  onOpenPreInspection,
  onProposeScheduleChange,
  onReviewScheduleChange,
  focusBookingId,
  openAlertsOnMount = false,
  allProjectsVisible = true,
  onReturnToBooking,
}) => {
  // کاری که به رزروها برگشت، دیگر در تقویم نصب نیست
  const projects = useMemo(
    () => allProjects.filter((p) => !(p.status === 'CANCELLED' && p.returnedToBookingId)),
    [allProjects]
  );
  // برگشت به رزرو دو مرحله دارد: یک بار زدن، یک بار تایید
  const [confirmReturnId, setConfirmReturnId] = useState<string | null>(null);
  // پوستر/برگه‌ی برنامه‌ی نصب روزانه برای اشتراک‌گذاری در شبکه‌های اجتماعی
  const [posterDateKey, setPosterDateKey] = useState<string | null>(null);
  const [installReportExportDate, setInstallReportExportDate] = useState<string | null>(null);
  // نیمه‌شب خودش جلو می‌رود (قبلاً صفحه‌ی بازمانده «امروز» را دیروز نشان می‌داد)
  const todayTick = useToday();
  const days = useMemo(() => getUpcomingDays(365), [todayTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const isCeo = currentUser?.role === 'CEO';
  const isWarehouse = currentUser?.role === 'WAREHOUSE';
  const isQcManager = currentUser?.role === 'QC_MANAGER';
  // هماهنگ‌کننده‌ی جدا تاریخ و اکیپ پروژه‌های اکیپ‌های خودش را مستقیم عوض می‌کند (بدون درخواست)
  const canEditDirectly = isQcManager || currentUser?.role === 'SCHEDULING_COORDINATOR';
  const canEditSchedule = !isCeo && !isWarehouse && Boolean(onNewProject);

  // View modes: '4DAYS' | '7DAYS' | 'TIMELINE' | 'FULL_MONTH'
  // روی گوشی پیش‌فرض «روزانه» است (4 روز زیر هم بیش از 2000 پیکسل می‌شد)؛ انتخاب کاربر یادش می‌ماند
  const [viewMode, setViewModeState] = useState<'1DAY' | '4DAYS' | '7DAYS' | 'TIMELINE' | 'FULL_MONTH'>(() => {
    try {
      const saved = localStorage.getItem('talaei_planner_view');
      if (saved === '1DAY' || saved === '4DAYS' || saved === '7DAYS' || saved === 'TIMELINE' || saved === 'FULL_MONTH') return saved;
    } catch {
      // ignore
    }
    return typeof window !== 'undefined' && window.innerWidth < 700 ? '1DAY' : '4DAYS';
  });
  const setViewMode = (v: typeof viewMode) => {
    setViewModeState(v);
    try {
      localStorage.setItem('talaei_planner_view', v);
    } catch {
      // ignore
    }
  };
  const [startIndex, setStartIndex] = useState(0);
  const [isAlertsOpen, setIsAlertsOpen] = useState(openAlertsOnMount);

  // Modal states for schedule change proposal and review
  const [proposingProject, setProposingProject] = useState<Project | null>(null);
  const [proposedDate, setProposedDate] = useState('');
  const [proposedEndDate, setProposedEndDate] = useState('');
  const [proposedTeamId, setProposedTeamId] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);

  const [reviewingRequest, setReviewingRequest] = useState<ScheduleChangeRequest | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Escape closes the planner's dialogs (they previously trapped the page until clicked)
  useEscapeKey(() => {
    setProposingProject(null);
    setReviewingRequest(null);
  }, Boolean(proposingProject || reviewingRequest));

  // استخر رزروهای فروش برای تخصیص به نصاب‌ها
  const [isSalesTrayOpen, setIsSalesTrayOpen] = useState(false);
  const [assigningBooking, setAssigningBooking] = useState<SalesProjectBooking | null>(null);
  const focusedBookingHandled = React.useRef<string | null>(null);

  // استخراج رزروهای فعال فروش که هنوز به پروژه اجرایی متصل نشده‌اند
  // live list: a booking made on a sales rep's phone appears here without reloading
  const allSalesBookings = useSalesBookings();
  const unassignedSalesBookings = useMemo(
    () =>
      allSalesBookings
        .filter((b) => isBookingAwaitingAssignment(b, projects, allProjectsVisible))
        // به ترتیب تاریخ اجرای درخواستی (نزدیک‌ترین اول)، نه تاریخ ثبت؛ بدون تاریخ آخر
        .sort(
          (a, b) =>
            String(a.requestedDate || '9999').localeCompare(String(b.requestedDate || '9999')) ||
            String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
        ),
    [allSalesBookings, projects, allProjectsVisible],
  );

  /**
   * پیش از باز کردن فرم، آخرین وضعیت رزروها از سرور خوانده می‌شود تا رزروی که مدیر دیگری
   * همین حالا برنامه‌ریزی کرده، دوباره (و برای اکیپ دوم) برنامه‌ریزی نشود.
   */
  const [checkingBookingId, setCheckingBookingId] = useState<string | null>(null);
  const startAssigning = async (b: SalesProjectBooking) => {
    if (checkingBookingId) return;
    setCheckingBookingId(b.id);
    try {
      await syncSalesBookings();
    } catch {
      // بدون اینترنت: با آخرین نسخه‌ی همین دستگاه ادامه می‌دهیم
    } finally {
      setCheckingBookingId(null);
    }
    const fresh = getStoredBookings().find((x) => x.id === b.id);
    if (!fresh) {
      triggerToast('error', `رزرو «${b.customerName}» دیگر وجود ندارد (حذف شده است).`);
      return;
    }
    if (!isBookingAwaitingAssignment(fresh, projects, allProjectsVisible)) {
      triggerToast(
        'error',
        `رزرو «${fresh.customerName}» قبلاً${fresh.convertedByName ? ` توسط ${fresh.convertedByName}` : ''} به برنامه‌ی نصب منتقل شده است.`
      );
      return;
    }
    setAssigningBooking(fresh);
  };
  // «تخصیص در تقویم» از پیشخوان: فرم همان رزرو باز شود (قبلاً تقویم با سینی بسته باز می‌شد)
  React.useEffect(() => {
    if (!focusBookingId || focusedBookingHandled.current === focusBookingId) return;
    const b = allSalesBookings.find((x) => x.id === focusBookingId);
    if (b) {
      focusedBookingHandled.current = focusBookingId;
      if (canEditSchedule) void startAssigning(b);
      else setIsSalesTrayOpen(true);
    }
  }, [focusBookingId, allSalesBookings, canEditSchedule]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayedDays = useMemo(() => {
    if (viewMode === '1DAY') return days.slice(startIndex, startIndex + 1);
    if (viewMode === '4DAYS') return days.slice(startIndex, startIndex + 4);
    if (viewMode === '7DAYS') return days.slice(startIndex, startIndex + 7);
    if (viewMode === 'TIMELINE') return days.slice(startIndex, startIndex + 5);
    return days.slice(startIndex, startIndex + 30);
  }, [viewMode, startIndex, days]);

  const todayKey = days.find((d) => d.isToday)?.dateKey || localDateKey();
  const pageSize = viewMode === '1DAY' ? 1 : viewMode === '4DAYS' ? 4 : viewMode === '7DAYS' ? 7 : viewMode === 'TIMELINE' ? 5 : 30;
  const pageStep = viewMode === 'FULL_MONTH' ? 30 : 1;
  // زیر عنوان: بازه‌ی روزهایی که الان نشان داده می‌شود
  const rangeLabel = (() => {
    const first = displayedDays[0];
    const last = displayedDays[displayedDays.length - 1];
    if (!first) return '';
    const one = (d: typeof first) => `${d.persianDayName} ${toPersianDigits(d.persianDayNum)} ${d.persianMonthName}`;
    const head = first.isToday ? `امروز، ${one(first)}` : one(first);
    return displayedDays.length > 1 && last ? `${head} تا ${one(last)}` : head;
  })();

  // Detect schedule conflicts
  // ظرفیت با «لت» تعیین می‌شود، نه ساعت؛ هشدارهای «فاقد تخمین ساعات» و «سقف ساعت نامشخص» فقط شلوغی بودند
  // و تداخل‌های واقعی را زیر خودشان گم می‌کردند. به‌جایش کار روی روز تعطیل هشدار می‌دهد.
  const conflicts = useMemo(() => {
    const base = detectScheduleConflicts(projects, teams, settings).filter(
      (c) => c.type !== 'MISSING_WORKLOAD_ESTIMATE' && c.type !== 'UNCONFIGURED_CAPACITY'
    );
    const holidays = projects
      .filter(
        (p) =>
          (p.status === 'SCHEDULED' || p.status === 'MEASUREMENT_PENDING') &&
          p.scheduledDate &&
          p.scheduledDate >= todayTick &&
          !isSalesWorkingDay(p.scheduledDate)
      )
      .map(
        (p) =>
          ({
            id: `conf-holiday-${p.id}`,
            type: 'UNASSIGNED_TEAM',
            severity: 'WARNING',
            projectId: p.id,
            projectCode: p.code,
            projectTitle: `${p.code} ${p.title}`,
            dateKey: p.scheduledDate,
            message: 'روز تعطیل است (طبق روزهای کاری تنظیمات).',
          }) as ScheduleConflict
      );
    return [...base, ...holidays];
  }, [projects, teams, settings, todayTick]);

  const pendingRequests = useMemo(() => {
    return scheduleChangeRequests.filter((r) => r.status === 'PENDING');
  }, [scheduleChangeRequests]);

  // Handles submitting schedule proposal
  const handleOpenProposeModal = (project: Project) => {
    setProposingProject(project);
    setProposedDate(project.scheduledDate || todayKey);
    setProposedEndDate(project.endDate || '');
    setProposedTeamId(project.assignedTeamId || '');
    setChangeReason('');
    setProposalError(null);
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proposingProject || !onProposeScheduleChange) return;
    if (changeReason.trim().length < 5) {
      setProposalError('ثبت علت تغییر تاریخ و برنامه (حداقل 5 کاراکتر) الزامی است.');
      return;
    }
    setIsSubmittingProposal(true);
    setProposalError(null);
    try {
      await onProposeScheduleChange(
        proposingProject.id,
        proposedDate,
        proposedEndDate || undefined,
        proposedTeamId || undefined,
        changeReason.trim()
      );
      setProposingProject(null);
    } catch (err: any) {
      setProposalError(err.message || 'خطا در ثبت درخواست تغییر برنامه.');
    } finally {
      setIsSubmittingProposal(false);
    }
  };

  const handleExecuteReview = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!reviewingRequest || !onReviewScheduleChange) return;
    setIsSubmittingReview(true);
    try {
      await onReviewScheduleChange(reviewingRequest.id, decision, reviewNotes);
      setReviewingRequest(null);
      setReviewNotes('');
    } catch (err: any) {
      triggerToast('error', err?.message || 'خطا در ثبت تصمیم تغییر برنامه.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* سربرگ: یک خط — سه حالت نمایش، جابه‌جایی روزها، منوی ⋯ و یک دکمه‌ی اصلی */}
      <DashboardTitle
        title="تقویم نصب"
        showDate={false}
        meta={rangeLabel}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              options={[
                { id: '1DAY', label: 'روز' },
                { id: '4DAYS', label: '4 روز' },
                { id: 'FULL_MONTH', label: 'ماه' },
              ]}
              value={viewMode}
              onChange={(val) => {
                setViewMode(val as any);
                setStartIndex(0);
              }}
              size="sm"
              ariaLabel="حالت نمایش تقویم"
            />
            <button
              type="button"
              disabled={startIndex === 0}
              onClick={() => setStartIndex((i) => Math.max(0, i - pageStep))}
              className="size-10 rounded-xl border border-line-strong bg-surface flex items-center justify-center text-ink hover:bg-raised disabled:opacity-30 transition-colors cursor-pointer"
              title="روزهای قبلی"
              aria-label="روزهای قبلی"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={startIndex + pageSize >= days.length}
              onClick={() => setStartIndex((i) => Math.min(days.length - pageSize, i + pageStep))}
              className="size-10 rounded-xl border border-line-strong bg-surface flex items-center justify-center text-ink hover:bg-raised disabled:opacity-30 transition-colors cursor-pointer"
              title="روزهای بعدی"
              aria-label="روزهای بعدی"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <OverflowMenu
              label="نمایش‌های دیگر و کارهای بیشتر"
              items={[
                { label: 'برنامه‌ی روزانه (عکس / PDF)', icon: <Share2 className="w-4 h-4" />, onClick: () => setPosterDateKey(days[startIndex]?.dateKey || localDateKey()) },
                ...(currentUser?.role === 'QC_MANAGER'
                  ? [{ label: 'خروجی گزارش‌های نصب (گروهی)', icon: <CalendarDays className="w-4 h-4" />, onClick: () => setInstallReportExportDate(days[startIndex]?.dateKey || localDateKey()) }]
                  : []),
                { label: 'نمای هفتگی (7 روز)', icon: <CalendarDays className="w-4 h-4" />, onClick: () => { setViewMode('7DAYS'); setStartIndex(0); } },
                { label: 'خط سیر اکیپ‌ها', icon: <Users className="w-4 h-4" />, onClick: () => { setViewMode('TIMELINE'); setStartIndex(0); } },
                ...(canEditSchedule && onContinueProject
                  ? [{ label: 'ادامه‌ی کار (نیمه‌کاره / تمام‌شده)', icon: <CalendarPlus className="w-4 h-4" />, onClick: () => onContinueProject() }]
                  : []),
              ]}
            />
            {currentUser?.role === 'QC_MANAGER' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setInstallReportExportDate(days[startIndex]?.dateKey || localDateKey())}
                icon={<CalendarDays className="w-4 h-4" />}
              >
                گزارش‌های نصب
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPosterDateKey(days[startIndex]?.dateKey || localDateKey())}
              icon={<Share2 className="w-4 h-4" />}
            >
              برنامه‌ی روزانه
            </Button>
            {canEditSchedule && onNewProject && (
              <Button variant="primary" size="sm" onClick={() => onNewProject()} icon={<Plus className="w-4 h-4" />}>
                پروژه جدید
              </Button>
            )}
          </div>
        }
      />
      {(isCeo || isWarehouse) && (
        <p className="-mt-3 text-[13px] text-ink-3 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          فقط دیدن؛ تنظیم برنامه با مدیر QC است
        </p>
      )}

      {/* رزروهای منتظر و هشدارها: یک خط باریک؛ با «مشاهده» باز می‌شود */}
      {((!isWarehouse && unassignedSalesBookings.length > 0) || conflicts.length > 0 || pendingRequests.length > 0) && (
        <button
          type="button"
          onClick={() => {
            const next = !(isSalesTrayOpen || isAlertsOpen);
            setIsSalesTrayOpen(next);
            setIsAlertsOpen(next);
          }}
          aria-expanded={isSalesTrayOpen || isAlertsOpen}
          className="w-full rounded-xl border border-line bg-surface px-4 min-h-[48px] flex items-center justify-between gap-3 text-start text-[13px] text-ink-2 hover:bg-hover transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-x-3 gap-y-1 flex-wrap">
            {!isWarehouse && unassignedSalesBookings.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#7FA8D6]" aria-hidden="true" />
                {toPersianDigits(unassignedSalesBookings.length)} رزرو فروش منتظر تخصیص
              </span>
            )}
            {conflicts.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D9A441]" aria-hidden="true" />
                {toPersianDigits(conflicts.length)} هشدار برنامه
              </span>
            )}
            {pendingRequests.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D9A441]" aria-hidden="true" />
                {toPersianDigits(pendingRequests.length)} درخواست تغییر برنامه
              </span>
            )}
          </span>
          <span className="shrink-0 text-ink-3 flex items-center gap-1">
            {isSalesTrayOpen || isAlertsOpen ? 'بستن' : 'مشاهده'}
            {isSalesTrayOpen || isAlertsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>
      )}

      {/* استخر رزروهای فروش منتظر تخصیص به نصاب‌ها (Sales Intake Tray) */}
      {!isWarehouse && unassignedSalesBookings.length > 0 && isSalesTrayOpen && (
        <div className="rounded-xl border border-line bg-surface p-3 sm:p-4 text-ink">
          <h3 className="text-[15px] font-medium text-ink mb-3">رزروهای فروش منتظر تخصیص</h3>
          {(
            <div className="grid grid-cols-1 sm:grid-cols-2 @min-[900px]:grid-cols-3 gap-3">
              {unassignedSalesBookings.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-canvas border border-line hover:border-brand/60 transition flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-xs text-ink truncate">{b.customerName}</span>
                      <span className="font-mono text-[12px] font-bold text-brand-ink bg-brand/10 px-1.5 py-0.5 rounded shrink-0">
                        {formatProductCounts(bookingProductCounts(b)) || `${toPersianDigits(b.lathsCount)} لت`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[12px] text-ink-2 mt-1.5">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3 text-ink-3" />
                        <span className="font-mono">{b.customerPhone}</span>
                      </span>
                      <span>•</span>
                      <span className="truncate">{b.salesRepName}</span>
                    </div>

                    <div className="mt-2 text-[11px] bg-surface p-1.5 rounded border border-line flex items-center justify-between text-ink-2">
                      <span>پیشنهاد اولیه فروش:</span>
                      <span className="font-mono font-bold text-brand-soft">{b.jalaliDate}</span>
                    </div>
                    <div className="mt-1.5 text-[11px]">
                      {(b.proposalImages?.length ?? 0) > 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-300 font-bold">
                          پروپوزال ({toPersianDigits(b.proposalImages?.length ?? 0)} عکس)
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-300">بدون پروپوزال</span>
                      )}
                    </div>
                  </div>

                  {canEditSchedule ? (
                    <button
                      type="button"
                      onClick={() => void startAssigning(b)}
                      disabled={checkingBookingId === b.id}
                      className="w-full py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-on-brand font-black text-xs transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>تخصیص به برنامه نصب</span>
                    </button>
                  ) : (
                    <div className="w-full py-1.5 rounded-lg bg-surface border border-line text-ink-2 text-[12px] font-medium text-center">
                      در انتظار تخصیص توسط مدیر QC
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* بنر تداخلات و هشدارهای برنامه‌ریزی (Conflict & Alerts Banner) */}
      {(conflicts.length > 0 || pendingRequests.length > 0) && isAlertsOpen && (
        <div className="rounded-xl border border-line bg-surface p-3 sm:p-4">
          <h3 className="text-[15px] font-medium text-ink mb-3">هشدارها و درخواست‌های تغییر برنامه</h3>
          {(
            <div className="space-y-2">
              {/* تداخلات */}
              {conflicts.map((c) => (
                <div
                  key={c.id}
                  className={`p-2.5 rounded-md text-xs flex items-center justify-between gap-3 ${
                    c.severity === 'ERROR'
                      ? 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
                      : 'bg-amber-500/10 text-amber-200 border border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold shrink-0">{c.projectTitle}:</span>
                    <span className="truncate">{c.message}</span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 opacity-75">{formatJalali(c.dateKey)}</span>
                </div>
              ))}

              {/* درخواست‌های تغییر برنامه */}
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-2.5 rounded-md text-xs bg-blue-500/10 text-blue-300 border border-blue-500/30 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ArrowRightLeft className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="font-bold">{req.projectTitle}:</span>
                    <span className="truncate">
                      درخواست انتقال از {formatJalali(req.previousScheduledDate)} به {formatJalali(req.proposedScheduledDate)} — علت: {req.reason}
                    </span>
                  </div>
                  {isQcManager && (
                    <button
                      onClick={() => setReviewingRequest(req)}
                      className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-bold text-[12px] hover:bg-blue-700 transition shrink-0 cursor-pointer"
                    >
                      بررسی و تصمیم
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================== VIEW A: TEAM-BASED TIMELINE LANES ===================== */}
      {viewMode === 'TIMELINE' ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-line bg-surface overflow-hidden shadow-none">
            {/* سرستون روزهای خط سیر */}
            <div className="grid grid-cols-6 border-b border-line bg-canvas text-xs font-semibold">
              <div className="p-3 text-ink-2 flex items-center justify-center border-l border-line">
                اکیپ‌های نصب
              </div>
              {displayedDays.map((d) => (
                <div
                  key={d.dateKey}
                  className={`p-3 text-center border-l last:border-l-0 border-line ${
                    d.isToday ? 'bg-raised text-brand-ink font-bold' : 'text-ink-2'
                  }`}
                >
                  <div className="text-[12px] text-ink-3">{d.persianDayName}</div>
                  <div className="font-bold text-sm text-ink tabular-nums">{d.persianDayNum}</div>
                  <div className="text-[11px] text-brand-ink font-medium">{d.persianMonthName}</div>
                </div>
              ))}
            </div>

            {/* سطرهای مربوط به هر اکیپ */}
            <div className="divide-y divide-line">
              {teams.map((team) => {
                const supUser = users.find((u) => u.id === team.supervisorId);
                const supDisplayName = team.supervisorName
                  ? getDisplayName(team.supervisorName)
                  : supUser
                  ? getDisplayName(supUser.name)
                  : undefined;
                const dynamicTeamName = supDisplayName
                  ? `اکیپ نصب ${supDisplayName}`
                  : team.name;

                return (
                  <div key={team.id} className="grid grid-cols-6 min-h-[140px] items-stretch">
                    {/* ستون عنوان اکیپ */}
                    <div className="p-3 border-l border-line bg-sunken flex flex-col justify-between">
                      <div>
                        <div className="font-bold text-sm text-ink flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-brand-ink" />
                          <span>{dynamicTeamName}</span>
                        </div>
                        <span className="text-[11px] font-mono text-ink-2 px-1.5 py-0.5 rounded bg-raised inline-block mt-1">
                          {team.code}
                        </span>
                      </div>
                      {(() => {
                        const cap = getTeamDailyCapacity(team, settings);
                        return (
                          <div className={`text-[12px] ${cap.configured ? 'text-ink-3' : 'text-amber-400 font-bold'}`}>
                            {cap.configured && cap.capacityHours !== null
                              ? `سقف: ${toPersianDigits(cap.capacityHours)} س/روز`
                              : 'ظرفیت نامشخص'}
                          </div>
                        );
                      })()}
                    </div>

                    {/* ستون‌های 5 روزه برای این اکیپ */}
                    {displayedDays.map((day) => {
                      const load = calculateTeamDayLoad(team.id, dynamicTeamName, day.dateKey, projects, team, settings);

                      return (
                        <div
                          key={day.dateKey}
                          className={`p-2 border-l last:border-l-0 border-line flex flex-col justify-between ${
                            load.isOverloaded
                              ? 'bg-rose-500/10'
                              : day.isToday
                              ? 'bg-raised/40'
                              : 'bg-surface'
                          }`}
                        >
                          {/* لیست پروژه‌های منتسب به این اکیپ در این روز */}
                          <div className="space-y-1.5 overflow-y-auto max-h-[160px]">
                            {load.assignedProjects.map((p) => {
                              const multiProg = getMultiDayProgress(p, day.dateKey);
                              const dailyHours = getProjectDailyDurationHours(p, day.dateKey);

                              return (
                                <div
                                  key={p.id}
                                  onClick={() => onManageProject(p)}
                                  className="p-2 rounded-md border border-line bg-sunken hover:border-brand transition cursor-pointer text-xs space-y-1 shadow-none group"
                                >
                                  <div className="flex items-center justify-between text-[12px]">
                                    <div className="flex items-center gap-1">
                                      <span className="font-mono font-bold text-brand-ink">
                                        {p.code}
                                      </span>
                                      {getProjectTotalPhases(p) > 1 && (
                                        <span className="text-[10px] font-black px-1 py-0.5 rounded bg-brand-soft text-brand-ink">
                                          م{toPersianDigits(getProjectPhaseNumber(p))}
                                        </span>
                                      )}
                                    </div>
                                    <StatusPill status={p.status} qcStatus={p.qcStatus} size="sm" />
                                  </div>
                                  <div className="font-semibold text-ink truncate">
                                    {p.title}
                                  </div>

                                  <div className="flex items-center justify-between text-[11px] text-ink-2 pt-1 border-t border-dashed border-line">
                                    {dailyHours > 0 ? (
                                      <span className="font-semibold text-amber-400 tabular-nums">
                                        {toPersianDigits(dailyHours)} ساعت
                                      </span>
                                    ) : (
                                      <span className="text-ink-3">{formatProductCounts(projectProductCounts(p)) || ''}</span>
                                    )}

                                    {multiProg ? (
                                      <span className="bg-raised text-brand-ink px-1 rounded font-semibold">
                                        {multiProg.badgeText}
                                      </span>
                                    ) : (
                                      <span className="tabular-nums">{toPersianDigits(capacityUnits(projectProductCounts(p)))} لت</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}

                            {/* دکمه افزودن همیشه هست؛ قبلاً فقط وقتی روز خالی بود دیده می‌شد و مأموریت دوم ثبت نمی‌شد */}
                            {canEditSchedule && onNewProject && (
                              <button
                                type="button"
                                onClick={() =>
                                  onNewProject(day.dateKey, { assignedTeamId: team.id, assignedTeamName: dynamicTeamName })
                                }
                                aria-label={`افزودن پروژه برای ${dynamicTeamName} در ${day.persianDayName}`}
                                className={`w-full border border-dashed border-line hover:border-brand rounded-md flex items-center justify-center text-ink-3 hover:text-brand-ink text-xs transition cursor-pointer ${
                                  load.assignedProjects.length === 0 ? 'h-12' : 'h-8'
                                }`}
                              >
                                {load.assignedProjects.length === 0 ? '+ تخصیص' : '+ پروژه‌ی دیگر'}
                              </button>
                            )}
                            {canEditSchedule && onContinueProject && (
                              <button
                                type="button"
                                onClick={() => onContinueProject(day.dateKey, team.id)}
                                aria-label={`ادامه‌ی کار یک پروژه‌ی تمام‌شده برای ${dynamicTeamName} در ${day.persianDayName}`}
                                className="w-full h-7 rounded-md flex items-center justify-center gap-1 text-ink-3 hover:text-brand-ink text-[11px] transition cursor-pointer"
                              >
                                <CalendarPlus className="w-3 h-3" /> ادامه‌ی کار
                              </button>
                            )}
                          </div>

                          {/* خلاصه بار کاری این اکیپ در این روز */}
                          <div className="pt-1.5 border-t border-line flex items-center justify-between text-[11px]">
                            <span className="text-ink-3">بار کاری:</span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                load.isOverloaded
                                  ? 'text-rose-400 font-bold'
                                  : load.totalWorkloadHours > 0
                                  ? 'text-ink'
                                  : 'text-ink-3'
                              }`}
                            >
                              {load.capacityHours !== null
                                ? `${toPersianDigits(load.totalWorkloadHours)} / ${toPersianDigits(load.capacityHours)} س`
                                : `${toPersianDigits(load.totalWorkloadHours)} س (سقف نامشخص)`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* ===================== VIEW B: COLUMN GRID VIEWS (4DAYS, 7DAYS, FULL_MONTH) ===================== */
        <div
          className={`grid gap-3 ${
            viewMode === '1DAY'
              ? 'grid-cols-1'
              : viewMode === '4DAYS'
              ? 'grid-cols-1 sm:grid-cols-2 @min-[900px]:grid-cols-4'
              : viewMode === '7DAYS'
              ? 'grid-cols-1 sm:grid-cols-2 @min-[900px]:grid-cols-7'
              : 'grid-cols-1 sm:grid-cols-2 @min-[700px]:grid-cols-3 @min-[900px]:grid-cols-6'
          }`}
        >
          {displayedDays.map((day) => {
            const dayProjects = projects
              .filter((p) => isProjectScheduledOnDate(p, day.dateKey))
              .sort(compareProjectsByScheduleTime);
            // bookings the customer asked for on this day that have no team yet: shown in the day
            // itself, so the planner sees the day's demand where he assigns it
            const dayBookings = unassignedSalesBookings.filter((b) => b.requestedDate === day.dateKey);
            const totalWorkload = dayProjects.reduce(
              (sum, p) => sum + getProjectDailyDurationHours(p, day.dateKey),
              0
            );

            const isHoliday = !isSalesWorkingDay(day.dateKey);
            const dayLeaves = getApprovedLeavesOnDate(leaveRequests, day.dateKey);
            const canAdd = canEditSchedule && Boolean(onNewProject);
            return (
              <div
                key={day.dateKey}
                className={`rounded-xl border flex flex-col ${viewMode === '1DAY' ? 'min-h-[120px]' : 'min-h-[260px]'} ${
                  day.isToday ? 'border-brand/60 bg-surface' : isHoliday ? 'border-line bg-sunken/60' : 'border-line bg-surface'
                }`}
              >
                {/* سربرگ روز: نام و تاریخ، و «+» برای افزودن کار در همین روز */}
                <div className="px-3 pt-3 pb-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink truncate">
                      {day.isToday ? 'امروز، ' : ''}
                      {day.persianDayName} {toPersianDigits(day.persianDayNum)}
                      <span className="text-ink-3 font-normal"> {day.persianMonthName}</span>
                    </div>
                    {(isHoliday || totalWorkload > 0) && (
                      <div className="text-xs text-ink-3 mt-0.5">
                        {isHoliday ? 'تعطیل' : `${toPersianDigits(totalWorkload.toFixed(1))} ساعت کار`}
                      </div>
                    )}
                    {dayLeaves.length > 0 && (
                      <div
                        className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[11px] font-bold text-amber-800 dark:text-amber-300 max-w-full truncate"
                        title={`مرخصی تأییدشده: ${dayLeaves.map((l) => l.userName).join('، ')}`}
                      >
                        مرخصی: {dayLeaves.map((l) => l.userName).join('، ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {dayProjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPosterDateKey(day.dateKey)}
                        title={`پوستر برنامه‌ی نصب ${day.persianDayName}`}
                        aria-label={`پوستر برنامه‌ی نصب ${day.persianDayName}`}
                        className="w-8 h-8 rounded-lg border border-line text-ink-2 hover:text-brand-ink hover:border-brand/50 hover:bg-raised transition-colors flex items-center justify-center cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canAdd &&
                      (onContinueProject ? (
                        <OverflowMenu
                          size="sm"
                          label={`افزودن کار برای ${day.persianDayName}`}
                          trigger={<Plus className="w-4 h-4" />}
                          items={[
                            { label: 'پروژه‌ی جدید در این روز', icon: <Plus className="w-4 h-4" />, onClick: () => onNewProject?.(day.dateKey) },
                            { label: 'ادامه‌ی کار تمام‌شده', icon: <CalendarPlus className="w-4 h-4" />, onClick: () => onContinueProject(day.dateKey) },
                          ]}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNewProject?.(day.dateKey)}
                          aria-label={`افزودن پروژه برای ${day.persianDayName}`}
                          className="w-8 h-8 rounded-lg border border-line text-ink-2 hover:text-ink hover:bg-raised transition-colors flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </div>

                {/* کارهای این روز */}
                <div className="px-2.5 pb-2.5 space-y-2 flex-1">
                  {dayProjects.length === 0 && dayBookings.length === 0 && !isHoliday && (
                    <p className="text-xs text-ink-3 px-1 py-2">کاری برنامه‌ریزی نشده</p>
                  )}
                  {dayProjects.map((proj) => {
                    const multiProg = getMultiDayProgress(proj, day.dateKey);
                    const counts = formatProductCounts(projectProductCounts(proj));
                    const tone = planCardTone(proj);
                    const editable = canEditSchedule && proj.status !== 'COMPLETED' && proj.status !== 'CANCELLED';
                    const canReturn =
                      canEditSchedule &&
                      canEditDirectly &&
                      Boolean(onReturnToBooking) &&
                      canSendProjectToBooking(proj);
                    const menu = editable || canReturn
                      ? [
                          ...(editable && canEditDirectly && onEditProject
                            ? [{ label: 'تغییر تاریخ یا اکیپ', icon: <Edit2 className="w-4 h-4" />, onClick: () => onEditProject(proj) }]
                            : editable && onProposeScheduleChange
                              ? [{ label: 'درخواست تغییر برنامه', icon: <ArrowRightLeft className="w-4 h-4" />, onClick: () => handleOpenProposeModal(proj) }]
                              : []),
                          ...(canReturn
                            ? [{ label: 'انتقال به رزروها', icon: <Undo2 className="w-4 h-4" />, danger: true, onClick: () => setConfirmReturnId(proj.id) }]
                            : []),
                        ]
                      : [];
                    const meta = [
                      proj.assignedTeamName || 'بدون اکیپ',
                      counts,
                      getProjectTotalPhases(proj) > 1 ? `مرحله ${toPersianDigits(getProjectPhaseNumber(proj))}` : '',
                      multiProg && multiProg.totalDays > 1 ? multiProg.badgeText : '',
                    ].filter(Boolean);
                    return (
                      <div
                        key={proj.id}
                        style={{ '--k': tone.color } as React.CSSProperties}
                        className="relative rounded-lg border border-line bg-sunken hover:border-line-strong transition-colors ps-3.5 pe-1.5 py-2 before:absolute before:start-0 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-[var(--k)]"
                      >
                        <div className="flex items-start gap-1">
                          {/* کل کارت پرونده را باز می‌کند */}
                          <button
                            type="button"
                            onClick={() => onManageProject(proj)}
                            className="min-w-0 flex-1 text-start cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand py-0.5"
                            aria-label={`پرونده‌ی ${proj.code} ${proj.title}`}
                          >
                            <div className="text-[13px] font-medium text-ink line-clamp-1">{proj.title}</div>
                            <div className="text-xs text-ink-3 mt-0.5 line-clamp-1">{meta.join(' · ')}</div>
                            <div className="text-[11px] mt-1.5 flex items-center gap-1.5 flex-wrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold leading-4 ${tone.pillClass}`}>
                                {tone.label}
                              </span>
                              {proj.isForceMajeure && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-[#EE8C7E] border border-rose-500/35 font-bold leading-4">
                                  فورس‌ماژور
                                </span>
                              )}
                              <WarehouseStageBadge project={proj} size="xs" withPrefix />
                            </div>
                            {proj.specialTools && proj.specialTools.length > 0 && (
                              <div className="text-xs text-ink-3 mt-1 line-clamp-1">ابزار: {proj.specialTools.join('، ')}</div>
                            )}
                          </button>
                          <OverflowMenu size="sm" label={`کارهای ${proj.title}`} items={menu} />
                        </div>
                        {confirmReturnId === proj.id && (
                          <div className="mt-2 pt-2 border-t border-line flex items-center gap-2 text-xs">
                            <span className="text-ink-2 flex-1">به رزروها برگردد؟</span>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmReturnId(null);
                                void onReturnToBooking?.(proj);
                              }}
                              className="h-8 px-3 rounded-lg border border-rose-500/50 text-rose-700 dark:text-[#EE8C7E] font-medium cursor-pointer"
                            >
                              بله، برگردان
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmReturnId(null)}
                              className="h-8 px-3 rounded-lg border border-line text-ink-2 cursor-pointer"
                            >
                              نه
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {dayBookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={!canEditSchedule || checkingBookingId === b.id}
                      onClick={() => void startAssigning(b)}
                      title="رزرو فروش بدون اکیپ — برای تخصیص بزنید"
                      className="w-full text-start px-3 py-2 rounded-lg border border-dashed border-line-strong hover:bg-raised transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-ink truncate">{b.customerName}</span>
                        <span className="shrink-0 text-xs text-ink-2 inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#7FA8D6]" aria-hidden="true" />
                          رزرو
                        </span>
                      </div>
                      <div className="text-xs text-ink-3 mt-0.5">
                        {formatProductCounts(bookingProductCounts(b)) || `${toPersianDigits(b.lathsCount)} لت`}
                        {b.isSmart ? ' · هوشمند' : ''}
                        {canEditSchedule ? ' · تخصیص اکیپ' : ''}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================== MODAL: PROPOSE SCHEDULE CHANGE ===================== */}
      {proposingProject && (
        <Portal><div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-center items-start bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="bg-surface rounded-lg max-w-md w-full shadow-2xl border border-line overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            <div className="bg-canvas px-5 py-4 text-ink flex items-center justify-between border-b border-line">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-brand-ink" />
                <h3 className="font-bold text-sm text-ink">پیشنهاد تغییر تاریخ و زمان‌بندی</h3>
              </div>
              <button
                type="button"
                onClick={() => setProposingProject(null)}
                aria-label="بستن"
                className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-raised text-ink-2 hover:text-ink transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitProposal} className="p-5 space-y-4">
              {proposalError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-md text-xs font-semibold text-rose-300">
                  {proposalError}
                </div>
              )}

              <div className="text-xs text-ink-2">
                پروژه: <span className="font-bold text-ink">{proposingProject.title}</span> (
                <span className="font-mono">{proposingProject.code}</span>)
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  تاریخ شروع پیشنهادی:
                </label>
                <select
                  value={proposedDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setProposedDate(nextStart);
                    if (proposedEndDate && proposedEndDate < nextStart) {
                      setProposedEndDate('');
                    }
                  }}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-brand"
                  required
                >
                  {days.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      {d.persianDayName} {d.persianDayNum} {d.persianMonthName} ({toPersianDigits(d.persianDateStr)})
                    </option>
                  ))}
                </select>
              </div>

              {hasCustomScheduleDays(proposingProject) && (
                <p className="text-[11px] leading-5 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 px-2 py-1.5">
                  این پروژه در روزهای انتخابی اجرا می‌شود ({getProjectScheduleDays(proposingProject).map((d) => scheduleDayLabel(d)).join('، ')}). اگر تاریخ شروع یا پایان عوض شود، بعد از تأیید روزها پشت سر هم حساب می‌شوند و مدیر QC باید روزها را دوباره در فرم پروژه انتخاب کند.
                </p>
              )}

              {isProjectMultiDay(proposingProject) && (
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    تاریخ پایان پیشنهادی (پروژه چندروزه):
                  </label>
                  <select
                    value={proposedEndDate}
                    onChange={(e) => setProposedEndDate(e.target.value)}
                    className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-brand"
                  >
                    <option value="">همان روز (تک روزه)</option>
                    {days
                      .filter((d) => d.dateKey >= proposedDate)
                      .map((d) => (
                        <option key={d.dateKey} value={d.dateKey}>
                          {d.persianDayName} {d.persianDayNum} {d.persianMonthName} ({toPersianDigits(d.persianDateStr)})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  اکیپ نصب پیشنهادی:
                </label>
                <select
                  value={proposedTeamId}
                  onChange={(e) => setProposedTeamId(e.target.value)}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-brand"
                >
                  <option value="">بدون تغییر اکیپ</option>
                  {teams.map((t) => {
                    const supUser = users.find((u) => u.id === t.supervisorId);
                    const supDisplayName = t.supervisorName
                      ? getDisplayName(t.supervisorName)
                      : supUser
                      ? getDisplayName(supUser.name)
                      : undefined;
                    const displayName = supDisplayName ? `اکیپ نصب ${supDisplayName}` : t.name;
                    return (
                      <option key={t.id} value={t.id}>
                        {displayName} ({t.code})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  علت تغییر برنامه (الزامی جهت تایید مدیر QC):
                </label>
                <textarea
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="علت ضرورت جابه‌جایی تاریخ یا اکیپ را شرح دهید..."
                  rows={3}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:outline-none focus:border-brand"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                <Button variant="ghost" size="sm" onClick={() => setProposingProject(null)}>
                  انصراف
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  disabled={isSubmittingProposal || changeReason.trim().length < 5}
                  icon={<Send className="w-3.5 h-3.5" />}
                >
                  {isSubmittingProposal ? 'در حال ارسال…' : 'ارسال درخواست جهت تایید'}
                </Button>
              </div>
            </form>
          </div>
        </div></Portal>
      )}

      {/* ===================== MODAL: REVIEW SCHEDULE REQUEST (QC MANAGER ONLY) ===================== */}
      {reviewingRequest && isQcManager && (
        <Portal><div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-center items-start bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="bg-surface rounded-lg max-w-md w-full shadow-2xl border border-line overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
            <div className="bg-canvas px-5 py-4 text-ink flex items-center justify-between border-b border-line">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-brand-ink" />
                <h3 className="font-bold text-sm text-ink">بررسی درخواست تغییر برنامه زمان‌بندی</h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewingRequest(null)}
                aria-label="بستن"
                className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-raised text-ink-2 hover:text-ink transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-md bg-sunken border border-line space-y-1.5">
                <div>
                  پروژه: <span className="font-bold text-ink">{reviewingRequest.projectTitle}</span> (
                  <span className="font-mono text-brand-ink">{reviewingRequest.projectCode}</span>)
                </div>
                <div>
                  درخواست‌دهنده: <span className="font-semibold text-ink">{reviewingRequest.requestedByUserName}</span>
                </div>
                <div>
                  تغییر تاریخ: از <span className="font-mono text-ink-2">{toPersianDigits(formatJalali(reviewingRequest.previousScheduledDate))}</span> به{' '}
                  <span className="font-mono font-bold text-brand-ink">{toPersianDigits(formatJalali(reviewingRequest.proposedScheduledDate))}</span>
                </div>
                {reviewingRequest.proposedTeamName && (
                  <div>
                    تغییر اکیپ: به <span className="font-semibold text-ink">{reviewingRequest.proposedTeamName}</span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-dashed border-line text-ink-2">
                  علت ثبت‌شده: «{reviewingRequest.reason}»
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  یادداشت بررسی مدیر QC:
                </label>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="توضیحات تایید یا علت رد درخواست..."
                  rows={2}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-brand"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isSubmittingReview}
                  onClick={() => handleExecuteReview('REJECTED')}
                  icon={<XCircle className="w-3.5 h-3.5" />}
                >
                  رد درخواست
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isSubmittingReview}
                  onClick={() => handleExecuteReview('APPROVED')}
                  icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                >
                  تایید و اعمال در تقویم
                </Button>
              </div>
            </div>
          </div>
        </div></Portal>
      )}

      {/* مودال تخصیص رزرو فروش به تقویم قطعی نصب */}
      {assigningBooking && onNewProject && (
        <AssignSalesBookingModal
          booking={assigningBooking}
          teams={teams}
          users={users}
          onClose={() => setAssigningBooking(null)}
          onConfirm={(scheduledDate, teamId, teamName) => {
            const booking = assigningBooking;
            const daysCount = Math.max(1, Number(booking.allocatedDaysCount) || 1);
            let endDate: string | undefined;
            let scheduledDays: string[] | undefined;
            if (daysCount > 1) {
              // روزهای کاری، مثل تقویم فروش (کار دوروزه‌ای که پنجشنبه شروع می‌شود، جمعه تمام نمی‌شود)
              const span = workingDaysFrom(scheduledDate, daysCount);
              if (span.length) {
                endDate = span[span.length - 1];
                // اگر جمعه یا تعطیلی وسط کار افتاد، همان روزهای کاری ثبت می‌شود (جمعه جزو کار نیست)
                if (!isContiguousDays(span)) scheduledDays = span;
              } else {
                const end = new Date(scheduledDate + 'T00:00:00Z');
                end.setUTCDate(end.getUTCDate() + daysCount - 1);
                endDate = end.toISOString().slice(0, 10);
              }
            }

            // فرم ثبت مأموریت با اطلاعات رزرو پر می‌شود. پیوند رزرو فقط «بعد از» ثبت واقعی
            // پروژه انجام می‌شود؛ اگر فرم بدون ذخیره بسته شود، رزرو در سینی باقی می‌ماند.
            onNewProject(
              scheduledDate,
              {
                title: `پروژه ${booking.customerName}`,
                customerName: booking.customerName,
                customerPhone: booking.customerPhone,
                address: booking.address,
                shadePanels: bookingProductCounts(booking).shade,
                railCount: bookingProductCounts(booking).rail,
                curtainPanels: bookingProductCounts(booking).curtain,
                proposalImages: booking.proposalImages?.length ? booking.proposalImages : undefined,
                mechanismType: booking.isSmart ? 'موتور برقی هوشمند سامفی' : 'مکانیزم دستی استاندارد',
                specialNotes: booking.notes ? `[رزرو فروش]: ${booking.notes}` : undefined,
                salesRepName: booking.salesRepName || undefined,
                salesSignoffRequired: booking.salesSignoffRequired || undefined,
                assignedTeamId: teamId,
                assignedTeamName: teamName,
                endDate,
                scheduledDays,
                status: 'SCHEDULED',
              },
              (project) => {
                // در فاصله‌ی پر کردن فرم ممکن است مدیر دیگری همین رزرو را برنامه‌ریزی کرده باشد
                const latest = getStoredBookings().find((x) => x.id === booking.id);
                if (latest?.convertedToProjectId && latest.convertedToProjectId !== project.id) {
                  triggerToast(
                    'error',
                    `توجه: رزرو «${booking.customerName}» هم‌زمان${latest.convertedByName ? ` توسط ${latest.convertedByName}` : ''} هم برنامه‌ریزی شده بود. یکی از دو پروژه را حذف کنید تا مشتری دو بار برنامه نداشته باشد.`
                  );
                  return;
                }
                linkBookingToInstallationProject(
                  booking.id,
                  project.id,
                  project.scheduledDate,
                  project.assignedTeamId || teamId,
                  currentUser?.name
                );
                triggerToast('success', `رزرو «${booking.customerName}» به برنامه نصب منتقل شد.`);
              }
            );
            setAssigningBooking(null);
          }}
        />
      )}
      {posterDateKey && (
        <DailySchedulePosterModal
          projects={projects}
          users={users}
          initialDateKey={posterDateKey}
          issuerName={currentUser?.name}
          onClose={() => setPosterDateKey(null)}
        />
      )}
      {installReportExportDate && currentUser?.role === 'QC_MANAGER' && (
        <InstallationReportsExportModal
          projects={projects}
          initialDateKey={installReportExportDate}
          issuerName={currentUser?.name}
          onClose={() => setInstallReportExportDate(null)}
        />
      )}
    </div>
  );
};
