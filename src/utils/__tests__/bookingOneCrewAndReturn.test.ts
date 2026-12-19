import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Project } from '../../types';

const mem = () => {
  let store: Record<string, string> = {};
  return {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; },
    clear: () => { store = {}; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
};

describe('one crew per booking: work bigger than a crew-day spills into next days', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mem());
    vi.stubGlobal('window', { dispatchEvent: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  it('30 laths with 15 per crew takes the same crew two days and reduces the next day', async () => {
    const mod = await import('../salesCapacity');
    mod.setSalesCapacityConfig({ teamCount: 2, lathsPerTeam: 15 });
    // 2027-01-04 is a Monday; next working day 2027-01-05
    const opt = mod.pickBookingOption(mod.calculateBookingOptions(30, '2027-01-04'), false);
    expect(opt.mode).toBe('CONSECUTIVE_DAYS');
    expect(opt.daysDetails.map((d) => d.date)).toEqual(['2027-01-04', '2027-01-05']);
    mod.createSalesBooking({
      customerName: 'x', customerPhone: '', address: '', lathsCount: 30, isSmart: false, notes: '',
      requestedDate: '2027-01-04', jalaliDate: '', allocationMode: opt.mode, allocatedTeams: opt.allocatedTeams,
      allocatedDaysCount: opt.requiredDays, daysDetails: opt.daysDetails, salesRepId: 's1', salesRepName: 's',
    });
    expect(mod.getDailyCapacity('2027-01-04').remainingLaths).toBe(15);
    expect(mod.getDailyCapacity('2027-01-05').remainingLaths).toBe(15);
    mod.setSalesCapacityConfig({ teamCount: 2, lathsPerTeam: 20 });
  });

  it('small jobs still fit in one day', async () => {
    const mod = await import('../salesCapacity');
    mod.setSalesCapacityConfig({ teamCount: 2, lathsPerTeam: 15 });
    const opt = mod.pickBookingOption(mod.calculateBookingOptions(12, '2027-01-04'), false);
    expect(opt.requiredDays).toBe(1);
    expect(opt.isAvailable).toBe(true);
    mod.setSalesCapacityConfig({ teamCount: 2, lathsPerTeam: 20 });
  });

  it('when no single crew is free two days in a row it is not squeezed into one day', async () => {
    const mod = await import('../salesCapacity');
    mod.setSalesCapacityConfig({ teamCount: 2, lathsPerTeam: 15 });
    // day 2 fully booked for both crews
    const d2 = mod.pickBookingOption(mod.calculateBookingOptions(30, '2027-01-05'), false);
    mod.createSalesBooking({
      customerName: 'full', customerPhone: '', address: '', lathsCount: 30, isSmart: false, notes: '',
      requestedDate: '2027-01-05', jalaliDate: '', allocationMode: 'SPREAD_DAILY', allocatedTeams: ['TEAM_1', 'TEAM_2'],
      allocatedDaysCount: 1,
      daysDetails: [{ date: '2027-01-05', jalaliDate: '', teams: [{ teamId: 'TEAM_1', teamName: 'a', laths: 15 }, { teamId: 'TEAM_2', teamName: 'b', laths: 15 }] }],
      salesRepId: 's1', salesRepName: 's',
    });
    expect(d2.isAvailable).toBe(true);
    const opt = mod.pickBookingOption(mod.calculateBookingOptions(30, '2027-01-04'), false);
    expect(opt.isAvailable).toBe(false);
    mod.setSalesCapacityConfig({ teamCount: 2, lathsPerTeam: 20 });
  });
});

describe('returning a scheduled job to sales bookings', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mem());
    vi.stubGlobal('window', { dispatchEvent: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  it('only unstarted jobs that came from a booking can return, and the booking is unlinked', async () => {
    const mod = await import('../salesCapacity');
    const b = mod.createSalesBooking({
      customerName: 'y', customerPhone: '', address: '', lathsCount: 10, isSmart: false, notes: '',
      requestedDate: '2027-01-04', jalaliDate: '', allocationMode: 'SPREAD_DAILY', allocatedTeams: [],
      allocatedDaysCount: 1, salesRepId: 's1', salesRepName: 's',
    });
    mod.linkBookingToInstallationProject(b.id, 'p1', '2027-01-04', 'TEAM_1', 'QC');
    const p = { id: 'p1', status: 'SCHEDULED' } as Project;
    expect(mod.canReturnProjectToBooking(p)).toBe(true);
    expect(mod.canReturnProjectToBooking({ ...p, status: 'IN_PROGRESS' })).toBe(false);
    expect(mod.canReturnProjectToBooking({ ...p, startedAt: '2027-01-04T08:00:00Z' })).toBe(false);
    expect(mod.canReturnProjectToBooking({ ...p, id: 'other' })).toBe(false);

    expect(mod.unlinkBookingFromProject(b.id)).toBe(true);
    const after = mod.getStoredBookings().find((x) => x.id === b.id)!;
    expect(after.convertedToProjectId).toBeUndefined();
    expect(after.convertedAt).toBeUndefined();
    expect(after.customerName).toBe('y');
    expect(mod.canReturnProjectToBooking(p)).toBe(false);
  });

  it('canSendProjectToBooking allows manually created or CANCELLED projects, but blocks COMPLETED or already-returned ones', async () => {
    const mod = await import('../salesCapacity');
    expect(mod.canSendProjectToBooking({ status: 'SCHEDULED' })).toBe(true);
    expect(mod.canSendProjectToBooking({ status: 'SCHEDULED', returnedToBookingId: 'book-stale' })).toBe(true);
    expect(mod.canSendProjectToBooking({ status: 'CANCELLED' })).toBe(true);
    expect(mod.canSendProjectToBooking({ status: 'PAUSED' })).toBe(true);
    expect(mod.canSendProjectToBooking({ status: 'CANCELLED', returnedToBookingId: 'book-1' })).toBe(false);
    expect(mod.canSendProjectToBooking({ status: 'COMPLETED' })).toBe(false);
  });
});
