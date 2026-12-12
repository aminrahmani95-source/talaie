import React, { useMemo } from 'react';
import {
  AlertOctagon,
  CalendarPlus,
  ClipboardList,
  ExternalLink,
  Images,
  Layers,
  MapPin,
  Maximize2,
  Pencil,
  Phone,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type { MaterialRequest, Project, Ticket, User } from '../../types';
import type { ProjectWorkspaceTab } from '../admin/ProjectManagerSheet';
import { buildProjectDetail } from '../../utils/projectDetail';
import { getNextStep } from '../../utils/nextStep';
import { formatJalali, toPersianDigits } from '../../utils/jalali';
import { formatProductCounts, projectProductCounts } from '../../utils/productCounts';
import { getDisplayName } from '../../utils/technicianName';
import { getProjectPhaseNumber, getProjectTotalPhases } from '../../utils/workPhases';
import { collectReferralLetters } from '../../utils/referralLetters';
import { continueLabel, type ContinueMode } from '../../utils/continueWork';
import { StatusPill } from '../ui/StatusPill';
import { EventTimeline } from './EventTimeline';

export interface ProjectQuickActions {
  onOpen: (project: Project, tab?: ProjectWorkspaceTab) => void;
  onEdit?: (project: Project) => void;
  continueModeOf?: (project: Project) => ContinueMode | null;
  onContinue?: (project: Project) => void;
  onOpenCertificate?: (project: Project) => void;
}

interface Props extends ProjectQuickActions {
  project: Project;
  tickets: Ticket[];
  materialRequests?: MaterialRequest[];
  users?: User[];
}

const NEXT_TONE = {
  danger: 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100',
  info: 'border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-100',
  ok: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100',
} as const;

const OPEN_TONE: Record<string, string> = {
  bad: 'border-rose-500',
  warn: 'border-amber-500',
  ok: 'border-emerald-500',
  info: 'border-line-strong',
};

/**
 * خلاصه‌ی یک پروژه کنار فهرست: قدم بعدی، «ادامه کار»، کارهای باز، آخرین رویدادها و میان‌برهای
 * همه‌ی بخش‌های صفحه‌ی کامل پروژه — بدون این‌که از فهرست بیرون بروید.
 */
export const ProjectQuickPanel: React.FC<Props> = ({
  project: p,
  tickets,
  materialRequests,
  users,
  onOpen,
  onEdit,
  continueModeOf,
  onContinue,
  onOpenCertificate,
}) => {
  const detail = useMemo(
    () => buildProjectDetail(p, { tickets, materialRequests, users, audience: 'MANAGER' }),
    [p, tickets, materialRequests, users]
  );
  const next = getNextStep(p);
  const mode = continueModeOf?.(p) || null;
  const lettersCount = useMemo(() => collectReferralLetters([p], tickets, p.id).length, [p, tickets]);
  const openTickets = tickets.filter((t) => t.projectId === p.id && t.status === 'OPEN').length;
  const allTickets = tickets.filter((t) => t.projectId === p.id).length;
  const phone = (p.customerPhone || '').trim();
  const totalPhases = getProjectTotalPhases(p);
  const lead = users?.find((u) => u.id === p.leadTechnicianId)?.name;
  const qcRelevant = p.status === 'COMPLETED' || p.qcStatus !== 'NOT_STARTED' || (p.qcDefects || []).length > 0;

  const nextAction =
    next.action === 'STUCK'
      ? () => onOpen(p, 'issues')
      : next.action === 'QC'
        ? () => onOpen(p, 'qc')
        : next.action === 'EDIT' && onEdit
          ? () => onEdit(p)
          : next.action === 'CERT' && onOpenCertificate
            ? () => onOpenCertificate(p)
            : undefined;

  const shortcuts: { id: string; label: string; icon: React.ReactNode; badge?: number; onClick: () => void; hidden?: boolean }[] = [
    {
      id: 'issues',
      label: 'تیکت‌ها و نامه‌ها',
      icon: <AlertOctagon className="w-4 h-4" />,
      badge: openTickets || undefined,
      onClick: () => onOpen(p, 'issues'),
    },
    { id: 'qc', label: 'کنترل کیفیت', icon: <ShieldCheck className="w-4 h-4" />, onClick: () => onOpen(p, 'qc'), hidden: !qcRelevant },
    { id: 'info', label: 'برنامه و اقلام', icon: <Layers className="w-4 h-4" />, onClick: () => onOpen(p, 'info') },
    { id: 'docs', label: 'عکس و مدارک', icon: <Images className="w-4 h-4" />, onClick: () => onOpen(p, 'docs') },
    { id: 'history', label: 'سابقه', icon: <ClipboardList className="w-4 h-4" />, onClick: () => onOpen(p, 'history') },
    {
      id: 'cert',
      label: 'شناسنامه',
      icon: <Printer className="w-4 h-4" />,
      onClick: () => onOpenCertificate?.(p),
      hidden: !onOpenCertificate || p.qcStatus !== 'APPROVED',
    },
  ];

  const facts: [string, React.ReactNode][] = [
    ['تاریخ', <span key="d" className="tabular-nums">{formatJalali(p.scheduledDate)}{p.scheduledTime ? ` · ${p.scheduledTime}` : ''}</span>],
    ['اکیپ', p.assignedTeamName || '—'],
    ['سرپرست', lead ? getDisplayName(lead) : '—'],
    ['اقلام', formatProductCounts(projectProductCounts(p)) || '—'],
    ['کارشناس فروش', getDisplayName(p.salesRepName) || '—'],
    ['تیکت و نامه', `${toPersianDigits(allTickets)} تیکت${openTickets ? ` (${toPersianDigits(openTickets)} باز)` : ''} · ${toPersianDigits(lettersCount)} نامه`],
  ];
  if (totalPhases > 1) facts.push(['مرحله', `${toPersianDigits(getProjectPhaseNumber(p))} از ${toPersianDigits(totalPhases)}`]);

  return (
    <div className="space-y-4">
      {/* سربرگ */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span dir="ltr" className="font-mono text-[12px] font-black text-brand-ink bg-brand/10 border border-brand/30 rounded px-1.5 py-0.5">
            {p.code}
          </span>
          <StatusPill status={p.status} />
          {p.qcStatus !== 'NOT_STARTED' && <StatusPill status={p.status} qcStatus={p.qcStatus} />}
        </div>
        <h2 className="text-lg sm:text-xl font-black text-ink leading-8 break-words">{p.title}</h2>
        <div className="text-[12.5px] text-ink-2 leading-6">
          {[p.customerName && p.customerName !== p.title ? p.customerName : null, p.address].filter(Boolean).join(' · ')}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface text-xs font-bold text-ink hover:border-brand/60"
            >
              <Phone className="w-3.5 h-3.5" /> <span dir="ltr">{phone}</span>
            </a>
          )}
          {p.locationUrl && (
            <a
              href={p.locationUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-surface text-xs font-bold text-ink hover:border-brand/60"
            >
              <MapPin className="w-3.5 h-3.5" /> مسیریابی <ExternalLink className="w-3 h-3 text-ink-3" />
            </a>
          )}
        </div>
      </div>

      {/* اقدام اصلی */}
      {mode && onContinue && (
        <button
          type="button"
          onClick={() => onContinue(p)}
          className="w-full min-h-[52px] rounded-xl bg-brand text-on-brand font-black text-[15px] inline-flex items-center justify-center gap-2 shadow-sm hover:brightness-105 cursor-pointer"
        >
          <CalendarPlus className="w-5 h-5" />
          {continueLabel(p, mode)}
        </button>
      )}
      {mode === 'QC_THEN_CONTINUE' && (
        <p className="-mt-2 text-[11.5px] text-ink-3 text-center">فرم QC باز می‌شود؛ بعد از تأیید، پنجره‌ی ادامه‌ی کار خودکار می‌آید.</p>
      )}

      {/* قدم بعدی */}
      {!(next.action === 'NONE' && next.tone === 'info') && (
        <div className={`rounded-xl border px-3.5 py-3 flex items-center gap-2.5 ${NEXT_TONE[next.tone]}`}>
          <div className="min-w-0 grow">
            <div className="text-[11.5px] font-bold opacity-75">قدم بعدی</div>
            <div className="text-sm font-bold leading-6">{next.text}</div>
          </div>
          {nextAction && next.actionLabel && (
            <button
              type="button"
              onClick={nextAction}
              className="shrink-0 h-9 px-3 rounded-lg bg-surface/80 border border-current/30 text-xs font-black cursor-pointer hover:bg-surface"
            >
              {next.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* میان‌برها */}
      <div className="grid grid-cols-3 gap-2">
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(p)}
            className="flex flex-col items-center justify-center gap-1 min-h-[64px] rounded-xl border border-line bg-surface text-[12px] font-bold text-ink hover:border-brand/60 cursor-pointer"
          >
            <Pencil className="w-4 h-4 text-brand-ink" />
            ویرایش
          </button>
        )}
        {shortcuts
          .filter((s) => !s.hidden)
          .map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={s.onClick}
              className="relative flex flex-col items-center justify-center gap-1 min-h-[64px] rounded-xl border border-line bg-surface text-[12px] font-bold text-ink hover:border-brand/60 cursor-pointer"
            >
              <span className="text-brand-ink">{s.icon}</span>
              {s.label}
              {s.badge ? (
                <span className="absolute top-1.5 left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10.5px] font-black leading-[18px] tabular-nums">
                  {toPersianDigits(s.badge)}
                </span>
              ) : null}
            </button>
          ))}
      </div>

      {/* پیشرفت */}
      {detail.overallPercent !== null && (
        <div>
          <div className="flex items-center justify-between text-xs font-bold text-ink-2 mb-1">
            <span>پیشرفت اقلام</span>
            <span className="tabular-nums">{toPersianDigits(detail.overallPercent)}٪</span>
          </div>
          <div className="h-2 rounded-full bg-sunken overflow-hidden">
            <div className="h-full bg-brand rounded-full" style={{ width: `${Math.min(100, detail.overallPercent)}%` }} />
          </div>
        </div>
      )}

      {/* کارهای باز */}
      {detail.openItems.length > 0 && (
        <section className="space-y-1.5">
          <h3 className="text-xs font-black text-ink-2">کارهای باز ({toPersianDigits(detail.openItems.length)})</h3>
          <ul className="space-y-1.5">
            {detail.openItems.slice(0, 4).map((o, i) => (
              <li key={i} className={`rounded-lg bg-surface border border-line border-r-[3px] ${OPEN_TONE[o.tone]} px-3 py-2 text-[12.5px]`}>
                <div className="font-bold text-ink">{o.title}</div>
                {o.detail && <div className="text-ink-3 line-clamp-2">{o.detail}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* مشخصات */}
      <dl className="rounded-xl border border-line bg-surface divide-y divide-line text-[12.5px]">
        {facts.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-3 px-3 py-2">
            <dt className="text-ink-3 shrink-0">{k}</dt>
            <dd className="text-ink font-bold text-left">{v}</dd>
          </div>
        ))}
      </dl>

      {/* آخرین رویدادها */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black text-ink-2">آخرین رویدادها</h3>
          <button type="button" onClick={() => onOpen(p, 'history')} className="text-[12px] font-bold text-brand-ink cursor-pointer">
            همه
          </button>
        </div>
        <EventTimeline events={detail.events} limit={4} showPhase={totalPhases > 1} />
      </section>

      <button
        type="button"
        onClick={() => onOpen(p)}
        className="w-full min-h-[46px] rounded-xl border border-line-strong bg-raised text-ink font-black text-sm inline-flex items-center justify-center gap-2 hover:border-brand/60 cursor-pointer"
      >
        <Maximize2 className="w-4 h-4" />
        صفحه‌ی کامل پروژه
      </button>
    </div>
  );
};

export default ProjectQuickPanel;
