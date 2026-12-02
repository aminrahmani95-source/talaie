import type {
  DailyLog,
  InstallationTeam,
  Project,
  ProjectStatus,
  ProjectWorkPhase,
  QCInspectionRecord,
  QCStatus,
  StuckIncident,
  User,
  WorkSession,
} from '../types';
import { coordinatorTeamIds, qcExcludedTeamIds } from './coordinatorScope';
import { formatJalali, toPersianDigits } from './jalali';

export interface ContinuationPhaseInput {
  scheduledDate: string;
  endDate?: string;
  scheduledDays?: string[] | null;
  scheduledTime: string;
  assignedTeamId: string;
  assignedTeamName?: string;
  leadTechnicianId?: string;
  assignedTechnicianIds: string[];
  requiredDurationHours?: number;
  phaseNotes: string;
}

export interface NormalizedProjectPhase {
  phaseNumber: number;
  isCurrent: boolean;
  phaseNotes?: string;
  status: ProjectStatus;
  qcStatus: QCStatus;
  scheduledDate: string;
  endDate?: string;
  scheduledDays?: string[] | null;
  scheduledTime: string;
  assignedTeamId?: string;
  assignedTeamName?: string;
  leadTechnicianId?: string;
  assignedTechnicianIds: string[];
  startedAt?: string;
  completedAt?: string;
  completionNotes?: string;
  beforePhotos: string[];
  afterPhotos: string[];
  handoverChecklist?: Project['handoverChecklist'];
  handoverChecklistNotes?: Project['handoverChecklistNotes'];
  handoverSigneeType?: Project['handoverSigneeType'];
  representativeName?: string;
  representativeRole?: string;
  representativePhone?: string;
  unavailabilityReason?: string;
  unavailabilityPhotos: string[];
  customerSignature?: string;
  customerSatisfaction?: number;
  qcScore?: number;
  qcNotes?: string;
  qcReviewedAt?: string;
  qcReviewedBy?: string;
  dailyLogs: DailyLog[];
  workSessions: WorkSession[];
  stuckIncidents: StuckIncident[];
  qcInspections: QCInspectionRecord[];
}

const cleanPhotos = (list?: Array<string | null | undefined>): string[] =>
  Array.from(new Set((list || []).filter((p): p is string => Boolean(p && p.trim() !== ''))));

export function getProjectPhaseNumber(project: Pick<Project, 'currentPhase'>): number {
  return project.currentPhase && project.currentPhase > 1 ? Math.floor(project.currentPhase) : 1;
}

export function getProjectTotalPhases(project: Pick<Project, 'currentPhase' | 'workPhases'>): number {
  const archivedCount = Array.isArray(project.workPhases) ? project.workPhases.length : 0;
  return Math.max(getProjectPhaseNumber(project), archivedCount + 1);
}

/**
 * فقط پروژه‌ای که کارش تمام شده و تأیید نهایی QC گرفته می‌تواند برای ادامه کار
 * دوباره با همان شناسنامه به برنامه روزانه اضافه شود.
 */
export function isEligibleForContinuationPhase(
  project: Pick<Project, 'status' | 'qcStatus'>,
): boolean {
  return project.status === 'COMPLETED' && project.qcStatus === 'APPROVED';
}

/**
 * مدیر QC و هماهنگ‌کننده زمان‌بندی (در محدوده‌ی اکیپ‌های خودشان) مجاز به افزودن مرحله جدید هستند.
 */
export function canUserStartContinuationPhase(
  user: Pick<User, 'id' | 'role' | 'active'> | null | undefined,
  project: Pick<Project, 'status' | 'qcStatus' | 'assignedTeamId'>,
  teams: Array<Pick<InstallationTeam, 'id' | 'coordinatorId' | 'managementMode'>> = [],
): boolean {
  if (!user || user.active === false) return false;
  if (user.role !== 'QC_MANAGER' && user.role !== 'SCHEDULING_COORDINATOR') return false;
  if (!isEligibleForContinuationPhase(project)) return false;

  if (user.role === 'SCHEDULING_COORDINATOR') {
    const allowed = coordinatorTeamIds(user, teams);
    if (allowed && project.assignedTeamId && !allowed.has(project.assignedTeamId)) {
      return false;
    }
    return Boolean(allowed && allowed.size > 0);
  }

  const excluded = qcExcludedTeamIds(user, teams);
  if (excluded && project.assignedTeamId && excluded.has(project.assignedTeamId)) {
    return false;
  }
  return true;
}

