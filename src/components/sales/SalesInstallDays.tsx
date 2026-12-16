import React, { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { Project, SalesProjectBooking, User } from '../../types';
import { SegmentedControl } from '../ui/SegmentedControl';
import { EmptyState } from '../ui/EmptyState';
import { useToday } from '../../hooks/useToday';
import { getDayInfoFromDateKey, localDateKey, toPersianDigits } from '../../utils/jalali';
import { isProjectScheduledOnDate, getMultiDayProgress, isProjectMultiDay } from '../../utils/multiDay';
import { isProjectForSalesRep } from '../../utils/projectDetail';
import { PROJECT_STATUS_LABELS } from '../../utils/projectsReport';

type DayTab = 'TODAY' | 'TOMORROW';

/** کلید روز بعد (YYYY-MM-DD محلی) */
export function nextDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  return localDateKey(new Date(y, m - 1, d + 1, 12, 0, 0, 0));
}

/** نصب‌های یک روز برای کارشناس فروش: مال خودش اول، بعد به ترتیب ساعت */
export function installsForDay(
  projects: Project[],
  dateKey: string,
  user: Pick<User, 'id' | 'name'>,
  bookingProjectIds: Set<string>
): { p: Project; mine: boolean }[] {
  return projects
    .filter((p) => p.status !== 'CANCELLED' && isProjectScheduledOnDate(p, dateKey))
    .map((p) => ({ p, mine: isProjectForSalesRep(p, user, bookingProjectIds) }))
    .sort(
      (a, b) =>
        Number(b.mine) - Number(a.mine) ||
        (a.p.scheduledTime || '99').localeCompare(b.p.scheduledTime || '99') ||
        (a.p.title || '').localeCompare(b.p.title || '')
    );
}

interface Props {
  currentUser: User;
  projects: Project[];
  bookings: SalesProjectBooking[];
}

/** فقط دیدن: برنامه‌ی نصب امروز و فردا برای کارشناس فروش */
export const SalesInstallDays: React.FC<Props> = ({ currentUser, projects, bookings }) => {
  const today = useToday();
  const tomorrow = nextDateKey(today);
  const [day, setDay] = useState<DayTab>('TODAY');

  const bookingProjectIds = useMemo(
    () =>
      new Set(
        bookings
          .filter((b) => b.salesRepId === currentUser.id && b.convertedToProjectId)
          .map((b) => b.convertedToProjectId as string)
      ),
    [bookings, currentUser.id]
  );

  const todayList = useMemo(
    () => installsForDay(projects, today, currentUser, bookingProjectIds),
    [projects, today, currentUser, bookingProjectIds]
  );
  const tomorrowList = useMemo(
    () => installsForDay(projects, tomorrow, currentUser, bookingProjectIds),
    [projects, tomorrow, currentUser, bookingProjectIds]
  );

  const dateKey = day === 'TODAY' ? today : tomorrow;
  const list = day === 'TODAY' ? todayList : tomorrowList;
  const info = getDayInfoFromDateKey(dateKey);
  const dayTitle = info ? `${info.persianDayName} ${toPersianDigits(info.persianDayNum)} ${info.persianMonthName}` : '';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<DayTab>
          ariaLabel="روز نصب"
          value={day}
          onChange={setDay}
          options={[
            { value: 'TODAY', label: 'امروز', count: todayList.length },
            { value: 'TOMORROW', label: 'فردا', count: tomorrowList.length },
          ]}
        />
        <span className="text-xs text-ink-3">{dayTitle}</span>
      </div>

      {list.length === 0 ? (
        <EmptyState
          compact
          icon={<CalendarDays className="w-6 h-6" />}
          title={day === 'TODAY' ? 'امروز نصبی برنامه‌ریزی نشده' : 'فردا نصبی برنامه‌ریزی نشده'}
        />
      ) : (
        <ul className="rounded-xl border border-line bg-surface divide-y divide-line overflow-hidden" data-testid="sales-install-list">
          {list.map(({ p, mine }) => {
            const progress = isProjectMultiDay(p) ? getMultiDayProgress(p, dateKey) : null;
            const meta = [
              p.customerName && p.customerName !== p.title ? p.customerName : '',
              p.assignedTeamName || 'هنوز اکیپ ندارد',
              p.scheduledTime ? `ساعت ${toPersianDigits(p.scheduledTime)}` : '',
              progress && progress.totalDays > 1 ? progress.badgeText : '',
            ].filter(Boolean);
            return (
              <li key={p.id} className={`px-3.5 py-3 ${mine ? 'bg-brand/5' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-ink line-clamp-1">{p.title}</span>
                      {mine && (
                        <span className="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand/15 text-brand-ink border border-brand/30">
                          مشتری شما
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink-3 mt-0.5 line-clamp-1">{meta.join(' · ')}</div>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                      p.status === 'STUCK'
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                        : p.status === 'COMPLETED'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                          : p.status === 'IN_PROGRESS' || p.status === 'EN_ROUTE'
                            ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30'
                            : 'bg-raised text-ink-2 border-line'
                    }`}
                  >
                    {PROJECT_STATUS_LABELS[p.status] || p.status}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
