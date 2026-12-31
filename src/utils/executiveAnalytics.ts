import type { InstallationTeam, MaterialRequest, Project, TeamMember, Ticket, User } from '../types';
import { computeSlaMetrics } from './sla';
import { STUCK_CATEGORY_LABELS, stuckIncidentsOf } from './projectsReport';
import { isMaterialRequestClosed, isMaterialRequestDelivered } from './materialRequests';
import { resolveProjectTeamName } from './teamNaming';

export type AnalyticsPeriod = '30D' | '90D' | 'ALL';

export interface TeamPerformanceRow {
  teamName: string;
  totalProjects: number;
  completedProjects: number;
  qcApproved: number;
  qcRate: number;
  stuckCount: number;
  avgSatisfaction: number | null;
}

export interface StuckCauseRow {
  category: string;
  label: string;
  count: number;
  percent: number;
}

export interface ExecutiveAnalyticsSummary {
  period: AnalyticsPeriod;
  totalProjects: number;
  completedProjects: number;
  inProgressProjects: number;
  qcApprovedCount: number;
  qcApprovalRate: number;
  avgSatisfaction: number | null;
  ratedCount: number;
  stuckProjectsCount: number;
  totalStuckIncidents: number;
  cleanRunRate: number;
  ticketOnTimeRate: number;
  openTickets: number;
  overdueTickets: number;
  resolvedTickets: number;
  materialsDelivered: number;
  materialsOpen: number;
  teams: TeamPerformanceRow[];
  stuckCauses: StuckCauseRow[];
}

