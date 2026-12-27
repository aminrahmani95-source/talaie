import React, { useMemo, useState } from 'react';
import { CalendarPlus, PauseCircle, Search } from 'lucide-react';
import type { Project } from '../../types';
import { Sheet } from '../ui/Sheet';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import { continueLabel, type ContinueMode } from '../../utils/continueWork';
import { getProjectPhaseNumber } from '../../utils/workPhases';

interface Props {
  projects: Project[];
  continueModeOf: (p: Project) => ContinueMode | null;
  /** روزی که در تقویم انتخاب شد (برای عنوان) */
  dateKey?: string;
  teamName?: string;
  onPick: (p: Project) => void;
  onClose: () => void;
}

type PickerItem =
  | { kind: 'PAUSED'; p: Project }
  | { kind: 'COMPLETED'; p: Project; mode: ContinueMode };

/** از تقویم نصب: کدام کار نیمه‌کاره یا تمام‌شده در این روز ادامه پیدا کند؟ */
export const ContinuePickerModal: React.FC<Props> = ({ projects, continueModeOf, dateKey, teamName, onPick, onClose }) => {
  const [q, setQ] = useState('');
  const list = useMemo<PickerItem[]>(() => {
    const s = q.trim();
    const matchesQuery = (p: Project) =>
      !s || [p.code, p.title, p.customerName, p.address, p.assignedTeamName].some((v) => (v || '').includes(s));

    const pausedItems: PickerItem[] = projects
      .filter((p) => p.status === 'PAUSED' && matchesQuery(p))
      .sort((a, b) => (b.updatedAt || b.scheduledDate || '').localeCompare(a.updatedAt || a.scheduledDate || ''))
      .map((p) => ({ kind: 'PAUSED', p }));

    const completedItems: PickerItem[] = projects
      .filter((p) => p.status === 'COMPLETED' && matchesQuery(p))
      .map((p) => ({ kind: 'COMPLETED' as const, p, mode: continueModeOf(p) }))
      .filter((x): x is { kind: 'COMPLETED'; p: Project; mode: ContinueMode } => Boolean(x.mode))
      .sort((a, b) => (b.p.completedAt || b.p.scheduledDate || '').localeCompare(a.p.completedAt || a.p.scheduledDate || ''));

    return [...pausedItems, ...completedItems];
  }, [projects, continueModeOf, q]);

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="ادامه‌ی کار پروژه (نیمه‌کاره یا تمام‌شده)"
      subtitle={[dateKey ? `برای ${formatJalali(dateKey)}` : '', teamName || ''].filter(Boolean).join(' · ') || undefined}
      size="lg"
    >
      <div className="space-y-3">
        <label className="relative block">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجوی کد، کارفرما یا نشانی"
            className="w-full min-h-[44px] pr-9 pl-3 rounded-lg border border-line bg-surface text-sm"
          />
        </label>
        {list.length === 0 ? (
          <p className="text-sm text-ink-3 text-center py-8">کار نیمه‌کاره یا تمام‌شده‌ای برای ادامه پیدا نشد.</p>
        ) : (
          <ul className="rounded-xl border border-line divide-y divide-line overflow-hidden">
            {list.map((item) => {
              const { p } = item;
              if (item.kind === 'PAUSED') {
                return (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2.5 bg-indigo-500/[0.06]">
                    <div className="min-w-0 grow">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span dir="ltr" className="font-mono text-[12px] font-black text-brand-ink">{p.code}</span>
                        <span className="text-sm font-bold text-ink truncate">{p.title}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                          <PauseCircle className="w-3 h-3" />
                          نیمه‌کاره (ادامه دارد)
                        </span>
                      </div>
                      <div className="text-[12px] text-ink-3 truncate mt-0.5">
                        آخرین روز ثبت‌شده: {formatJalali(p.endDate || p.scheduledDate)}
                        {p.assignedTeamName ? ` · ${p.assignedTeamName}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPick(p)}
                      className="shrink-0 min-h-[40px] px-3 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      <CalendarPlus className="w-4 h-4" />
                      افزودن به برنامه
                    </button>
                  </li>
                );
              }
              return (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2.5 bg-surface">
                  <div className="min-w-0 grow">
                    <div className="flex items-baseline gap-2">
                      <span dir="ltr" className="font-mono text-[12px] font-black text-brand-ink">{p.code}</span>
                      <span className="text-sm font-bold text-ink truncate">{p.title}</span>
                    </div>
                    <div className="text-[12px] text-ink-3 truncate">
                      پایان مرحله‌ی {toPersianDigits(getProjectPhaseNumber(p))}: {formatJalali(p.completedAt || p.scheduledDate)}
                      {p.assignedTeamName ? ` · ${p.assignedTeamName}` : ''}
                      {item.mode === 'QC_THEN_CONTINUE' ? ' · منتظر QC' : ' · QC ✓'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPick(p)}
                    className={`shrink-0 min-h-[40px] px-3 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
                      item.mode === 'CONTINUE' ? 'bg-brand text-on-brand' : 'border border-brand/50 text-brand-ink'
                    }`}
                  >
                    <CalendarPlus className="w-4 h-4" />
                    {continueLabel(p, item.mode)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
};

export default ContinuePickerModal;
