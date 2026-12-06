import React, { useMemo, useState } from 'react';
import { ChevronLeft, ClipboardList, Search, Send } from 'lucide-react';
import type { MaterialRequest, Project, SalesProjectBooking, Ticket, User } from '../../types';
import { buildProjectDetail, isProjectForSalesRep } from '../../utils/projectDetail';
import { PROJECT_STATUS_LABELS } from '../../utils/projectsReport';
import { formatJalali } from '../../utils/jalali';
import { getDisplayName } from '../../utils/technicianName';
import { ProjectDetailReport } from '../common/ProjectDetailReport';
import { EmptyState } from '../ui/EmptyState';

interface Props {
  currentUser: User;
  projects: Project[];
  tickets: Ticket[];
  materialRequests: MaterialRequest[];
  users: User[];
  bookings: SalesProjectBooking[];
}

type Filter = 'ACTIVE' | 'DONE' | 'ALL';

/**
 * کارتابل «پروژه‌های من» کارشناس فروش: پروژه‌هایی که خودش ثبت کرده + پروژه‌هایی که مدیر به او ارجاع داده.
 * با زدن هر پروژه، گزارش کامل مرحله‌به‌مرحله (بدون موارد داخلی) باز می‌شود و PDF می‌گیرد.
 */
export const MySalesProjects: React.FC<Props> = ({ currentUser, projects, tickets, materialRequests, users, bookings }) => {
  const [filter, setFilter] = useState<Filter>('ACTIVE');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const bookingProjectIds = useMemo(
    () =>
      new Set(
        bookings
          .filter((b) => b.salesRepId === currentUser.id && b.convertedToProjectId)
          .map((b) => b.convertedToProjectId as string)
      ),
    [bookings, currentUser.id]
  );

  const mine = useMemo(
    () =>
      projects
        .filter((p) => p.status !== 'CANCELLED' && isProjectForSalesRep(p, currentUser, bookingProjectIds))
        .map((p) => {
          const detail = buildProjectDetail(p, { tickets, materialRequests, users, audience: 'SALES' });
          const share = (p.salesShares || []).find((s) => s.userId === currentUser.id);
          const done = p.status === 'COMPLETED' && p.qcStatus === 'APPROVED';
          const attention = detail.openItems.filter((o) => o.tone === 'bad' || o.tone === 'warn').length;
          return { p, detail, share, done, attention };
        })
        .sort((a, b) => b.attention - a.attention || (b.p.updatedAt || '').localeCompare(a.p.updatedAt || '')),
    [projects, tickets, materialRequests, users, currentUser, bookingProjectIds]
  );

  const shown = mine.filter((x) => {
    if (filter === 'ACTIVE' && x.done) return false;
    if (filter === 'DONE' && !x.done) return false;
    const s = q.trim();
    if (!s) return true;
    return [x.p.code, x.p.title, x.p.customerName, x.p.address].some((v) => (v || '').includes(s));
  });
  const opened = mine.find((x) => x.p.id === openId)?.p;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex items-center gap-1 p-1 rounded-xl bg-sunken border border-line">
          {(
            [
              ['ACTIVE', 'در جریان', mine.filter((x) => !x.done).length],
              ['DONE', 'تمام‌شده', mine.filter((x) => x.done).length],
              ['ALL', 'همه', mine.length],
            ] as const
          ).map(([k, label, n]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => setFilter(k)}
              className={`px-3 min-h-[36px] rounded-lg text-xs font-bold ${filter === k ? 'bg-surface text-ink border border-line shadow-sm' : 'text-ink-2'}`}
            >
              {label} <span className="tabular-nums text-ink-3">{n}</span>
            </button>
          ))}
        </div>
        <label className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجوی کد، نام کارفرما یا نشانی"
            className="w-full min-h-[44px] pr-9 pl-3 rounded-lg border border-line bg-surface text-sm"
          />
        </label>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={mine.length === 0 ? 'هنوز پروژه‌ای در کارتابل شما نیست' : 'پروژه‌ای با این فیلتر نیست'}
          description="پروژه‌هایی که ثبت می‌کنید، بعد از رفتن به برنامه‌ی نصب این‌جا می‌آیند؛ پروژه‌هایی که مدیر برایتان ارجاع می‌دهد هم همین‌جاست."
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {shown.map(({ p, detail, share, done, attention }) => {
            const top = detail.openItems[0];
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setOpenId(p.id)}
                className="text-right rounded-xl border border-line bg-surface p-3.5 hover:border-brand/60 transition space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black text-brand-ink">{p.code}</span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                      done
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                        : p.status === 'STUCK'
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                          : 'bg-raised text-ink-2 border-line'
                    }`}
                  >
                    {done ? 'تمام و تأییدشده' : PROJECT_STATUS_LABELS[p.status] || p.status}
                  </span>
                </div>
                <div>
                  <div className="font-bold text-sm text-ink line-clamp-1">{p.title}</div>
                  <div className="text-xs text-ink-3 line-clamp-1">
                    {p.customerName && p.customerName !== p.title ? `${p.customerName} · ` : ''}
                    نصب: {formatJalali(p.scheduledDate)}
                    {detail.phases.length > 1 ? ` · مرحله‌ی ${p.currentPhase || detail.phases.length}` : ''}
                    {detail.overallPercent !== null ? ` · پیشرفت ${detail.overallPercent}٪` : ''}
                  </div>
                </div>
                {!done && top && (
                  <div
                    className={`text-xs rounded-md px-2.5 py-1.5 line-clamp-2 ${
                      top.tone === 'bad'
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : top.tone === 'warn'
                          ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          : 'bg-sunken text-ink-2'
                    }`}
                  >
                    {top.title}
                    {attention > 1 ? ` (+${attention - 1} مورد دیگر)` : ''}
                  </div>
                )}
                {share && (
                  <div className="text-[11px] text-brand-ink flex items-start gap-1.5">
                    <Send className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      ارجاع از {share.byUserName || 'مدیر'}
                      {share.note ? `: «${share.note}»` : ''}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] text-ink-3">
                  <span className="inline-flex items-center gap-1">
                    <ClipboardList className="w-3.5 h-3.5" /> گزارش کامل
                  </span>
                  <ChevronLeft className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {opened && (
        <ProjectDetailReport
          project={opened}
          tickets={tickets}
          materialRequests={materialRequests}
          users={users}
          audience="SALES"
          currentUserName={getDisplayName(currentUser.name)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
};

export default MySalesProjects;
