import React from 'react';
import type { User } from '../../types';
import { getNavSections, BADGE_TONE_CLASS, formatBadge, type ManagerTab, type NavCounts } from './navConfig';
import { LOGO_GOLD } from '../../assets/logo';
import { getDisplayName } from '../../utils/technicianName';
import { getUserDisplayTitle } from '../../utils/roleLabels';

interface Props extends NavCounts {
  activeTab: ManagerTab;
  onSelectTab: (tab: ManagerTab) => void;
  userRole?: string;
  currentUser?: User;
  onGoHome?: () => void;
}

/**
 * منوی کنار دسکتاپ (lg به بالا): تمام‌قد سمت راست، لوگو بالا و کاربر پایین — ساخته‌شده از navConfig.
 * پهنای 248px با lg:pr-[248px] روی ریشه‌ی App هماهنگ است.
 */
export const Sidebar: React.FC<Props> = ({ activeTab, onSelectTab, userRole, currentUser, onGoHome, ...counts }) => {
  const sections = getNavSections(userRole, counts);

  return (
    <aside
      aria-label="منوی اصلی مدیریت"
      className="hidden lg:flex flex-col fixed inset-y-0 right-0 z-40 w-[248px] border-l border-line bg-sunken/80 backdrop-blur-xl px-3.5 pt-5 pb-4"
    >
      <button
        type="button"
        onClick={onGoHome}
        className="flex items-center gap-3 px-2 pb-6 text-right cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <img src={LOGO_GOLD} alt="" className="w-10 h-10 object-contain shrink-0" />
        <span className="min-w-0">
          <span className="block text-[17px] font-semibold gold-text leading-7">گالری طلایی</span>
          <span className="block text-[11.5px] text-ink-3">عملیات و کنترل کیفیت</span>
        </span>
      </button>

      <nav className="space-y-5 overflow-y-auto no-scrollbar grow -mx-1 px-1">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 pb-1 text-xs font-medium text-ink-3">{section.title}</div>
            {section.items.map((item) => {
              const Icon = item.icon;
              const isSelected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`relative w-full flex items-center justify-between gap-2 px-3 h-11 rounded-xl text-[14px] transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    isSelected
                      ? 'bg-raised text-ink font-medium shadow-[inset_-2px_0_0_var(--color-brand)]'
                      : 'text-ink-2 font-medium hover:text-ink hover:bg-raised'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${isSelected ? 'text-ink' : 'text-ink-3'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badgeTone && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold flex items-center justify-center tabular-nums ${BADGE_TONE_CLASS[item.badgeTone]}`}
                    >
                      {formatBadge(item.badge)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {currentUser && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5">
          <span className="size-9 rounded-full bg-brand/15 text-brand-ink border border-brand/30 flex items-center justify-center text-[13px] font-semibold shrink-0">
            {getDisplayName(currentUser.name).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('‌')}
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold text-ink truncate">{getDisplayName(currentUser.name)}</span>
            <span className="block text-[11.5px] text-ink-3 truncate">{getUserDisplayTitle(currentUser)}</span>
          </span>
        </div>
      )}
    </aside>
  );
};
