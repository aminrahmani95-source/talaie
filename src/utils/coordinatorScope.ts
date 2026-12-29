import type { InstallationTeam, MaterialRequest, Project, TeamManagementMode, Ticket, User } from '../types';

/**
 * هماهنگی محدوده‌ی کاری مدیران QC و هماهنگ‌کننده‌ها (مایگریشن‌های ۰۲۸ و ۰۲۹):
 *
 * هر اکیپ یکی از ۳ حالت را دارد (`managementMode` + `coordinatorId`):
 * 1. `QC_ONLY` (`coordinatorId = null`): فقط مدیران QC؛ هماهنگ‌کننده دسترسی ندارد.
 * 2. `COORDINATOR_ONLY` (`coordinatorId = <id>`): کارهای روزانه (پیشخوان، تقویم، QC، موانع)
 *    فقط با آن هماهنگ‌کننده است و مدیران QC در کارتابل روزانه‌شان نمی‌بینند.
 * 3. `BOTH`: هم‌زمان مدیران QC و هماهنگ‌کننده (یک نفر مشخص با `coordinatorId` یا همه‌ی هماهنگ‌کننده‌ها با `coordinatorId = null`).
 *
 * سرور همین قاعده را اجرا می‌کند (مایگریشن ۰۲۹)؛ این‌جا فقط نمایش و جلوگیری زودهنگام است.
 */

export const isCoordinatorRole = (user?: Pick<User, 'role'> | null): boolean =>
  user?.role === 'SCHEDULING_COORDINATOR';

/** صفحه‌هایی که هماهنگ‌کننده دارد */
export const COORDINATOR_TABS = ['control', 'projects', 'planner', 'leaves', 'qc', 'issues', 'materials', 'sales'] as const;

export function isTabAllowedForCoordinator(tab: string): boolean {
  return (COORDINATOR_TABS as readonly string[]).includes(tab) || tab === 'stuck' || tab === 'tickets';
}

/** اکیپ فعال است مگر صریحاً غیرفعال شده باشد */
export const isTeamActive = (team: Pick<InstallationTeam, 'active'>): boolean => team.active !== false;

/** حالت مؤثر مدیریت اکیپ (سازگار با داده‌های قبل از مایگریشن ۰۲۹) */
export function getTeamManagementMode(
  team: Pick<InstallationTeam, 'coordinatorId' | 'managementMode'>
): TeamManagementMode {
  if (
    team.managementMode === 'QC_ONLY' ||
    team.managementMode === 'COORDINATOR_ONLY' ||
    team.managementMode === 'BOTH'
  ) {
    return team.managementMode;
  }
  return team.coordinatorId ? 'BOTH' : 'QC_ONLY';
}

/**
 * شناسه‌ی اکیپ‌هایی که هماهنگ‌کننده اجازه دیدن و برنامه‌ریزی آن‌ها را دارد؛
 * برای بقیه‌ی نقش‌ها null (محدودیتی از نوع هماهنگ‌کننده نیست).
 */
export function coordinatorTeamIds(
  user: Pick<User, 'id' | 'role'> | null | undefined,
  teams: Array<Pick<InstallationTeam, 'id' | 'coordinatorId' | 'managementMode'>>
): Set<string> | null {
  if (!isCoordinatorRole(user)) return null;
  const uid = user!.id;
  return new Set(
    teams
      .filter((t) => {
        const mode = getTeamManagementMode(t);
        if (mode === 'COORDINATOR_ONLY') return Boolean(t.coordinatorId && t.coordinatorId === uid);
        if (mode === 'BOTH') return !t.coordinatorId || t.coordinatorId === uid;
        return false;
      })
      .map((t) => t.id)
  );
}

/**
 * شناسه‌ی اکیپ‌هایی که فقط در اختیار هماهنگ‌کننده هستند و مدیر QC در کارهای روزانه‌اش نمی‌بیند.
 * اگر هیچ اکیپی چنین حالتی نداشته باشد (یا کاربر مدیر QC نباشد) null برمی‌گرداند.
 */
