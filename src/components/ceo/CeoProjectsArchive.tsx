import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  FileOutput,
  ChevronLeft,
  Phone,
  Calendar,
  MessageSquareText,
  Star,
  FolderOpen,
} from 'lucide-react';
import type { CeoDirective, Project, Ticket } from '../../types';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import {
  getCeoFriendlyStatus,
  searchCeoProjects,
  type CeoStatusTone,
} from '../../utils/ceoExecutive';
import { formatProductCounts, projectProductCounts } from '../../utils/productCounts';
import { extractProjectInstallationReports } from '../../utils/installationReport';

export type CeoProjectFilter = 'ALL' | 'IN_PROGRESS' | 'SCHEDULED' | 'APPROVED' | 'ATTENTION';

interface Props {
  projects: Project[];
  tickets: Ticket[];
  directives: CeoDirective[];
  initialFilter?: CeoProjectFilter;
  onOpenProject: (project: Project) => void;
  onExportReport: (project: Project) => void;
}

const TONE_BADGE: Record<CeoStatusTone, string> = {
  emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  brand: 'bg-brand/15 text-brand-ink border-brand/30',
  sky: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
  amber: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
  rose: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
  neutral: 'bg-raised text-ink-3 border-line',
};

export const CeoProjectsArchive: React.FC<Props> = ({
  projects,
  tickets,
  directives,
  initialFilter = 'ALL',
  onOpenProject,
  onExportReport,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CeoProjectFilter>(initialFilter);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== 'CANCELLED'),
    [projects]
  );

  const openTicketsByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tickets) {
      if (t.status === 'RESOLVED') continue;
      map.set(t.projectId, (map.get(t.projectId) || 0) + 1);
    }
    return map;
  }, [tickets]);

  const openDirectivesByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of directives) {
      if (d.resolvedAt) continue;
      map.set(d.projectId, (map.get(d.projectId) || 0) + 1);
    }
    return map;
  }, [directives]);

  const counts = useMemo(() => {
    const c = { ALL: activeProjects.length, IN_PROGRESS: 0, SCHEDULED: 0, APPROVED: 0, ATTENTION: 0 };
    for (const p of activeProjects) {
      const st = getCeoFriendlyStatus(p);
      if (st.group === 'IN_PROGRESS') c.IN_PROGRESS++;
      if (st.group === 'SCHEDULED') c.SCHEDULED++;
      if (st.group === 'APPROVED') c.APPROVED++;
      if (st.group === 'ATTENTION' || (openDirectivesByProject.get(p.id) || 0) > 0) {
        c.ATTENTION++;
      }
    }
    return c;
  }, [activeProjects, openDirectivesByProject]);

  const filteredProjects = useMemo(() => {
    const searched = searchCeoProjects(activeProjects, query);
    return searched
      .filter((p) => {
        if (filter === 'ALL') return true;
        const st = getCeoFriendlyStatus(p);
        if (filter === 'ATTENTION') {
          return st.group === 'ATTENTION' || (openDirectivesByProject.get(p.id) || 0) > 0;
        }
        return st.group === filter;
      })
      .sort((a, b) => {
        const da = a.scheduledDate || a.createdAt || '';
        const db = b.scheduledDate || b.createdAt || '';
        return db.localeCompare(da);
      });
  }, [activeProjects, query, filter, openDirectivesByProject]);

  const filterButtons: { id: CeoProjectFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'همه پروژه‌ها', count: counts.ALL },
    { id: 'IN_PROGRESS', label: 'در حال اجرا', count: counts.IN_PROGRESS },
    { id: 'SCHEDULED', label: 'برنامه‌ریزی‌شده', count: counts.SCHEDULED },
    { id: 'APPROVED', label: 'تکمیل و تأییدشده', count: counts.APPROVED },
    { id: 'ATTENTION', label: 'نیازمند پیگیری', count: counts.ATTENTION },
  ];

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">پرونده و آرشیو پروژه‌ها</h1>
          <p className="text-xs text-ink-3 mt-0.5">
            دسترسی کامل به جزئیات، عکس‌ها، گزارش‌های نصب، ثبت دستور پیگیری و خروجی رسمی برای کارفرما
          </p>
        </div>
      </div>

      {/* جستجو و فیلترهای ساده */}
      <div className="rounded-3xl border border-line bg-surface p-4 space-y-3.5 shadow-sm">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute right-3.5 h-4 w-4 text-brand-ink" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو بر اساس نام کارفرما، عنوان پروژه، کد، شماره تماس یا اکیپ..."
            aria-label="جستجو در پروژه‌ها"
            className="w-full rounded-2xl border border-line-strong bg-sunken py-3 pr-10 pl-10 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="پاک کردن جستجو"
              className="absolute left-3 rounded-lg p-1 text-ink-3 hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-brand bg-brand text-on-brand shadow-sm'
                    : 'border-line bg-sunken text-ink-2 hover:bg-hover hover:text-ink'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                    active ? 'bg-black/15 text-on-brand' : 'bg-raised text-ink-3'
                  }`}
                >
                  {toPersianDigits(btn.count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* فهرست پروژه‌ها */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface py-14 text-center space-y-2">
          <FolderOpen className="w-10 h-10 text-ink-3/50 mx-auto" />
          <p className="text-sm font-bold text-ink-2">پروژه‌ای با این فیلتر پیدا نشد</p>
          <p className="text-xs text-ink-3">فیلتر را روی «همه پروژه‌ها» بگذارید یا عبارت جستجو را تغییر دهید.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => {
            const st = getCeoFriendlyStatus(project);
            const openDirectives = openDirectivesByProject.get(project.id) || 0;
            const openTickets = openTicketsByProject.get(project.id) || 0;
            const productSummary = formatProductCounts(projectProductCounts(project));
            const reportCount = extractProjectInstallationReports(project).length;

            return (
              <article
                key={project.id}
                className="flex flex-col justify-between rounded-3xl border border-line bg-surface p-4 sm:p-5 hover:border-brand/40 transition shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(project)}
                  className="text-right cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-ink truncate">
                        {project.customerName || project.title}
                      </h2>
                      <p className="text-xs text-ink-2 mt-0.5 truncate">
                        {project.title}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${TONE_BADGE[st.tone]}`}>
                      {st.shortLabel}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-2">
                    <span className="rounded-lg bg-sunken border border-line px-2 py-0.5 font-mono text-brand-ink">
                      {project.code}
                    </span>
                    {project.scheduledDate && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-sunken border border-line px-2 py-0.5">
                        <Calendar className="w-3 h-3 text-ink-3" />
                        {formatJalali(project.scheduledDate)}
                      </span>
                    )}
                    {project.assignedTeamName && (
                      <span className="rounded-lg bg-sunken border border-line px-2 py-0.5">
                        {project.assignedTeamName}
                      </span>
                    )}
                    {reportCount > 0 && (
                      <span className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-emerald-400">
                        {toPersianDigits(reportCount)} گزارش نصب
                      </span>
                    )}
                  </div>

                  {productSummary && (
                    <p className="mt-2 text-xs text-ink-3 truncate">{productSummary}</p>
                  )}

                  {(openDirectives > 0 || openTickets > 0 || typeof project.customerSatisfaction === 'number') && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {openDirectives > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand/15 border border-brand/30 px-2.5 py-0.5 text-[11px] font-bold text-brand-ink">
                          <MessageSquareText className="w-3 h-3" />
                          {toPersianDigits(openDirectives)} دستور باز شما
                        </span>
                      )}
                      {openTickets > 0 && (
                        <span className="rounded-full bg-rose-500/10 border border-rose-500/25 px-2.5 py-0.5 text-[11px] font-bold text-rose-400">
                          {toPersianDigits(openTickets)} تیکت باز
                        </span>
                      )}
                      {typeof project.customerSatisfaction === 'number' && project.customerSatisfaction > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-400">
                          <Star className="w-3 h-3 fill-current" />
                          {toPersianDigits(project.customerSatisfaction)} از ۵
                        </span>
                      )}
                    </div>
                  )}
                </button>

                <div className="mt-4 pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
                  {project.customerPhone ? (
                    <a
                      href={`tel:${project.customerPhone}`}
                      className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-2 hover:text-emerald-400 transition"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{project.customerPhone}</span>
                    </a>
                  ) : (
                    <span className="text-[11px] text-ink-3">شماره تماس ثبت نشده</span>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onExportReport(project)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-brand/35 bg-brand/12 px-3 py-1.5 text-xs font-bold text-brand-ink hover:bg-brand/20 transition cursor-pointer"
                    >
                      <FileOutput className="w-3.5 h-3.5" />
                      <span>خروجی گزارش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProject(project)}
                      className="inline-flex items-center gap-1 rounded-xl bg-raised border border-line-strong px-3 py-1.5 text-xs font-bold text-ink hover:bg-hover transition cursor-pointer"
                    >
                      <span>پرونده کامل</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
