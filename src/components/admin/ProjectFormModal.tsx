import React, { useState, useMemo } from 'react';
import { triggerToast } from '../Toast';
import { Project, User, SystemSettings, ProposalImage, InstallationTeam, TeamMember, ProjectTechnicalHandover, LeaveRequest } from '../../types';
import { getConflictingApprovedLeavesForAssignment, LEAVE_TYPE_LABELS } from '../../utils/leaveRequests';
import {
  X,
  Plus,
  CheckCircle2,
  Sparkles,
  Wrench,
  Camera,
  MapPin,
  Calendar,
  CalendarDays,
  Clock,
  FileText,
  AlertCircle,
  CheckSquare,
  Pencil,
  Users,
  ChevronDown,
  Crown,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { getUpcomingDays, getTodayPersianString, toPersianDigits, toEnglishDigits, getDayInfoFromDateKey, DayInfo, formatJalaliDateTime } from '../../utils/jalali';
import {
  getMultiDayTotalDays,
  getProjectScheduleDays,
  hasCustomScheduleDays,
  isContiguousDays,
  scheduleDayLabel,
  type ScheduleLike,
} from '../../utils/multiDay';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ScheduleDaysPicker } from './ScheduleDaysPicker';
import { compressImageFile, snapshotImageFiles } from '../../utils/imageCompressor';
import { SupabaseSyncService } from '../../utils/supabase';
import { CloudImage } from '../common/CloudImage';
import { ProductCountsInput } from '../sales/ProductCountsInput';
import { normalizeLocationLink } from '../common/NavigateSheet';
import { computeProjectDiff } from '../../utils/offlineQueue';
import { Button } from '../ui/Button';
import { getDisplayName } from '../../utils/technicianName';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { isHandoverGatePassed } from '../../utils/roleGuards';
import {
  buildWarehousePatch,
  countsChangedSinceReceipt,
  diffCounts,
  formatCountDiffs,
  receiptShortages,
} from '../../utils/warehouseStatus';
import { formatProductCounts } from '../../utils/productCounts';
import { WarehouseStageBadge } from '../warehouse/WarehouseStageBadge';

export type ProjectFormSaveData =
  | { type: 'CREATE_PROJECT'; project: Project }
  | { type: 'PATCH_PROJECT'; id: string; patch: Partial<Project> };

interface Props {
  project?: Project | null;
  initialData?: Partial<Project> | null;
  defaultDate?: string;
  users: User[];
  teams?: InstallationTeam[];
  teamMembers?: TeamMember[];
  settings: SystemSettings;
  /** برای هشدار تداخل برنامه اکیپ/سرپرست در همان روز و وضعیت زنده‌ی انبار (اختیاری) */
  projects?: Project[];
  /** مرخصی‌های تأییدشده برای هشدار نرم هنگام تخصیص نیرو */
  leaveRequests?: LeaveRequest[];
  /** کاربر فعلی؛ ثبت دستی ورود کالا به نام او ثبت می‌شود */
  currentUser?: User | null;
  onClose: () => void;
  /** اگر ذخیره نشود خطا می‌دهد و فرم باز می‌ماند */
  onSave: (data: ProjectFormSaveData) => Promise<void> | void;
}

