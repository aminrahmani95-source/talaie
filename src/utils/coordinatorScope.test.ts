import { describe, expect, it } from 'vitest';
import {
  coordinatorTeamIds,
  decodeTeamAssignmentOption,
  encodeTeamAssignmentOption,
  getTeamManagementMode,
  isProjectInScope,
  isTabAllowedForCoordinator,
  isTeamActive,
  qcExcludedTeamIds,
  scopeProjects,
  scopeTickets,
} from './coordinatorScope';
import { getBottomBarIds, getNavSections } from '../components/navigation/navConfig';
import { validateProjectPatchRoleGuards, validateTicketRoleGuards } from './roleGuards';
import { isQcReviewerRole } from './qcWorkflow';

const coord = { id: 'C', role: 'SCHEDULING_COORDINATOR', name: 'هماهنگ', phone: '', active: true } as any;
const coord2 = { id: 'OTHER', role: 'SCHEDULING_COORDINATOR', name: 'هماهنگ۲', phone: '', active: true } as any;
const qc = { id: 'Q', role: 'QC_MANAGER', name: 'مدیر', phone: '', active: true } as any;

const teams = [
  { id: 'T1', coordinatorId: null, managementMode: 'QC_ONLY' },
  { id: 'T2', coordinatorId: 'C', managementMode: 'COORDINATOR_ONLY' },
  { id: 'T3', coordinatorId: 'C', managementMode: 'BOTH', active: false },
  { id: 'T4', coordinatorId: 'OTHER', managementMode: 'COORDINATOR_ONLY' },
  { id: 'T5', coordinatorId: null, managementMode: 'BOTH' },
] as any[];

const projects = [
  { id: 'p1', assignedTeamId: 'T1' },
  { id: 'p2', assignedTeamId: 'T2' },
  { id: 'p3', assignedTeamId: 'T3' },
  { id: 'p4' },
  { id: 'p5', assignedTeamId: 'T5' },
  { id: 'p6', assignedTeamId: 'T4' },
] as any[];

