import React, { useMemo, useState } from 'react';
import { Search, ChevronLeft, AlertOctagon, MessageSquareWarning, ShieldCheck, Users as UsersIcon, FolderOpen } from 'lucide-react';
import type { Project, Ticket } from '../../types';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import { formatProductCounts, projectProductCounts } from '../../utils/productCounts';
import { PROJECT_STATUS_LABELS } from '../../utils/projectsReport';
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

const STATUS_DOT: Record<string, string> = {
  MEASUREMENT_PENDING: 'bg-ink-3',
  SCHEDULED: 'bg-sky-500',
  EN_ROUTE: 'bg-sky-500',
  IN_PROGRESS: 'bg-amber-500',
  PAUSED: 'bg-amber-500',
  STUCK: 'bg-rose-500',
  COMPLETED: 'bg-emerald-500',
  CANCELLED: 'bg-line-strong',
};

const FILTER_ORDER: ProjectFilter[] = ['ACTION', 'TODAY', 'STUCK', 'TICKETS', 'QC', 'ACTIVE', 'PLANNED', 'DONE', 'ALL'];

export interface ProjectsBoardProps {
  projects: Project[];
  tickets: Ticket[];
  initialFilter?: ProjectFilter;
  onOpenProject: (project: Project, tab?: 'issues' | 'qc') => void;
}

