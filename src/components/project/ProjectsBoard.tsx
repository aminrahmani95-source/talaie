import React, { useMemo, useState } from 'react';
import { Search, ChevronLeft, FolderOpen, X } from 'lucide-react';
import type { Project, Ticket } from '../../types';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import { useToday } from '../../hooks/useToday';
import {
  PROJECT_FILTER_LABELS,
  matchesFilter,
  openTicketsByProject,
  projectFlags,
  urgencyRank,
  type ProjectFilter,
  type ProjectFlags,
} from './projectFilters';

/** چهار زبانه‌ی ساده به‌جای نُه فیلتر */
type Tab = 'ACTION' | 'CURRENT' | 'DONE' | 'ALL';
const TABS: { id: Tab; label: string }[] = [
  { id: 'ACTION', label: 'نیاز به اقدام' },
  { id: 'CURRENT', label: 'جاری' },
  { id: 'DONE', label: 'تمام‌شده' },
  { id: 'ALL', label: 'همه' },
];

/** فیلترهای قدیمی (از پیشخوان و اعلان‌ها) → زبانه + یک فیلتر باریک‌تر که می‌شود برداشت */
function fromInitial(f?: ProjectFilter): { tab: Tab; narrow: ProjectFilter | null } {
  switch (f) {
    case 'STUCK':
    case 'TICKETS':
    case 'QC':
      return { tab: 'ACTION', narrow: f };
    case 'TODAY':
    case 'ACTIVE':
    case 'PLANNED':
      return { tab: 'CURRENT', narrow: f };
    case 'DONE':
      return { tab: 'DONE', narrow: null };
    case 'ALL':
      return { tab: 'ALL', narrow: null };
    default:
      return { tab: 'ACTION', narrow: null };
  }
}

const isCurrent = (p: Project) => p.status !== 'COMPLETED' && p.status !== 'CANCELLED';
const inTab = (t: Tab, p: Project, f: ProjectFlags) =>
  t === 'ACTION' ? matchesFilter(p, f, 'ACTION') : t === 'CURRENT' ? isCurrent(p) : t === 'DONE' ? p.status === 'COMPLETED' : true;