export const ProjectFormModal: React.FC<Props> = ({
  project,
  initialData,
  defaultDate,
  users,
  teams,
  teamMembers,
  settings,
  projects,
  leaveRequests = [],
  currentUser,
  onClose,
  onSave,
}) => {
  // فرم طولانی است؛ بستن تصادفی (Esc، ضربدر، انصراف) نباید اطلاعات واردشده را دور بریزد.
  const dirtyRef = React.useRef(false);
  const markDirty = () => {
    dirtyRef.current = true;
  };
  const requestClose = () => {
    if (
      dirtyRef.current &&
      !window.confirm('تغییرات این فرم ذخیره نشده است. بدون ذخیره بسته شود؟')
    ) {
      return;
    }
    onClose();
  };
  useEscapeKey(requestClose);
  const isEditing = Boolean(project);
  const effective = project || initialData;
  const effectiveDaysKey = Array.isArray(effective?.scheduledDays) ? effective.scheduledDays.join(',') : '';
  const days: DayInfo[] = useMemo(() => {
    const list: DayInfo[] = getUpcomingDays(365);
    const customDates = [
      effective?.scheduledDate,
      effective?.endDate,
      defaultDate,
      ...(effectiveDaysKey ? effectiveDaysKey.split(',') : []),
    ].filter(Boolean) as string[];
    for (const cd of customDates) {
      if (!list.some((d) => d.dateKey === cd)) {
        const info = getDayInfoFromDateKey(cd);
        if (info) {
          list.push(info);
        }
      }
    }
    return list.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [effective?.scheduledDate, effective?.endDate, defaultDate, effectiveDaysKey]);

  const defaultTeams: InstallationTeam[] = [
    { id: 'TEAM_1', name: 'اکیپ نصب 1', code: 'TEAM_1', createdAt: '', updatedAt: '' },
    { id: 'TEAM_2', name: 'اکیپ نصب 2', code: 'TEAM_2', createdAt: '', updatedAt: '' },
    { id: 'TEAM_3', name: 'اکیپ نصب 3', code: 'TEAM_3', createdAt: '', updatedAt: '' },
    { id: 'TEAM_4', name: 'اکیپ نصب 4', code: 'TEAM_4', createdAt: '', updatedAt: '' },
  ];
  // هماهنگ‌کننده‌ی جدا فقط اکیپ‌های خودش را دارد (حتی اگر هنوز اکیپی به او داده نشده باشد)
  const isCoordinatorUser = currentUser?.role === 'SCHEDULING_COORDINATOR';
  const effectiveTeams = isCoordinatorUser ? teams || [] : teams && teams.length > 0 ? teams : defaultTeams;

  // وضعیت انبار همیشه از نسخه‌ی زنده‌ی پروژه خوانده می‌شود؛ اگر انبار وسط ویرایش فرم کالا را تأیید کند،
  // فرم آن را می‌بیند و با ذخیره رویش نمی‌نویسد.
  const liveProject: Project | null | undefined = project
    ? (projects || []).find((p) => p.id === project.id) || project
    : null;
  const liveWc = liveProject?.technicalHandover?.warehouseConfirmation;
  const liveGatePassed = liveProject ? isHandoverGatePassed(liveProject) : false;
  // ثبت دستی/لغو از فرم فقط وقتی ذخیره می‌شود که کاربر واقعاً تیک را عوض کرده باشد
  const [whTouched, setWhTouched] = useState(false);
  const [whManualConfirmed, setWhManualConfirmed] = useState<boolean>(
    Boolean(effective?.technicalHandover?.warehouseConfirmation?.confirmed)
  );
  const whConfirmed = whTouched ? whManualConfirmed : project ? liveGatePassed : whManualConfirmed;
  const [whNotes, setWhNotes] = useState<string>('');

  // Teams & Workload states
  const [assignedTeamId, setAssignedTeamId] = useState<string>(
    effective?.assignedTeamId || (currentUser?.role === 'SCHEDULING_COORDINATOR' && teams?.length === 1 ? teams[0].id : '')
  );
  const [assignedTeamName, setAssignedTeamName] = useState<string>(
    effective?.assignedTeamName || ''
  );
  const [estimatedWorkload, setEstimatedWorkload] = useState<string>(
    effective?.estimatedWorkload ? String(effective.estimatedWorkload) : ''
  );
  const [requiredDurationHours, setRequiredDurationHours] = useState<string>(
    effective?.requiredDurationHours ? String(effective.requiredDurationHours) : ''
  );
  const [secondMeasurementDoc, setSecondMeasurementDoc] = useState<string>(
    effective?.secondMeasurementDoc || ''
  );

  // Form states
  const [projectId] = useState(() => effective?.id || `p-${Date.now()}`);
  const [projectCode, setProjectCode] = useState(effective?.code || '');
  const [title, setTitle] = useState(effective?.title || '');
  const [customerName, setCustomerName] = useState(effective?.customerName || '');
  const [customerPhone, setCustomerPhone] = useState(effective?.customerPhone || '');
  const [address, setAddress] = useState(effective?.address || '');
  const [locationUrl, setLocationUrl] = useState(effective?.locationUrl || '');

  const [shadePanels, setShadePanels] = useState<number>(effective?.shadePanels ?? 0);
  const [curtainPanels, setCurtainPanels] = useState<number>(effective?.curtainPanels ?? 0);
  const [railCount, setRailCount] = useState<number>(effective?.railCount ?? 0);
  const [mechanismType, setMechanismType] = useState(effective?.mechanismType || '');
  const [approximateArea, setApproximateArea] = useState<string>(
    effective?.approximateArea ? String(effective.approximateArea) : ''
  );
  const [specialNotes, setSpecialNotes] = useState(effective?.specialNotes || '');
  const [phaseNotes, setPhaseNotes] = useState(effective?.phaseNotes || '');

  // Scheduled date & time
  const [scheduledDate, setScheduledDate] = useState(
    effective?.scheduledDate || defaultDate || days[0]?.dateKey || ''
  );
  const [endDate, setEndDate] = useState(
    effective?.endDate || effective?.scheduledDate || defaultDate || days[0]?.dateKey || ''
  );
  const [scheduledTime, setScheduledTime] = useState(effective?.scheduledTime || '09:30');

  // نحوه‌ی تعیین روزها: یک روز، چند روز پشت سر هم، یا روزهای انتخابی (مثلاً شنبه و چهارشنبه)
  type ScheduleMode = 'SINGLE' | 'RANGE' | 'CUSTOM';
  const initialSchedule = effective as ScheduleLike | undefined;
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(() =>
    initialSchedule?.scheduledDate && hasCustomScheduleDays(initialSchedule)
      ? 'CUSTOM'
      : effective?.endDate && effective?.scheduledDate && effective.endDate > effective.scheduledDate
      ? 'RANGE'
      : 'SINGLE'
  );
  const [customDays, setCustomDays] = useState<string[]>(() =>
    initialSchedule?.scheduledDate && hasCustomScheduleDays(initialSchedule) ? getProjectScheduleDays(initialSchedule) : []
  );
  /** روزهای اجرای فعلی فرم، هر حالتی که انتخاب شده باشد */
  const formScheduleDays = useMemo(() => {
    if (scheduleMode === 'CUSTOM') return customDays;
    if (!scheduledDate) return [] as string[];
    if (scheduleMode === 'RANGE' && endDate > scheduledDate) return getProjectScheduleDays({ scheduledDate, endDate });
    return [scheduledDate];
  }, [scheduleMode, customDays, scheduledDate, endDate]);
  /** روزهای انتخابی فقط وقتی ذخیره می‌شوند که واقعاً فاصله داشته باشند؛ وگرنه همان بازه است */
  const scheduledDaysToSave =
    scheduleMode === 'CUSTOM' && customDays.length >= 2 && !isContiguousDays(customDays) ? customDays : undefined;
  const endDateToSave =
    scheduleMode === 'SINGLE'
      ? undefined
      : scheduleMode === 'CUSTOM'
      ? customDays.length >= 2
        ? customDays[customDays.length - 1]
        : undefined
      : endDate && endDate > scheduledDate
      ? endDate
      : undefined;

  const changeScheduleMode = (mode: ScheduleMode) => {
    if (mode === scheduleMode) return;
    if (mode === 'CUSTOM') {
      const seed = formScheduleDays.length ? formScheduleDays : scheduledDate ? [scheduledDate] : [];
      setCustomDays(seed);
    } else if (scheduleMode === 'CUSTOM' && customDays.length) {
      setScheduledDate(customDays[0]);
      setEndDate(mode === 'RANGE' ? customDays[customDays.length - 1] : customDays[0]);
    }
    if (mode === 'SINGLE') setEndDate(scheduleMode === 'CUSTOM' && customDays.length ? customDays[0] : scheduledDate);
    setScheduleMode(mode);
  };

  const changeCustomDays = (next: string[]) => {
    setCustomDays(next);
    if (next.length) {
      setScheduledDate(next[0]);
      setEndDate(next[next.length - 1]);
    }
  };

  // Technician assignment
  // وقتی فرم با اکیپ از پیش انتخاب‌شده باز می‌شود (خانه اکیپ در تقویم یا رزرو فروش)،
  // سرپرست و نفرات همان اکیپ از ابتدا نمایش داده شوند، نه فقط موقع ثبت.
  const presetTeamMembers = useMemo(
    () =>
      effective?.assignedTeamId && !effective?.leadTechnicianId && !(effective?.assignedTechnicianIds || []).length
        ? (teamMembers || []).filter((m) => m.teamId === effective.assignedTeamId)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [assignedTechnicianIds, setAssignedTechnicianIds] = useState<string[]>(
    effective?.assignedTechnicianIds?.length
      ? effective.assignedTechnicianIds
      : presetTeamMembers.map((m) => m.userId)
  );
  const [leadTechnicianId, setLeadTechnicianId] = useState<string>(
    effective?.leadTechnicianId ||
      presetTeamMembers.find((m) => m.roleInTeam === 'LEAD')?.userId ||
      ''
  );

  // Tools checklist
  const [isFullTools, setIsFullTools] = useState<boolean>(effective?.isFullTools ?? true);
  const [toolsRequired, setToolsRequired] = useState<string[]>(
    effective?.toolsRequired || settings.defaultTools
  );
  const [customToolsNotes, setCustomToolsNotes] = useState(effective?.customToolsNotes || '');
  const [specialTools, setSpecialTools] = useState<string[]>(effective?.specialTools || []);
  const [isForceMajeure, setIsForceMajeure] = useState<boolean>(effective?.isForceMajeure ?? false);
  const [salesRepName, setSalesRepName] = useState<string>(effective?.salesRepName || '');
  const [salesSignoffRequired, setSalesSignoffRequired] = useState<boolean>(Boolean(effective?.salesSignoffRequired));

  // Proposal images
  const [proposalImages, setProposalImages] = useState<ProposalImage[]>(
    effective?.proposalImages || []
  );

  // Status & QC
  const status: Project['status'] =
    effective?.status || 'SCHEDULED';
  const qcStatus: Project['qcStatus'] = effective?.qcStatus || 'NOT_STARTED';

  // Form error and submission lock
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasLeadTechnician = users.some((u) => u.role === 'LEAD_TECHNICIAN');

  const handleToggleFullTools = () => {
    if (!isFullTools) {
      setIsFullTools(true);
      setToolsRequired([...settings.defaultTools]);
    } else {
      setIsFullTools(false);
      setToolsRequired([]);
    }
  };

  const handleToolCheckbox = (tool: string) => {
    let next: string[];
    if (toolsRequired.includes(tool)) {
      next = toolsRequired.filter((t) => t !== tool);
      setIsFullTools(false);
    } else {
      next = [...toolsRequired, tool];
      if (next.length === settings.defaultTools.length) {
        setIsFullTools(true);
      }
    }
    setToolsRequired(next);
  };

  const handleTechnicianToggle = (userId: string) => {
    let next: string[];
    if (assignedTechnicianIds.includes(userId)) {
      next = assignedTechnicianIds.filter((id) => id !== userId);
      if (leadTechnicianId === userId) {
        setLeadTechnicianId(next[0] || '');
      }
    } else {
      next = [...assignedTechnicianIds, userId];
      if (!leadTechnicianId) {
        setLeadTechnicianId(userId);
      }
    }
    setAssignedTechnicianIds(next);
  };

  const handleProposalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const snapped = await snapshotImageFiles(files);
    for (let index = 0; index < snapped.length; index++) {
      const file = snapped[index];
      try {
        const compressedUrl = await compressImageFile(file, 1600, 1600, 0.8);
        const newImg: ProposalImage = {
          id: `prop-${Date.now()}-${index}`,
          title: file.name || `برگه پروپوزال ${proposalImages.length + 1}`,
          url: compressedUrl,
          uploadedAt: getTodayPersianString(),
        };
        setProposalImages((prev) => [...prev, newImg]);
      } catch (err) {
        console.warn('Proposal upload compression failed:', err);
        triggerToast('error', err instanceof Error && err.message ? err.message : 'این عکس آماده نشد؛ دوباره امتحان کنید.');
      }
    }
    e.target.value = '';
  };

  const handleRemoveProposalImage = (id: string) => {
    setProposalImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!hasLeadTechnician) {
      setFormError('ابتدا از بخش مدیریت تکنسین‌ها حداقل یک سرپرست اکیپ تعریف کنید');
      return;
    }

    if (!title.trim()) {
      setFormError('لطفاً عنوان یا نام پروژه را وارد کنید.');
      document.getElementById('project-title')?.focus();
      return;
    }

    if (isCoordinatorUser && !assignedTeamId) {
      setFormError(
        effectiveTeams.length
          ? 'اکیپ پروژه را از اکیپ‌های خودتان انتخاب کنید.'
          : 'هنوز اکیپی به شما سپرده نشده است؛ از مدیر QC بخواهید در تنظیمات اکیپ‌هایتان را مشخص کند.'
      );
      document.getElementById('assigned-team')?.focus();
      return;
    }

    if (scheduleMode === 'CUSTOM' && customDays.length === 0) {
      setFormError('روزهای اجرا را از روی تقویم انتخاب کنید (حداقل یک روز).');
      return;
    }

    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits && phoneDigits.length < 8) {
      setFormError('شماره تماس مشتری کامل نیست.');
      document.getElementById('customer-phone')?.focus();
      return;
    }

    // انتساب خودکار سرپرست و تکنسین‌ها بر اساس اعضای اکیپ منتسب‌شده (در صورت عدم انتخاب دستی)
    let finalTechnicianIds = [...assignedTechnicianIds];
    let effectiveLead = leadTechnicianId;

    if (assignedTeamId) {
      const currentTeamMembers = (teamMembers || []).filter((m) => m.teamId === assignedTeamId);
      const leadMember = currentTeamMembers.find((m) => m.roleInTeam === 'LEAD');
      const selectedTeam = effectiveTeams.find((t) => t.id === assignedTeamId || t.code === assignedTeamId);
      
      if (!effectiveLead) {
        effectiveLead = leadMember?.userId || selectedTeam?.supervisorId || '';
      }
      
      if (finalTechnicianIds.length === 0) {
        finalTechnicianIds = currentTeamMembers.map((m) => m.userId);
        if (finalTechnicianIds.length === 0 && effectiveLead) {
          finalTechnicianIds = [effectiveLead];
        }
      }
    }

    if (!effectiveLead && finalTechnicianIds.length > 0) {
      effectiveLead = finalTechnicianIds[0];
    }
    // سرپرست همیشه جزو نفرات پروژه است (کارتابل نصاب و قوانین سرور بر همین اساس است).
    if (effectiveLead && !finalTechnicianIds.includes(effectiveLead)) {
      finalTechnicianIds = [effectiveLead, ...finalTechnicianIds];
    }

    // Handover Gate validation: فقط شروع اعزام به کارگاه (EN_ROUTE / IN_PROGRESS) منوط به تایید فیزیکی ورود کالا به انبار است
    const isDispatching = ['EN_ROUTE', 'IN_PROGRESS'].includes(status);

    if (isDispatching && !whConfirmed) {
      setFormError('دسترسی غیرمجاز: پروژه تا زمان ثبت و تأیید ورود کالا به انبار، قابل اعزام اکیپ و شروع کار در کارگاه نیست.');
      return;
    }

    // ثبت دستی ورود کالا از فرم: به نام همین کاربر و با همان patch میز انبار (utils/warehouseStatus)
    const nowIso = new Date().toISOString();
    const actorName = currentUser ? getDisplayName(currentUser.name) || currentUser.name : 'مدیریت';
    const formCounts = { shade: Number(shadePanels) || 0, rail: Number(railCount) || 0, curtain: Number(curtainPanels) || 0 };
    const baseForWarehouse = {
      ...(liveProject || ({} as Project)),
      shadePanels: formCounts.shade,
      railCount: formCounts.rail,
      curtainPanels: formCounts.curtain,
    } as Project;
    let warehousePatch: Partial<Project> = {};
    if (!project || whTouched) {
      if (whConfirmed) {
        warehousePatch = buildWarehousePatch(
          baseForWarehouse,
          { kind: 'RECEIPT', notes: whNotes },
          { id: currentUser?.id || '', name: actorName },
          actorName,
          nowIso
        );
        warehousePatch.technicalHandover!.warehouseConfirmation.manualEntry = true;
      } else if (project) {
        warehousePatch = buildWarehousePatch(baseForWarehouse, { kind: 'REVOKE_RECEIPT' }, { id: currentUser?.id || '', name: actorName }, actorName, nowIso);
      } else {
        warehousePatch = {
          technicalHandover: { isHandoverComplete: false, warehouseConfirmation: { confirmed: false } },
        };
      }
      delete warehousePatch.updatedAt;
    }
    const technicalHandover: ProjectTechnicalHandover | undefined = warehousePatch.technicalHandover;

    setFormError('');
    setIsSubmitting(true);

    try {
      if (project) {
        const newFields: Partial<Project> = {
          title: title.trim(),
          customerName: customerName.trim() || title.trim(),
          customerPhone: customerPhone.trim(),
          address: address.trim(),
          locationUrl: normalizeLocationLink(locationUrl) || locationUrl.trim(),
          shadePanels: Number(shadePanels) || 0,
          curtainPanels: Number(curtainPanels) || 0,
          railCount: Number(railCount) || 0,
          mechanismType: mechanismType.trim(),
          approximateArea: approximateArea ? Number(approximateArea) : undefined,
          specialNotes: specialNotes.trim(),
          ...((project.currentPhase || 1) > 1 ? { phaseNotes: phaseNotes.trim() || undefined } : {}),
          proposalImages,
          scheduledDate,
          endDate: endDateToSave,
          scheduledDays: scheduledDaysToSave,
          scheduledTime,
          assignedTechnicianIds: finalTechnicianIds,
          leadTechnicianId: effectiveLead,
          assignedTeamId: assignedTeamId || undefined,
          assignedTeamName: assignedTeamName || undefined,
          estimatedWorkload: estimatedWorkload ? Number(estimatedWorkload) : undefined,
          requiredDurationHours: requiredDurationHours ? Number(requiredDurationHours) : undefined,
          secondMeasurementDoc: secondMeasurementDoc.trim() || undefined,
          ...warehousePatch,
          isFullTools,
          toolsRequired,
          customToolsNotes: customToolsNotes.trim(),
          specialTools,
          isForceMajeure,
          priority: isForceMajeure ? 'HIGH' : (project.priority || 'NORMAL'),
          salesRepName: salesRepName.trim() || undefined,
          salesSignoffRequired,
          status,
          qcStatus: status === 'COMPLETED' && qcStatus === 'NOT_STARTED' ? 'PENDING' : qcStatus,
          updatedAt: new Date().toISOString(),
        };

        const diff = computeProjectDiff(project, newFields);
        if (diff.technicalHandover && 'isHistoricalMigration' in diff.technicalHandover) {
          delete (diff.technicalHandover as any).isHistoricalMigration;
        }
        await onSave({ type: 'PATCH_PROJECT', id: project.id, patch: diff });
      } else {
        let finalCode = projectCode;
        if (!finalCode) {
          try {
            finalCode = await SupabaseSyncService.getNextProjectCode();
            setProjectCode(finalCode);
          } catch (err) {
            console.warn('Failed to get sequential project code on commit:', err);
            finalCode = `PRJ-${Date.now().toString().slice(-4)}`;
          }
        }

        const newProject: Project = {
          id: projectId,
          code: finalCode,
          title: title.trim(),
          customerName: customerName.trim() || title.trim(),
          customerPhone: customerPhone.trim(),
          address: address.trim(),
          locationUrl: normalizeLocationLink(locationUrl) || locationUrl.trim(),
          shadePanels: Number(shadePanels) || 0,
          curtainPanels: Number(curtainPanels) || 0,
          railCount: Number(railCount) || 0,
          mechanismType: mechanismType.trim(),
          approximateArea: approximateArea ? Number(approximateArea) : undefined,
          specialNotes: specialNotes.trim(),
          proposalImages,
          scheduledDate,
          endDate: endDateToSave,
          scheduledDays: scheduledDaysToSave,
          scheduledTime,
          assignedTechnicianIds: finalTechnicianIds,
          leadTechnicianId: effectiveLead,
          assignedTeamId: assignedTeamId || undefined,
          assignedTeamName: assignedTeamName || undefined,
          estimatedWorkload: estimatedWorkload ? Number(estimatedWorkload) : undefined,
          requiredDurationHours: requiredDurationHours ? Number(requiredDurationHours) : undefined,
          secondMeasurementDoc: secondMeasurementDoc.trim() || undefined,
          technicalHandover: technicalHandover!,
          isFullTools,
          toolsRequired,
          customToolsNotes: customToolsNotes.trim(),
          specialTools,
          isForceMajeure,
          priority: isForceMajeure ? 'HIGH' : 'NORMAL',
          salesRepName: salesRepName.trim() || undefined,
          salesSignoffRequired,
          status,
          beforePhotos: [],
          afterPhotos: [],
          completionPhotos: [],
          completionNotes: '',
          qcStatus: status === 'COMPLETED' ? 'PENDING' : qcStatus,
          evaluations: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        await onSave({ type: 'CREATE_PROJECT', project: newProject });
      }
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'خطا در ثبت اطلاعات پروژه.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---- انتخاب نفرات ----
  const leadCandidates = users.filter((u) => u.role === 'LEAD_TECHNICIAN');
  const crewCandidates = users.filter(
    (u) => (u.role === 'TECHNICIAN' || u.role === 'LEAD_TECHNICIAN') && u.id !== leadTechnicianId
  );
  const userLabel = (id?: string) => {
    const u = users.find((x) => x.id === id);
    return u ? getDisplayName(u.name) : '';
  };

  const handleLeadChange = (id: string) => {
    markDirty();
    setLeadTechnicianId(id);
    if (id && !assignedTechnicianIds.includes(id)) {
      setAssignedTechnicianIds((prev) => [id, ...prev]);
    }
  };

  const handleCrewToggle = (id: string) => {
    markDirty();
    handleTechnicianToggle(id);
  };

  // ---- هشدار تداخل: همان اکیپ یا همان سرپرست در بازه همین تاریخ‌ها مأموریت دیگری دارد ----
  const scheduleConflicts = useMemo(() => {
    if (!projects || formScheduleDays.length === 0) return [] as Project[];
    const mine = new Set(formScheduleDays);
    return projects.filter((p) => {
      if (p.id === projectId) return false;
      if (p.status === 'CANCELLED' || p.status === 'COMPLETED') return false;
      const sameTeam = Boolean(assignedTeamId) && p.assignedTeamId === assignedTeamId;
      const sameLead = Boolean(leadTechnicianId) && p.leadTechnicianId === leadTechnicianId;
      if (!sameTeam && !sameLead) return false;
      // روز مشترک (روزهای انتخابی دو پروژه هم درست مقایسه می‌شوند)
      return getProjectScheduleDays(p).some((d) => mine.has(d));
    });
  }, [projects, formScheduleDays, projectId, assignedTeamId, leadTechnicianId]);

  const hasNoCrew = !assignedTeamId && !leadTechnicianId && assignedTechnicianIds.length === 0;

  // ---- هشدار نرم مرخصی تأییدشده‌ی نفرات انتخاب‌شده در روزهای پروژه ----
  const leaveConflicts = useMemo(() => {
    if (!leaveRequests.length || formScheduleDays.length === 0) return [];
    const ids = new Set<string>();
    if (leadTechnicianId) ids.add(leadTechnicianId);
    for (const id of assignedTechnicianIds) {
      if (id) ids.add(id);
    }
    if (ids.size === 0 && assignedTeamId && teamMembers?.length) {
      for (const m of teamMembers) {
        if (m.teamId === assignedTeamId) ids.add(m.userId);
      }
    }
    return getConflictingApprovedLeavesForAssignment(leaveRequests, Array.from(ids), formScheduleDays);
  }, [leaveRequests, formScheduleDays, leadTechnicianId, assignedTechnicianIds, assignedTeamId, teamMembers]);

  const dateLabel = (key: string) => {
    const d = days.find((x) => x.dateKey === key);
    if (!d) return key;
    return `${d.isToday ? 'امروز' : d.dayOffset === 1 ? 'فردا' : d.persianDayName} ${d.persianDayNum} ${d.persianMonthName}`;
  };

  const decimalValue = (raw: string) =>
    toEnglishDigits(raw)
      .replace(/[٫,]/g, '.')
      .replace(/[^\d.]/g, '');

  const inputCls =
    'w-full text-sm p-2.5 rounded-md border border-line bg-canvas text-ink focus:outline-none focus:border-brand';
  const labelCls = 'block text-xs font-semibold text-ink-2 mb-1';
  const sectionCls = 'bg-sunken border border-line rounded-lg p-4 space-y-3';
  const sectionTitleCls = 'text-sm font-bold text-ink flex items-center gap-1.5';
  const stepBadge = (n: number) => (
    <span className="w-5 h-5 rounded-full bg-brand text-black text-[11px] font-black flex items-center justify-center shrink-0">
      {toPersianDigits(n)}
    </span>
  );

  const crewSummary = assignedTeamName
    ? assignedTeamName
    : leadTechnicianId
      ? `سرپرست: ${userLabel(leadTechnicianId)}`
      : 'بدون اکیپ';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="bg-surface sm:rounded-lg max-w-2xl w-full shadow-2xl border border-line flex flex-col h-full sm:h-auto sm:max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="bg-canvas px-4 sm:px-5 py-3 text-ink flex items-center justify-between border-b border-brand/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-brand-ink shrink-0">
              {isEditing ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 id="project-modal-title" className="font-bold text-sm sm:text-base text-ink truncate">
                  {isEditing ? 'ویرایش پروژه' : 'ثبت پروژه‌ی جدید'}
                </h3>
                {projectCode && (
                  <span className="text-xs bg-brand text-black font-mono font-bold px-2 py-0.5 rounded-md">
                    {projectCode}
                  </span>
                )}
              </div>
              <p className="text-[12px] text-ink-3 truncate">
                فیلدهای ستاره‌دار الزامی‌اند؛ بقیه را می‌توانید بعداً تکمیل کنید.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/20 text-ink transition cursor-pointer shrink-0"
            aria-label="بستن فرم"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          id="project-form"
          onSubmit={handleSubmit}
          onChangeCapture={markDirty}
          className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4"
          noValidate
        >
          {/* 1. مشتری و محل نصب */}
          <section className={sectionCls}>
            <h4 className={sectionTitleCls}>
              {stepBadge(1)}
              <MapPin className="w-4 h-4 text-brand-ink" />
              <span>مشتری و محل نصب</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="project-title" className={labelCls}>
                  عنوان پروژه <span className="text-rose-400">*</span>
                </label>
                <input
                  id="project-title"
                  type="text"
                  required
                  autoFocus={!isEditing}
                  placeholder="مثال: ویلای لواسان - سالن اصلی"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="customer-name" className={labelCls}>
                  نام کارفرما
                </label>
                <input
                  id="customer-name"
                  type="text"
                  placeholder="اگر خالی بماند، عنوان پروژه ثبت می‌شود"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="customer-phone" className={labelCls}>
                  شماره تماس مشتری
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="09121234567"
                  autoComplete="tel"
                  value={customerPhone}
                  onChange={(e) =>
                    setCustomerPhone(toEnglishDigits(e.target.value).replace(/[^\d+\-\s]/g, ''))
                  }
                  className={`${inputCls} font-mono text-left`}
                  dir="ltr"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="project-address" className={labelCls}>
                  نشانی دقیق محل نصب
                </label>
                <textarea
                  id="project-address"
                  rows={2}
                  placeholder="خیابان، کوچه، پلاک، طبقه و واحد..."
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="location-url" className={labelCls}>
                  لینک لوکیشن (نشان، بلد یا گوگل‌مپ)
                </label>
                <p className="text-[11px] text-ink-3 -mt-0.5 mb-1">
                  «اشتراک‌گذاری» در نشان/بلد را بزنید و لینک را اینجا بچسبانید؛ مختصات «35.75, 51.41» هم قبول است.
                </p>
                <input
                  id="location-url"
                  type="text"
                  inputMode="url"
                  placeholder="https://nshn.ir/..."
                  value={locationUrl}
                  onChange={(e) => setLocationUrl(e.target.value)}
                  className={`${inputCls} text-left font-mono`}
                  dir="ltr"
                />
              </div>

              <div>
                <label htmlFor="sales-rep" className={labelCls}>
                  کارشناس فروش
                </label>
                <input
                  id="sales-rep"
                  type="text"
                  placeholder="مثال: خانم سلیمانی"
                  value={salesRepName}
                  onChange={(e) => setSalesRepName(e.target.value)}
                  className={inputCls}
                />
              </div>

              <label
                className={`sm:col-span-2 flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none transition ${
                  isForceMajeure ? 'border-rose-500/50 bg-rose-500/10' : 'border-line bg-surface'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isForceMajeure}
                  onChange={(e) => setIsForceMajeure(e.target.checked)}
                  className="w-4 h-4 rounded accent-rose-500"
                />
                <span className={`text-xs font-bold ${isForceMajeure ? 'text-rose-400' : 'text-ink-2'}`}>
                  فورس‌ماژور — اولویت آنی و اقدام سریع
                </span>
              </label>

              <label
                className={`sm:col-span-2 flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none transition ${
                  salesSignoffRequired ? 'border-brand/50 bg-brand/10' : 'border-line bg-surface'
                }`}
              >
                <input
                  type="checkbox"
                  checked={salesSignoffRequired}
                  onChange={(e) => setSalesSignoffRequired(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#C9A45C]"
                />
                <span className="space-y-0.5">
                  <span className={`block text-xs font-bold ${salesSignoffRequired ? 'text-brand-ink' : 'text-ink-2'}`}>
                    امضای تحویل با کارشناس فروش (کار دولتی/اداری)
                  </span>
                  <span className="block text-[11px] text-ink-3">
                    اکیپ نصب امضا نمی‌گیرد؛ کارشناس فروش بعد از نصب امضای کارفرما را ثبت می‌کند.
                  </span>
                </span>
              </label>
            </div>
          </section>

          {/* 2. زمان و اکیپ */}
          <section className={sectionCls}>
            <h4 className={sectionTitleCls}>
              {stepBadge(2)}
              <Calendar className="w-4 h-4 text-brand-ink" />
              <span>زمان اجرا و اکیپ</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold text-ink-2">
                    روزهای اجرا <span className="text-rose-400">*</span>
                  </span>
                  <SegmentedControl<ScheduleMode>
                    size="sm"
                    ariaLabel="نحوه‌ی تعیین روزهای اجرا"
                    value={scheduleMode}
                    onChange={(m) => {
                      markDirty();
                      changeScheduleMode(m);
                    }}
                    options={[
                      { value: 'SINGLE', label: 'یک روز' },
                      { value: 'RANGE', label: 'چند روز پشت سر هم' },
                      { value: 'CUSTOM', label: 'روزهای انتخابی' },
                    ]}
                  />
                </div>

                {scheduleMode === 'CUSTOM' ? (
                  <div className="space-y-2">
                    <p className="text-[12px] text-ink-3 leading-6">
                      روزهایی را که اکیپ سر کار می‌رود روی تقویم بزنید؛ لازم نیست پشت سر هم باشند (مثلاً شنبه و چهارشنبه).
                      پروژه فقط در همین روزها در تقویم و کارتابل اکیپ دیده می‌شود.
                    </p>
                    <ScheduleDaysPicker
                      value={customDays}
                      onChange={(next) => {
                        markDirty();
                        changeCustomDays(next);
                      }}
                    />
                    {customDays.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                        <span className="bg-brand/20 text-brand-ink font-bold px-2 py-0.5 rounded-full">
                          {toPersianDigits(customDays.length)} روز
                        </span>
                        {customDays.map((d) => (
                          <span key={d} className="px-2 py-0.5 rounded-full border border-line bg-surface text-ink">
                            {scheduleDayLabel(d)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="scheduled-date" className={labelCls}>
                        {scheduleMode === 'RANGE' ? 'تاریخ شروع' : 'تاریخ اجرا'}
                      </label>
                      <select
                        id="scheduled-date"
                        value={scheduledDate}
                        onChange={(e) => {
                          const newStart = e.target.value;
                          setScheduledDate(newStart);
                          if (scheduleMode === 'SINGLE' || !endDate || endDate < newStart) {
                            setEndDate(newStart);
                          }
                        }}
                        className={`${inputCls} font-bold`}
                      >
                        {days.map((d) => (
                          <option key={d.dateKey} value={d.dateKey}>
                            {d.isToday ? 'امروز' : d.dayOffset === 1 ? 'فردا' : d.persianDayName} -{' '}
                            {d.persianDayNum} {d.persianMonthName} ({toPersianDigits(d.persianDateStr)})
                          </option>
                        ))}
                      </select>
                    </div>

                    {scheduleMode === 'RANGE' && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="end-date" className="block text-xs font-semibold text-ink-2">
                            تاریخ پایان
                          </label>
                          {endDate && endDate > scheduledDate ? (
                            <span className="text-[12px] bg-brand/20 text-brand-ink font-bold px-2 py-0.5 rounded-full">
                              {toPersianDigits(getMultiDayTotalDays(scheduledDate, endDate))} روزه
                            </span>
                          ) : (
                            <span className="text-[12px] text-ink-3">یک‌روزه</span>
                          )}
                        </div>
                        <select
                          id="end-date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className={`${inputCls} font-bold`}
                        >
                          {days
                            .filter((d) => d.dateKey >= scheduledDate)
                            .map((d) => (
                              <option key={d.dateKey} value={d.dateKey}>
                                {d.dateKey === scheduledDate ? 'همان روز (یک‌روزه)' : `${d.persianDayName} - ${d.persianDayNum} ${d.persianMonthName} (${toPersianDigits(d.persianDateStr)})`}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="scheduled-time" className={labelCls}>
                  ساعت حضور در محل
                </label>
                <input
                  id="scheduled-time"
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className={`${inputCls} text-center font-bold font-mono`}
                />
              </div>

              <div>
                <label htmlFor="assigned-team" className={labelCls}>
                  اکیپ نصب
                </label>
                <select
                  id="assigned-team"
                  value={assignedTeamId}
                  onChange={(e) => {
                    const tId = e.target.value;
                    setAssignedTeamId(tId);
                    const selected = effectiveTeams.find((t) => t.id === tId || t.code === tId);
                    let computedTeamName = selected ? selected.name : '';
                    if (tId) {
                      const currentTeamMembers = (teamMembers || []).filter((m) => m.teamId === tId);
                      const leadMember = currentTeamMembers.find((m) => m.roleInTeam === 'LEAD');
                      const sup = users.find((u) => u.id === (leadMember?.userId || selected?.supervisorId));
                      if (sup) {
                        computedTeamName = `اکیپ نصب ${getDisplayName(sup.name)}`;
                      }
                      const techIds = currentTeamMembers.map((m) => m.userId);
                      if (leadMember) {
                        setLeadTechnicianId(leadMember.userId);
                      } else if (selected?.supervisorId) {
                        setLeadTechnicianId(selected.supervisorId);
                      }
                      if (techIds.length > 0) {
                        setAssignedTechnicianIds(techIds);
                      } else if (selected?.supervisorId) {
                        setAssignedTechnicianIds([selected.supervisorId]);
                      }
                    }
                    setAssignedTeamName(computedTeamName);
                  }}
                  className={`${inputCls} font-bold`}
                >
                  <option value="">{isCoordinatorUser ? '— اکیپ را انتخاب کنید —' : 'بدون اکیپ ثابت (انتخاب دستی نفرات)'}</option>
                  {effectiveTeams.map((t) => {
                    const leadMember = (teamMembers || []).find((m) => m.teamId === t.id && m.roleInTeam === 'LEAD');
                    const sup = users.find((u) => u.id === (leadMember?.userId || t.supervisorId));
                    const displayName = sup ? `اکیپ نصب ${getDisplayName(sup.name)}` : t.name;
                    return (
                      <option key={t.id || t.code} value={t.id || t.code}>
                        {displayName}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* سرپرست و نفرات */}
              <div className="sm:col-span-2 rounded-lg border border-line bg-surface p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-brand-ink" />
                    نفرات اعزامی
                  </span>
                  {assignedTeamId && (
                    <span className="text-[12px] text-ink-3">از روی اعضای اکیپ پر شد؛ قابل تغییر است</span>
                  )}
                </div>

                <div>
                  <label htmlFor="lead-technician" className={labelCls}>
                    سرپرست
                  </label>
                  <select
                    id="lead-technician"
                    value={leadTechnicianId}
                    onChange={(e) => handleLeadChange(e.target.value)}
                    className={`${inputCls} font-bold`}
                  >
                    <option value="">— {assignedTeamId ? 'سرپرست اکیپ (خودکار)' : 'انتخاب نشده'} —</option>
                    {leadCandidates.map((u) => (
                      <option key={u.id} value={u.id}>
                        {getDisplayName(u.name)}
                      </option>
                    ))}
                    {leadTechnicianId && !leadCandidates.some((u) => u.id === leadTechnicianId) && (
                      <option value={leadTechnicianId}>{userLabel(leadTechnicianId) || 'کاربر حذف‌شده'}</option>
                    )}
                  </select>
                </div>

                {crewCandidates.length > 0 && (
                  <div>
                    <span className={labelCls}>نفرات همراه (اختیاری)</span>
                    <div className="flex flex-wrap gap-1.5">
                      {crewCandidates.map((u) => {
                        const checked = assignedTechnicianIds.includes(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => handleCrewToggle(u.id)}
                            className={`text-xs px-2.5 py-1.5 rounded-full font-bold transition flex items-center gap-1 cursor-pointer border ${
                              checked
                                ? 'bg-brand text-black border-brand'
                                : 'bg-canvas text-ink-2 border-line hover:border-brand/60'
                            }`}
                          >
                            {u.role === 'LEAD_TECHNICIAN' && <Crown className="w-3 h-3" />}
                            {checked ? '✓' : '+'} {getDisplayName(u.name)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {hasNoCrew && (
                  <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-300">
                    بدون اکیپ و سرپرست، این پروژه در کارتابل هیچ نصابی دیده نمی‌شود.
                  </p>
                )}
              </div>

              {scheduleConflicts.length > 0 && (
                <div className="sm:col-span-2 p-3 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    این اکیپ/سرپرست در همین تاریخ کار دیگری هم دارد:
                  </div>
                  <ul className="list-disc pr-5 space-y-0.5">
                    {scheduleConflicts.slice(0, 4).map((p) => (
                      <li key={p.id}>
                        {p.title} — {dateLabel(p.scheduledDate)}
                        {p.scheduledTime ? ` ساعت ${toPersianDigits(p.scheduledTime)}` : ''}
                      </li>
                    ))}
                  </ul>
                  <div className="text-[12px] opacity-80">ثبت مجاز است؛ فقط برای جلوگیری از تداخل اعلام شد.</div>
                </div>
              )}

              {leaveConflicts.length > 0 && (
                <div className="sm:col-span-2 p-3 rounded-md border border-rose-500/40 bg-rose-500/10 text-xs text-rose-900 dark:text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    هشدار مرخصی تأییدشده در این تاریخ:
                  </div>
                  <ul className="list-disc pr-5 space-y-0.5">
                    {leaveConflicts.slice(0, 6).map((c) => (
                      <li key={`${c.userId}-${c.dateKey}`}>
                        <span className="font-bold">{c.userName}</span> — {dateLabel(c.dateKey)} ({LEAVE_TYPE_LABELS[c.leave.leaveType]})
                      </li>
                    ))}
                  </ul>
                  <div className="text-[12px] opacity-80">ثبت مجاز است؛ برای اطلاع از مرخصی نفر انتخاب‌شده اعلام شد.</div>
                </div>
              )}
            </div>
          </section>

          {/* 3. مشخصات فنی و مدارک */}
          <section className={sectionCls}>
            <h4 className={sectionTitleCls}>
              {stepBadge(3)}
              <FileText className="w-4 h-4 text-brand-ink" />
              <span>مشخصات فنی و مدارک</span>
            </h4>

            <ProductCountsInput
              value={{ shade: shadePanels, rail: railCount, curtain: curtainPanels }}
              onChange={(c) => {
                markDirty();
                setShadePanels(c.shade);
                setRailCount(c.rail);
                setCurtainPanels(c.curtain);
              }}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="estimated-workload" className={labelCls}>
                  حجم کار (متر)
                </label>
                <input
                  id="estimated-workload"
                  type="text"
                  inputMode="decimal"
                  placeholder="24.5"
                  value={estimatedWorkload}
                  onChange={(e) => setEstimatedWorkload(decimalValue(e.target.value))}
                  className={`${inputCls} text-center font-mono font-bold`}
                />
              </div>

              <div>
                <label htmlFor="required-duration" className={labelCls}>
                  مدت کار (ساعت)
                </label>
                <input
                  id="required-duration"
                  type="text"
                  inputMode="decimal"
                  placeholder="4"
                  value={requiredDurationHours}
                  onChange={(e) => setRequiredDurationHours(decimalValue(e.target.value))}
                  className={`${inputCls} text-center font-mono font-bold`}
                />
              </div>

              <div className="col-span-2 sm:col-span-4">
                <label htmlFor="mechanism-type" className={labelCls}>
                  نوع مکانیزم و موتور
                </label>
                <input
                  id="mechanism-type"
                  type="text"
                  list="mechanism-suggestions"
                  placeholder="مثال: موتور سامفی رادیویی + ریل برقی"
                  value={mechanismType}
                  onChange={(e) => setMechanismType(e.target.value)}
                  className={inputCls}
                />
                <datalist id="mechanism-suggestions">
                  <option value="مکانیزم دستی استاندارد" />
                  <option value="مکانیزم زنجیری" />
                  <option value="موتور برقی هوشمند سامفی" />
                  <option value="موتور سامفی رادیویی + ریل برقی" />
                  <option value="ریل برقی پرده" />
                </datalist>
              </div>

              {project && (project.currentPhase || 1) > 1 && (
                <div className="col-span-2 sm:col-span-4">
                  <label htmlFor="phase-notes" className={labelCls}>
                    شرح کار مرحله {toPersianDigits(project.currentPhase || 2)}
                  </label>
                  <textarea
                    id="phase-notes"
                    rows={2}
                    placeholder="شرح دقیق کار این مرحله (اگر خالی بگذارید نمایش داده نمی‌شود)..."
                    value={phaseNotes}
                    onChange={(e) => setPhaseNotes(e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}

              <div className="col-span-2 sm:col-span-4">
                <label htmlFor="special-notes" className={labelCls}>
                  توضیحات و نکات کلیدی
                </label>
                <textarea
                  id="special-notes"
                  rows={2}
                  placeholder="حساسیت مشتری، نوع سقف کاذب، زیرسازی..."
                  value={specialNotes}
                  onChange={(e) => setSpecialNotes(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="col-span-2 sm:col-span-4">
                <label htmlFor="second-measurement-doc" className={labelCls}>
                  سند اندازه‌گیری دوم (شماره فرم یا توضیح ابعاد تأییدشده)
                </label>
                <input
                  id="second-measurement-doc"
                  type="text"
                  placeholder="مثال: فرم شماره 108 — ابعاد با کناف مطابقت دارد"
                  value={secondMeasurementDoc}
                  onChange={(e) => setSecondMeasurementDoc(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <span className={`${labelCls} flex items-center gap-1.5`}>
                <Camera className="w-3.5 h-3.5 text-brand-ink" />
                تصویر پروپوزال فروش (نقشه و برگه سفارش)
              </span>
              <div className="flex flex-wrap gap-2 items-center">
                {proposalImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative w-16 h-20 rounded-md overflow-hidden border border-brand bg-canvas"
                  >
                    <CloudImage src={img.url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        markDirty();
                        handleRemoveProposalImage(img.id);
                      }}
                      className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 shadow hover:bg-red-700 transition cursor-pointer"
                      aria-label="حذف عکس"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                <label className="flex flex-col items-center justify-center w-20 h-20 rounded-md border-2 border-dashed border-brand/70 hover:border-brand bg-canvas cursor-pointer text-brand-ink transition">
                  <Camera className="w-5 h-5 mb-1" />
                  <span className="text-xs font-bold">افزودن عکس</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleProposalUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* 4. انبار — وضعیت زنده‌ی همان پروژه در میز انبار */}
          {(() => {
            const formCounts = { shade: Number(shadePanels) || 0, rail: Number(railCount) || 0, curtain: Number(curtainPanels) || 0 };
            const prep = liveProject?.warehousePrep;
            const shortages = liveProject ? receiptShortages({ ...liveProject, shadePanels: formCounts.shade, railCount: formCounts.rail, curtainPanels: formCounts.curtain } as Project) : [];
            // تغییر تعداد نسبت به شمارش انبار: هم تغییرهای قبلی و هم همین الان در فرم
            const changedVsWarehouse =
              liveWc?.expectedCounts && (liveWc.confirmed || liveWc.isPartial)
                ? diffCounts(liveWc.expectedCounts, formCounts)
                : prep?.isPackedAndReady && prep.expectedCounts
                  ? diffCounts(prep.expectedCounts, formCounts)
                  : [];
            const liveChanged = liveProject ? countsChangedSinceReceipt(liveProject) : [];
            const recordedByWarehouse = Boolean(liveWc?.confirmed || liveWc?.isPartial);
            return (
              <section className={`${sectionCls} ${whConfirmed ? 'border-emerald-500/40' : 'border-brand/40'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className={sectionTitleCls}>
                    {stepBadge(4)}
                    <CheckSquare className="w-4 h-4 text-brand-ink" />
                    <span>انبار</span>
                  </h4>
                  {liveProject && !whTouched ? (
                    <WarehouseStageBadge project={liveProject} />
                  ) : (
                    <span
                      className={`text-[12px] font-bold px-2.5 py-0.5 rounded-full border ${
                        whConfirmed
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/30'
                      }`}
                    >
                      {whConfirmed ? '✓ کالا در انبار است' : 'منتظر تأیید انبار'}
                    </span>
                  )}
                </div>

                {/* آنچه انبار ثبت کرده (فقط خواندنی) */}
                {liveProject && (recordedByWarehouse || prep?.packedAt || prep?.handedOverAt) && (
                  <div className="text-xs text-ink-2 bg-canvas border border-line rounded-md p-2.5 space-y-1 leading-6">
                    {recordedByWarehouse && (
                      <div>
                        {liveWc?.confirmed ? 'ورود کالا' : 'ورود ناقص'}: <strong className="text-ink">{liveWc?.confirmedBy || '—'}</strong> ·{' '}
                        {formatJalaliDateTime(liveWc?.confirmedAt)}
                        {liveWc?.manualEntry ? ' · ثبت دستی' : ''}
                        {liveWc?.receivedCounts ? ` · شمارش: ${formatProductCounts(liveWc.receivedCounts) || '—'}` : ''}
                        {liveWc?.shelfLocation ? ` · قفسه ${liveWc.shelfLocation}` : ''}
                        {liveWc?.notes ? ` · ${liveWc.notes}` : ''}
                      </div>
                    )}
                    {shortages.length > 0 && (
                      <div className="font-bold text-rose-600 dark:text-rose-300">
                        کسری: {formatCountDiffs(shortages, 'shortage')}
                        {liveWc?.shortageAccepted ? ' (با کسری تأیید شد)' : ''}
                      </div>
                    )}
                    {prep?.packedAt && (
                      <div>
                        بار: {prep.isPackedAndReady || prep.handedOverAt ? 'بسته شد' : 'باز شد'} · {prep.packedByUserName || '—'} ·{' '}
                        {formatJalaliDateTime(prep.packedAt)}
                        {prep.notes ? ` · ${prep.notes}` : ''}
                      </div>
                    )}
                    {prep?.handedOverAt && (
                      <div>
                        تحویل اکیپ{prep.handedOverToName ? ` به ${prep.handedOverToName}` : ''} · {formatJalaliDateTime(prep.handedOverAt)}
                      </div>
                    )}
                  </div>
                )}

                {(changedVsWarehouse.length > 0 || liveChanged.length > 0) && (
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/40 rounded-md p-2.5 leading-6">
                    تعداد با شمارش انبار نمی‌خواند ({formatCountDiffs(changedVsWarehouse.length ? changedVsWarehouse : liveChanged, 'change')}). بعد از ذخیره، انبار در کارتابلش هشدار
                    می‌بیند و باید دوباره بشمارد.
                  </p>
                )}

                {/* ثبت دستی یا لغو — فقط وقتی انبار در دسترس نیست */}
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whConfirmed}
                    onChange={(e) => {
                      setWhTouched(true);
                      setWhManualConfirmed(e.target.checked);
                    }}
                    className="mt-0.5 w-4 h-4 rounded accent-brand"
                  />
                  <span className="text-xs text-ink-2 leading-6">
                    {liveProject && liveGatePassed && !whTouched ? (
                      <>
                        <span className="font-bold text-ink">کالا در انبار تأیید شده است.</span> برداشتن تیک یعنی لغو تأیید انبار (اکیپ تا تأیید
                        دوباره نمی‌تواند حرکت کند).
                      </>
                    ) : (
                      <>
                        <span className="font-bold text-ink">ثبت دستی: کالا همین حالا در انبار است.</span> معمولاً انبار از کارتابل خودش
                        ثبت می‌کند؛ این تیک به نام {currentUser ? getDisplayName(currentUser.name) || currentUser.name : 'شما'} ثبت می‌شود.
                      </>
                    )}
                  </span>
                </label>
                {whTouched && whConfirmed && (
                  <input
                    type="text"
                    aria-label="یادداشت انبار"
                    placeholder="یادداشت (اختیاری)، مثلاً شماره حواله یا جای کالا"
                    value={whNotes}
                    onChange={(e) => setWhNotes(e.target.value)}
                    className={inputCls}
                  />
                )}
                {whTouched && !whConfirmed && liveGatePassed && (
                  <p className="text-[12px] text-rose-600 dark:text-rose-300 font-bold">
                    با ذخیره، تأیید انبار لغو می‌شود{prep?.isPackedAndReady ? ' و بار بسته‌شده هم باز می‌شود' : ''}.
                  </p>
                )}
              </section>
            );
          })()}

          {/* 5. ابزار — پیش‌فرض فول ابزار است؛ فقط در صورت نیاز باز می‌شود */}
          <details className="group bg-sunken border border-line rounded-lg">
            <summary className="list-none cursor-pointer p-4 flex items-center justify-between gap-2 select-none">
              <span className={sectionTitleCls}>
                {stepBadge(5)}
                <Wrench className="w-4 h-4 text-brand-ink" />
                <span>ابزار</span>
              </span>
              <span className="flex items-center gap-2 text-[12px] text-ink-2">
                {isFullTools ? 'فول ابزار' : `${toPersianDigits(toolsRequired.length)} ابزار`}
                {specialTools.length > 0 && ` + ${toPersianDigits(specialTools.length)} ابزار ویژه`}
                <ChevronDown className="w-4 h-4 transition group-open:rotate-180" />
              </span>
            </summary>

            <div className="px-4 pb-4 space-y-3">
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg space-y-2">
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300 block">
                  ابزارهای ویژه و کم‌تعداد (تحویل به این اکیپ)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['فارسی‌بر', 'دریل سرکج', 'نردبان 4 متری', 'تراز لیزری 360', 'دستگاه شیارزن', 'پیچ‌بند ضربه‌ای'].map(
                    (tool) => {
                      const isChecked = specialTools.includes(tool);
                      return (
                        <button
                          key={tool}
                          type="button"
                          aria-pressed={isChecked}
                          onClick={() => {
                            markDirty();
                            setSpecialTools((prev) =>
                              prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
                            );
                          }}
                          className={`text-xs px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 cursor-pointer ${
                            isChecked
                              ? 'bg-amber-400 text-black shadow-sm'
                              : 'bg-canvas text-ink border border-line hover:border-amber-400/50'
                          }`}
                        >
                          {isChecked ? '✓' : '+'} {tool}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">چک‌لیست ابزار عمومی</span>
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    handleToggleFullTools();
                  }}
                  className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                    isFullTools ? 'bg-brand text-black' : 'bg-hover text-ink'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isFullTools ? '✓ فول ابزار' : 'انتخاب همه'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {settings.defaultTools.map((tool) => {
                  const checked = toolsRequired.includes(tool);
                  return (
                    <label
                      key={tool}
                      className={`flex items-center gap-2 p-2 rounded-md border text-xs cursor-pointer transition select-none ${
                        checked ? 'border-brand bg-surface font-bold' : 'border-line bg-canvas'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToolCheckbox(tool)}
                        className="rounded w-4 h-4 accent-brand"
                      />
                      <span>{tool}</span>
                    </label>
                  );
                })}
              </div>

              <textarea
                rows={2}
                aria-label="یادداشت ابزار"
                placeholder="یادداشت ابزار (مثلاً: کابل‌کشی اضافه لازم است)"
                value={customToolsNotes}
                onChange={(e) => setCustomToolsNotes(e.target.value)}
                className={inputCls}
              />
            </div>
          </details>

        </form>

        {/* Sticky Modal Footer */}
        <div className="px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line bg-surface shrink-0 space-y-2">
          <div className="text-[12px] text-ink-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="w-3.5 h-3.5 text-ink-3" aria-hidden="true" />
              {scheduleMode === 'CUSTOM'
                ? customDays.length
                  ? `${customDays.length} روز: ${customDays.map((d) => dateLabel(d)).join('، ')}`
                  : 'روزی انتخاب نشده'
                : `${dateLabel(scheduledDate)}${endDate && endDate > scheduledDate && scheduleMode === 'RANGE' ? ` تا ${dateLabel(endDate)}` : ''}`}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-ink-3" aria-hidden="true" />
              {toPersianDigits(scheduledTime || '—')}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-ink-3" aria-hidden="true" />
              {crewSummary}
            </span>
          </div>
          {formError && (
            <div className="text-[12px] font-bold text-rose-600 dark:text-rose-300">{formError}</div>
          )}
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={isSubmitting}
              onClick={requestClose}
              className="flex-1"
            >
              انصراف
            </Button>

            <Button
              type="submit"
              form="project-form"
              variant="primary"
              size="md"
              loading={isSubmitting}
              disabled={!hasLeadTechnician || isSubmitting}
              disabledReason="ابتدا از بخش پرسنل حداقل یک سرپرست اکیپ تعریف کنید."
              className="flex-[2]"
              icon={<CheckCircle2 className="w-4 h-4" />}
            >
              {isEditing ? 'ذخیره تغییرات' : 'ثبت پروژه'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
