import React, { useState, useMemo } from 'react';
import { NavigateSheet } from '../common/NavigateSheet';
import { formatProductCounts, projectProductCounts } from '../../utils/productCounts';
import { Project, User, ProjectStatus, MaterialRequest, Ticket, CeoDirective } from '../../types';
import { CeoDirectivesPanel } from '../common/CeoDirectivesPanel';
import {
  Clock,
  MapPin,
  Phone,
  Navigation,
  FileText,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Car,
  Play,
  AlertOctagon,
  MoreVertical,
  Layers,
  Loader2,
  Moon,
  ArrowRightLeft,
  Package,
  Camera,
  Flame,
  Users,
  RefreshCw,
  ChevronDown,
  History,
} from 'lucide-react';
import { toPersianDigits, localDateKey, getDayInfoFromDateKey } from '../../utils/jalali';
import { ActiveJobTimer } from '../ActiveJobTimer';
import { StatusPill } from '../ui/StatusPill';
import {
  getMultiDayProgress,
  isProjectMultiDay,
  getProjectScheduleDays,
  scheduleDayLabel,
  nextScheduleDayAfter,
  hasCustomScheduleDays,
  isProjectScheduledOnDate,
} from '../../utils/multiDay';
import { calculateActivityProgress } from '../../utils/planProgress';
import { getLatestTeamTransfer, isPendingTransferAcknowledgment, hasPendingTransfer } from '../../utils/teamTransfer';
import { PreInstallPhotoModal } from './PreInstallPhotoModal';
import { CloudImage } from '../common/CloudImage';
import { LeadWarehouseStrip } from './LeadWarehouseStrip';
import { isHandoverGatePassed } from '../../utils/roleGuards';
import { triggerToast } from '../Toast';
import { getProjectCrew, isProjectSupervisor } from '../../utils/crew';
import { getProjectPhaseNumber, getProjectTotalPhases } from '../../utils/workPhases';
import { extractProjectInstallationReports } from '../../utils/installationReport';
import { ProjectHistoryModal } from './ProjectHistoryModal';

export interface ProjectSyncBadgeState {
  state: 'SYNCING' | 'WAITING' | 'HELD' | 'FAILED';
  count: number;
  reason?: string;
}

interface Props {
  project: Project;
  currentUser: User;
  onViewProposal: (project: Project) => void;
  onOpenToolChecklist?: (project: Project) => void;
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
  /** پرسنل (برای نام و شماره‌ی سرپرست و نفرات همین پروژه) */
  users?: User[];
  isTransitioning?: boolean;
  /** وضعیت صف همگام‌سازی این پروژه با سرور */
  syncState?: ProjectSyncBadgeState;
  /** تلاش مجدد برای ارسال تغییرهای در صف/متوقف این پروژه */
  onRetrySync?: (projectId: string) => Promise<void> | void;
  /** another job of this person that is already en route / in progress */
  busyWith?: Project;
  /** تاریخ روزی که این کارت برای آن نمایش داده می‌شود (برای محاسبه دقیق روز X از Y) */
  viewDateKey?: string;
  /** اگر پروژه برنامه‌ریزی‌شده از روزهای گذشته مانده و شروع نشده */
  isOverdue?: boolean;
  /** برچسب تاریخ آخرین فعالیت برای کارهای باز فراموش‌شده از روز قبل */
  staleDateLabel?: string;
  /** پروژه باز فراموش‌شده از روز قبل که مانع شروع پروژه جدید است */
  staleBlockingJob?: Project;
  /** باز کردن پنجره تعیین تکلیف پروژه فراموش‌شده از روز قبل */
  onBlockedByStaleJob?: (staleJob: Project) => void;
  /** دستورات پیگیری مدیرعامل (نمایش فشرده و فقط‌خواندنی برای سرپرست) */
  ceoDirectives?: CeoDirective[];
}

