import React from 'react';
import { useToday } from '../../hooks/useToday';
import { getDayInfoFromDateKey, toPersianDigits } from '../../utils/jalali';

/** «چهارشنبه 25 آذر» برای امروز */
export function useTodayTitle(): string {
  const today = useToday();
  const d = getDayInfoFromDateKey(today);
  return d ? `${d.persianDayName} ${toPersianDigits(d.persianDayNum)} ${d.persianMonthName}` : '';
}

/**
 * سربرگ صفحه‌ی اصلی هر نقش: نام صفحه (نه سلام)، و زیرش تاریخ امروز و یک توضیح کوتاه.
 * یکسان برای همه‌ی داشبوردها.
 */
export const DashboardTitle: React.FC<{
  title: React.ReactNode;
  /** بعد از تاریخ می‌آید، مثل نقش یا ظرفیت روزانه */
  meta?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, meta, action, className = '' }) => {
  const date = useTodayTitle();
  return (
    <header className={`flex items-end justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[28px] leading-snug font-semibold text-ink truncate">{title}</h1>
        <p className="text-sm text-ink-3 mt-1">
          {date}
          {meta ? <> · {meta}</> : null}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
};
