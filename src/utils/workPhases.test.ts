import { describe, expect, it } from 'vitest';
import type { InstallationTeam, Project, User } from '../types';
import {
  buildContinuationPhasePatch,
  canUserStartContinuationPhase,
  getAllProjectPhases,
  getCombinedProjectPhotos,
  getProjectPhaseNumber,
  isEligibleForContinuationPhase,
} from './workPhases';

const makeProject = (extra: Partial<Project> = {}): Project =>
  ({
    id: 'p1',
    code: 'PRJ-101',
    title: 'پروژه شید نیاوران',
    customerName: 'آقای حسینی',
    customerPhone: '09120000000',
    address: 'تهران، نیاوران',
    shadePanels: 6,
    curtainPanels: 4,
    proposalImages: [],
    scheduledDate: '2026-11-20',
    scheduledTime: '09:30',
    assignedTeamId: 'team-1',
    assignedTeamName: 'اکیپ ۱',
    leadTechnicianId: 'lead-1',
    assignedTechnicianIds: ['lead-1', 'tech-1'],
    isFullTools: true,
    toolsRequired: [],
    status: 'COMPLETED',
    qcStatus: 'APPROVED',
    qcScore: 5,
    qcNotes: 'عالی و تمیز',
    qcReviewedAt: '2026-11-21T14:00:00.000Z',
    qcReviewedBy: 'مدیر QC',
    startedAt: '2026-11-20T09:30:00.000Z',
    completedAt: '2026-11-20T16:00:00.000Z',
    completionNotes: 'نصب کامل شید و ریل مرحله اول',
    beforePhotos: ['before-1.jpg'],
    afterPhotos: ['after-1.jpg'],
    completionPhotos: ['comp-1.jpg'],
    customerSignature: 'sig-1.png',
    representativeName: 'آقای حسینی',
    dailyLogs: [
      {
        id: 'log-1',
        date: '2026-11-20',
        note: 'گزارش مرحله ۱',
        photos: [],
        byUserId: 'lead-1',
        byUserName: 'رضا',
        createdAt: '2026-11-20T16:00:00.000Z',
      },
    ],
    workSessions: [
      {
        date: '2026-11-20',
        startedAt: '2026-11-20T09:30:00.000Z',
        endedAt: '2026-11-20T16:00:00.000Z',
        byUserId: 'lead-1',
        byUserName: 'رضا',
      },
    ],
    stuckIncidents: [],
    qcInspections: [],
    createdAt: '2026-11-18T10:00:00.000Z',
    updatedAt: '2026-11-21T14:00:00.000Z',
    ...extra,
  }) as Project;

const qcManager: User = { id: 'qc-1', name: 'مدیر QC', phone: '09124339038', role: 'QC_MANAGER', active: true };
const coordUser: User = { id: 'coord-1', name: 'هماهنگ‌کننده', phone: '09125555555', role: 'SCHEDULING_COORDINATOR', active: true };
const techUser: User = { id: 'tech-1', name: 'تکنسین', phone: '09120000002', role: 'TECHNICIAN', active: true };

const teams: InstallationTeam[] = [
  { id: 'team-1', name: 'اکیپ ۱', code: 'TEAM_1', managementMode: 'BOTH', coordinatorId: 'coord-1', createdAt: '', updatedAt: '' },
  { id: 'team-2', name: 'اکیپ ۲', code: 'TEAM_2', managementMode: 'QC_ONLY', coordinatorId: null, createdAt: '', updatedAt: '' },
  { id: 'team-3', name: 'اکیپ ۳', code: 'TEAM_3', managementMode: 'COORDINATOR_ONLY', coordinatorId: 'coord-1', createdAt: '', updatedAt: '' },
];

