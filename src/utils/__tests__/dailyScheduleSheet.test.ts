import { describe, it, expect } from 'vitest';
import { buildDailyScheduleData, deriveInstallType, shortTechnicianLabel } from '../dailyScheduleSheet';
import type { Project, User } from '../../types';

const users: User[] = [
  { id: 'u1', name: 'حمیدرضا ترکمنی', phone: '09120000001', role: 'LEAD_TECHNICIAN', active: true, teamId: 't1' },
  { id: 'u2', name: 'سجاد رحمتی', phone: '09120000002', role: 'LEAD_TECHNICIAN', active: true, teamId: 't2' },
  { id: 'u3', name: 'رضا فتحی', phone: '09120000003', role: 'TECHNICIAN', active: true, teamId: 't1' },
  { id: 'u4', name: 'محسن احمدیان', phone: '09120000004', role: 'TECHNICIAN', active: true, teamId: 't2' },
  { id: 'u5', name: 'دانیال کریمی', phone: '09120000005', role: 'TECHNICIAN', active: true, teamId: 't2' },
];

const baseProject = (overrides: Partial<Project>): Project => ({
  id: 'p1',
  code: 'PRJ-1001',
  title: 'پروژه تست',
  status: 'SCHEDULED',
  leadTechnicianId: 'u1',
  assignedTechnicianIds: ['u1', 'u3'],
  customerName: 'کارفرما',
  customerPhone: '09121111111',
  address: 'تهران',
  scheduledDate: '2026-12-20',
  scheduledTime: '09:00',
  requiredDurationHours: 3,
  shadePanels: 5,
  curtainPanels: 0,
  proposalImages: [],
  isFullTools: true,
  toolsRequired: [],
  completionPhotos: [],
  qcStatus: 'NOT_STARTED',
  createdAt: '2026-12-19T10:00:00Z',
  updatedAt: '2026-12-19T10:00:00Z',
  ...overrides,
});

describe('dailyScheduleSheet', () => {
  it('builds technician matrix automatically from assigned project members across teams', () => {
    const p1 = baseProject({
      id: 'p1',
      title: 'خویدی آراد 5',
      scheduledDate: '2026-12-20',
      scheduledTime: '09:00',
      leadTechnicianId: 'u1',
      // u4 (محسن احمدیان) normally belongs to team t2, moved to team t1 for this project
      assignedTechnicianIds: ['u1', 'u3', 'u4'],
      shadePanels: 10,
      curtainPanels: 2,
      railCount: 3,
    });
    const p2 = baseProject({
      id: 'p2',
      code: 'PRJ-1002',
      title: 'ماکان رحمانیان',
      scheduledDate: '2026-12-19',
      endDate: '2026-12-21',
      scheduledTime: '14:00',
      leadTechnicianId: 'u2',
      assignedTechnicianIds: ['u2', 'u3'],
      shadePanels: 4,
      curtainPanels: 6,
    });
    const cancelled = baseProject({
      id: 'p3',
      status: 'CANCELLED',
      scheduledDate: '2026-12-20',
      leadTechnicianId: 'u5',
      assignedTechnicianIds: ['u5'],
    });

    const data = buildDailyScheduleData([p2, cancelled, p1], users, '2026-12-20');

    // Sorted by scheduledTime: 09:00 first, 14:00 second; cancelled excluded
    expect(data.rows.map((r) => r.projectId)).toEqual(['p1', 'p2']);
    expect(data.rows[0].time).toBe('9');
    expect(data.rows[1].time).toBe('14');
    // Multi-day progress computed for 2026-12-20 (day 2 of 3)
    expect(data.rows[1].multiDayBadge).toContain('2');
    expect(data.rows[1].multiDayBadge).toContain('3');

    // Only technicians actually assigned to active projects on this day appear (u5 excluded)
    expect(data.technicians.map((t) => t.id)).toEqual(['u1', 'u3', 'u4', 'u2']);
    // u3 (رضا فتحی) is on both projects
    expect(data.technicians.find((t) => t.id === 'u3')?.jobCount).toBe(2);
    expect(data.technicians.find((t) => t.id === 'u4')?.jobCount).toBe(1);

    // Totals
    expect(data.totals).toEqual({
      projects: 2,
      shades: 14,
      curtains: 8,
      rails: 3,
      activeTechs: 4,
    });
  });

  it('includes idle active technicians only when includeAllActiveTechnicians is enabled', () => {
    const p1 = baseProject({
      id: 'p1',
      scheduledDate: '2026-12-20',
      leadTechnicianId: 'u1',
      assignedTechnicianIds: ['u1'],
    });
    const data = buildDailyScheduleData([p1], users, '2026-12-20', {
      includeAllActiveTechnicians: true,
    });
    expect(data.technicians.some((t) => t.id === 'u5' && t.jobCount === 0)).toBe(true);
    expect(data.totals.activeTechs).toBe(1);
  });

  it('derives clean install type and short technician names', () => {
    expect(shortTechnicianLabel('حمیدرضا ترکمنی')).toBe('ترکمنی');
    expect(
      deriveInstallType(baseProject({ shadePanels: 3, curtainPanels: 2, railCount: 1 }))
    ).toBe('شید و پرده و ریل');
    expect(
      deriveInstallType(baseProject({ shadePanels: 0, curtainPanels: 0, railCount: 0, title: 'اصلاحی پرده' }))
    ).toBe('اصلاحی');
  });
});
