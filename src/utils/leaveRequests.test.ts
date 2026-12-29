import { describe, it, expect } from 'vitest';
import {
  getJalaliMonthKeyFromDateKey,
  getUserMonthlyRegularLeaveUsage,
  validateLeaveRequestSubmission,
  getConflictingApprovedLeavesForAssignment,
  getProjectConflictsForLeave,
  canRequestLeave,
  canReviewLeaveRequests,
} from './leaveRequests';
import type { LeaveRequest, Project } from '../types';

function makeLeave(overrides: Partial<LeaveRequest> = {}): LeaveRequest {
  return {
    id: 'lv-1',
    userId: 'u-tech-1',
    userName: 'سجاد رحمتی',
    userRole: 'LEAD_TECHNICIAN',
    leaveType: 'REGULAR',
    startDate: '2026-12-31',
    endDate: '2026-12-31',
    daysCount: 1,
    jalaliMonthKey: getJalaliMonthKeyFromDateKey('2026-12-31'),
    reason: 'کار شخصی',
    status: 'APPROVED',
    createdAt: '2026-12-28T08:00:00Z',
    updatedAt: '2026-12-28T08:00:00Z',
    ...overrides,
  };
}

describe('leaveRequests rules engine', () => {
  const todayKey = '2026-12-29'; // 1405/10/08

  it('allows only LEAD_TECHNICIAN and TECHNICIAN to request leave, and QC/CEO/COORDINATOR to review', () => {
    expect(canRequestLeave('LEAD_TECHNICIAN')).toBe(true);
    expect(canRequestLeave('TECHNICIAN')).toBe(true);
    expect(canRequestLeave('QC_MANAGER')).toBe(false);
    expect(canRequestLeave('SALES_REP')).toBe(false);

    expect(canReviewLeaveRequests('QC_MANAGER')).toBe(true);
    expect(canReviewLeaveRequests('CEO')).toBe(true);
    expect(canReviewLeaveRequests('SCHEDULING_COORDINATOR')).toBe(true);
    expect(canReviewLeaveRequests('LEAD_TECHNICIAN')).toBe(false);
    expect(canReviewLeaveRequests('WAREHOUSE')).toBe(false);
  });

  it('enforces minimum advance notice (default 2 days) for REGULAR leave and respects custom settings', () => {
    // 1 day ahead -> blocked with default minNotice=2
    const tooSoon = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'REGULAR',
      startDate: '2026-12-30',
      endDate: '2026-12-30',
      reason: '',
      existingRequests: [],
      todayKey,
    });
    expect(tooSoon.ok).toBe(false);
    expect(tooSoon.error).toContain('2 روز زودتر');

    // 2 days ahead -> allowed
    const ok2Days = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'REGULAR',
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      reason: '',
      existingRequests: [],
      todayKey,
    });
    expect(ok2Days.ok).toBe(true);
    expect(ok2Days.daysCount).toBe(1);

    // Custom setting minNotice=3 -> 2 days ahead is blocked
    const blockedByCustom = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'REGULAR',
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      reason: '',
      existingRequests: [],
      settings: { leaveMinNoticeDays: 3 },
      todayKey,
    });
    expect(blockedByCustom.ok).toBe(false);
    expect(blockedByCustom.error).toContain('3 روز زودتر');
  });

  it('tracks monthly 2-day quota across APPROVED + PENDING, ignores REJECTED/CANCELLED', () => {
    const monthKey = getJalaliMonthKeyFromDateKey('2026-12-31');
    const existing: LeaveRequest[] = [
      makeLeave({ id: 'lv-1', startDate: '2026-12-31', endDate: '2026-12-31', status: 'APPROVED' }),
      makeLeave({ id: 'lv-2', startDate: '2027-01-02', endDate: '2027-01-02', status: 'REJECTED' }),
      makeLeave({ id: 'lv-3', startDate: '2027-01-03', endDate: '2027-01-03', status: 'CANCELLED' }),
    ];

    const summary = getUserMonthlyRegularLeaveUsage(existing, 'u-tech-1', monthKey);
    expect(summary.approvedDays).toBe(1);
    expect(summary.pendingDays).toBe(0);
    expect(summary.remainingDays).toBe(1);
    expect(summary.isQuotaExhausted).toBe(false);

    // Requesting 2 more days fails
    const overQuota = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'REGULAR',
      startDate: '2027-01-05',
      endDate: '2027-01-06',
      reason: '',
      existingRequests: existing,
      todayKey,
    });
    expect(overQuota.ok).toBe(false);
    expect(overQuota.error).toContain('1 روز');

    // Requesting 1 more day succeeds
    const exactQuota = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'REGULAR',
      startDate: '2027-01-05',
      endDate: '2027-01-05',
      reason: '',
      existingRequests: existing,
      todayKey,
    });
    expect(exactQuota.ok).toBe(true);
  });

  it('unlocks EMERGENCY / SICK leave ONLY when monthly regular quota is exhausted and requires reason', () => {
    const oneUsed = [
      makeLeave({ id: 'lv-1', startDate: '2026-12-31', endDate: '2026-12-31', status: 'APPROVED' }),
    ];

    // Still 1 regular day left -> EMERGENCY blocked
    const locked = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'EMERGENCY',
      startDate: '2026-12-30',
      endDate: '2026-12-30',
      reason: 'مشکل فوری خانوادگی',
      existingRequests: oneUsed,
      todayKey,
    });
    expect(locked.ok).toBe(false);
    expect(locked.error).toContain('باقی مانده');

    // 2 regular days used -> quota exhausted -> SICK unlocked (even for today!), but requires reason
    const twoUsed = [
      ...oneUsed,
      makeLeave({ id: 'lv-2', startDate: '2027-01-02', endDate: '2027-01-02', status: 'PENDING' }),
    ];

    const missingReason = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'SICK',
      startDate: todayKey,
      endDate: todayKey,
      reason: 'تب',
      existingRequests: twoUsed,
      todayKey,
    });
    expect(missingReason.ok).toBe(false);
    expect(missingReason.error).toContain('الزامی');

    const unlockedOk = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'SICK',
      startDate: todayKey,
      endDate: todayKey,
      reason: 'سرماخوردگی شدید و مراجعه به پزشک',
      existingRequests: twoUsed,
      todayKey,
    });
    expect(unlockedOk.ok).toBe(true);
  });

  it('blocks overlapping date ranges for the same user', () => {
    const existing = [
      makeLeave({ id: 'lv-1', startDate: '2027-01-02', endDate: '2027-01-03', daysCount: 2, status: 'APPROVED' }),
    ];
    const overlap = validateLeaveRequestSubmission({
      userId: 'u-tech-1',
      leaveType: 'EMERGENCY',
      startDate: '2027-01-03',
      endDate: '2027-01-04',
      reason: 'ضروری برای بررسی تداخل',
      existingRequests: existing,
      todayKey,
    });
    expect(overlap.ok).toBe(false);
    expect(overlap.error).toContain('تداخل');
  });

  it('detects assignment conflicts and project conflicts accurately', () => {
    const leaves = [
      makeLeave({ id: 'lv-1', userId: 'u-tech-1', startDate: '2027-01-05', endDate: '2027-01-06', status: 'APPROVED' }),
      makeLeave({ id: 'lv-2', userId: 'u-tech-2', startDate: '2027-01-05', endDate: '2027-01-05', status: 'PENDING' }),
    ];

    const conflicts = getConflictingApprovedLeavesForAssignment(
      leaves,
      ['u-tech-1', 'u-tech-2'],
      ['2027-01-05', '2027-01-07']
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].userId).toBe('u-tech-1');
    expect(conflicts[0].dateKey).toBe('2027-01-05');

    const mockProjects = [
      {
        id: 'p-1',
        status: 'SCHEDULED',
        scheduledDate: '2027-01-05',
        leadTechnicianId: 'u-tech-1',
        assignedTechnicianIds: ['u-tech-1'],
      },
      {
        id: 'p-2',
        status: 'COMPLETED',
        scheduledDate: '2027-01-05',
        leadTechnicianId: 'u-tech-1',
        assignedTechnicianIds: ['u-tech-1'],
      },
    ] as unknown as Project[];

    const projConflicts = getProjectConflictsForLeave(leaves[0], mockProjects);
    expect(projConflicts).toHaveLength(1);
    expect(projConflicts[0].id).toBe('p-1');
  });
});
