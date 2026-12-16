import { describe, it, expect } from 'vitest';
import { installsForDay, nextDateKey } from '../../components/sales/SalesInstallDays';
import type { Project } from '../../types';

const mk = (id: string, extra: Partial<Project>): Project =>
  ({ id, title: id, code: id, status: 'SCHEDULED', scheduledDate: '2026-12-16', ...extra }) as unknown as Project;

describe('sales install days', () => {
  it('next day crosses month and year ends', () => {
    expect(nextDateKey('2026-12-16')).toBe('2026-12-17');
    expect(nextDateKey('2026-12-31')).toBe('2027-01-01');
    expect(nextDateKey('2027-02-28')).toBe('2027-03-01');
  });

  it('lists all installs of the day, own customers first, skips cancelled', () => {
    const user = { id: 'u1', name: 'نگار رستمی' };
    const projects = [
      mk('a', { scheduledTime: '08:00' }),
      mk('b', { salesRepName: 'نگار رستمی', scheduledTime: '10:00' }),
      mk('c', { status: 'CANCELLED' }),
      mk('d', { scheduledDate: '2026-12-17' }),
      mk('e', { scheduledDate: '2026-12-15', endDate: '2026-12-17' }),
      mk('f', {}),
    ];
    const list = installsForDay(projects, '2026-12-16', user, new Set(['f']));
    expect(list.map((x) => x.p.id)).toEqual(['b', 'f', 'a', 'e']);
    expect(list.filter((x) => x.mine).map((x) => x.p.id)).toEqual(['b', 'f']);
  });
});