describe('تفکیک واقعی و حالت اشتراکی («هر دو») بین مدیر QC و هماهنگ‌کننده', () => {
  it('computes team access for QC_ONLY, COORDINATOR_ONLY, BOTH(specific) and BOTH(all)', () => {
    expect([...coordinatorTeamIds(coord, teams)!]).toEqual(['T2', 'T3', 'T5']);
    expect([...coordinatorTeamIds(coord2, teams)!]).toEqual(['T4', 'T5']);
    expect(coordinatorTeamIds(qc, teams)).toBeNull();
    expect([...qcExcludedTeamIds(qc, teams)!]).toEqual(['T2', 'T4']);
    expect(qcExcludedTeamIds(coord, teams)).toBeNull();
  });

  it('scopes daily projects for coordinator and excludes COORDINATOR_ONLY from QC Manager daily view', () => {
    const cIds = coordinatorTeamIds(coord, teams);
    expect(scopeProjects(projects, cIds).map((p) => p.id)).toEqual(['p2', 'p3', 'p5']);
    expect(isProjectInScope({ assignedTeamId: undefined } as any, cIds)).toBe(false);

    const qcEx = qcExcludedTeamIds(qc, teams);
    // مدیر QC پروژه‌های T1 (فقط QC)، T3/T5 (هر دو) و پروژه‌ی بدون اکیپ (p4) را می‌بیند؛ T2 و T4 (فقط هماهنگ‌کننده) نه
    expect(scopeProjects(projects, null, qcEx).map((p) => p.id)).toEqual(['p1', 'p3', 'p4', 'p5']);

    const tickets = [{ id: 't1', projectId: 'p1' }, { id: 't2', projectId: 'p2' }] as any[];
    expect(scopeTickets(tickets, new Set(['p2'])).map((t) => t.id)).toEqual(['t2']);
  });

  it('returns null qcExcludedTeamIds when no team is COORDINATOR_ONLY', () => {
    const sharedOnly = [
      { id: 'T1', coordinatorId: null, managementMode: 'QC_ONLY' },
      { id: 'T5', coordinatorId: null, managementMode: 'BOTH' },
    ] as any[];
    expect(qcExcludedTeamIds(qc, sharedOnly)).toBeNull();
  });

  it('has only the daily-work, warehouse-status and sales pages for coordinator', () => {
    const ids = getNavSections('SCHEDULING_COORDINATOR', {}).flatMap((s) => s.items.map((i) => i.id));
    expect(ids).toEqual(['control', 'projects', 'planner', 'leaves', 'materials', 'sales']);
    expect(isTabAllowedForCoordinator('settings')).toBe(false);
    expect(isTabAllowedForCoordinator('technicians')).toBe(false);
    expect(isTabAllowedForCoordinator('projects')).toBe(true);
    expect(isTabAllowedForCoordinator('registry')).toBe(false);
    expect(isTabAllowedForCoordinator('stuck')).toBe(true);
  });

  it('enforces project and ticket guards for both Coordinator and QC Manager across modes', () => {
    const cScope = { coordinatorTeamIds: coordinatorTeamIds(coord, teams) };
    const qcScope = { qcExcludedTeamIds: qcExcludedTeamIds(qc, teams) };

    const qcOnlyProj = { id: 'p1', status: 'SCHEDULED', assignedTeamId: 'T1', qcStatus: 'PENDING' } as any;
    const coordOnlyProj = { id: 'p2', status: 'SCHEDULED', assignedTeamId: 'T2', qcStatus: 'PENDING' } as any;
    const sharedSpecificProj = { id: 'p3', status: 'SCHEDULED', assignedTeamId: 'T3', qcStatus: 'PENDING' } as any;
    const sharedAllProj = { id: 'p5', status: 'SCHEDULED', assignedTeamId: 'T5', qcStatus: 'PENDING' } as any;

    // Coordinator C: allowed on T2, T3, T5; blocked on T1 and T4
    expect(() => validateProjectPatchRoleGuards(coord, coordOnlyProj, { scheduledDate: '2026-12-01' }, undefined, cScope)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(coord, sharedSpecificProj, { qcStatus: 'APPROVED' }, undefined, cScope)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(coord, sharedAllProj, { scheduledDate: '2026-12-01' }, undefined, cScope)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(coord, qcOnlyProj, { scheduledDate: '2026-12-01' }, undefined, cScope)).toThrow();
    expect(() => validateProjectPatchRoleGuards(coord, coordOnlyProj, { assignedTeamId: 'T1' }, undefined, cScope)).toThrow();

    // QC Manager: allowed on T1, T3, T5; blocked on T2 (COORDINATOR_ONLY)
    expect(() => validateProjectPatchRoleGuards(qc, qcOnlyProj, { scheduledDate: '2026-12-01' }, undefined, qcScope)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(qc, sharedSpecificProj, { qcStatus: 'APPROVED' }, undefined, qcScope)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(qc, sharedAllProj, { scheduledDate: '2026-12-01' }, undefined, qcScope)).not.toThrow();
    expect(() => validateProjectPatchRoleGuards(qc, coordOnlyProj, { scheduledDate: '2026-12-01' }, undefined, qcScope)).toThrow();
    expect(() => validateProjectPatchRoleGuards(qc, qcOnlyProj, { assignedTeamId: 'T2' }, undefined, qcScope)).toThrow();

    // Tickets: QC Manager blocked on regular COORDINATOR_ONLY tickets, but allowed on WAREHOUSE referrals
    expect(() => validateTicketRoleGuards(qc, coordOnlyProj, { status: 'RESOLVED' }, undefined, qcScope)).toThrow();
    expect(() => validateTicketRoleGuards(qc, coordOnlyProj, { status: 'RESOLVED', assignedRole: 'WAREHOUSE' }, undefined, qcScope)).not.toThrow();
    expect(() => validateTicketRoleGuards(qc, sharedAllProj, { status: 'RESOLVED' }, undefined, qcScope)).not.toThrow();

    expect(isQcReviewerRole('SCHEDULING_COORDINATOR')).toBe(true);
    expect(isQcReviewerRole('LEAD_TECHNICIAN')).toBe(false);
  });

  it('encodes and decodes dropdown assignment options accurately with legacy fallback', () => {
    expect(getTeamManagementMode({ coordinatorId: null })).toBe('QC_ONLY');
    expect(getTeamManagementMode({ coordinatorId: 'C' })).toBe('BOTH');

    expect(encodeTeamAssignmentOption({ coordinatorId: null, managementMode: 'QC_ONLY' })).toBe('QC_ONLY');
    expect(encodeTeamAssignmentOption({ coordinatorId: null, managementMode: 'BOTH' })).toBe('BOTH_ALL');
    expect(encodeTeamAssignmentOption({ coordinatorId: 'C', managementMode: 'COORDINATOR_ONLY' })).toBe('ONLY:C');
    expect(encodeTeamAssignmentOption({ coordinatorId: 'C', managementMode: 'BOTH' })).toBe('BOTH:C');

    expect(decodeTeamAssignmentOption('QC_ONLY')).toEqual({ managementMode: 'QC_ONLY', coordinatorId: null });
    expect(decodeTeamAssignmentOption('BOTH_ALL')).toEqual({ managementMode: 'BOTH', coordinatorId: null });
    expect(decodeTeamAssignmentOption('ONLY:C')).toEqual({ managementMode: 'COORDINATOR_ONLY', coordinatorId: 'C' });
    expect(decodeTeamAssignmentOption('BOTH:C')).toEqual({ managementMode: 'BOTH', coordinatorId: 'C' });
  });

  it('gives Warehouse read-only access to the daily schedule alongside materials', () => {
    const ids = getNavSections('WAREHOUSE', {}).flatMap((s) => s.items.map((i) => i.id));
    expect(ids).toEqual(['materials', 'planner']);
    expect(getBottomBarIds('WAREHOUSE')).toEqual(['materials', 'planner']);
  });

  it('teams are active unless switched off', () => {
    expect(isTeamActive({} as any)).toBe(true);
    expect(isTeamActive({ active: false } as any)).toBe(false);
  });
});