/** یک برچسب، فقط مهم‌ترین چیزی که این پروژه لازم دارد */
function badgeOf(p: Project, f: ProjectFlags): { text: string; cls: string } {
  if (f.stuck) return { text: 'متوقف', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
  if (f.openTickets > 0) return { text: `${toPersianDigits(f.openTickets)} تیکت باز`, cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' };
  if (f.qcRejected) return { text: 'رد QC', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
  if (f.awaitingQc) return { text: 'منتظر QC', cls: 'bg-brand/15 text-brand-ink' };
  if (p.status === 'EN_ROUTE') return { text: 'در مسیر', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' };
  if (p.status === 'IN_PROGRESS') return { text: 'سر کار', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' };
  if (p.status === 'PAUSED') return { text: 'نیمه‌کاره', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' };
  if (f.today) return { text: 'امروز', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' };
  if (p.status === 'MEASUREMENT_PENDING') return { text: 'اندازه‌گیری', cls: 'bg-raised text-ink-2' };
  if (p.status === 'SCHEDULED') return { text: 'برنامه‌ریزی‌شده', cls: 'bg-raised text-ink-2' };
  if (p.status === 'COMPLETED') return { text: 'تمام‌شده', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
  return { text: 'لغوشده', cls: 'bg-raised text-ink-3' };
}

export interface ProjectsBoardProps {
  projects: Project[];
  tickets: Ticket[];
  initialFilter?: ProjectFilter;
  onOpenProject: (project: Project, tab?: 'issues' | 'qc') => void;
}

/** فهرست ساده‌ی پروژه‌ها: جستجو، چهار زبانه، هر پروژه یک ردیف با یک برچسب؛ با زدن ردیف صفحه‌ی پروژه باز می‌شود */
export const ProjectsBoard: React.FC<ProjectsBoardProps> = ({ projects, tickets, initialFilter, onOpenProject }) => {
  const todayKey = useToday();
  const init = fromInitial(initialFilter);
  const [tab, setTab] = useState<Tab>(init.tab);
  const [narrow, setNarrow] = useState<ProjectFilter | null>(init.narrow);
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('ALL');

  const ticketMap = useMemo(() => openTicketsByProject(tickets), [tickets]);
  const rows = useMemo(() => projects.map((p) => ({ p, f: projectFlags(p, ticketMap, todayKey) })), [projects, ticketMap, todayKey]);

  const counts = useMemo(() => {
    const c = { ACTION: 0, CURRENT: 0, DONE: 0, ALL: 0 } as Record<Tab, number>;
    for (const { p, f } of rows) for (const t of TABS) if (inTab(t.id, p, f)) c[t.id]++;
    return c;
  }, [rows]);

  const teams = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) if (p.assignedTeamId) m.set(p.assignedTeamId, p.assignedTeamName || 'اکیپ');
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fa'));
  }, [projects]);

  const q = query.trim().toLowerCase();
  // جستجو همیشه در همه‌ی پروژه‌هاست تا پیدا کردن هر پروژه یک قدم باشد
  const searching = q.length > 0;
  const list = useMemo(() => {
    const digits = q.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    return rows
      .filter(({ p, f }) => searching || inTab(tab, p, f))
      .filter(({ p, f }) => searching || !narrow || matchesFilter(p, f, narrow))
      .filter(({ p }) => team === 'ALL' || (team === 'NONE' ? !p.assignedTeamId : p.assignedTeamId === team))
      .filter(({ p }) => {
        if (!q) return true;
        const hay = [p.code, p.title, p.customerName, p.address, p.customerPhone, p.assignedTeamName, p.salesRepName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q) || hay.includes(digits);
      })
      .sort((a, b) => {
        if (tab === 'ACTION' && !searching) {
          const u = urgencyRank(a.f) - urgencyRank(b.f);
          if (u) return u;
        }
        const da = a.p.scheduledDate || '';
        const db = b.p.scheduledDate || '';
        // جاری: نزدیک‌ترین تاریخ بالا؛ بقیه: جدیدترین بالا
        return tab === 'CURRENT' && !searching ? da.localeCompare(db) : db.localeCompare(da);
      });
  }, [rows, tab, narrow, team, q, searching]);

  return (
    <div className="space-y-3">
      {/* جستجو: بزرگ و همیشه در همه‌ی پروژه‌ها */}
      <div className="flex gap-2">
        <label className="relative grow">
          <span className="sr-only">جستجوی پروژه</span>
          <Search className="w-5 h-5 text-ink-3 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی نام، کد، کارفرما، نشانی یا تلفن"
            className="w-full h-12 pr-11 pl-3 rounded-xl border border-line bg-surface text-[15px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
        </label>
        {teams.length > 1 && (
          <select
            aria-label="اکیپ"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="hidden sm:block h-12 w-44 px-2 rounded-xl border border-line bg-surface text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="ALL">همه‌ی اکیپ‌ها</option>
            {teams.map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
            <option value="NONE">بدون اکیپ</option>
          </select>
        )}
      </div>

      {/* چهار زبانه */}
      {!searching && (
        <div role="tablist" aria-label="دسته‌ی پروژه‌ها" className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-sunken border border-line">
          {TABS.map((t) => {
            const sel = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={sel}
                onClick={() => {
                  setTab(t.id);
                  setNarrow(null);
                }}
                className={`h-10 rounded-lg text-[13px] sm:text-sm font-bold transition cursor-pointer ${
                  sel ? 'bg-surface text-ink shadow-sm border border-line' : 'text-ink-2 hover:text-ink'
                }`}
              >
                {t.label}
                <span className={`mr-1 tabular-nums text-[12px] ${t.id === 'ACTION' && counts.ACTION > 0 && !sel ? 'text-rose-600 dark:text-rose-400' : 'text-ink-3'}`}>
                  {toPersianDigits(counts[t.id])}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* فیلتر باریک‌تری که از پیشخوان آمده؛ با ✕ برداشته می‌شود */}
      {!searching && narrow && (
        <button
          type="button"
          onClick={() => setNarrow(null)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-brand/15 text-brand-ink text-xs font-bold cursor-pointer"
        >
          فقط: {PROJECT_FILTER_LABELS[narrow]}
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {searching && (
        <p className="text-[12.5px] text-ink-3">
          {toPersianDigits(list.length)} نتیجه در همه‌ی پروژه‌ها
        </p>
      )}

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface py-12 px-4 text-center">
          <FolderOpen className="w-8 h-8 text-ink-3 mx-auto" />
          <p className="mt-2 text-sm font-bold text-ink">
            {searching ? 'پروژه‌ای با این جستجو پیدا نشد.' : tab === 'ACTION' ? 'کاری منتظر شما نیست.' : 'پروژه‌ای در این بخش نیست.'}
          </p>
        </div>
      ) : (
        <ul className="rounded-xl border border-line bg-surface divide-y divide-line overflow-hidden">
          {list.map(({ p, f }) => {
            const b = badgeOf(p, f);
            const target: 'issues' | 'qc' | undefined = f.stuck || f.openTickets > 0 ? 'issues' : f.awaitingQc || f.qcRejected ? 'qc' : undefined;
            const sub = [p.code, p.customerName && p.customerName !== p.title ? p.customerName : null, p.scheduledDate ? formatJalali(p.scheduledDate) : null, p.assignedTeamName]
              .filter(Boolean)
              .join(' · ');
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onOpenProject(p, target)}
                  className="w-full flex items-center gap-3 px-3.5 sm:px-4 py-3.5 text-right hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                >
                  <span className="min-w-0 grow">
                    <span className="block text-[15px] font-bold text-ink truncate">{p.title}</span>
                    <span className="block text-[12.5px] text-ink-3 truncate mt-0.5 tabular-nums">{sub}</span>
                  </span>
                  <span className={`shrink-0 px-2.5 py-1 rounded-full text-[12px] font-bold ${b.cls}`}>{b.text}</span>
                  <ChevronLeft className="w-4 h-4 text-ink-3 shrink-0" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > 0 && !searching && (
        <p className="text-[12px] text-ink-3 text-center tabular-nums">{toPersianDigits(list.length)} پروژه</p>
      )}
    </div>
  );
};
