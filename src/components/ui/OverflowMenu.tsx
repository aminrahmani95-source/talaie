import React, { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export interface OverflowMenuItem {
  label: string;
  onClick: () => void;
  icon?: React.ReactNode;
  /** کار خطرناک یا برگشت‌ناپذیر */
  danger?: boolean;
}

/**
 * منوی «⋯»: کارهای فرعی یک بخش پشت یک دکمه‌ی کوچک می‌روند تا صفحه شلوغ نشود.
 * trigger اختیاری است (مثلاً «+» بالای هر روز تقویم).
 */
export const OverflowMenu: React.FC<{
  items: OverflowMenuItem[];
  label?: string;
  trigger?: React.ReactNode;
  size?: 'sm' | 'md';
  align?: 'start' | 'end';
  className?: string;
}> = ({ items, label = 'کارهای بیشتر', trigger, size = 'md', align = 'end', className = '' }) => {
  const [open, setOpen] = useState(false);
  useEscapeKey(() => setOpen(false), open);
  if (items.length === 0) return null;
  const box = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  return (
    <div className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`${box} rounded-lg border border-line text-ink-2 hover:text-ink hover:bg-raised transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
      >
        {trigger ?? <MoreHorizontal className="w-4 h-4" />}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className={`absolute z-40 top-full mt-1 min-w-[200px] rounded-xl border border-line-strong bg-surface p-1 shadow-xl ${
              align === 'end' ? 'end-0' : 'start-0'
            }`}
          >
            {items.map((it) => (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  it.onClick();
                }}
                className={`w-full min-h-[40px] px-3 rounded-lg text-start text-sm flex items-center gap-2 transition-colors cursor-pointer hover:bg-raised ${
                  it.danger ? 'text-rose-700 dark:text-[#EE8C7E]' : 'text-ink'
                }`}
              >
                {it.icon && <span className="text-ink-3 shrink-0">{it.icon}</span>}
                {it.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