/**
 * مرحله‌ی تکمیل‌شده فعلی را در `workPhases` بایگانی می‌کند و پچ شروع مرحله جدید (`currentPhase + 1`)
 * را برای ارسال به سرور می‌سازد. گیت انبار، اندازه‌گیری دوم و سوابق تجمعی حفظ می‌شوند.
 */
export function buildContinuationPhasePatch(
  project: Project,
  input: ContinuationPhaseInput,
  actor: Pick<User, 'id' | 'name'>,
  nowIso: string = new Date().toISOString(),
): { patch: Record<string, unknown>; auditReason: string; nextPhaseNumber: number } {
  const currentPhaseNumber = getProjectPhaseNumber(project);
  const nextPhaseNumber = currentPhaseNumber + 1;
  const prevPhases = Array.isArray(project.workPhases) ? project.workPhases : [];

  const claimedLogIds = new Set(prevPhases.flatMap((ph) => ph.dailyLogIds || []));
  const claimedSessionKeys = new Set(prevPhases.flatMap((ph) => ph.workSessionStartedAts || []));
  const claimedStuckIds = new Set(prevPhases.flatMap((ph) => ph.stuckIncidentIds || []));

  const allStuck = Array.isArray(project.stuckIncidents)
    ? project.stuckIncidents
    : project.stuckIncident
      ? [project.stuckIncident]
      : [];

  const phaseLogIds = (project.dailyLogs || [])
    .filter((l) => (l.phaseNumber ? l.phaseNumber === currentPhaseNumber : !claimedLogIds.has(l.id)))
    .map((l) => l.id);

  const phaseSessionKeys = (project.workSessions || [])
    .filter((ws) => (ws.phaseNumber ? ws.phaseNumber === currentPhaseNumber : !claimedSessionKeys.has(ws.startedAt)))
    .map((ws) => ws.startedAt);

  const phaseStuckIds = allStuck
    .filter((st) => (st.phaseNumber ? st.phaseNumber === currentPhaseNumber : !claimedStuckIds.has(st.id)))
    .map((st) => st.id);

  const archivedPhase: ProjectWorkPhase = {
    phaseNumber: currentPhaseNumber,
    ...(project.phaseNotes ? { phaseNotes: project.phaseNotes } : {}),
    scheduledDate: project.scheduledDate,
    ...(project.endDate ? { endDate: project.endDate } : {}),
    ...(project.scheduledDays ? { scheduledDays: project.scheduledDays } : {}),
    scheduledTime: project.scheduledTime,
    ...(project.assignedTeamId ? { assignedTeamId: project.assignedTeamId } : {}),
    ...(project.assignedTeamName ? { assignedTeamName: project.assignedTeamName } : {}),
    ...(project.leadTechnicianId ? { leadTechnicianId: project.leadTechnicianId } : {}),
    assignedTechnicianIds: [...(project.assignedTechnicianIds || [])],
    ...(project.startedAt ? { startedAt: project.startedAt } : {}),
    ...(project.completedAt ? { completedAt: project.completedAt } : {}),
    archivedAt: nowIso,
    archivedByUserId: actor.id,
    archivedByUserName: actor.name,
    ...(project.completionNotes ? { completionNotes: project.completionNotes } : {}),
    beforePhotos: cleanPhotos(project.beforePhotos),
    afterPhotos: cleanPhotos(project.afterPhotos),
    completionPhotos: cleanPhotos(project.completionPhotos),
    ...(project.handoverChecklist ? { handoverChecklist: project.handoverChecklist } : {}),
    ...(project.handoverChecklistNotes ? { handoverChecklistNotes: project.handoverChecklistNotes } : {}),
    ...(project.handoverSigneeType ? { handoverSigneeType: project.handoverSigneeType } : {}),
    ...(project.representativeName ? { representativeName: project.representativeName } : {}),
    ...(project.representativeRole ? { representativeRole: project.representativeRole } : {}),
    ...(project.representativePhone ? { representativePhone: project.representativePhone } : {}),
    ...(project.unavailabilityReason ? { unavailabilityReason: project.unavailabilityReason } : {}),
    unavailabilityPhotos: cleanPhotos(project.unavailabilityPhotos),
    ...(project.customerSignature ? { customerSignature: project.customerSignature } : {}),
    ...(typeof project.customerSatisfaction === 'number'
      ? { customerSatisfaction: project.customerSatisfaction }
      : {}),
    ...(project.customerSurvey ? { customerSurvey: project.customerSurvey } : {}),
    qcStatus: project.qcStatus,
    ...(typeof project.qcScore === 'number' ? { qcScore: project.qcScore } : {}),
    ...(project.qcNotes ? { qcNotes: project.qcNotes } : {}),
    ...(project.qcReviewedAt ? { qcReviewedAt: project.qcReviewedAt } : {}),
    ...(project.qcReviewedBy ? { qcReviewedBy: project.qcReviewedBy } : {}),
    dailyLogIds: phaseLogIds,
    workSessionStartedAts: phaseSessionKeys,
    stuckIncidentIds: phaseStuckIds,
  };

  const trimmedNotes = input.phaseNotes.trim();
  const auditReason = `افزودن مرحله ${toPersianDigits(nextPhaseNumber)} به برنامه روزانه (${formatJalali(input.scheduledDate)})${trimmedNotes ? `: ${trimmedNotes}` : ''}`;

  // پاک‌سازی فیلدهای مرحله قبلی با null برای JSONB merge در Supabase
  const patch: Record<string, unknown> = {
    currentPhase: nextPhaseNumber,
    phaseNotes: trimmedNotes || null,
    workPhases: [...prevPhases, archivedPhase],
    status: 'SCHEDULED' as ProjectStatus,
    qcStatus: 'NOT_STARTED' as QCStatus,
    scheduledDate: input.scheduledDate,
    endDate: input.endDate && input.endDate > input.scheduledDate ? input.endDate : null,
    scheduledDays:
      input.scheduledDays && input.scheduledDays.length > 1 ? input.scheduledDays : null,
    scheduledTime: input.scheduledTime,
    assignedTeamId: input.assignedTeamId,
    assignedTeamName: input.assignedTeamName || null,
    leadTechnicianId: input.leadTechnicianId || null,
    assignedTechnicianIds: input.assignedTechnicianIds,
    ...(typeof input.requiredDurationHours === 'number'
      ? { requiredDurationHours: input.requiredDurationHours }
      : {}),
    startedAt: null,
    completedAt: null,
    reworkStartedAt: null,
    completionNotes: null,
    beforePhotos: [],
    afterPhotos: [],
    completionPhotos: [],
    preInstallPhotosConfirmed: false,
    handoverChecklist: null,
    handoverChecklistNotes: null,
    handoverSigneeType: null,
    representativeName: null,
    representativeRole: null,
    representativePhone: null,
    unavailabilityReason: null,
    unavailabilityPhotos: [],
    customerSignature: null,
    customerSatisfaction: null,
    customerSurvey: null,
    customerAcceptance: null,
    isExceptionalCompletion: false,
    exceptionalCompletionDetails: null,
    qcScore: null,
    qcNotes: null,
    qcReviewedAt: null,
    qcReviewedBy: null,
    qcCorrectiveAction: null,
    _auditReason: auditReason,
    updatedAt: nowIso,
  };

  return { patch, auditReason, nextPhaseNumber };
}

