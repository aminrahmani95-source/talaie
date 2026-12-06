import React from 'react';

export type StatTone = 'neutral' | 'danger' | 'warn' | 'brand' | 'info' | 'ok';

const TONE: Record<StatTone, { value: string; dot: string }> = {
  neutral: { value: 'text-ink', dot: 'bg-ink-3' },
  danger: { value: 'text-rose-600 dark:text-[#FF6B5E]', dot: 'bg-rose-500 dark:bg-[#FF6B5E]' },
  warn: { value: 'text-amber-600 dark:text-[#F2B544]', dot: 'bg-amber-500 dark:bg-[#F2B544]' },
  brand: { value: 'text-brand-ink', dot: 'bg-brand' },
  info: { value: 'text-sky-600 dark:text-[#6CB4FF]', dot: 'bg-sky-500 dark:bg-[#6CB4FF]' },
  ok: { value: 'text-emerald-600 dark:text-[#4FD69C]', dot: 'bg-emerald-500 dark:bg-[#4FD69C]' },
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
      {/* نوار رنگی بالای کاشی */}
      <span aria-hidden className={`absolute inset-x-0 top-0 h-[3px] ${muted ? 'bg-line-strong' : t.dot} opacity-80`} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-2 truncate">{label}</span>
        {icon && <span className="text-ink-3 shrink-0">{icon}</span>}
      </div>
      <div className={`mt-2.5 text-[32px] font-black tabular-nums leading-none tracking-tight ${muted ? 'text-ink-3' : t.value}`}>{value}</div>
      {hint && <div className="mt-2 text-[12px] text-ink-3 truncate">{hint}</div>}
    </>
  );
  const base = `relative overflow-hidden block w-full text-right rounded-[18px] border bg-surface px-4 pt-4 pb-3.5 ${
    selected ? 'border-brand/70 ring-1 ring-brand/50 bg-gradient-to-b from-brand/10 to-transparent' : 'border-line'
  } ${className}`;
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`${base} cursor-pointer transition hover:border-line-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
    >
      {body}
    </button>
  );
};
