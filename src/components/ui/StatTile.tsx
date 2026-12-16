import React from 'react';

export type StatTone = 'neutral' | 'danger' | 'warn' | 'brand' | 'info' | 'ok';

// عدد رنگ نمی‌گیرد مگر وقتی واقعاً معنی بد دارد (danger). بقیه‌ی tone ها فقط برای سازگاری با کدهای قبلی است.
const TONE: Record<StatTone, { value: string }> = {
  neutral: { value: 'text-ink' },
  danger: { value: 'text-rose-700 dark:text-[#EE8C7E]' },
  warn: { value: 'text-ink' },
  brand: { value: 'text-ink' },
  info: { value: 'text-ink' },
  ok: { value: 'text-ink' },
};

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: StatTone;
  icon?: React.ReactNode;
  onClick?: () => void;
  /** وقتی صفر است کم‌رنگ نشان داده شود */
  muted?: boolean;
  /** کاشی‌ای که نقش زبانه دارد و الان انتخاب است */
  selected?: boolean;
  className?: string;
}

/** کاشی عدد: یک عدد بزرگ، یک برچسب، یک خط توضیح. با کلیک به فهرست همان موارد می‌رود. */
export const StatTile: React.FC<StatTileProps> = ({ label, value, hint, tone = 'neutral', icon, onClick, muted = false, selected, className = '' }) => {
  const t = TONE[tone];
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-2 truncate">{label}</span>
        {icon && <span className="text-ink-3 shrink-0">{icon}</span>}
      </div>
      <div className={`mt-2 text-[28px] font-semibold tabular-nums leading-none ${muted ? 'text-ink-3' : t.value}`}>{value}</div>
      {hint && <div className="mt-2 text-xs text-ink-3 truncate">{hint}</div>}
    </>
  );
  const base = `relative block w-full text-start rounded-2xl border bg-surface px-4 pt-4 pb-3 ${
    selected ? 'border-ink-3/60 bg-raised' : 'border-line'
  } ${className}`;
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`${base} cursor-pointer transition-colors hover:border-line-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
    >
      {body}
    </button>
  );
};
