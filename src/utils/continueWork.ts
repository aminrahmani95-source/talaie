import type { InstallationTeam, Project, User } from '../types';
import { canUserStartContinuationPhase, getProjectPhaseNumber } from './workPhases';
import { isAwaitingQc } from './qcWorkflow';

/**
 * «ادامه کار»: مرحله‌ی جدید برای کاری که تمام شده (همان «ادامه در برنامه روزانه»).
 * قاعده‌ی «اول QC» می‌ماند: کار تأییدشده مستقیم ادامه پیدا می‌کند؛ کار منتظر QC اول به فرم QC
 * می‌رود و بعد از تأیید، پنجره‌ی ادامه‌ی کار خودکار باز می‌شود.
 */
export type ContinueMode = 'CONTINUE' | 'QC_THEN_CONTINUE';

export function continueModeFor(
  project: Project,
  user: Pick<User, 'id' | 'role' | 'active'> | null | undefined,
  teams: Array<Pick<InstallationTeam, 'id' | 'coordinatorId' | 'managementMode'>> = []
): ContinueMode | null {
  if (!user || project.status !== 'COMPLETED') return null;
  if (canUserStartContinuationPhase(user, project, teams)) return 'CONTINUE';
  if (isAwaitingQc(project) && canUserStartContinuationPhase(user, { ...project, qcStatus: 'APPROVED' }, teams)) {
    return 'QC_THEN_CONTINUE';
  }
  return null;
}

export function continueLabel(project: Project, mode: ContinueMode): string {
  const next = getProjectPhaseNumber(project) + 1;
  return mode === 'CONTINUE' ? `ادامه کار (مرحله ${next})` : `تأیید QC و ادامه کار`;
}