/**
 * فهرست مرتب‌شدەی همەی مراحل (بایگانی‌شده + مرحله جاری) به همراه مدارک و گزارش‌های هر مرحله.
 */
export function getAllProjectPhases(project: Project): NormalizedProjectPhase[] {
  const archived = Array.isArray(project.workPhases) ? project.workPhases : [];
  const allLogs = project.dailyLogs || [];
  const allSessions = project.workSessions || [];
  const allStuck = project.stuckIncidents || (project.stuckIncident ? [project.stuckIncident] : []);
  const allInspections = project.qcInspections || [];

  const claimedLogs = new Set<string>();
  const claimedSessions = new Set<string>();
  const claimedStuck = new Set<string>();

  const phases: NormalizedProjectPhase[] = archived.map((ph) => {
    const logIds = new Set(ph.dailyLogIds || []);
    const sessionKeys = new Set(ph.workSessionStartedAts || []);
    const stuckIds = new Set(ph.stuckIncidentIds || []);

    const logs = allLogs.filter((l) => l.phaseNumber === ph.phaseNumber || logIds.has(l.id));
    const sessions = allSessions.filter((s) => s.phaseNumber === ph.phaseNumber || sessionKeys.has(s.startedAt));
    const stuck = allStuck.filter((st) => st.phaseNumber === ph.phaseNumber || stuckIds.has(st.id));
    const inspections = allInspections.filter((ins) => (ins.phaseNumber ?? 1) === ph.phaseNumber);

    logs.forEach((l) => claimedLogs.add(l.id));
    sessions.forEach((s) => claimedSessions.add(s.startedAt));
    stuck.forEach((st) => claimedStuck.add(st.id));

    return {
      phaseNumber: ph.phaseNumber,
      isCurrent: false,
      phaseNotes: ph.phaseNotes,
      status: 'COMPLETED',
      qcStatus: ph.qcStatus,
      scheduledDate: ph.scheduledDate,
      endDate: ph.endDate,
      scheduledDays: ph.scheduledDays,
      scheduledTime: ph.scheduledTime,
      assignedTeamId: ph.assignedTeamId,
      assignedTeamName: ph.assignedTeamName,
      leadTechnicianId: ph.leadTechnicianId,
      assignedTechnicianIds: ph.assignedTechnicianIds || [],
      startedAt: ph.startedAt,
      completedAt: ph.completedAt,
      completionNotes: ph.completionNotes,
      beforePhotos: cleanPhotos(ph.beforePhotos),
      afterPhotos: cleanPhotos([...(ph.afterPhotos || []), ...(ph.completionPhotos || [])]),
      handoverChecklist: ph.handoverChecklist,
      handoverChecklistNotes: ph.handoverChecklistNotes,
      handoverSigneeType: ph.handoverSigneeType,
      representativeName: ph.representativeName,
      representativeRole: ph.representativeRole,
      representativePhone: ph.representativePhone,
      unavailabilityReason: ph.unavailabilityReason,
      unavailabilityPhotos: cleanPhotos(ph.unavailabilityPhotos),
      customerSignature: ph.customerSignature,
      customerSatisfaction: ph.customerSatisfaction,
      qcScore: ph.qcScore,
      qcNotes: ph.qcNotes,
      qcReviewedAt: ph.qcReviewedAt,
      qcReviewedBy: ph.qcReviewedBy,
      dailyLogs: logs,
      workSessions: sessions,
      stuckIncidents: stuck,
      qcInspections: inspections,
    };
  });

  const currentNum = getProjectPhaseNumber(project);
  const currentLogs = allLogs.filter((l) => !claimedLogs.has(l.id));
  const currentSessions = allSessions.filter((s) => !claimedSessions.has(s.startedAt));
  const currentStuck = allStuck.filter((st) => !claimedStuck.has(st.id));
  const currentInspections = allInspections.filter((ins) => (ins.phaseNumber ?? 1) === currentNum);

  phases.push({
    phaseNumber: currentNum,
    isCurrent: true,
    phaseNotes: project.phaseNotes,
    status: project.status,
    qcStatus: project.qcStatus,
    scheduledDate: project.scheduledDate,
    endDate: project.endDate,
    scheduledDays: project.scheduledDays,
    scheduledTime: project.scheduledTime,
    assignedTeamId: project.assignedTeamId,
    assignedTeamName: project.assignedTeamName,
    leadTechnicianId: project.leadTechnicianId,
    assignedTechnicianIds: project.assignedTechnicianIds || [],
    startedAt: project.startedAt,
    completedAt: project.completedAt,
    completionNotes: project.completionNotes,
    beforePhotos: cleanPhotos(project.beforePhotos),
    afterPhotos: cleanPhotos([...(project.afterPhotos || []), ...(project.completionPhotos || [])]),
    handoverChecklist: project.handoverChecklist,
    handoverChecklistNotes: project.handoverChecklistNotes,
    handoverSigneeType: project.handoverSigneeType,
    representativeName: project.representativeName,
    representativeRole: project.representativeRole,
    representativePhone: project.representativePhone,
    unavailabilityReason: project.unavailabilityReason,
    unavailabilityPhotos: cleanPhotos(project.unavailabilityPhotos),
    customerSignature: project.customerSignature,
    customerSatisfaction: project.customerSatisfaction,
    qcScore: project.qcScore,
    qcNotes: project.qcNotes,
    qcReviewedAt: project.qcReviewedAt,
    qcReviewedBy: project.qcReviewedBy,
    dailyLogs: currentLogs,
    workSessions: currentSessions,
    stuckIncidents: currentStuck,
    qcInspections: currentInspections,
  });

  return phases;
}

/** تجمیع همەی عکس‌های قبل و بعد از نصب در سراسر مراحل پروژه (بدون تکرار) */
export function getCombinedProjectPhotos(project: Project): {
  beforePhotos: string[];
  afterPhotos: string[];
  phases: NormalizedProjectPhase[];
} {
  const phases = getAllProjectPhases(project);
  return {
    beforePhotos: cleanPhotos(phases.flatMap((ph) => ph.beforePhotos)),
    afterPhotos: cleanPhotos(phases.flatMap((ph) => ph.afterPhotos)),
    phases,
  };
}
