import React, { useMemo, useState } from 'react';
import { Search, FolderOpen, X } from 'lucide-react';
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

/** پنج زبانه‌ی روشن: نیاز به اقدام، منتظر QC، جاری، تمام‌شده، همه */
type Tab = 'ACTION' | 'QC' | 'CURRENT' | 'DONE' | 'ALL';
const TABS: { id: Tab; label: string }[] = [
  { id: 'ACTION', label: 'نیاز به اقدام' },
  { id: 'QC', label: 'منتظر QC' },
  { id: 'CURRENT', label: 'جاری' },
  { id: 'DONE', label: 'تمام‌شده' },
  { id: 'ALL', label: 'همه' },
];

/** فیلترهای قدیمی (از پیشخوان و اعلان‌ها) → زبانه + یک فیلتر باریک‌تر که می‌شود برداشت */
function fromInitial(f?: ProjectFilter): { tab: Tab; narrow: ProjectFilter | null } {
  switch (f) {
    case 'QC':
      return { tab: 'QC', narrow: null };
    case 'STUCK':
    case 'TICKETS':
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
  t === 'ACTION'
    ? matchesFilter(p, f, 'ACTION')
    : t === 'QC'
    ? f.awaitingQc || f.qcRejected
    : t === 'CURRENT'
    ? isCurrent(p)
    : t === 'DONE'
    ? p.status === 'COMPLETED'
    : true;

/** یک وضعیت، فقط مهم‌ترین چیزی که این پروژه لازم دارد؛ رنگ فقط در نقطه (و قرمز برای مشکل) */
const BAD = 'text-rose-700 dark:text-[#EE8C7E]';
function badgeOf(p: Project, f: ProjectFlags): { text: string; dot: string; bad?: boolean } {
  if (f.stuck) return { text: 'متوقف', dot: '#E0705F', bad: true };
  if (f.openTickets > 0) return { text: `${toPersianDigits(f.openTickets)} تیکت باز`, dot: '#D9A441' };
  if (f.qcRejected) return { text: 'رد QC', dot: '#E0705F', bad: true };
  if (f.awaitingQc) return { text: 'منتظر QC', dot: '#C9A45C' };
  if (p.status === 'EN_ROUTE') return { text: 'در مسیر', dot: '#D9A441' };
  if (p.status === 'IN_PROGRESS') return { text: 'سر کار', dot: '#D9A441' };
  if (p.status === 'PAUSED') return { text: 'نیمه‌کاره', dot: '#D9A441' };
  if (f.today) return { text: 'امروز', dot: '#7FA8D6' };
  if (p.status === 'MEASUREMENT_PENDING') return { text: 'اندازه‌گیری', dot: '#8F897B' };
  if (p.status === 'SCHEDULED') return { text: 'برنامه‌ریزی‌شده', dot: '#7FA8D6' };
  if (p.status === 'COMPLETED') return { text: 'تمام‌شده', dot: '#6FC29A' };
  return { text: 'لغوشده', dot: '#8F897B' };
}

const StatusCell: React.FC<{ b: ReturnType<typeof badgeOf> }> = ({ b }) => (
  <span className={`inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap ${b.bad ? BAD : 'text-ink-2'}`}>
    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: b.dot }} aria-hidden="true" />
    {b.text}
  </span>
);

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
    const c = { ACTION: 0, QC: 0, CURRENT: 0, DONE: 0, ALL: 0 } as Record<Tab, number>;
    for (const { p, f } of rows) for (const t of TABS) if (inTab(t.id, p, f)) c[t.id]++;
    return c;
  }, [rows]);

  const teams = useMemo(() => {
    const names = new Set<string>();
    for (const p of projects) {
      const n = p.assignedTeamName?.trim();
      if (n) names.add(n);
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'fa'));
  }, [projects]);

  const q = query.trim().toLowerCase();
  // جستجو همیشه در همه‌ی پروژه‌هاست تا پیدا کردن هر پروژه یک قدم باشد
  const searching = q.length > 0;
  const list = useMemo(() => {
    const digits = q.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    return rows
      .filter(({ p, f }) => searching || inTab(tab, p, f))
      .filter(({ p, f }) => searching || !narrow || matchesFilter(p, f, narrow))
      .filter(({ p }) => team === 'ALL' || (team === 'NONE' ? !p.assignedTeamName?.trim() : p.assignedTeamName?.trim() === team))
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
    <div className="@container space-y-3">
      {/* جستجو، چهار دسته و اکیپ: روی کامپیوتر در یک خط، روی گوشی زیر هم */}
      <div className="flex flex-col @min-[860px]:flex-row gap-2">
        <label className="relative grow">
          <span className="sr-only">جستجوی پروژه</span>
          <Search className="w-5 h-5 text-ink-3 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی نام، کد، کارفرما، نشانی یا تلفن"
            className="w-full h-11 ps-11 pe-3 rounded-xl border border-line bg-surface text-[15px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
        </label>
        {!searching && (
          <div role="tablist" aria-label="دسته‌ی پروژه‌ها" className="flex items-center gap-1 p-1 rounded-xl bg-sunken border border-line overflow-x-auto no-scrollbar shrink-0">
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
                  className={`h-9 px-3 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    sel ? 'bg-ink text-canvas' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {t.label}
                  <span
                    className={`ms-1 tabular-nums text-xs ${
                      sel
                        ? 'opacity-75'
                        : t.id === 'ACTION' && counts.ACTION > 0
                        ? BAD
                        : t.id === 'QC' && counts.QC > 0
                        ? 'text-brand-ink font-semibold'
                        : 'text-ink-3'
                    }`}
                  >
                    {toPersianDigits(counts[t.id])}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {teams.length > 1 && (
          <select
            aria-label="فیلتر اکیپ"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="h-11 @min-[860px]:w-48 px-3 py-0 leading-normal rounded-xl border border-line bg-surface text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand shrink-0"
          >
            <option value="ALL">همه‌ی اکیپ‌ها</option>
            {teams.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            <option value="NONE">بدون اکیپ</option>
          </select>
        )}
      </div>

      {/* فیلتر باریک‌تری که از پیشخوان آمده؛ با ✕ برداشته می‌شود */}
      {!searching && narrow && (
        <button
          type="button"
          onClick={() => setNarrow(null)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-raised border border-line-strong text-ink text-[13px] cursor-pointer"
        >
          فقط: {PROJECT_FILTER_LABELS[narrow]}
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {searching && (
        <p className="text-[13px] text-ink-3">
          {toPersianDigits(list.length)} نتیجه در همه‌ی پروژه‌ها
        </p>
      )}

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface py-12 px-4 text-center">
          <FolderOpen className="w-8 h-8 text-ink-3 mx-auto" />
          <p className="mt-2 text-sm text-ink-2">
            {searching ? 'پروژه‌ای با این جستجو پیدا نشد.' : tab === 'ACTION' ? 'کاری منتظر شما نیست.' : 'پروژه‌ای در این بخش نیست.'}
          </p>
        </div>
      ) : (
        <>
          {/* کامپیوتر: جدول با ستون‌های جدا */}
          <div className="hidden @min-[720px]:block rounded-2xl border border-line bg-surface overflow-hidden cv-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-ink-3 text-xs border-b border-line">
                  <th scope="col" className="text-start font-medium px-4 py-2.5 w-[31%]">پروژه</th>
                  <th scope="col" className="text-start font-medium px-3 py-2.5 w-[19%]">کارفرما</th>
                  <th scope="col" className="text-start font-medium px-3 py-2.5 w-[13%]">تاریخ نصب</th>
                  <th scope="col" className="text-start font-medium px-3 py-2.5 w-[22%]">اکیپ</th>
                  <th scope="col" className="text-start font-medium px-4 py-2.5 w-[15%]">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {list.map(({ p, f }) => {
                  const b = badgeOf(p, f);
                  const target: 'issues' | 'qc' | undefined = f.stuck || f.openTickets > 0 ? 'issues' : f.awaitingQc || f.qcRejected ? 'qc' : undefined;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => onOpenProject(p, target)}
                      className="border-b border-line last:border-b-0 hover:bg-hover transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 max-w-0 w-[34%]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProject(p, target);
                          }}
                          className="block w-full text-start cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <span className="block text-sm font-medium text-ink truncate">{p.title}</span>
                          <span className="block font-mono text-xs text-ink-3 mt-0.5">{p.code}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-ink-2 max-w-0 truncate">{p.customerName && p.customerName !== p.title ? p.customerName : '—'}</td>
                      <td className="px-3 py-3 text-ink-2 tabular-nums whitespace-nowrap">{p.scheduledDate ? formatJalali(p.scheduledDate) : '—'}</td>
                      <td className="px-3 py-3 text-ink-2 max-w-0 truncate">{p.assignedTeamName || 'بدون اکیپ'}</td>
                      <td className="px-4 py-3">
                        <StatusCell b={b} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* گوشی: فهرست ساده */}
          <ul className="@min-[720px]:hidden rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden cv-auto">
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
                    className="w-full flex items-center gap-3 px-3.5 py-3.5 text-start hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
                  >
                    <span className="min-w-0 grow">
                      <span className="block text-[15px] font-medium text-ink truncate">{p.title}</span>
                      <span className="block text-[13px] text-ink-3 truncate mt-0.5 tabular-nums">{sub}</span>
                    </span>
                    <StatusCell b={b} />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {list.length > 0 && !searching && (
        <p className="text-xs text-ink-3 text-center tabular-nums">{toPersianDigits(list.length)} پروژه</p>
      )}
    </div>
  );
};
