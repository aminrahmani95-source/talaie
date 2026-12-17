import { describe, it, expect } from 'vitest';
import { computeExecutiveAnalytics } from './executiveAnalytics';
import type { Project, Ticket, MaterialRequest } from '../types';

const NOW = new Date('2026-12-17T12:00:00Z').getTime();

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    code: 'PRJ-1001',
    title: 'پروژه تست',
    customerName: 'کارفرما',
    customerPhone: '09120000000',
    address: 'تهران',
    status: 'COMPLETED',
    qcStatus: 'APPROVED',
    scheduledDate: '2026-12-10',
    createdAt: '2026-12-01T10:00:00Z',
    assignedTeamName: 'اکیپ الف',
    customerSatisfaction: 5,
    proposalImages: [],
    ...overrides,
  } as Project;
}

describe('computeExecutiveAnalytics', () => {
  it('computes KPIs, team performance, and stuck causes accurately', () => {
    const projects: Project[] = [
      makeProject({ id: 'p1', assignedTeamName: 'اکیپ الف', customerSatisfaction: 5 }),
      makeProject({
        id: 'p2',
        assignedTeamName: 'اکیپ الف',
        qcStatus: 'PENDING',
        customerSatisfaction: 4,
        stuckIncidents: [
          {
            id: 's1',
            category: 'SITE_NOT_READY',
            reason: 'کناف آماده نبود',
            reportedAt: '2026-12-09T10:00:00Z',
            reportedByUserId: 'u1',
            reportedByUserName: 'سرپرست',
            status: 'RESOLVED',
          } as any,
        ],
      }),
      makeProject({
        id: 'p3',
        assignedTeamName: 'اکیپ ب',
        status: 'IN_PROGRESS',
        qcStatus: undefined,
        customerSatisfaction: undefined,
      }),
      // Out of 30D window
      makeProject({ id: 'p-old', scheduledDate: '2026-09-01', createdAt: '2026-08-20T10:00:00Z' }),
    ];

    const tickets: Ticket[] = [
      {
        id: 't1',
        projectId: 'p2',
        status: 'OPEN',
        createdAt: '2026-12-16T10:00:00Z',
        description: 'کسری قطعه',
      } as Ticket,
    ];

    const materials: MaterialRequest[] = [
      {
        id: 'm1',
        projectId: 'p1',
        status: 'DELIVERED_CONFIRMED',
        createdAt: '2026-12-10T10:00:00Z',
        items: [],
      } as any,
    ];

    const res30 = computeExecutiveAnalytics(projects, tickets, materials, '30D', NOW);
    expect(res30.totalProjects).toBe(3);
    expect(res30.completedProjects).toBe(2);
    expect(res30.qcApprovedCount).toBe(1);
    expect(res30.qcApprovalRate).toBe(50);
    expect(res30.avgSatisfaction).toBe(4.5);
    expect(res30.stuckProjectsCount).toBe(1);
    expect(res30.cleanRunRate).toBe(67);
    expect(res30.teams[0].teamName).toBe('اکیپ الف');
    expect(res30.teams[0].completedProjects).toBe(2);
    expect(res30.stuckCauses).toHaveLength(1);
    expect(res30.stuckCauses[0].category).toBe('SITE_NOT_READY');
    expect(res30.materialsDelivered).toBe(1);

    const resAll = computeExecutiveAnalytics(projects, tickets, materials, 'ALL', NOW);
    expect(resAll.totalProjects).toBe(4);
  });

  it('handles empty inputs gracefully', () => {
    const res = computeExecutiveAnalytics([], [], [], '30D', NOW);
    expect(res.totalProjects).toBe(0);
    expect(res.qcApprovalRate).toBe(0);
    expect(res.avgSatisfaction).toBeNull();
    expect(res.cleanRunRate).toBe(100);
    expect(res.teams).toEqual([]);
    expect(res.stuckCauses).toEqual([]);
  });
});
