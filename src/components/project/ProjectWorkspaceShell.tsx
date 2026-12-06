import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { lockBodyScroll, unlockBodyScroll } from '../ui/Sheet';
import { TabBar, type TabBarItem } from '../ui/TabBar';

export interface ProjectWorkspaceShellProps<T extends string> {
  code: string;
  title: string;
  /** نشان وضعیت کنار عنوان */
  status?: React.ReactNode;
  /** یک خط مشخصات زیر عنوان (کارفرما، تاریخ، اکیپ) */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  banner?: React.ReactNode;
  tabs: TabBarItem<T>[];
  tab: T;
  onTab: (t: T) => void;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * صفحه‌ی کامل یک پروژه: همه‌ی کارهای پروژه (خلاصه، موانع، QC، مدارک، برنامه، سابقه) در یک جا.
 * تمام‌صفحه روی بقیه‌ی برنامه باز می‌شود و با «بازگشت» یا Esc بسته می‌شود.
 */
export function ProjectWorkspaceShell<T extends string>({
  code,
  title,
  status,
  meta,
  actions,
  banner,
  tabs,
  tab,
  onTab,
  onClose,
  children,
}: ProjectWorkspaceShellProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEscapeKey(onClose, true);
  useEffect(() => {
    lockBodyScroll();
    return unlockBodyScroll;
  }, []);
  // هر زبانه از بالا شروع شود
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [tab]);

  const view = (
    <div role="dialog" aria-modal="true" aria-labelledby="ws-title" className="fixed inset-0 z-40 app-bg flex flex-col animate-in fade-in duration-150">
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain @container">
        <header className="bg-surface/70 backdrop-blur-xl border-b border-line">
          <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4">
            <div className="flex items-start gap-2 sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                aria-label="بازگشت"
                className="shrink-0 w-10 h-10 -mr-1 rounded-lg flex items-center justify-center text-ink-2 hover:text-ink hover:bg-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
              <div className="min-w-0 grow pt-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span dir="ltr" className="font-mono text-[12px] font-black text-brand-ink bg-brand/10 border border-brand/30 rounded px-1.5 py-0.5">
                    {code}
                  </span>
                  {status}
                </div>
                <h1 id="ws-title" className="mt-1 text-xl sm:text-[24px] font-black text-ink leading-9 break-words">
                  {title}
                </h1>
                {meta && <div className="mt-0.5 text-[12.5px] text-ink-2 leading-6">{meta}</div>}
              </div>
              {actions && <div className="hidden @min-[700px]:flex items-center gap-2 shrink-0 pt-1">{actions}</div>}
            </div>
            {actions && <div className="@min-[700px]:hidden flex flex-wrap items-center gap-2 mt-3">{actions}</div>}
            <TabBar ariaLabel="بخش‌های پروژه" items={tabs} value={tab} onChange={onTab} className="mt-3 -mb-px border-b-0" />
          </div>
        </header>
        <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {banner}
          {children}
        </main>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(view, document.body) : view;
}
