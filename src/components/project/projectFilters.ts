import type { Project, Ticket } from '../../types';
import { isStuckOpen } from '../../utils/navCounts';
import { isAwaitingQc } from '../../utils/qcWorkflow';
import { isProjectScheduledOnDate } from '../../utils/multiDay';

export type ProjectFilter = 'ACTION' | 'TODAY' | 'STUCK' | 'TICKETS' | 'QC' | 'CONTINUE' | 'ACTIVE' | 'PLANNED' | 'DONE' | 'ALL';

export const PROJECT_FILTER_LABELS: Record<ProjectFilter, string> = {
  ACTION: 'نیازمند اقدام',
  TODAY: 'امروز',
  STUCK: 'متوقف',
  TICKETS: 'تیکت باز',
  QC: 'منتظر QC',
  CONTINUE: 'آماده‌ی ادامه',
  ACTIVE: 'در جریان',
  PLANNED: 'برنامه‌ریزی‌شده',
  DONE: 'تمام‌شده',
  ALL: 'همه',
};

export interface ProjectFlags {
  stuck: boolean;
  openTickets: number;
  awaitingQc: boolean;
  qcRejected: boolean;
  today: boolean;
}

export function openTicketsByProject(tickets: Ticket[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tickets) if (t.status === 'OPEN' && t.projectId) m.set(t.projectId, (m.get(t.projectId) || 0) + 1);
  return m;
}

export function projectFlags(p: Project, ticketMap: Map<string, number>, todayKey: string): ProjectFlags {
  return {
    stuck: isStuckOpen(p),
    openTickets: ticketMap.get(p.id) || 0,
    awaitingQc: isAwaitingQc(p),
    qcRejected: p.status === 'COMPLETED' && p.qcStatus === 'REJECTED',
    today:
      p.status === 'EN_ROUTE' ||
      p.status === 'IN_PROGRESS' ||
      (p.status !== 'CANCELLED' && p.status !== 'COMPLETED' && isProjectScheduledOnDate(p, todayKey)),
  };
}

export function matchesFilter(p: Project, f: ProjectFlags, filter: ProjectFilter): boolean {
  switch (filter) {
    case 'ACTION':
      return f.stuck || f.openTickets > 0 || f.awaitingQc || f.qcRejected;
    case 'TODAY':
      return f.today;
    case 'STUCK':
      return f.stuck;
    case 'TICKETS':
      return f.openTickets > 0;
    case 'QC':
      return f.awaitingQc;
    case 'CONTINUE':
      // کار تمام‌شده (تأییدشده یا منتظر QC) که می‌شود مرحله‌ی بعدش را در برنامه‌ی روزانه گذاشت
      return p.status === 'COMPLETED' && p.qcStatus !== 'REJECTED';
    case 'ACTIVE':
      return ['EN_ROUTE', 'IN_PROGRESS', 'PAUSED', 'STUCK'].includes(p.status);
    case 'PLANNED':
      return p.status === 'SCHEDULED' || p.status === 'MEASUREMENT_PENDING';
    case 'DONE':
      return p.status === 'COMPLETED';
    case 'ALL':
      return true;
  }
}

/** ترتیب فوریت: متوقف ← تیکت ← QC ← امروز ← بقیه */
export function urgencyRank(f: ProjectFlags): number {
  if (f.stuck) return 0;
  if (f.openTickets > 0) return 1;
  if (f.qcRejected) return 2;
  if (f.awaitingQc) return 3;
  if (f.today) return 4;
  return 5;
}
