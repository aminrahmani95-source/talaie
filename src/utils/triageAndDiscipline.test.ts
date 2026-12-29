import { describe, expect, it } from 'vitest';
import type { Project } from '../types';
import {
  buildPausedContinuationDayPatch,
  buildRescheduleCleanupPatch,
  computeTeamDisciplineStats,
  getLatestMissedVisitLog,
  getUnresolvedTriageItems,
  isPausedProjectScheduledForTodayOrFuture,
} from './triageAndDiscipline';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-1',
    code: 'PRJ-101',
    title: 'پروژه تست',
    customerName: 'مشتری تست',
    customerPhone: '09120000000',
    address: 'تهران',
    shadePanels: 2,
    curtainPanels: 2,
    proposalImages: [],
    scheduledDate: '2026-12-23',
    scheduledTime: '09:30',
    assignedTeamId: 'team-1',
    assignedTeamName: 'اکیپ اول',
    assignedTechnicianIds: ['u-1'],
    isFullTools: true,
    toolsRequired: [],
    status: 'SCHEDULED',
    completionPhotos: [],
    qcStatus: 'NOT_STARTED',
    createdAt: '2026-12-20T08:00:00Z',
    ...overrides,
  };
}

describe('triageAndDiscipline', () => {
  const today = '2026-12-24';

  it('categorizes stale open, missed visit, and overdue scheduled projects in priority order', () => {
    const staleOpen = makeProject({
      id: 'p-stale',
      status: 'IN_PROGRESS',
      startedAt: '2026-12-22T09:00:00Z',
    });
    const missedVisit = makeProject({
      id: 'p-missed',
      status: 'SCHEDULED',
      scheduledDate: '2026-12-23',
      dailyLogs: [
        {
          id: 'm-1',
          date: '2026-12-24',
          disciplineFlag: 'MISSED_VISIT',
          note: 'نرسیدیم بریم',
          photos: [],
          byUserId: 'u-1',
          byUserName: 'سجاد رحمتی',
          createdAt: '2026-12-24T07:00:00Z',
        },
      ],
    });
    const overdueScheduled = makeProject({
      id: 'p-overdue',
      status: 'SCHEDULED',
      scheduledDate: '2026-12-23',
    });
    const todayScheduled = makeProject({
      id: 'p-today',
      status: 'SCHEDULED',
      scheduledDate: '2026-12-24',
    });

    const items = getUnresolvedTriageItems(
      [overdueScheduled, todayScheduled, missedVisit, staleOpen],
      today
    );
    expect(items.map((i) => `${i.project.id}:${i.reason}`)).toEqual([
      'p-stale:STALE_OPEN',
      'p-missed:MISSED_VISIT',
      'p-overdue:OVERDUE_SCHEDULED',
    ]);
    expect(getLatestMissedVisitLog(missedVisit)).not.toBeNull();
    expect(getLatestMissedVisitLog(overdueScheduled)).toBeNull();
  });

  it('computes team discipline score from forgot-start, forgot-end, and missed-visit flags', () => {
    const clean = makeProject({
      id: 'p-clean',
      status: 'COMPLETED',
      startedAt: '2026-12-20T09:00:00Z',
      completedAt: '2026-12-20T12:00:00Z',
    });
    const forgotStart = makeProject({
      id: 'p-fs',
      status: 'COMPLETED',
      dailyLogs: [
        {
          id: 'l-1',
          date: '2026-12-22',
          disciplineFlag: 'FORGOT_START',
          photos: [],
          byUserId: 'u-1',
          byUserName: 'سجاد',
          createdAt: '2026-12-22T15:00:00Z',
        },
      ],
    });
    const forgotEnd = makeProject({
      id: 'p-fe',
      status: 'IN_PROGRESS',
      startedAt: '2026-12-22T09:00:00Z',
    });

    const stats = computeTeamDisciplineStats([clean, forgotStart, forgotEnd], [], today);
    expect(stats).toHaveLength(1);
    expect(stats[0].totalTracked).toBe(3);
    expect(stats[0].forgotStartCount).toBe(1);
    expect(stats[0].forgotEndCount).toBe(1);
    expect(stats[0].cleanCount).toBe(1);
    expect(stats[0].scorePercent).toBe(33);
  });

  it('closes open stale workSession and resets status to SCHEDULED when rescheduling to today or future', () => {
    const staleProject = makeProject({
      id: 'p-1031',
      status: 'IN_PROGRESS',
      scheduledDate: '2026-12-21',
      startedAt: '2026-12-21T07:38:41.349Z',
      workSessions: [
        {
          date: '2026-12-21',
          startedAt: '2026-12-21T07:38:41.349Z',
          byUserId: 'u-1',
          byUserName: 'فرخ نقدعلیان',
        },
      ],
    });

    const cleanup = buildRescheduleCleanupPatch(
      staleProject,
      '2026-12-26',
      '2026-12-26',
      '2026-12-26T09:00:00.000Z'
    );
    expect(cleanup.status).toBe('SCHEDULED');
    expect(cleanup.workSessions?.[0].endedAt).toBe('2026-12-26T09:00:00.000Z');

    // Once cleaned up & rescheduled to today, it is no longer flagged in Triage Desk
    const updated: Project = { ...staleProject, ...cleanup, scheduledDate: '2026-12-26' };
    expect(getUnresolvedTriageItems([updated], '2026-12-26')).toEqual([]);
  });

  it('hides past unscheduled PAUSED jobs and appends a new continuation day via buildPausedContinuationDayPatch', () => {
    const pastPaused = makeProject({
      id: 'p-1110',
      status: 'PAUSED',
      scheduledDate: '2026-12-26',
      endDate: undefined,
      scheduledDays: null,
    });
    expect(isPausedProjectScheduledForTodayOrFuture(pastPaused, '2026-12-27')).toBe(false);

    const patch = buildPausedContinuationDayPatch(pastPaused, '2026-12-29');
    expect(patch.status).toBe('PAUSED');
    expect(patch.scheduledDate).toBe('2026-12-26');
    expect(patch.endDate).toBe('2026-12-29');
    expect(patch.scheduledDays).toEqual(['2026-12-26', '2026-12-29']);

    const scheduledAgain: Project = { ...pastPaused, ...patch };
    expect(isPausedProjectScheduledForTodayOrFuture(scheduledAgain, '2026-12-27')).toBe(true);
  });

  it('does NOT falsely flag multi-day projects as STALE_OPEN when prior day report was submitted (PRJ-1026 & PRJ-1108)', () => {
    const todayKey = '2026-12-29';

    // Case 1 (PRJ-1026): Day 1 report submitted on 2026-12-28, duplicate open workSession left behind
    const prj1026 = makeProject({
      id: 'p-1026',
      status: 'IN_PROGRESS',
      scheduledDate: '2026-12-28',
      endDate: '2026-12-29',
      workSessions: [
        { date: '2026-12-28', startedAt: '2026-12-28T08:12:11Z', byUserId: 'u-1', byUserName: 'سجاد' },
        { date: '2026-12-28', startedAt: '2026-12-28T07:37:32Z', endedAt: '2026-12-28T13:05:44Z', byUserId: 'u-1', byUserName: 'سجاد' },
      ],
      dailyLogs: [
        {
          id: 'log-1',
          date: '2026-12-28',
          note: 'نصب پایه طبقه ۸',
          photos: [],
          byUserId: 'u-1',
          byUserName: 'سجاد',
          createdAt: '2026-12-28T13:05:44Z',
          supervisorConfirmed: true,
          installationReport: {
            installedItem: 'شید',
            actionsTaken: 'نصب پایه',
            projectIssues: 'برق',
            leftoverItems: 'نردبان',
            nextActions: 'ادامه',
            reportStatus: 'CONTINUING',
            projectType: 'COMPLEMENTARY',
          },
        },
      ],
    });

    // Case 2 (PRJ-1108): Day 2 report submitted & session closed on 2026-12-28; today tapped EN_ROUTE with old startedAt
    const prj1108 = makeProject({
      id: 'p-1108',
      status: 'EN_ROUTE',
      scheduledDate: '2026-12-24',
      endDate: '2026-12-29',
      scheduledDays: ['2026-12-24', '2026-12-28', '2026-12-29'],
      startedAt: '2026-12-28T09:05:02Z',
      workSessions: [
        { date: '2026-12-28', startedAt: '2026-12-28T09:05:02Z', endedAt: '2026-12-28T17:39:15Z', byUserId: 'u-2', byUserName: 'فرهاد' },
      ],
      dailyLogs: [
        {
          id: 'log-2',
          date: '2026-12-28',
          note: 'نصب ۵ لت شید',
          photos: [],
          byUserId: 'u-2',
          byUserName: 'فرهاد',
          createdAt: '2026-12-28T17:39:15Z',
          supervisorConfirmed: true,
          installationReport: {
            installedItem: 'شید',
            actionsTaken: 'نصب ۵ لت',
            projectIssues: 'زمان کم',
            leftoverItems: 'خواب‌ها',
            nextActions: 'ادامه کار',
            reportStatus: 'CONTINUING',
            projectType: 'NORMAL',
          },
        },
      ],
    });

    const items = getUnresolvedTriageItems([prj1026, prj1108], todayKey);
    expect(items).toEqual([]);
  });
});
