import React, { useEffect, useRef } from 'react';

export interface TabBarItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  /** عدد کنار برچسب؛ صفر نمایش داده نمی‌شود */
  count?: number;
  /** رنگ عدد: danger برای کار فوری */
  tone?: 'danger' | 'brand' | 'neutral';
  hidden?: boolean;
}

export interface TabBarProps<T extends string = string> {
  items: TabBarItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
  /** چسبیده به بالای ناحیه‌ی اسکرول */
  sticky?: boolean;
}

const COUNT_TONE = {
  danger: 'bg-rose-600 text-white',
  brand: 'bg-brand text-on-brand',
  neutral: 'bg-raised text-ink-2 border border-line-strong',
} as const;

/**
 * زبانه‌های سطح صفحه (خط زیر زبانه‌ی فعال). روی گوشی افقی اسکرول می‌شود و زبانه‌ی فعال
 * خودش به دید می‌آید.
 */
export function TabBar<T extends string = string>({ items, value, onChange, ariaLabel, className = '', sticky = false }: TabBarProps<T>) {
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  const visible = items.filter((t) => !t.hidden);
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-stretch gap-1 overflow-x-auto no-scrollbar border-b border-line ${sticky ? 'sticky top-0 z-10 bg-canvas/95 backdrop-blur-sm' : ''} ${className}`}
    >
      {visible.map((t) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            ref={selected ? activeRef : undefined}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(t.id)}
            className={`relative shrink-0 inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[44px] text-[13px] sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-t-md ${
              selected ? 'text-ink' : 'text-ink-3 hover:text-ink'
            }`}
          >
            {t.icon && <span className={`shrink-0 ${selected ? 'text-brand-ink' : ''}`}>{t.icon}</span>}
            <span>{t.label}</span>
            {t.count ? (
              <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black leading-5 text-center tabular-nums ${COUNT_TONE[t.tone || 'neutral']}`}>
                {t.count > 99 ? '99+' : t.count}
              </span>
            ) : null}
            <span
              aria-hidden
              className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full transition-colors ${selected ? 'bg-brand' : 'bg-transparent'}`}
            />
          </button>
        );
      })}
    </div>
  );
}
