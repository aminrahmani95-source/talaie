import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  setSalesCapacityConfig,
  getDailyCapacity,
  calculateBookingOptions,
  getSalesDayStatus,
  isSalesBookingOpenDay,
  isSalesWorkingDay,
  bookingDaysFrom,
  getSalesCapacity,
} from '../salesCapacity';
import type { SalesProjectBooking } from '../../types';

// 2026-12-12 is a Saturday (working day); 2026-12-18 is a Friday (closed by default)
const SAT = '2026-12-12';
const SUN = '2026-12-13';
const MON = '2026-12-14';
const FRI = '2026-12-18';

function booking(id: string, date: string, extraDays: string[] = []): SalesProjectBooking {
  const days = [date, ...extraDays];
  return {
    id,
    customerName: id,
    customerPhone: '09120000000',
    address: 'x',
    lathsCount: 30,
    isSmart: false,
    notes: '',
    requestedDate: date,
    jalaliDate: '',
    allocationMode: 'SPREAD_DAILY',
    allocatedTeams: [],
    allocatedDaysCount: days.length,
    daysDetails: days.map((d) => ({ date: d, jalaliDate: '', teams: [] })),
    salesRepId: 'r',
    salesRepName: 'r',
    createdAt: '2026-12-01T00:00:00Z',
  };
}

describe('sales calendar: jobs-per-day mode and manually closed days', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = String(v);
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    });
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
    setSalesCapacityConfig({ mode: 'JOBS', maxJobsPerDay: 2, closedDates: {}, teamCount: 2, lathsPerTeam: 20 });
  });
  afterEach(() => {
    setSalesCapacityConfig({ mode: 'LATHS', closedDates: {} });
  });

  it('counts jobs, not laths, against the daily cap', () => {
    expect(getSalesCapacity().unitLabel).toBe('کار');
    const cap = getDailyCapacity(SAT, [booking('a', SAT)]);
    expect(cap.unit).toBe('JOB');
    expect(cap.maxLaths).toBe(2);
    expect(cap.bookedLaths).toBe(1);
    expect(cap.remainingLaths).toBe(1);
    expect(getSalesDayStatus(cap)).toBe('LIMITED');
    const full = getDailyCapacity(SAT, [booking('a', SAT), booking('b', SAT)]);
    expect(getSalesDayStatus(full)).toBe('FULL');
  });

  it('a multi-day job takes one place on each of its days', () => {
    const cap = getDailyCapacity(SUN, [booking('a', SAT, [SUN])]);
    expect(cap.bookedLaths).toBe(1);
  });

  it('an N-day job spans the next open days; one booking style only', () => {
    const days = bookingDaysFrom(SAT, 3);
    expect(days).toEqual([SAT, SUN, MON]);
    const one = calculateBookingOptions(500, SAT, undefined, 1);
    expect(one.spreadOption.isAvailable).toBe(true);
    expect(one.spreadOption.requiredDays).toBe(1);
    expect(one.consecutiveOption.isAvailable).toBe(false);
  });

  it('manually closed days block booking but not the installation calendar', () => {
    setSalesCapacityConfig({ closedDates: { [SUN]: 'تعطیل رسمی' } });
    expect(isSalesBookingOpenDay(SUN)).toBe(false);
    expect(isSalesWorkingDay(SUN)).toBe(true); // installation planner still sees it as a working day
    const cap = getDailyCapacity(SUN, []);
    expect(cap.isClosed).toBe(true);
    expect(cap.manualClosed).toBe(true);
    expect(cap.closedReason).toBe('تعطیل رسمی');
    expect(calculateBookingOptions(5, SUN).spreadOption.isAvailable).toBe(false);
    // a 2-day job starting Saturday skips the closed Sunday
    expect(bookingDaysFrom(SAT, 2)).toEqual([SAT, MON]);
  });

  it('weekly days off stay closed without a reason override', () => {
    const cap = getDailyCapacity(FRI, []);
    expect(cap.isClosed).toBe(true);
    expect(cap.manualClosed).toBe(false);
    expect(cap.closedReason).toBe('تعطیل');
  });

  it('closed days also apply in laths mode', () => {
    setSalesCapacityConfig({ mode: 'LATHS', closedDates: { [MON]: '' } });
    expect(getDailyCapacity(MON, []).isClosed).toBe(true);
    expect(getDailyCapacity(MON, []).unit).toBe('LATH');
    expect(calculateBookingOptions(10, MON).spreadOption.isAvailable).toBe(false);
  });
});