/** فهرست همه‌ی پروژه‌ها با فیلترهای کاری؛ هر ردیف صفحه‌ی کامل همان پروژه را باز می‌کند */
export const ProjectsBoard: React.FC<ProjectsBoardProps> = ({ projects, tickets, initialFilter, onOpenProject }) => {
  const todayKey = useToday();
  const [filter, setFilter] = useState<ProjectFilter>(initialFilter || 'ACTION');
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('ALL');

  const ticketMap = useMemo(() => openTicketsByProject(tickets), [tickets]);
  const rows = useMemo(
    () => projects.map((p) => ({ p, f: projectFlags(p, ticketMap, todayKey) })),
    [projects, ticketMap, todayKey]
  );
  const counts = useMemo(() => {
    const c = {} as Record<ProjectFilter, number>;
    for (const id of FILTER_ORDER) c[id] = rows.filter((r) => matchesFilter(r.p, r.f, id)).length;
    return c;
  }, [rows]);
  const teams = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) if (p.assignedTeamId) m.set(p.assignedTeamId, p.assignedTeamName || 'اکیپ');
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fa'));
  }, [projects]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    return rows
      .filter(({ p, f }) => matchesFilter(p, f, filter))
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
        const u = urgencyRank(a.f) - urgencyRank(b.f);
        if (u) return u;
        const da = a.p.scheduledDate || '';
        const db = b.p.scheduledDate || '';
        // تمام‌شده‌ها: جدیدتر بالا؛ بقیه: نزدیک‌تر بالا
        if (filter === 'DONE' || filter === 'ALL') return db.localeCompare(da);
        return da.localeCompare(db);
      });
  }, [rows, filter, team, query]);

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="فیلتر پروژه‌ها" className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
        {FILTER_ORDER.map((id) => {
          const selected = filter === id;
          const urgent = (id === 'ACTION' || id === 'STUCK' || id === 'TICKETS') && counts[id] > 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setFilter(id)}
              className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[13px] font-bold border cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                selected ? 'bg-brand text-on-brand border-brand' : 'bg-surface text-ink-2 border-line hover:text-ink hover:border-line-strong'
              }`}
            >
              {PROJECT_FILTER_LABELS[id]}
              <span
                className={`tabular-nums text-[11.5px] ${
                  selected ? 'opacity-80' : urgent ? 'text-rose-600 dark:text-rose-400' : 'text-ink-3'
                }`}
              >
                {toPersianDigits(counts[id])}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <label className="relative grow">
          <span className="sr-only">جستجو</span>
          <Search className="w-4 h-4 text-ink-3 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی کد، کارفرما، نشانی یا تلفن"
            className="w-full h-10 pr-9 pl-3 rounded-lg border border-line bg-surface text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
        </label>
        <label className="relative sm:w-52">
          <span className="sr-only">اکیپ</span>
          <UsersIcon className="w-4 h-4 text-ink-3 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="w-full h-10 pr-9 pl-3 rounded-lg border border-line bg-surface text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="ALL">همه‌ی اکیپ‌ها</option>
            {teams.map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
            <option value="NONE">بدون اکیپ</option>
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface py-12 px-4 text-center">
          <FolderOpen className="w-8 h-8 text-ink-3 mx-auto" />
          <p className="mt-2 text-sm font-bold text-ink">
            {filter === 'ACTION' && !query ? 'کاری منتظر شما نیست.' : 'پروژه‌ای با این فیلتر نیست.'}
          </p>
        </div>
      ) : (
        <ul className="rounded-xl border border-line bg-surface divide-y divide-line overflow-hidden">
          {list.map(({ p, f }) => (
            <li key={p.id}>
              <ProjectRow project={p} flags={f} onOpen={onOpenProject} />
            </li>
          ))}
        </ul>
      )}
      {list.length > 0 && (
        <p className="text-[12px] text-ink-3 text-center tabular-nums">{toPersianDigits(list.length)} پروژه</p>
      )}
    </div>
  );
};

const ProjectRow: React.FC<{ project: Project; flags: ProjectFlags; onOpen: ProjectsBoardProps['onOpenProject'] }> = ({ project: p, flags: f, onOpen }) => {
  const products = formatProductCounts(projectProductCounts(p));
  const sub = [p.customerName && p.customerName !== p.title ? p.customerName : null, p.address].filter(Boolean).join(' · ');
  return (
    <div className="flex items-stretch hover:bg-hover transition-colors">
      <button
        type="button"
        onClick={() => onOpen(p)}
        className="grow min-w-0 flex items-center gap-3 px-3 sm:px-4 py-3 text-right cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[p.status] || 'bg-ink-3'}`} aria-hidden />
        <span className="min-w-0 grow">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span dir="ltr" className="font-mono text-[12px] font-black text-brand-ink">{p.code}</span>
            <span className="text-sm font-bold text-ink truncate max-w-full">{p.title}</span>
          </span>
          {sub && <span className="block text-[12px] text-ink-3 truncate mt-0.5">{sub}</span>}
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[12px] text-ink-2">
            <span>{PROJECT_STATUS_LABELS[p.status]}</span>
            {p.scheduledDate && <span className="tabular-nums">{formatJalali(p.scheduledDate)}</span>}
            {p.assignedTeamName && <span>{p.assignedTeamName}</span>}
            {products && <span className="hidden @min-[700px]:inline">{products}</span>}
          </span>
        </span>
      </button>
      <span className="flex items-center gap-1.5 pl-2 sm:pl-3 shrink-0">
        {f.stuck && (
          <button
            type="button"
            onClick={() => onOpen(p, 'issues')}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[11.5px] font-bold cursor-pointer hover:bg-rose-500/20"
          >
            <AlertOctagon className="w-3.5 h-3.5" /> متوقف
          </button>
        )}
        {f.openTickets > 0 && (
          <button
            type="button"
            onClick={() => onOpen(p, 'issues')}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11.5px] font-bold cursor-pointer hover:bg-amber-500/25"
          >
            <MessageSquareWarning className="w-3.5 h-3.5" /> {toPersianDigits(f.openTickets)}
            <span className="hidden sm:inline">تیکت</span>
          </button>
        )}
        {(f.awaitingQc || f.qcRejected) && (
          <button
            type="button"
            onClick={() => onOpen(p, 'qc')}
            className={`inline-flex items-center gap-1 h-7 px-2 rounded-full text-[11.5px] font-bold cursor-pointer ${
              f.qcRejected
                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                : 'bg-brand/15 text-brand-ink hover:bg-brand/25'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> {f.qcRejected ? 'رد QC' : 'QC'}
          </button>
        )}
        <ChevronLeft className="w-4 h-4 text-ink-3 hidden sm:block" aria-hidden />
      </span>
    </div>
  );
};
