import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronLeft,
  AlertOctagon,
  MessageSquareWarning,
  ShieldCheck,
  Users as UsersIcon,
  FolderOpen,
  CalendarPlus,
  MousePointerClick,
} from 'lucide-react';
import type { MaterialRequest, Project, Ticket, User } from '../../types';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import { formatProductCounts, projectProductCounts } from '../../utils/productCounts';
import { PROJECT_STATUS_LABELS } from '../../utils/projectsReport';
import { useToday } from '../../hooks/useToday';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import type { ProjectWorkspaceTab } from '../admin/ProjectManagerSheet';
import { Sheet } from '../ui/Sheet';
import { ProjectQuickPanel, type ProjectQuickActions } from './ProjectQuickPanel';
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

const FILTER_ORDER: ProjectFilter[] = ['ACTION', 'TODAY', 'STUCK', 'TICKETS', 'QC', 'CONTINUE', 'ACTIVE', 'PLANNED', 'DONE', 'ALL'];

export interface ProjectsBoardProps extends Partial<Omit<ProjectQuickActions, 'onOpen'>> {
  projects: Project[];
  tickets: Ticket[];
  materialRequests?: MaterialRequest[];
  users?: User[];
  initialFilter?: ProjectFilter;
  onOpenProject: (project: Project, tab?: ProjectWorkspaceTab) => void;
}

/**
 * «پروژه‌ها»: فهرست با فیلترهای کاری و یک پنل کنار فهرست.
 * با زدن هر پروژه، خلاصه، قدم بعدی، «ادامه کار» و میان‌بر همه‌ی بخش‌ها کنار فهرست باز می‌شود
 * (روی گوشی تمام‌صفحه)؛ صفحه‌ی کامل پروژه هم از همان پنل یک دکمه فاصله دارد.
 */
