import React from 'react';

export interface FigureItem {
  key: string;
  value: React.ReactNode;
  label: React.ReactNode;
  /** معنی بد دارد (مثلاً کار متوقف): قرمز */
  bad?: boolean;
  /** صفر یا بی‌اهمیت: کم‌رنگ */
  muted?: boolean;
  /** وقتی عددها نقش فیلتر دارند: همین الان انتخاب است */
  selected?: boolean;
  onClick?: () => void;
}

const BAD_TEXT = 'text-rose-700 dark:text-[#EE8C7E]';

/**
 * عددهای اصلی صفحه در یک خط (به‌جای چند کارت رنگی بزرگ که روی گوشی یک صفحه را می‌گرفتند).
 * هر عدد می‌تواند فهرست یا فیلتر خودش را باز کند.
 */
export const FigureLine: React.FC<{ items: FigureItem[]; ariaLabel?: string; className?: string }> = ({
  items,
  ariaLabel = 'عددهای اصلی',
  className = '',
}) => (
  <nav aria-label={ariaLabel} className={`flex flex-wrap items-center gap-y-1 text-[15px] text-ink-2 ${className}`}>
    {items.map((f, i) => (
      <React.Fragment key={f.key}>
        {i > 0 && <span className="w-1 h-1 rounded-full bg-ink-3/60 mx-1.5 shrink-0" aria-hidden="true" />}
        <button
          type="button"
          onClick={f.onClick}
          disabled={!f.onClick}
          aria-pressed={f.selected === undefined ? undefined : f.selected}
          className={`min-h-[32px] px-1.5 rounded-md inline-flex items-baseline gap-1 transition-colors cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
            f.selected ? 'bg-raised ring-1 ring-line-strong text-ink' : 'hover:bg-raised disabled:hover:bg-transparent'
          } ${f.bad ? BAD_TEXT : f.muted ? 'text-ink-3' : ''}`}
        >
          <span className={`font-semibold tabular-nums ${f.bad || f.muted ? '' : 'text-ink'}`}>{f.value}</span>
          <span>{f.label}</span>
        </button>
      </React.Fragment>
    ))}
  </nav>
);