export function qcExcludedTeamIds(
  user: Pick<User, 'id' | 'role'> | null | undefined,
  teams: Array<Pick<InstallationTeam, 'id' | 'coordinatorId' | 'managementMode'>>
): Set<string> | null {
  if (user?.role !== 'QC_MANAGER') return null;
  const ids = teams.filter((t) => getTeamManagementMode(t) === 'COORDINATOR_ONLY').map((t) => t.id);
  return ids.length > 0 ? new Set(ids) : null;
}

export function isProjectInScope(
  project: Pick<Project, 'assignedTeamId'> | null | undefined,
  ids: Set<string> | null,
  excludedIds: Set<string> | null = null
): boolean {
  if (ids) {
    return Boolean(project?.assignedTeamId && ids.has(project.assignedTeamId));
  }
  if (excludedIds && project?.assignedTeamId && excludedIds.has(project.assignedTeamId)) {
    return false;
  }
  return true;
}

export function scopeProjects<T extends Pick<Project, 'assignedTeamId'>>(
  projects: T[],
  ids: Set<string> | null,
  excludedIds: Set<string> | null = null
): T[] {
  if (!ids && !excludedIds) return projects;
  return projects.filter((p) => isProjectInScope(p, ids, excludedIds));
}

export function scopeByProject<T extends { projectId?: string }>(items: T[], visibleProjectIds: Set<string> | null): T[] {
  if (!visibleProjectIds) return items;
  return items.filter((i) => Boolean(i.projectId && visibleProjectIds.has(i.projectId)));
}

export const scopeTickets = (tickets: Ticket[], ids: Set<string> | null) => scopeByProject(tickets, ids);
export const scopeMaterialRequests = (reqs: MaterialRequest[], ids: Set<string> | null) => scopeByProject(reqs, ids);

/** تبدیل وضعیت اکیپ به مقدار dropdown در تنظیمات و برعکس */
export function encodeTeamAssignmentOption(
  team: Pick<InstallationTeam, 'coordinatorId' | 'managementMode'>
): string {
  const mode = getTeamManagementMode(team);
  if (mode === 'QC_ONLY') return 'QC_ONLY';
  if (mode === 'COORDINATOR_ONLY') return team.coordinatorId ? `ONLY:${team.coordinatorId}` : 'QC_ONLY';
  return team.coordinatorId ? `BOTH:${team.coordinatorId}` : 'BOTH_ALL';
}

export function decodeTeamAssignmentOption(value: string): {
  managementMode: TeamManagementMode;
  coordinatorId: string | null;
} {
  if (value === 'BOTH_ALL') return { managementMode: 'BOTH', coordinatorId: null };
  if (value.startsWith('ONLY:')) {
    const id = value.slice('ONLY:'.length).trim();
    return id ? { managementMode: 'COORDINATOR_ONLY', coordinatorId: id } : { managementMode: 'QC_ONLY', coordinatorId: null };
  }
  if (value.startsWith('BOTH:')) {
    const id = value.slice('BOTH:'.length).trim();
    return { managementMode: 'BOTH', coordinatorId: id || null };
  }
  return { managementMode: 'QC_ONLY', coordinatorId: null };
}

/** پیام‌های یکسان برای رد کار خارج از محدوده */
export const COORDINATOR_SCOPE_MESSAGE = 'این پروژه به اکیپ‌های شما سپرده نشده است؛ فقط پروژه‌های اکیپ‌های خودتان را می‌توانید تغییر دهید.';
export const COORDINATOR_TEAM_REQUIRED_MESSAGE = 'پروژه باید به یکی از اکیپ‌های خودتان سپرده شود.';
export const COORDINATOR_READONLY_MESSAGE = 'این بخش برای شما فقط قابل دیدن است.';
export const QC_COORDINATOR_ONLY_MESSAGE =
  'این اکیپ فقط در اختیار هماهنگ‌کننده است؛ برای تغییر یا تایید، حالت اکیپ را در تنظیمات روی «هر دو» یا «مدیران QC» بگذارید.';
