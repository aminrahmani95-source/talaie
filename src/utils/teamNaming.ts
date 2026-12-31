import type { InstallationTeam, Project, TeamMember, User } from '../types';
import { getDisplayName } from './technicianName';
import { toEnglishDigits } from './jalali';

// ارقام برنامه لاتین است (تصمیم سپهر)
const toPersianDigits = (n: number) => String(n);

/** «اکیپ نصب 3» for TEAM_3; anything else keeps its code visible. */
export function defaultTeamName(code?: string | null): string {
  const m = /^TEAM_(\d+)$/.exec(String(code || '').trim());
  if (m) return `اکیپ نصب ${toPersianDigits(Number(m[1]))}`;
  return code ? `اکیپ نصب (${code})` : 'اکیپ نصب';
}

/** Smallest free TEAM_n code, so a deleted team's number is reused. */
export function nextTeamCode(teams: Pick<InstallationTeam, 'code'>[]): string {
  const used = new Set(teams.map((t) => String(t.code || '').trim()));
  let n = 1;
  while (used.has(`TEAM_${n}`)) n++;
  return `TEAM_${n}`;
}

/** نام استاندارد اکیپ بر اساس نام سرپرست: «اکیپ نصب سجاد رحمتی» */
export function formatSupervisorTeamName(supervisorName: string): string {
  const clean = getDisplayName(supervisorName).trim();
  if (!clean) return 'اکیپ بدون سرپرست';
  if (clean.startsWith('اکیپ نصب ')) return clean;
  return `اکیپ نصب ${clean}`;
}

/** تشخیص نام‌های عددی/کدی قدیمی مثل «اکیپ 1»، «اکیپ نصب ۶»، «TEAM_7» */
export function isNumberedTeamName(name?: string | null): boolean {
  const normalized = toEnglishDigits(String(name || '')).trim();
  if (!normalized) return true;
  return (
    /^(?:اکیپ(?:\s+نصب)?\s*(?:\(?\s*(?:TEAM[_\s-]*)?\d+\s*\)?))$/i.test(normalized) ||
    /^TEAM[_\s-]*\d+$/i.test(normalized)
  );
}

/** استخراج شماره اکیپ از نام عددی قدیمی (مثلاً «اکیپ نصب 6» ← 6) */
function extractLegacyTeamNumber(name?: string | null): number | null {
  const normalized = toEnglishDigits(String(name || '')).trim();
  const m =
    /^(?:اکیپ(?:\s+نصب)?\s*(?:\(?\s*(?:TEAM[_\s-]*)?(\d+)\s*\)?))$/i.exec(normalized) ||
    /^TEAM[_\s-]*(\d+)$/i.exec(normalized);
  return m ? Number(m[1]) : null;
}

/**
 * همیشه نام اکیپ را بر اساس نام سرپرست آن برمی‌گرداند (هرگز عدد نشان نمی‌دهد مگر اکیپ واقعاً سرپرست نداشته باشد).
 */
export function resolveTeamDisplayName(
  team: (Pick<InstallationTeam, 'id' | 'name' | 'code' | 'supervisorId'> & { supervisorName?: string }) | undefined | null,
  users: Pick<User, 'id' | 'name'>[] = [],
  teamMembers: Pick<TeamMember, 'teamId' | 'userId' | 'roleInTeam'>[] = []
): string {
  if (!team) return 'بدون اکیپ';

  // ۱. سرپرست از روی اعضای اکیپ (roleInTeam === 'LEAD')
  const leadMember = teamMembers.find((m) => m.teamId === team.id && m.roleInTeam === 'LEAD');
  if (leadMember) {
    const leadUser = users.find((u) => u.id === leadMember.userId);
    if (leadUser?.name) return formatSupervisorTeamName(leadUser.name);
  }

  // ۲. سرپرست از روی supervisorId اکیپ
  if (team.supervisorId) {
    const supUser = users.find((u) => u.id === team.supervisorId);
    if (supUser?.name) return formatSupervisorTeamName(supUser.name);
  }

  // ۳. سرپرست از روی supervisorName آماده (در InstallationTeamWithMembers)
  if (team.supervisorName && team.supervisorName.trim()) {
    return formatSupervisorTeamName(team.supervisorName);
  }

  // ۴. اگر نام اکیپ خودش غیرعددی و معتبر است
  if (team.name && !isNumberedTeamName(team.name)) {
    return team.name.trim();
  }

  return 'اکیپ بدون سرپرست';
}

/**
 * نام نمایشی اکیپ یک پروژه را همیشه بر اساس سرپرست حل می‌کند:
 * اولویت ۱: سرپرست واقعی پروژه (leadTechnicianId)
 * اولویت ۲: اکیپ منتسب پروژه (assignedTeamId) و سرپرست آن
 * اولویت ۳: نام ذخیره‌شده غیرعددی یا تطبیق شماره عددی قدیمی با TEAM_N
 */
export function resolveProjectTeamName(
  project: Pick<Project, 'assignedTeamId' | 'assignedTeamName' | 'leadTechnicianId'>,
  teams: (Pick<InstallationTeam, 'id' | 'name' | 'code' | 'supervisorId'> & { supervisorName?: string })[] = [],
  users: Pick<User, 'id' | 'name'>[] = [],
  teamMembers: Pick<TeamMember, 'teamId' | 'userId' | 'roleInTeam'>[] = []
): string {
  // ۱. سرپرست مستقیم پروژه (دقیق‌ترین مرجع حتی برای پروژه‌های بدون assignedTeamId)
  if (project.leadTechnicianId) {
    const leadUser = users.find((u) => u.id === project.leadTechnicianId);
    if (leadUser?.name) {
      return formatSupervisorTeamName(leadUser.name);
    }
  }

  // ۲. اکیپ منتسب پروژه (با id یا code)
  if (project.assignedTeamId) {
    const team = teams.find(
      (t) =>
        t.id === project.assignedTeamId ||
        (t.code && t.code.toUpperCase() === project.assignedTeamId!.toUpperCase())
    );
    if (team) {
      const resolved = resolveTeamDisplayName(team, users, teamMembers);
      if (resolved && resolved !== 'اکیپ بدون سرپرست') return resolved;
    }
  }

  // ۳. نام ذخیره‌شده روی پروژه اگر غیرعددی و معتبر است
  if (project.assignedTeamName && !isNumberedTeamName(project.assignedTeamName)) {
    return project.assignedTeamName.trim();
  }

  // ۴. اگر نام ذخیره‌شده عددی قدیمی مثل «اکیپ نصب 6» است، از روی TEAM_6 سرپرستش را پیدا کن
  const legacyNum = extractLegacyTeamNumber(project.assignedTeamName);
  if (legacyNum !== null) {
    const byCode = teams.find((t) => String(t.code || '').toUpperCase() === `TEAM_${legacyNum}`);
    if (byCode) {
      const resolved = resolveTeamDisplayName(byCode, users, teamMembers);
      if (resolved && resolved !== 'اکیپ بدون سرپرست') return resolved;
    }
  }

  return '';
}