describe('workPhases', () => {
  it('checks eligibility only when COMPLETED and APPROVED', () => {
    expect(isEligibleForContinuationPhase(makeProject())).toBe(true);
    expect(isEligibleForContinuationPhase(makeProject({ qcStatus: 'PENDING' }))).toBe(false);
    expect(isEligibleForContinuationPhase(makeProject({ status: 'IN_PROGRESS' }))).toBe(false);
    expect(isEligibleForContinuationPhase(makeProject({ status: 'STUCK' }))).toBe(false);
  });

  it('enforces role and coordinator team scope when starting continuation phase', () => {
    expect(canUserStartContinuationPhase(qcManager, makeProject({ assignedTeamId: 'team-1' }), teams)).toBe(true);
    expect(canUserStartContinuationPhase(qcManager, makeProject({ assignedTeamId: 'team-3' }), teams)).toBe(false);
    expect(canUserStartContinuationPhase(coordUser, makeProject({ assignedTeamId: 'team-1' }), teams)).toBe(true);
    expect(canUserStartContinuationPhase(coordUser, makeProject({ assignedTeamId: 'team-2' }), teams)).toBe(false);
    expect(canUserStartContinuationPhase(techUser, makeProject(), teams)).toBe(false);
  });

  it('archives completed phase and cleanly resets active fields for phase 2', () => {
    const p1 = makeProject();
    const { patch, nextPhaseNumber } = buildContinuationPhasePatch(
      p1,
      {
        scheduledDate: '2026-12-05',
        scheduledTime: '10:00',
        assignedTeamId: 'team-2',
        assignedTeamName: 'اکیپ ۲',
        leadTechnicianId: 'lead-2',
        assignedTechnicianIds: ['lead-2', 'tech-2'],
        phaseNotes: 'نصب والان و تنظیم نهایی موتورهای سالن',
        requiredDurationHours: 4,
      },
      qcManager,
      '2026-12-03T00:00:00.000Z',
    );

    expect(nextPhaseNumber).toBe(2);
    expect(patch.currentPhase).toBe(2);
    expect(patch.status).toBe('SCHEDULED');
    expect(patch.qcStatus).toBe('NOT_STARTED');
    expect(patch.phaseNotes).toBe('نصب والان و تنظیم نهایی موتورهای سالن');
    expect(patch.beforePhotos).toEqual([]);
    expect(patch.afterPhotos).toEqual([]);
    expect(patch.completionPhotos).toEqual([]);
    expect(patch.customerSignature).toBeNull();
    expect(patch.qcScore).toBeNull();

    const archived = (patch.workPhases as Project['workPhases'])!;
    expect(archived).toHaveLength(1);
    expect(archived[0].phaseNumber).toBe(1);
    expect(archived[0].qcScore).toBe(5);
    expect(archived[0].customerSignature).toBe('sig-1.png');
    expect(archived[0].beforePhotos).toEqual(['before-1.jpg']);
    expect(archived[0].afterPhotos).toEqual(['after-1.jpg']);
    expect(archived[0].completionPhotos).toEqual(['comp-1.jpg']);
    expect(archived[0].dailyLogIds).toEqual(['log-1']);
    expect(archived[0].workSessionStartedAts).toEqual(['2026-11-20T09:30:00.000Z']);
  });

  it('combines archived and active phases and photos into one unified dossier timeline', () => {
    const p1 = makeProject();
    const { patch } = buildContinuationPhasePatch(
      p1,
      {
        scheduledDate: '2026-12-05',
        scheduledTime: '10:00',
        assignedTeamId: 'team-2',
        assignedTeamName: 'اکیپ ۲',
        assignedTechnicianIds: ['lead-2'],
        phaseNotes: 'ادامه کار طبقه بالا',
      },
      qcManager,
      '2026-12-03T00:00:00.000Z',
    );

    const p2: Project = {
      ...p1,
      ...(patch as unknown as Partial<Project>),
      customerSignature: 'sig-2.png',
      qcScore: undefined,
      qcStatus: 'PENDING',
      status: 'COMPLETED',
      beforePhotos: ['before-2.jpg'],
      afterPhotos: ['after-2.jpg'],
      completionPhotos: ['comp-2.jpg'],
      dailyLogs: [
        ...(p1.dailyLogs || []),
        {
          id: 'log-2',
          date: '2026-12-05',
          note: 'گزارش مرحله ۲',
          photos: [],
          byUserId: 'lead-2',
          byUserName: 'علی',
          phaseNumber: 2,
          createdAt: '2026-12-05T15:00:00.000Z',
        },
      ],
    };

    expect(getProjectPhaseNumber(p2)).toBe(2);
    const phases = getAllProjectPhases(p2);
    expect(phases).toHaveLength(2);
    expect(phases[0].phaseNumber).toBe(1);
    expect(phases[0].isCurrent).toBe(false);
    expect(phases[0].dailyLogs.map((l) => l.id)).toEqual(['log-1']);
    expect(phases[1].phaseNumber).toBe(2);
    expect(phases[1].isCurrent).toBe(true);
    expect(phases[1].dailyLogs.map((l) => l.id)).toEqual(['log-2']);

    const combined = getCombinedProjectPhotos(p2);
    expect(combined.beforePhotos).toEqual(['before-1.jpg', 'before-2.jpg']);
    expect(combined.afterPhotos).toEqual(['after-1.jpg', 'comp-1.jpg', 'after-2.jpg', 'comp-2.jpg']);
  });
});