export const ProjectCard: React.FC<Props> = ({
  project,
  currentUser,
  onViewProposal,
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
  isTransitioning = false,
  syncState,
  onRetrySync,
  busyWith,
  viewDateKey,
  isOverdue = false,
  staleDateLabel,
  staleBlockingJob,
  onBlockedByStaleJob,
  ceoDirectives = [],
}) => {
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  // مراحل کار (حرکت، شروع، پایان، اتمام) فقط با سرپرست همین پروژه است؛ بقیه‌ی نفرات تیکت و کسری ثبت می‌کنند
  const canOperate = isProjectSupervisor(currentUser, project);
  const crew = useMemo(() => getProjectCrew(project, users, currentUser.id), [project, users, currentUser.id]);
  const activeTicket = useMemo(() => {
    return (tickets || []).find(
      (t) =>
        t.status === 'OPEN' &&
        t.projectId === project.id &&
        (t.assignedRole === 'WAREHOUSE' || Boolean(t.referralNote))
    );
  }, [tickets, project.id]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // سرپرست سر کار: کارهای کم‌تکرار (متریال، ایراد، ابزار، …) پشت یک دکمه
  const [moreOpen, setMoreOpen] = useState(false);
  const [isNavigateOpen, setIsNavigateOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPreInstallModalOpen, setIsPreInstallModalOpen] = useState(false);
  const [resolvingDefectId, setResolvingDefectId] = useState<string | null>(null);
  const [resolvingNotes, setResolvingNotes] = useState<string>('');

  const projectHistoryCount = useMemo(() => {
    const reportsCount = extractProjectInstallationReports(project).length;
    const ticketsCount = (tickets || []).filter((t) => t.projectId === project.id).length;
    return reportsCount + ticketsCount;
  }, [project, tickets]);

  const isStuck = project.status === 'STUCK';
  const isInProgress = project.status === 'IN_PROGRESS';
  const isEnRoute = project.status === 'EN_ROUTE';
  const isCompleted = project.status === 'COMPLETED';
  const isScheduled = project.status === 'SCHEDULED';
  const isPaused = project.status === 'PAUSED';
  const isRejected = project.qcStatus === 'REJECTED';

  const isMultiDay = isProjectMultiDay(project);
  const multiDayProgress = getMultiDayProgress(project, viewDateKey);
  const scheduleDaysList = useMemo(
    () => (isMultiDay ? getProjectScheduleDays(project) : []),
    [isMultiDay, project.scheduledDate, project.endDate, project.scheduledDays]
  );
  const todayYmd = localDateKey();

  // One tap used to start a mission planned for another day, or a second job while
  // the first was still open. Ask first in those two cases; a normal start is still one tap.
  const handleStartTravel = (targetStatus: 'EN_ROUTE' | 'IN_PROGRESS' = 'EN_ROUTE') => {
    // گیت الزامی: اگر پروژه بازِ فراموش‌شده از روزهای قبل وجود دارد، تا تکلیف آن مشخص نشود کار جدید شروع نمی‌شود
    if (staleBlockingJob && staleBlockingJob.id !== project.id) {
      if (onBlockedByStaleJob) {
        onBlockedByStaleJob(staleBlockingJob);
      } else {
        triggerToast(
          'warning',
          `ابتدا تکلیف کار «${staleBlockingJob.customerName || staleBlockingJob.code}» از روز قبل را مشخص کنید.`
        );
      }
      return;
    }
    // همان گیت سرور: بدون تأیید ورود کالا به انبار، حرکت ثبت نمی‌شود (قبلاً خطای سرور بعد از کلیک می‌آمد)
    if (isScheduled && !isHandoverGatePassed(project)) {
      triggerToast('warning', 'کالای این کار هنوز در انبار تأیید نشده؛ با انبار یا مدیر هماهنگ کنید.');
      return;
    }
    const warnings: string[] = [];
    if (isScheduled && project.scheduledDate && project.scheduledDate > todayYmd) {
      const day = getDayInfoFromDateKey(project.scheduledDate);
      warnings.push(
        `این مأموریت برای ${day ? `${day.persianDayName} ${toPersianDigits(day.persianDayNum)} ${day.persianMonthName}` : 'روز دیگری'} برنامه‌ریزی شده، نه امروز.`,
      );
    }
    // روزهای انتخابی: امروز جزو روزهای اجرای این پروژه نیست
    if (
      project.scheduledDate &&
      project.scheduledDate <= todayYmd &&
      hasCustomScheduleDays(project) &&
      !isProjectScheduledOnDate(project, todayYmd)
    ) {
      const nd = nextScheduleDayAfter(project, todayYmd);
      const info = nd ? getDayInfoFromDateKey(nd) : null;
      warnings.push(
        `امروز جزو روزهای اجرای این پروژه نیست${info ? `؛ روز بعدی اجرا ${info.persianDayName} ${toPersianDigits(info.persianDayNum)} ${info.persianMonthName} است` : ''}.`,
      );
    }
    if (busyWith) {
      warnings.push(`کار «${busyWith.customerName || busyWith.id}» هنوز باز است (${busyWith.status === 'EN_ROUTE' ? 'در مسیر' : 'در حال نصب'}).`);
    }
    const actionLabel = targetStatus === 'IN_PROGRESS' ? 'شروع مستقیم ادامه نصب' : 'حرکت به محل';
    if (warnings.length > 0 && !confirm(`${warnings.join('\n')}\n\nبا این حال ${actionLabel} ثبت شود؟`)) return;
    onUpdateStatus(project.id, isPaused ? 'PAUSED' : 'SCHEDULED', targetStatus);
  };
  const isBeforeEndDate = Boolean(project.endDate && todayYmd < project.endDate);
  // روز اجرای بعدی (در روزهای انتخابی ممکن است چند روز بعد باشد، نه فردا)
  const nextWorkDay = isBeforeEndDate ? nextScheduleDayAfter(project, todayYmd) : null;
  const nextWorkDayText = nextWorkDay
    ? (() => {
        const info = getDayInfoFromDateKey(nextWorkDay);
        return info ? `${info.persianDayName} ${toPersianDigits(info.persianDayNum)} ${info.persianMonthName}` : 'روز بعد';
      })()
    : 'روز بعد';
  const progressList = useMemo(() => calculateActivityProgress(project), [project]);
  const latestTransfer = getLatestTeamTransfer(project);
  const actualTeamId = currentUser.teamId;
  const isPendingTransfer = isPendingTransferAcknowledgment(project, currentUser, actualTeamId);
  const isLead =
    currentUser.id === project.leadTechnicianId &&
    currentUser.role === 'LEAD_TECHNICIAN' &&
    Boolean(actualTeamId && latestTransfer && actualTeamId === latestTransfer.toTeamId);
  const projectHasPendingTransfer = hasPendingTransfer(project);

  // محموله‌هایی که انبار در ۴۸ ساعت گذشته فرستاده (فقط برای اطلاع؛ تایید دریافت لازم نیست)
  const [mountedAt] = useState(() => Date.now());
  const pendingMaterialDispatches = useMemo(() => {
    const list: Array<{ request: MaterialRequest; dispatch: any }> = [];
    const since = mountedAt - 48 * 3600 * 1000;
    const projRequests = (materialRequests || []).filter((r) => r.projectId === project.id);
    for (const req of projRequests) {
      for (const d of req.dispatches || []) {
        const at = new Date(d.dispatchedAt).getTime();
        if (!Number.isNaN(at) && at >= since) list.push({ request: req, dispatch: d });
      }
    }
    return list;
  }, [materialRequests, project.id, mountedAt]);

  return (
    <div
      className={`bg-surface rounded-[18px] p-4 sm:p-5 relative transition-all duration-150 space-y-3.5 border shadow-xs ${
        staleDateLabel
          ? 'border-amber-500/70 border-s-4 border-s-amber-500 ring-1 ring-amber-500/20'
          : isInProgress
          ? 'border-brand ring-1 ring-brand/30'
          : isStuck
          ? 'border-rose-500/60 ring-1 ring-rose-500/20'
          : isPaused && isMultiDay
          ? 'border-line border-s-4 border-s-indigo-500 hover:border-line-strong'
          : isMultiDay
          ? 'border-line border-s-4 border-s-teal-500 hover:border-line-strong'
          : isOverdue
          ? 'border-amber-500/40 border-s-4 border-s-amber-500 hover:border-amber-500/60'
          : 'border-line hover:border-line-strong'
      }`}
    >
      {/* Top Bar: Code, Scheduled Time, and Status Pill */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-xs font-bold bg-canvas text-brand-ink border border-line-strong px-2 py-0.5 rounded">
            {project.code}
          </span>
          {multiDayProgress && (
            <span className="inline-flex items-center gap-1 text-xs bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/35 font-bold px-2 py-0.5 rounded">
              <Layers className="w-3 h-3 shrink-0" />
              <span>پروژه چندروزه · {multiDayProgress.badgeText}</span>
            </span>
          )}
          {staleDateLabel && (
            <span className="inline-flex items-center gap-1 text-xs bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40 font-bold px-2 py-0.5 rounded">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span>فراموش‌شده از {staleDateLabel}</span>
            </span>
          )}
          {isOverdue && !staleDateLabel && (
            <span className="inline-flex items-center gap-1 text-xs bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 font-bold px-2 py-0.5 rounded">
              <Clock className="w-3 h-3 shrink-0" />
              <span>عقب‌افتاده</span>
            </span>
          )}
          {project.isForceMajeure && (
            <span className="flex items-center gap-1 text-[12px] bg-rose-600/20 text-rose-300 border border-rose-500/40 px-2 py-0.5 rounded font-black">
              <Flame className="w-3.5 h-3.5 text-rose-400" />
              <span>فورس‌ماژور</span>
            </span>
          )}
          <div className="flex items-center gap-1 text-xs font-bold text-ink-2">
            <Clock className="w-3.5 h-3.5 text-brand-ink" />
            <span className="font-mono">{toPersianDigits(project.scheduledTime)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {getProjectTotalPhases(project) > 1 && (
            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-brand-soft text-brand-ink border border-brand/30">
              مرحله {toPersianDigits(getProjectPhaseNumber(project))}
            </span>
          )}
          {(isTransitioning || syncState?.state === 'SYNCING' || syncState?.state === 'WAITING') && (
            <span className="text-[12px] bg-amber-500/10 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded font-bold">
              در صف ارسال به سرور
            </span>
          )}
          {(syncState?.state === 'HELD' || syncState?.state === 'FAILED') && (
            <span className="text-[12px] bg-rose-500/15 text-rose-300 border border-rose-500/40 px-2 py-0.5 rounded font-bold">
              ثبت سرور ناموفق
            </span>
          )}
          <StatusPill
            status={project.status}
            qcStatus={project.qcStatus}
            isExceptionalCompletion={project.isExceptionalCompletion}
            size="sm"
          />
        </div>
      </div>

      {/* Multi-day schedule days summary */}
      {isMultiDay && scheduleDaysList.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-teal-500/10 text-teal-800 dark:text-teal-200 border border-teal-500/25 rounded-xl px-2.5 py-1.5">
          <Layers className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="font-bold">روزهای اجرا:</span>
          <span>
            {scheduleDaysList
              .map((d) => toPersianDigits(scheduleDayLabel(d)))
              .join('، ')}
          </span>
        </div>
      )}

      {/* Sync Warning Banner when Outbox items for this project need attention */}
      {syncState && syncState.state !== 'SYNCING' && (
        <div
          className={`rounded-xl border p-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
            syncState.state === 'FAILED' || syncState.state === 'HELD'
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="font-bold">
              {syncState.state === 'FAILED' || syncState.state === 'HELD'
                ? 'تغییر اخیر این پروژه هنوز روی سرور ثبت نشده است.'
                : 'تغییر اخیر در صف ارسال به سرور است.'}
            </div>
            {syncState.reason && (
              <div className="text-[11px] opacity-90 truncate" title={syncState.reason}>
                علت: {syncState.reason}
              </div>
            )}
          </div>
          {onRetrySync && (
            <button
              type="button"
              disabled={isRetryingSync}
              onClick={async () => {
                setIsRetryingSync(true);
                try {
                  await onRetrySync(project.id);
                } finally {
                  setIsRetryingSync(false);
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-surface hover:bg-raised text-ink border border-line-strong text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
              <span>بررسی و ارسال مجدد</span>
            </button>
          )}
        </div>
      )}

      {/* توضیحات و نکات کلیدی کار (ثبت‌شده توسط مدیر/فروش) */}
      {project.specialNotes && project.specialNotes.trim() && (
        <div className="bg-brand-soft/70 border border-brand/35 rounded-xl p-2.5 text-xs text-ink space-y-0.5">
          <span className="font-black text-brand-ink block">توضیحات و نکات کار:</span>
          <p className="leading-relaxed whitespace-pre-wrap">{project.specialNotes.trim()}</p>
        </div>
      )}

      {/* Continuation Phase Scope Note (if phase >= 2 and different from specialNotes) */}
      {getProjectPhaseNumber(project) > 1 &&
        project.phaseNotes &&
        project.phaseNotes.trim() &&
        project.phaseNotes.trim() !== (project.specialNotes || '').trim() && (
          <div className="bg-sunken border border-line rounded-xl p-2.5 text-xs text-ink-2 space-y-0.5">
            <span className="font-bold text-ink block">
              شرح کار مرحله {toPersianDigits(getProjectPhaseNumber(project))}:
            </span>
            <p className="leading-relaxed whitespace-pre-wrap">{project.phaseNotes.trim()}</p>
          </div>
        )}

      {/* QC Rejected Alert Strip (with notes immediately visible) */}
      {isRejected && (
        <div className="bg-rose-500/15 border border-rose-500/40 rounded-xl p-3 text-xs space-y-1.5 animate-in fade-in duration-150">
          <div className="flex items-center justify-between text-rose-300 font-bold">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>نیاز به اصلاح (بازگشت از کنترل کیفیت)</span>
            </span>
          </div>
          {project.qcNotes && (
            <div className="bg-canvas p-2 rounded border border-rose-500/30 text-ink text-xs leading-relaxed">
              <span className="font-bold text-rose-400 block mb-0.5">نکات QC:</span>
              «{project.qcNotes}»
            </div>
          )}
        </div>
      )}

      {/* Special Tools Assigned Banner (ابزار خاص مورد نیاز) */}
      {((project.specialTools && project.specialTools.length > 0) ||
        (project.customToolsNotes && project.customToolsNotes.trim())) && (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-2.5 text-xs space-y-1 text-ink">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
              <Wrench className="w-4 h-4 shrink-0" />
              <span>
                {project.specialTools && project.specialTools.length > 0
                  ? `ابزار خاص مورد نیاز: ${project.specialTools.join('، ')}`
                  : 'یادداشت ابزار خاص:'}
              </span>
            </div>
            <span className="text-[11px] bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded font-bold shrink-0">
              ابزار خاص
            </span>
          </div>
          {project.customToolsNotes && project.customToolsNotes.trim() && (
            <p className="text-[11.5px] text-ink-2 leading-relaxed whitespace-pre-wrap pr-6">
              {project.customToolsNotes.trim()}
            </p>
          )}
        </div>
      )}

      {/* دستورات پیگیری مدیرعامل (نمایش فقط برای سرپرست اکیپ و در صورت وجود دستور باز) */}
      {currentUser.role === 'LEAD_TECHNICIAN' && ceoDirectives.length > 0 && (
        <CeoDirectivesPanel
          projectId={project.id}
          currentUser={currentUser}
          directives={ceoDirectives}
          compact
        />
      )}

      {/* Active Warehouse & Courier Referral Section */}
      {activeTicket && (
        <div className="bg-raised border border-line-strong rounded-xl p-3 text-xs space-y-1.5 text-ink-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-bold text-ink-2">
              <Package className="w-4 h-4 text-ink-3 shrink-0" />
              <span>وضعیت ارجاع و تامین از انبار:</span>
            </span>
            <span className="text-[11px] bg-raised text-ink-2 px-2 py-0.5 rounded border border-line-strong font-bold">
              {activeTicket.resolutionNote?.includes('پیک') ? 'ارسال با پیک' : 'در دست اقدام انبار'}
            </span>
          </div>
          <p className="text-[12px] text-ink-2 leading-relaxed">
            {activeTicket.referralNote || activeTicket.description}
          </p>
          {activeTicket.resolutionNote && (
            <p className="text-[12px] font-mono bg-sunken p-2 rounded border border-line-strong text-brand-soft">
              پاسخ انبار: {activeTicket.resolutionNote}
            </p>
          )}
        </div>
      )}

      {/* Inter-Team Handover Dossier (from previous crew) */}
      {project.interTeamHandover && (
        <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3 text-xs space-y-2 text-sky-200">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-sky-400 shrink-0" />
              <span>صورت‌جلسه کارگاه تحویلی از «{project.interTeamHandover.fromTeamName}»</span>
            </span>
            <span className="text-[11px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded font-bold">
              ادامه مأموریت
            </span>
          </div>
          <div className="text-[12px] text-ink space-y-1.5 bg-canvas p-2.5 rounded border border-sky-500/20 leading-relaxed">
            <p>
              <strong className="text-emerald-400">اقدامات انجام‌شده: </strong>
              {project.interTeamHandover.completedWork}
            </p>
            <p>
              <strong className="text-amber-400">کارهای باقیمانده: </strong>
              {project.interTeamHandover.remainingWork}
            </p>
            {project.interTeamHandover.requiredParts && (
              <p>
                <strong className="text-ink-3">قطعات مورد نیاز: </strong>
                {project.interTeamHandover.requiredParts}
              </p>
            )}
          </div>
          {project.interTeamHandover.photos && project.interTeamHandover.photos.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
              {project.interTeamHandover.photos.map((ph, i) => (
                <div key={i} className="w-12 h-12 rounded overflow-hidden shrink-0 border border-line">
                  <CloudImage
                    src={ph}
                    alt={`عکس تحویل ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* QC Defects Section (Phase P3) */}
      {project.qcDefects && project.qcDefects.length > 0 && (
        <div className="bg-sunken border border-line rounded-xl p-3 text-xs space-y-2">
          <div className="flex items-center justify-between font-bold text-ink">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>عدم‌انطباق‌ها و ایرادات اعلامی QC ({toPersianDigits(project.qcDefects.length)})</span>
            </span>
            <span className="text-[12px] text-ink-2">
              {toPersianDigits(project.qcDefects.filter((d) => d.status === 'RESOLVED' || d.status === 'VERIFIED').length)} از {toPersianDigits(project.qcDefects.length)} رفع‌شده
            </span>
          </div>

          <div className="space-y-2 pt-1">
            {project.qcDefects.map((defect) => {
              const isResolved = defect.status === 'RESOLVED';
              const isVerified = defect.status === 'VERIFIED';
              const isPending = !isResolved && !isVerified;
              const isCritical = defect.severity === 'CRITICAL';
              const isMajor = defect.severity === 'MAJOR';

              const severityBadge = isCritical
                ? { bg: 'bg-rose-500/20 text-rose-300 border-rose-500/40', label: 'بحرانی' }
                : isMajor
                ? { bg: 'bg-amber-500/20 text-amber-300 border-amber-500/40', label: 'عمده' }
                : { bg: 'bg-sky-500/20 text-sky-300 border-sky-500/40', label: 'جزئی' };

              const categoryLabel =
                defect.category === 'MOTOR_REMOTE' ? 'موتور و ریموت' :
                defect.category === 'FABRIC' ? 'پارچه و شید' :
                defect.category === 'LEVELING' ? 'تراز و مکانیزم' :
                defect.category === 'HARDWARE' ? 'یراق‌آلات و اتصالات' :
                defect.category === 'CLEANLINESS' ? 'تمیزی و لکه' :
                defect.category === 'DAMAGE' ? 'آسیب و شکستگی' : 'سایر';

              return (
                <div
                  key={defect.id}
                  className={`p-2.5 rounded border text-xs space-y-1.5 ${
                    isVerified
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : isResolved
                      ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                      : isCritical
                      ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                      : 'bg-surface border-line-strong text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${severityBadge.bg}`}>
                        {severityBadge.label}
                      </span>
                      <span className="text-[12px] font-medium text-ink-2">
                        [{categoryLabel}]
                      </span>
                      {defect.location && (
                        <span className="text-[12px] text-ink-2">
                          ({defect.location})
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-bold">
                      {isVerified ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          تایید نهایی QC
                        </span>
                      ) : isResolved ? (
                        <span className="text-sky-400">
                          رفع‌شده (در انتظار تایید QC)
                        </span>
                      ) : (
                        <span className="text-amber-400">
                          در انتظار رفع توسط تکنسین
                        </span>
                      )}
                    </span>
                  </div>

                  <p className="font-medium text-xs leading-relaxed text-ink">
                    {defect.description}
                  </p>

                  {defect.resolutionNotes && (
                    <div className="text-[12px] bg-stone-100 dark:bg-stone-900/60 p-1.5 rounded text-stone-600 dark:text-stone-300">
                      <span className="font-bold">اقدام انجام‌شده: </span>
                      {defect.resolutionNotes}
                    </div>
                  )}

                  {isPending && onResolveDefect && canOperate && (
                    resolvingDefectId === defect.id ? (
                      <div className="pt-2 space-y-2 border-t border-dashed border-stone-300 dark:border-stone-700">
                        <textarea
                          value={resolvingNotes}
                          onChange={(e) => setResolvingNotes(e.target.value)}
                          placeholder="توضیحات اقدام انجام‌شده برای رفع نقص (مثلاً: رگلاژ مجدد پایه، تعویض بست، تمیزکاری با اسپری)..."
                          className="w-full text-xs p-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-sunken text-stone-900 text-ink resize-none"
                          rows={2}
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setResolvingDefectId(null);
                              setResolvingNotes('');
                            }}
                            className="px-2.5 py-1 text-xs text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 cursor-pointer"
                          >
                            انصراف
                          </button>
                          <button
                            type="button"
                            disabled={!resolvingNotes.trim()}
                            onClick={() => {
                              if (!resolvingNotes.trim()) return;
                              onResolveDefect(project.id, defect.id, resolvingNotes.trim());
                              setResolvingDefectId(null);
                              setResolvingNotes('');
                            }}
                            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg cursor-pointer transition flex items-center gap-1 shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>ثبت رفع نقص</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setResolvingDefectId(defect.id);
                          setResolvingNotes('');
                        }}
                        className="mt-1 w-full py-1.5 px-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-500/30 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>ثبت اقدام اصلاحی و رفع نقص</span>
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Team Transfer Handover Strip (Phase P2.2) */}
      {latestTransfer && isPendingTransfer && (
        <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3 text-xs text-sky-200 space-y-2 animate-in fade-in duration-150">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-sky-400 shrink-0" />
              <span>انتقال‌یافته از «{latestTransfer.fromTeamName}»</span>
            </span>
            <span className="text-[12px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded font-bold">
              در انتظار تایید تحویل
            </span>
          </div>
          <p className="text-[12px] text-ink-2">
            علت انتقال: {latestTransfer.reason}
          </p>
          {latestTransfer.handoverInventory && latestTransfer.handoverInventory.length > 0 && (
            <div className="text-[12px] text-ink-2 pt-1 border-t border-dashed border-sky-500/30">
              اقلام باقیمانده کار: {latestTransfer.handoverInventory.map((i) => `${i.activityTitle} (${toPersianDigits(i.remainingQuantity)} ${i.unit})`).join('، ')}
            </div>
          )}
          {isLead && onConfirmTransfer && (
            <button
              type="button"
              onClick={() => onConfirmTransfer(project)}
              className="w-full mt-1 py-2 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-[0.99]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تایید تحویل‌گیری پروژه و صورت‌جلسه کار سر کارگاه</span>
            </button>
          )}
        </div>
      )}

      {/* Team Transfer Manager Override Strip (Phase P2.2 Hardening) */}
      {latestTransfer && latestTransfer.isManagerOverride && (
        <div className="bg-sunken border border-line-strong rounded-xl p-3 text-xs text-ink-2 space-y-1.5 animate-in fade-in duration-150">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-ink-3 shrink-0" />
              <span>انتقال به اکیپ با تایید استثنایی مدیر QC</span>
            </span>
            <span className="text-[12px] bg-raised text-ink-2 px-2 py-0.5 rounded font-bold">
              رفع انسداد مدیریتی
            </span>
          </div>
          <p className="text-[12px] text-ink-2">
            دلیل رفع انسداد: {latestTransfer.managerOverrideReason} (توسط {latestTransfer.managerOverrideByUserName})
          </p>
        </div>
      )}

      {/* متریالی که انبار اخیراً فرستاده (فقط اطلاع؛ تایید دریافت لازم نیست) */}
      {pendingMaterialDispatches.length > 0 && (
        <div className="bg-sunken border border-line-strong rounded-xl p-3 text-xs text-ink-2 space-y-2 animate-in fade-in duration-150">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              <Package className="w-4 h-4 text-ink-3 shrink-0" />
              <span>متریال برای این پروژه ارسال شد</span>
            </span>
            <span className="text-[12px] bg-raised text-ink-2 px-2 py-0.5 rounded font-bold">
              ارسال با پیک
            </span>
          </div>
          {pendingMaterialDispatches.map(({ dispatch }) => (
            <div
              key={dispatch.id}
              className="bg-sunken p-2.5 rounded border border-line-strong space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink-2">
                  پیک / راننده: {dispatch.courierInfo}
                </span>
                {dispatch.trackingCode && (
                  <span className="text-[12px] text-brand-ink font-mono">
                    کد: {dispatch.trackingCode}
                  </span>
                )}
              </div>
              <div className="text-[12px] text-ink-2">
                اقلام: {dispatch.items.map((i: any) => `${i.title} (${toPersianDigits(i.dispatchedQty)} ${i.unit || ''})`).join('، ')}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Paused (Multi-day Continuation) Strip */}
      {isPaused && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200 space-y-1 animate-in fade-in duration-150">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              <Moon className="w-4 h-4 text-amber-400 shrink-0" />
              <span>پروژه نیمه‌کاره (آماده ادامه در شیفت یا روز کاری بعدی)</span>
            </span>
            <span className="text-[12px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-bold">
              ادامه با همان اکیپ
            </span>
          </div>
          <p className="text-[12px] text-ink-2">
            گزارش‌های روزهای قبل ثبت و محفوظ است. با اعلام حرکت، پروژه به حالت فعال بازمی‌گردد.
          </p>
        </div>
      )}

      {/* Active Job Timer (Shows live stopwatch during installation) */}
      <ActiveJobTimer
        status={project.status}
        startedAt={project.startedAt}
        completedAt={project.completedAt}
        reworkStartedAt={project.reworkStartedAt}
        workSessions={project.workSessions}
      />

      {/* Title, Customer, and Address */}
      <div className="space-y-1">
        <h3 className="font-black text-sm sm:text-base text-ink leading-tight">
          {project.title}
        </h3>
        <div className="text-xs text-ink-2 flex items-center gap-2 flex-wrap">
          {project.customerName && project.customerName !== project.title && (
            <span className="font-bold text-ink">{project.customerName}</span>
          )}
          {project.address && (
            <button
              type="button"
              onClick={() => setIsNavigateOpen(true)}
              className="flex items-center gap-1 truncate max-w-xs text-right hover:text-ink cursor-pointer underline-offset-2 hover:underline"
              title="مسیریابی"
            >
              <MapPin className="w-3.5 h-3.5 text-brand-ink shrink-0" />
              <span className="truncate">{project.address}</span>
            </button>
          )}
        </div>
      </div>

      {/* Technical Summary & Itemized Plan Progress */}
      <div className="bg-sunken rounded-xl p-3 border border-line space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-ink-2">
            <Layers className="w-4 h-4 text-brand-ink shrink-0" />
            <span className="font-bold text-ink">برنامه و پیشرفت نصب</span>
          </div>

          {project.mechanismType && (
            <span className="text-xs text-brand-ink font-bold truncate max-w-[170px]">
              {project.mechanismType}
            </span>
          )}
        </div>

        {progressList.length > 0 ? (
          <div className="space-y-2 pt-1 border-t border-line">
            {progressList.map((item) => {
              const pct = Math.min(100, Math.round(item.progressPercent));
              return (
                <div key={item.activityId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-2 font-medium truncate">
                      {item.title}
                    </span>
                    <span className="font-mono text-xs font-bold text-ink">
                      {toPersianDigits(item.totalCompletedQuantity)} / {toPersianDigits(item.effectivePlannedQuantity)} {item.unit}
                      {item.isOverCompleted && (
                        <span className="mr-1 text-[12px] text-amber-400 font-bold">
                          (+{toPersianDigits(item.overCompletedQuantity)} مازاد)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="w-full bg-raised h-1.5 rounded overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        item.isOverCompleted
                          ? 'bg-amber-500'
                          : pct === 100
                          ? 'bg-emerald-500'
                          : 'bg-brand'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-ink-2">
            {formatProductCounts(projectProductCounts(project))}
          </div>
        )}
      </div>

      {/* اکیپ همین پروژه: سرپرست و نفرات با شماره (اکیپ‌ها ثابت نیستند و برای هر پروژه فرق می‌کنند) */}
      {(crew.lead || crew.members.length > 0) && (
        <div className="rounded-xl border border-line bg-sunken/60 p-2.5 space-y-1.5" aria-label="اکیپ این پروژه">
          <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink-2">
            <Users className="w-3.5 h-3.5 text-brand-ink" aria-hidden="true" />
            <span>اکیپ این پروژه</span>
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {[...(crew.lead ? [crew.lead] : []), ...crew.members].map((m) => (
              <li
                key={m.id}
                className={`flex items-center gap-1.5 rounded-full border pr-2.5 pl-1 py-0.5 text-xs ${
                  m.isLead ? 'border-brand/50 bg-brand/10' : 'border-line bg-surface'
                }`}
              >
                <span className={`font-bold ${m.isLead ? 'text-brand-ink' : 'text-ink'}`}>
                  {m.isLead ? 'سرپرست: ' : ''}
                  {m.isMe ? `${m.name} (شما)` : m.name}
                </span>
                {m.phone && !m.isMe ? (
                  <a
                    href={`tel:${m.phone}`}
                    aria-label={`تماس با ${m.name}`}
                    title={`تماس با ${m.name}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-brand-ink hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="w-1" />
                )}
              </li>
            ))}
          </ul>
          {!canOperate && crew.lead && (
            <p className="text-[11px] text-ink-3">برای هماهنگی رفتن و کارها با سرپرست تماس بگیرید.</p>
          )}
        </div>
      )}

      {/* ردیف دسترسی سریع: تماس، مسیریابی، پروپوزال و سوابق (در صورت وجود گزارش یا تیکت) */}
      {(() => {
        const hasPhone = Boolean(project.customerPhone);
        const hasNav = Boolean(project.locationUrl || project.address);
        const hasProposal = (project.proposalImages?.length ?? 0) > 0;
        const hasHistory = projectHistoryCount > 0;
        const quickCount =
          Number(hasPhone) + Number(hasNav) + Number(hasProposal) + Number(hasHistory);
        if (quickCount === 0) return null;
        const gridCols =
          quickCount >= 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : quickCount === 3
            ? 'grid-cols-2 sm:grid-cols-3'
            : quickCount === 2
            ? 'grid-cols-2'
            : 'grid-cols-1';
        return (
          <div className={`grid ${gridCols} gap-2 text-xs`}>
            {hasPhone && (
              <a
                href={`tel:${project.customerPhone}`}
                aria-label={`تماس تلفنی با مشتری ${project.customerName || ''}`}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-raised hover:bg-hover border border-line-strong text-ink transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                title={`تماس با ${project.customerPhone}`}
              >
                <Phone className="w-4 h-4 text-brand-ink shrink-0" />
                <span className="font-semibold">تماس</span>
              </a>
            )}

            {hasNav && (
              <button
                type="button"
                onClick={() => setIsNavigateOpen(true)}
                aria-label={`مسیریابی آدرس ${project.address}`}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-raised hover:bg-hover border border-line-strong text-ink transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                title="مسیریابی با نشان / بلد"
              >
                <Navigation className="w-4 h-4 text-brand-ink shrink-0" />
                <span className="font-semibold">مسیریابی</span>
              </button>
            )}

            {hasProposal && (
              <button
                type="button"
                onClick={() => onViewProposal(project)}
                aria-label="مشاهده پروپوزال و نقشه"
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-brand/15 hover:bg-brand/25 border border-brand/40 text-brand-ink transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span className="font-semibold">پروپوزال</span>
              </button>
            )}

            {hasHistory && (
              <button
                type="button"
                onClick={() => setIsHistoryOpen(true)}
                aria-label={`مشاهده سوابق پروژه (${toPersianDigits(projectHistoryCount)} مورد)`}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-raised hover:bg-hover border border-line-strong text-ink transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <History className="w-4 h-4 text-brand-ink shrink-0" />
                <span className="font-semibold">
                  {`سوابق (${toPersianDigits(projectHistoryCount)})`}
                </span>
              </button>
            )}
          </div>
        );
      })()}

      {/* ردیف اقدام‌های کارگاهی: ثبت ایراد، درخواست متریال و اعلام توقف — همیشه مستقیم روی کارت */}
      {!isCompleted && (canOperate || !(isScheduled || isPaused || isEnRoute || isInProgress)) && (
        <div
          className={`grid gap-2 text-xs ${
            isInProgress && canOperate && onReportStuck && onOpenMaterialModal
              ? 'grid-cols-3'
              : onOpenMaterialModal || (isInProgress && canOperate && onReportStuck)
              ? 'grid-cols-2'
              : 'grid-cols-1'
          }`}
        >
          <button
            type="button"
            onClick={() => onOpenTicketModal(project)}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-sunken hover:bg-raised border border-line-strong text-ink transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="font-semibold">ثبت ایراد</span>
          </button>

          {onOpenMaterialModal && (
            <button
              type="button"
              onClick={() => onOpenMaterialModal(project)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-sunken hover:bg-raised border border-line-strong text-ink transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Package className="w-4 h-4 text-ink-2 shrink-0" />
              <span className="font-semibold">متریال</span>
            </button>
          )}

          {isInProgress && canOperate && onReportStuck && (
            <button
              type="button"
              onClick={() => onReportStuck(project)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/40 text-rose-700 dark:text-[#EE8C7E] transition-colors min-h-[46px] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <AlertOctagon className="w-4 h-4 shrink-0" />
              <span className="font-semibold">اعلام توقف</span>
            </button>
          )}
        </div>
      )}

      {/* ONE BIG OBVIOUS PRIMARY ACTION BUTTON (Unmissable in sunlight) */}
      <div className="pt-1">
        {projectHasPendingTransfer ? (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/40 rounded-xl text-center space-y-1.5 animate-in fade-in duration-150">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-amber-300">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {isLead
                  ? 'پروژه در انتظار تایید رسمی تحویل‌گیری است'
                  : 'پروژه در انتظار تایید رسمی تحویل‌گیری توسط سرپرست اکیپ است'}
              </span>
            </div>
            <p className="text-[12px] text-ink-2 leading-relaxed">
              {isLead
                ? 'تا زمان ثبت تایید صورت‌جلسه اقلام تحویلی در کادر بالا، دکمه‌های اعزام و شروع کار مسدود می‌باشند.'
                : 'شروع یا ادامه کار نصب تا زمان ثبت تایید رسمی توسط سرپرست اکیپ مجاز نمی‌باشد.'}
            </p>
          </div>
        ) : !canOperate ? (
          (isScheduled || isPaused || isEnRoute || isInProgress) && (
            <div className="rounded-xl border border-line bg-sunken/60 p-3 space-y-2.5">
              <p className="text-xs text-ink-2 leading-6">
                <span className="font-bold text-ink">
                  حرکت، شروع کار و ثبت مراحل با سرپرست این پروژه{crew.lead ? ` (${crew.lead.name})` : ''} است.
                </span>{' '}
                شما اگر ایرادی دیدید یا چیزی کم بود، از همین‌جا ثبت کنید.
              </p>
              <div className={`grid gap-2 ${onOpenMaterialModal ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <button
                  type="button"
                  onClick={() => onOpenTicketModal(project)}
                  className="py-2.5 px-2 bg-surface hover:bg-raised rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand text-ink border border-line-strong"
                >
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>ثبت ایراد</span>
                </button>
                {onOpenMaterialModal && (
                  <button
                    type="button"
                    onClick={() => onOpenMaterialModal(project)}
                    className="py-2.5 px-2 bg-surface hover:bg-raised rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand text-ink border border-line-strong"
                  >
                    <Package className="w-4 h-4" aria-hidden="true" />
                    <span>درخواست متریال / کسری</span>
                  </button>
                )}
              </div>
            </div>
          )
        ) : (
          <>
            {(isScheduled || isPaused) && (
              <div className="space-y-2">
                {isScheduled && (
                  <LeadWarehouseStrip project={project} />
                )}
                <button
                  type="button"
                  disabled={isTransitioning}
                  onClick={() => handleStartTravel('EN_ROUTE')}
                  aria-disabled={isScheduled && !isHandoverGatePassed(project)}
                  className={`w-full py-3.5 px-4 bg-surface hover:bg-raised disabled:opacity-50 text-brand-ink rounded-xl text-sm font-bold shadow-xs transition flex items-center justify-center gap-2.5 border border-brand active:scale-[0.99] min-h-[48px] cursor-pointer ${
                    isScheduled && !isHandoverGatePassed(project) ? 'opacity-50' : ''
                  }`}
                >
                  {isTransitioning ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Car className="w-5 h-5" />
                  )}
                  <span>
                    {isTransitioning
                      ? 'در حال ثبت...'
                      : isPaused
                      ? 'ادامه کار (اعلام حرکت به محل)'
                      : 'حرکت به محل نصب (اعلام حرکت)'}
                  </span>
                </button>
                {isPaused && (
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={() => handleStartTravel('IN_PROGRESS')}
                    className="w-full py-2.5 px-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    <Play className="w-4 h-4 text-amber-400" />
                    <span>در محل پروژه هستم (شروع مستقیم ادامه نصب)</span>
                  </button>
                )}
              </div>
            )}

            {isEnRoute && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isTransitioning}
                  onClick={() => setIsPreInstallModalOpen(true)}
                  className="w-full py-3.5 px-4 bg-brand hover:bg-brand-hover disabled:opacity-50 text-on-brand rounded-xl text-sm font-black transition flex items-center justify-center gap-2.5 active:scale-[0.99] min-h-[48px] cursor-pointer border border-brand"
                >
                  {isTransitioning ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Camera className="w-5 h-5 text-on-brand" />
                  )}
                  <span>
                    {isTransitioning ? 'در حال ثبت...' : 'رسیدم سر کارگاه (ثبت الزامی عکس‌های قبل نصب)'}
                  </span>
                </button>
              </div>
            )}

            {isInProgress && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => onOpenCompletionModal(project)}
                  className="w-full py-3.5 px-4 bg-brand hover:bg-brand-hover text-on-brand rounded-xl text-sm font-black transition-colors flex items-center justify-center gap-2 active:scale-[0.99] min-h-[48px] cursor-pointer border border-brand"
                >
                  <CheckCircle2 className="w-5 h-5 text-on-brand" />
                  <span>ثبت گزارش نصب</span>
                </button>
              </div>
            )}
          </>
        )}

        {isStuck && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-xs text-rose-300">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertOctagon className="w-4 h-4 text-rose-400" />
              <span>پروژه متوقف است — در حال پیگیری توسط مسئولین فنی</span>
            </div>
            {(project.stuckIncident?.description || (project.stuckIncidents && project.stuckIncidents[project.stuckIncidents.length - 1]?.description)) && (
              <p className="mt-1 text-xs text-ink-2">
                علت: {project.stuckIncident?.description || project.stuckIncidents?.[project.stuckIncidents.length - 1]?.description}
              </p>
            )}
          </div>
        )}

        {isCompleted && (
          <div
            className={`border rounded-xl p-3 text-xs flex items-center justify-between ${
              project.isExceptionalCompletion
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {project.isExceptionalCompletion ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>
                {project.qcStatus === 'APPROVED'
                  ? project.isExceptionalCompletion
                    ? 'تایید نهایی QC با پذیرش کسری اقلام صادر شد'
                    : 'تایید نهایی QC صادر شد'
                  : project.isExceptionalCompletion
                  ? 'اتمام استثنایی با کسری اقلام — در انتظار تصمیم مدیر QC'
                  : 'اتمام نصب ثبت شد — در انتظار تایید QC'}
              </span>
            </div>
            {onOpenCertificate && (
              <button
                type="button"
                onClick={() => onOpenCertificate(project)}
                className="px-3 py-1.5 min-h-[38px] bg-raised border border-brand/40 text-brand-ink rounded-xl text-xs font-bold hover:bg-hover transition cursor-pointer flex items-center justify-center shrink-0"
              >
                شناسنامه تحویل
              </button>
            )}
          </div>
        )}
      </div>

      <NavigateSheet
        isOpen={isNavigateOpen}
        onClose={() => setIsNavigateOpen(false)}
        address={project.address}
        locationUrl={project.locationUrl}
        title={`${project.code} • ${project.title}`}
      />

      {isHistoryOpen && (
        <ProjectHistoryModal
          project={project}
          tickets={tickets}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}

      {/* Pre-Installation Photos Mandatory Gate Modal */}
      <PreInstallPhotoModal
        project={project}
        isOpen={isPreInstallModalOpen}
        onClose={() => setIsPreInstallModalOpen(false)}
        onSubmit={async (photos) => {
          if (onSavePreInstallPhotosAndStart) {
            await onSavePreInstallPhotosAndStart(project.id, photos);
          } else {
            onUpdateStatus(project.id, 'EN_ROUTE', 'IN_PROGRESS');
          }
        }}
      />
    </div>
  );
};