export const ProjectsBoard: React.FC<ProjectsBoardProps> = ({
  projects,
  tickets,
  materialRequests,
  users,
  initialFilter,
  onOpenProject,
  onEdit,
  continueModeOf,
  onContinue,
  onOpenCertificate,
}) => {
  const todayKey = useToday();
  const wide = useMediaQuery('(min-width: 1100px)');
  const [filter, setFilter] = useState<ProjectFilter>(initialFilter || 'ACTION');
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const showContinue = Boolean(continueModeOf && onContinue);
  const filters = FILTER_ORDER.filter((id) => id !== 'CONTINUE' || showContinue);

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
        if (filter === 'DONE' || filter === 'ALL' || filter === 'CONTINUE') return db.localeCompare(da);
        return da.localeCompare(db);
      });
  }, [rows, filter, team, query]);

  // صفحه‌ی پهن: همیشه یک پروژه در پنل باشد (اولی فهرست، اگر انتخاب‌شده از فیلتر بیرون رفت)
  const shownId = wide ? (list.some((r) => r.p.id === selectedId) ? selectedId : list[0]?.p.id || null) : selectedId;
  const selected = projects.find((p) => p.id === shownId) || null;
  const select = (p: Project) => {
    setSelectedId(p.id);
    if (!wide) setSheetOpen(true);
  };

  const panel = selected ? (
    <ProjectQuickPanel
      project={selected}
      tickets={tickets}
      materialRequests={materialRequests}
      users={users}
      onOpen={(p, tab) => {
        setSheetOpen(false);
        onOpenProject(p, tab);
      }}
      onEdit={
        onEdit
          ? (p) => {
              setSheetOpen(false);
              onEdit(p);
            }
          : undefined
      }
      continueModeOf={continueModeOf}
      onContinue={
        onContinue
          ? (p) => {
              setSheetOpen(false);
              onContinue(p);
            }
          : undefined
      }
      onOpenCertificate={
        onOpenCertificate
          ? (p) => {
              setSheetOpen(false);
              onOpenCertificate(p);
            }
          : undefined
      }
    />
  ) : null;

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="فیلتر پروژه‌ها" className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
        {filters.map((id) => {
          const isSel = filter === id;
          const urgent = (id === 'ACTION' || id === 'STUCK' || id === 'TICKETS') && counts[id] > 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isSel}
              onClick={() => setFilter(id)}
              className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[13px] font-bold border cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                isSel ? 'bg-brand text-on-brand border-brand' : 'bg-surface text-ink-2 border-line hover:text-ink hover:border-line-strong'
              }`}
            >
              {id === 'CONTINUE' && <CalendarPlus className="w-3.5 h-3.5" />}
              {PROJECT_FILTER_LABELS[id]}
              <span className={`tabular-nums text-[11.5px] ${isSel ? 'opacity-80' : urgent ? 'text-rose-600 dark:text-rose-400' : 'text-ink-3'}`}>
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

      {filter === 'CONTINUE' && (
        <p className="text-[12.5px] text-ink-2 rounded-lg bg-brand/10 border border-brand/30 px-3 py-2">
          کارهای تمام‌شده. با «ادامه کار» مرحله‌ی بعد در برنامه‌ی روزانه گذاشته می‌شود؛ کاری که هنوز منتظر QC است اول فرم QC
          را باز می‌کند و بعد از تأیید، خودکار به ادامه‌ی کار می‌رود.
        </p>
      )}

      <div className={wide ? 'grid grid-cols-[minmax(0,1fr)_minmax(380px,460px)] gap-4 items-start' : ''}>
        <div className="min-w-0 space-y-2">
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
                  <ProjectRow
                    project={p}
                    flags={f}
                    selected={wide && p.id === shownId}
                    onSelect={select}
                    onOpen={onOpenProject}
                    continueMode={continueModeOf?.(p) || null}
                    onContinue={onContinue}
                  />
                </li>
              ))}
            </ul>
          )}
          {list.length > 0 && <p className="text-[12px] text-ink-3 text-center tabular-nums">{toPersianDigits(list.length)} پروژه</p>}
        </div>

        {wide && (
          <aside className="sticky top-3 max-h-[calc(100vh-1.5rem)] overflow-y-auto rounded-2xl border border-line bg-surface/80 backdrop-blur p-4 shadow-sm">
            {panel || (
              <div className="py-16 text-center text-ink-3">
                <MousePointerClick className="w-8 h-8 mx-auto" />
                <p className="mt-2 text-sm font-bold">یک پروژه را از فهرست انتخاب کنید.</p>
              </div>
            )}
          </aside>
        )}
      </div>

      {!wide && selected && (
        <Sheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title={selected.code} subtitle={selected.title} size="full">
          {panel}
        </Sheet>
      )}
    </div>
  );
};

const ProjectRow: React.FC<{
  project: Project;
  flags: ProjectFlags;
  selected: boolean;
  onSelect: (p: Project) => void;
  onOpen: ProjectsBoardProps['onOpenProject'];
  continueMode: ReturnType<NonNullable<ProjectsBoardProps['continueModeOf']>> | null;
  onContinue?: (p: Project) => void;
}> = ({ project: p, flags: f, selected, onSelect, onOpen, continueMode, onContinue }) => {
  const products = formatProductCounts(projectProductCounts(p));
  const sub = [p.customerName && p.customerName !== p.title ? p.customerName : null, p.address].filter(Boolean).join(' · ');
  return (
    <div
      className={`flex items-stretch transition-colors ${
        selected ? 'bg-brand/10 shadow-[inset_-3px_0_0_0_var(--color-brand)]' : 'hover:bg-hover'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(p)}
        aria-current={selected ? 'true' : undefined}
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
        {continueMode === 'CONTINUE' && onContinue && (
          <button
            type="button"
            onClick={() => onContinue(p)}
            title="ادامه کار در برنامه‌ی روزانه"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11.5px] font-bold cursor-pointer hover:bg-emerald-500/20"
          >
            <CalendarPlus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">ادامه کار</span>
          </button>
        )}
        <ChevronLeft className="w-4 h-4 text-ink-3 hidden sm:block" aria-hidden />
      </span>
    </div>
  );
};
