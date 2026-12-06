import React from 'react';

export interface SectionProps {
  title?: React.ReactNode;
  icon?: React.ReactNode;
  /** یک خط توضیح زیر عنوان */
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /** بدن بدون فاصله‌ی داخلی (برای فهرست‌ها و جدول‌ها) */
  flush?: boolean;
  id?: string;
}

/** کارت بخش با سربرگ یکسان در همه‌ی صفحه‌ها */
export const Section: React.FC<SectionProps> = ({ title, icon, description, actions, children, className = '', flush = false, id }) => (
  <section id={id} className={`rounded-[20px] border border-line bg-surface ${className}`}>
    {(title || actions) && (
      <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          {title && (
            <h2 className="flex items-center gap-2 text-[15px] font-black text-ink">
              {icon && <span className="text-brand-ink shrink-0">{icon}</span>}
              <span className="min-w-0">{title}</span>
            </h2>
          )}
          {description && <p className="text-[12px] text-ink-3 mt-1 leading-5">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </header>
    )}
    {children !== undefined && children !== null && children !== false && (
      <div className={flush ? '' : `px-5 pb-5 ${title || actions ? '' : 'pt-5'}`}>{children}</div>
    )}
  </section>
);
