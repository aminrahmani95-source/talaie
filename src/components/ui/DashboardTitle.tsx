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
  /** نمایش تاریخ امروز در زیرعنوان (پیش‌فرض: بله) */
  showDate?: boolean;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, meta, showDate = true, action, className = '' }) => {
  const date = useTodayTitle();
  const hasSubtitle = (showDate && date) || meta;
  return (
    <header className={`flex flex-wrap items-end justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[26px] leading-snug font-semibold text-ink text-balance">{title}</h1>
        {hasSubtitle && (
          <p className="text-sm text-ink-3 mt-1 text-pretty">
            {showDate && date ? date : null}
            {showDate && date && meta ? <> · </> : null}
            {meta}
          </p>
        )}
      </div>
      {action ? <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div> : null}
    </header>
  );
};