function cutoffIso(period: AnalyticsPeriod, nowMs: number): string | null {
  if (period === 'ALL') return null;
  const days = period === '30D' ? 30 : 90;
  const d = new Date(nowMs - days * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function projectDateKey(p: Project): string {
  if (p.scheduledDate && /^\d{4}-\d{2}-\d{2}/.test(p.scheduledDate)) {
    return p.scheduledDate.slice(0, 10);
  }
  if (p.createdAt && /^\d{4}-\d{2}-\d{2}/.test(p.createdAt)) {
    return p.createdAt.slice(0, 10);
  }
  return '';
}

function inPeriod(dateStr: string | undefined, cutoff: string | null): boolean {
  if (!cutoff) return true;
  if (!dateStr) return false;
  return dateStr.slice(0, 10) >= cutoff;
}

export interface AnalyticsTeamContext {
  teams?: (Pick<InstallationTeam, 'id' | 'name' | 'code' | 'supervisorId'> & { supervisorName?: string })[];
  users?: Pick<User, 'id' | 'name'>[];
  teamMembers?: Pick<TeamMember, 'teamId' | 'userId' | 'roleInTeam'>[];
}

export function computeExecutiveAnalytics(
  projects: Project[],
  tickets: Ticket[],
  materialRequests: MaterialRequest[],
  period: AnalyticsPeriod = '30D',
  nowMs: number = Date.now(),
  teamContext?: AnalyticsTeamContext
): ExecutiveAnalyticsSummary {
  const cutoff = cutoffIso(period, nowMs);

  const filteredProjects = projects.filter(
    (p) => p.status !== 'CANCELLED' && inPeriod(projectDateKey(p), cutoff)
  );
  const filteredTickets = tickets.filter((t) => inPeriod(t.createdAt, cutoff));
  const filteredMaterials = materialRequests.filter((m) => inPeriod(m.createdAt, cutoff));

  const totalProjects = filteredProjects.length;
  const completedProjects = filteredProjects.filter((p) => p.status === 'COMPLETED').length;
  const inProgressProjects = filteredProjects.filter(
    (p) => p.status === 'IN_PROGRESS' || p.status === 'EN_ROUTE' || p.status === 'PAUSED'
  ).length;
  const qcApprovedCount = filteredProjects.filter(
    (p) => p.status === 'COMPLETED' && p.qcStatus === 'APPROVED'
  ).length;
  const qcApprovalRate = completedProjects > 0 ? Math.round((qcApprovedCount / completedProjects) * 100) : 0;

  const rated = filteredProjects.filter((p) => typeof p.customerSatisfaction === 'number' && p.customerSatisfaction > 0);
  const avgSatisfaction =
    rated.length > 0
      ? Number((rated.reduce((s, p) => s + (p.customerSatisfaction || 0), 0) / rated.length).toFixed(1))
      : null;

  let stuckProjectsCount = 0;
  let totalStuckIncidents = 0;
  const causeMap = new Map<string, number>();

  const teamMap = new Map<
    string,
    {
      total: number;
      completed: number;
      qcApproved: number;
      stuckCount: number;
      satSum: number;
      satCount: number;
    }
  >();

  for (const p of filteredProjects) {
    const incidents = stuckIncidentsOf(p);
    if (incidents.length > 0 || p.status === 'STUCK') {
      stuckProjectsCount++;
    }
    for (const inc of incidents) {
      totalStuckIncidents++;
      const cat = inc.category || 'OTHER';
      causeMap.set(cat, (causeMap.get(cat) || 0) + 1);
    }

    const resolvedTeamName = resolveProjectTeamName(
      p,
      teamContext?.teams || [],
      teamContext?.users || [],
      teamContext?.teamMembers || []
    );
    const teamName = resolvedTeamName || 'بدون اکیپ';
    const entry = teamMap.get(teamName) || {
      total: 0,
      completed: 0,
      qcApproved: 0,
      stuckCount: 0,
      satSum: 0,
      satCount: 0,
    };
    entry.total++;
    if (p.status === 'COMPLETED') {
      entry.completed++;
      if (p.qcStatus === 'APPROVED') entry.qcApproved++;
    }
    if (incidents.length > 0 || p.status === 'STUCK') {
      entry.stuckCount++;
    }
    if (typeof p.customerSatisfaction === 'number' && p.customerSatisfaction > 0) {
      entry.satSum += p.customerSatisfaction;
      entry.satCount++;
    }
    teamMap.set(teamName, entry);
  }

  const cleanRunRate =
    totalProjects > 0 ? Math.round(((totalProjects - stuckProjectsCount) / totalProjects) * 100) : 100;

  const teams: TeamPerformanceRow[] = [...teamMap.entries()]
    .map(([teamName, e]) => ({
      teamName,
      totalProjects: e.total,
      completedProjects: e.completed,
      qcApproved: e.qcApproved,
      qcRate: e.completed > 0 ? Math.round((e.qcApproved / e.completed) * 100) : 0,
      stuckCount: e.stuckCount,
      avgSatisfaction: e.satCount > 0 ? Number((e.satSum / e.satCount).toFixed(1)) : null,
    }))
    .sort((a, b) => b.completedProjects - a.completedProjects || b.totalProjects - a.totalProjects);

  const stuckCauses: StuckCauseRow[] = [...causeMap.entries()]
    .map(([category, count]) => ({
      category,
      label: STUCK_CATEGORY_LABELS[category as keyof typeof STUCK_CATEGORY_LABELS] || 'سایر موارد',
      count,
      percent: totalStuckIncidents > 0 ? Math.round((count / totalStuckIncidents) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const sla = computeSlaMetrics(filteredTickets);
  const openTickets = filteredTickets.filter((t) => t.status === 'OPEN').length;
  const resolvedTickets = filteredTickets.filter((t) => t.status === 'RESOLVED').length;

  const materialsDelivered = filteredMaterials.filter(isMaterialRequestDelivered).length;
  const materialsOpen = filteredMaterials.filter((m) => !isMaterialRequestClosed(m)).length;

  return {
    period,
    totalProjects,
    completedProjects,
    inProgressProjects,
    qcApprovedCount,
    qcApprovalRate,
    avgSatisfaction,
    ratedCount: rated.length,
    stuckProjectsCount,
    totalStuckIncidents,
    cleanRunRate,
    ticketOnTimeRate: sla.onTimeRate,
    openTickets,
    overdueTickets: sla.openOverdue,
    resolvedTickets,
    materialsDelivered,
    materialsOpen,
    teams,
    stuckCauses,
  };
}
