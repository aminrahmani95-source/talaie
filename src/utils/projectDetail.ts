/**
 * گزارش کامل یک پروژه: همه‌ی رویدادها به ترتیب زمان، مراحل، پیشرفت اقلام و کارهای مانده.
 * برای مدیر QC همه‌چیز؛ برای کارشناس فروش بدون موارد داخلی
 * (امتیاز و یادداشت QC، ریشه‌یابی خطا، شرح ایرادهای کیفی، علت جابه‌جایی اکیپ، ارزیابی پرسنل).
 */
import type { MaterialRequest, Project, Ticket, User } from '../types';
import { formatJalali, formatJalaliDateTime } from './jalali';
import { MATERIAL_STATUS_LABELS } from './materialRequests';
import { calculateActivityProgress } from './planProgress';
import { formatProductCounts, projectProductCounts } from './productCounts';
import { PROJECT_STATUS_LABELS, STUCK_CATEGORY_LABELS } from './projectsReport';
import { ISSUE_CATEGORY_LABELS } from './sla';
import { getDisplayName } from './technicianName';
import { getAllProjectPhases, getCombinedProjectPhotos } from './workPhases';
import { isAwaitingSalesSignoff } from './salesSignoff';

export type ReportAudience = 'MANAGER' | 'SALES';
export type EventTone = 'info' | 'ok' | 'warn' | 'bad';

export interface DetailEvent {
  at: string;
  title: string;
  detail?: string;
  who?: string;
  tone: EventTone;
  phase?: number;
}

export interface OpenItem {
  title: string;
  detail?: string;
  tone: EventTone;
}

export interface ProjectDetail {
  summary: { label: string; value: string }[];
  phases: { number: number; label: string; dates: string; team: string; status: string; qc: string; isCurrent: boolean }[];
  activities: { title: string; done: number; planned: number; unit: string; percent: number }[];
  overallPercent: number | null;
  openItems: OpenItem[];
  events: DetailEvent[];
  counts: { ticketsOpen: number; ticketsClosed: number; stuck: number; beforePhotos: number; afterPhotos: number };
  beforePhotos: string[];
  afterPhotos: string[];
}

const QC_LABEL: Record<string, string> = {
  NOT_STARTED: 'هنوز نصب نشده',
  PENDING: 'در انتظار بازدید QC',
  APPROVED: 'تأیید کیفی شده',
  REJECTED: 'نیاز به اصلاح',
};
const QC_RESULT: Record<string, string> = { PASS: 'قبول', FAIL: 'نیاز به اصلاح', CONDITIONAL: 'قبول مشروط' };
const TICKET_TYPE: Record<string, string> = {
  DEFICIENCY_FABRIC: 'کسری یا خرابی پارچه',
  DAMAGED_HARDWARE: 'خرابی یراق یا موتور',
  WALL_ISSUE: 'مشکل زیرسازی و دیوار',
  MEASUREMENT_MISMATCH: 'مغایرت ابعاد',
  CUSTOMER_ABSENT: 'عدم حضور کارفرما',
  OTHER: 'سایر',
};
// ارسال کامل = تحویل (تایید دریافت سر کارگاه حذف شد)
const MATERIAL_OPEN = new Set(['SUBMITTED', 'IN_PROCUREMENT', 'PARTIALLY_DISPATCHED']);

const name = (v?: string | null) => (v ? getDisplayName(v) : undefined);
const clean = (s?: string | null) => (s || '').trim();
const stripNo = (s: string) => s.replace(/^\d+\.\s*/, '');

export function ticketLabel(t: Pick<Ticket, 'category' | 'type'>): string {
  return t.category ? stripNo(ISSUE_CATEGORY_LABELS[t.category] || '') : TICKET_TYPE[t.type] || 'تیکت';
}

/** پروژه‌هایی که کارشناس فروش در کارتابلش می‌بیند: ثبت خودش (با نام یا از روی رزرو) + ارجاع‌شده به او */
export function isProjectForSalesRep(
  project: Pick<Project, 'id' | 'salesRepName' | 'salesShares'>,
  user: Pick<User, 'id' | 'name'>,
  bookingProjectIds?: Set<string>
): boolean {
  if ((project.salesShares || []).some((s) => s.userId === user.id)) return true;
  if (bookingProjectIds?.has(project.id)) return true;
  const a = clean(project.salesRepName);
  return Boolean(a) && a === clean(user.name);
}

export function buildProjectDetail(
  project: Project,
  opts: {
    tickets?: Ticket[];
    materialRequests?: MaterialRequest[];
    users?: User[];
    audience: ReportAudience;
  }
): ProjectDetail {
  const manager = opts.audience === 'MANAGER';
  const tickets = (opts.tickets || []).filter((t) => t.projectId === project.id);
  const materials = (opts.materialRequests || []).filter((m) => m.projectId === project.id);
  const userName = (id?: string) => name(opts.users?.find((u) => u.id === id)?.name);
  const events: DetailEvent[] = [];
  const push = (e: DetailEvent | null | false | undefined) => {
    if (e && e.at) events.push(e);
  };

  push({ at: project.createdAt, title: 'ثبت پروژه', who: name(project.salesRepName), tone: 'info' });

  const wp = project.warehousePrep;
  if (wp?.packedAt) push({ at: wp.packedAt, title: 'بار در انبار بسته‌بندی شد', who: name(wp.packedByUserName), tone: 'info' });
  if (wp?.handedOverAt)
    push({ at: wp.handedOverAt, title: 'بار تحویل اکیپ شد', who: name(wp.handedOverByName || wp.handedOverToName), tone: 'ok' });

  for (const tr of project.teamTransfers || []) {
    push({
      at: tr.transferredAt,
      title: `اجرا از «${tr.fromTeamName}» به «${tr.toTeamName}» سپرده شد`,
      detail: manager ? clean(tr.reason) || undefined : undefined,
      who: name(tr.transferredByUserName),
      tone: 'warn',
    });
  }

  for (const s of project.workSessions || []) {
    push({ at: s.startedAt, title: 'شروع کار در محل', who: name(s.byUserName), tone: 'info', phase: s.phaseNumber });
    if (s.endedAt) push({ at: s.endedAt, title: 'پایان کار روز', who: name(s.byUserName), tone: 'info', phase: s.phaseNumber });
  }

  for (const l of project.dailyLogs || []) {
    const parts = [
      clean(l.note),
      l.completedQuantity ? `انجام‌شده: ${l.completedQuantity} ${l.quantityUnit || 'لت'}` : '',
      l.remainingQuantity ? `مانده: ${l.remainingQuantity} ${l.quantityUnit || 'لت'}` : '',
      clean(l.obstacles) ? `موانع: ${clean(l.obstacles)}` : '',
      clean(l.equipmentIssues) ? `کسری ابزار/متریال: ${clean(l.equipmentIssues)}` : '',
      l.plannedContinuationDate ? `ادامه‌ی کار: ${formatJalali(l.plannedContinuationDate)}` : '',
    ].filter(Boolean);
    push({
      at: l.createdAt || l.date,
      title: `گزارش کار روزانه (${formatJalali(l.date)})`,
      detail: parts.join(' — ') || undefined,
      who: name(l.byUserName),
      tone: 'info',
      phase: l.phaseNumber,
    });
  }

  const incidents = project.stuckIncidents?.length ? project.stuckIncidents : project.stuckIncident ? [project.stuckIncident] : [];
  for (const inc of incidents) {
    push({
      at: inc.stuckAt,
      title: `توقف کار: ${STUCK_CATEGORY_LABELS[inc.category] || 'مشکل در محل'}`,
      detail: clean(inc.description) || undefined,
      who: name(inc.reportedBy),
      tone: 'bad',
      phase: inc.phaseNumber,
    });
    if (inc.resolvedAt)
      push({
        at: inc.resolvedAt,
        title: 'رفع توقف و بازگشت به برنامه',
        detail: clean(inc.resolutionNote) || undefined,
        who: name(inc.resolvedBy),
        tone: 'ok',
        phase: inc.phaseNumber,
      });
  }

  for (const t of tickets) {
    push({ at: t.createdAt, title: `تیکت: ${ticketLabel(t)}`, detail: clean(t.description) || undefined, who: name(t.authorName), tone: t.isBlocking ? 'bad' : 'warn' });
    if (t.referredAt)
      push({ at: t.referredAt, title: 'ارجاع تیکت به انبار', detail: clean(t.referralNote) || undefined, who: name(t.referredByUserName), tone: 'info' });
    if (t.salesReferral)
      push({
        at: t.salesReferral.at,
        title: `ارجاع تیکت به فروش${t.salesReferral.salesRepNames.length ? ` (${t.salesReferral.salesRepNames.map(getDisplayName).join('، ')})` : ''}`,
        detail: clean(t.salesReferral.note) || undefined,
        who: name(t.salesReferral.byUserName),
        tone: 'warn',
      });
    if (t.clientReferral)
      push({
        at: t.clientReferral.at,
        title: `ارجاع به کارفرما — نامه‌ی ${t.clientReferral.letterNo}`,
        detail: [t.clientReferral.actions.join('؛ '), t.clientReferral.deadline ? `مهلت: ${t.clientReferral.deadline}` : '']
          .filter(Boolean)
          .join(' — '),
        who: t.clientReferral.byUserName,
        tone: 'warn',
      });
    else if (t.status === 'RESOLVED' && t.resolvedAt)
      push({ at: t.resolvedAt, title: 'رفع تیکت', detail: clean(t.resolutionNote) || undefined, who: name(t.verifiedByUserName), tone: 'ok' });
  }

  for (const m of materials) {
    const items = (m.items || []).map((i) => `${i.title} (${i.requestedQty} ${i.unit})`).join('، ');
    push({
      at: m.requestedAt,
      title: `درخواست متریال — ${MATERIAL_STATUS_LABELS[m.status] || m.status}`,
      detail: [items, clean(m.notes)].filter(Boolean).join(' — ') || undefined,
      who: name(m.requestedByUserName),
      tone: MATERIAL_OPEN.has(m.status) ? 'warn' : 'info',
    });
  }

  if (project.completedAt) push({ at: project.completedAt, title: 'اتمام کار توسط اکیپ', detail: clean(project.completionNotes) || undefined, tone: 'ok' });
  const acc = project.customerAcceptance;
  if (acc?.status === 'ACCEPTED' && acc.collectedBySalesRepName && acc.acceptedAt)
    push({
      at: acc.acceptedAt,
      title: 'امضای تحویل کارفرما (توسط کارشناس فروش)',
      detail: [acc.representativeName, acc.representativeRole].filter(Boolean).join(' — ') || undefined,
      who: name(acc.collectedBySalesRepName),
      tone: 'ok',
    });

  for (const q of project.qcInspections || []) {
    const defects = q.defects?.length || 0;
    push({
      at: q.createdAt || q.inspectionDate,
      title: `بازدید کنترل کیفیت: ${QC_RESULT[q.result] || q.result}`,
      detail: manager
        ? [q.overallScore ? `امتیاز ${q.overallScore} از ۵` : '', clean(q.notes), defects ? `${defects} ایراد ثبت شد` : '']
            .filter(Boolean)
            .join(' — ') || undefined
        : defects
          ? `${defects} مورد نیاز به اصلاح`
          : undefined,
      who: name(q.inspectorUserName),
      tone: q.result === 'PASS' ? 'ok' : q.result === 'FAIL' ? 'bad' : 'warn',
      phase: q.phaseNumber,
    });
  }
  if (project.qcStatus === 'APPROVED' && project.qcReviewedAt && !(project.qcInspections || []).length)
    push({
      at: project.qcReviewedAt,
      title: 'تأیید نهایی کنترل کیفیت',
      detail: manager ? [project.qcScore ? `امتیاز ${project.qcScore} از ۵` : '', clean(project.qcNotes)].filter(Boolean).join(' — ') || undefined : undefined,
      who: name(project.qcReviewedBy),
      tone: 'ok',
    });

  events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  // ---- کارهای مانده
  const open: OpenItem[] = [];
  const done = project.status === 'COMPLETED' && project.qcStatus === 'APPROVED';
  if (project.status === 'STUCK' || incidents.some((i) => i.resolutionStatus !== 'RESOLVED')) {
    const inc = incidents.filter((i) => i.resolutionStatus !== 'RESOLVED').pop() || incidents[incidents.length - 1];
    open.push({ title: `کار متوقف است: ${inc ? STUCK_CATEGORY_LABELS[inc.category] || '' : ''}`, detail: clean(inc?.description) || undefined, tone: 'bad' });
  }
  for (const t of tickets.filter((x) => x.status === 'OPEN'))
    open.push({ title: `تیکت باز: ${ticketLabel(t)}`, detail: clean(t.description) || undefined, tone: t.isBlocking ? 'bad' : 'warn' });
  if (!done)
    for (const t of tickets.filter((x) => x.clientReferral))
      open.push({
        title: `در انتظار اقدام کارفرما (نامه‌ی ${t.clientReferral!.letterNo})`,
        detail: [t.clientReferral!.actions.join('؛ '), t.clientReferral!.deadline ? `مهلت: ${t.clientReferral!.deadline}` : ''].filter(Boolean).join(' — '),
        tone: 'warn',
      });
  for (const m of materials.filter((x) => MATERIAL_OPEN.has(x.status)))
    open.push({
      title: `متریال در راه: ${MATERIAL_STATUS_LABELS[m.status]}`,
      detail: (m.items || []).map((i) => `${i.title} (${i.requestedQty} ${i.unit})`).join('، ') || undefined,
      tone: 'warn',
    });
  const openDefects = (project.qcDefects || []).filter((d) => d.status !== 'RESOLVED' && d.status !== 'VERIFIED');
  if (openDefects.length)
    open.push({
      title: `${openDefects.length} ایراد کیفی در دست اصلاح`,
      detail: manager ? openDefects.map((d) => d.description).join('؛ ') : undefined,
      tone: 'warn',
    });
  if (project.qcCorrectiveAction?.required && !project.qcCorrectiveAction.completed)
    open.push({ title: 'اصلاحیه‌ی کنترل کیفیت انجام نشده', detail: manager ? clean(project.qcCorrectiveAction.issue) || undefined : undefined, tone: 'warn' });

  let activities: ProjectDetail['activities'] = [];
  let overallPercent: number | null = null;
  try {
    const prog = calculateActivityProgress(project);
    activities = prog.map((a) => ({
      title: a.title,
      done: a.totalCompletedQuantity,
      planned: a.effectivePlannedQuantity,
      unit: a.unit,
      percent: a.progressPercent,
    }));
    const planned = prog.reduce((s, a) => s + a.effectivePlannedQuantity, 0);
    const completed = prog.reduce((s, a) => s + Math.min(a.totalCompletedQuantity, a.effectivePlannedQuantity), 0);
    overallPercent = planned > 0 ? Math.round((completed / planned) * 100) : null;
    if (!done && project.status !== 'COMPLETED')
      for (const a of prog.filter((x) => x.remainingQuantity > 0))
        open.push({ title: `کار مانده: ${a.title}`, detail: `${a.remainingQuantity} ${a.unit} از ${a.effectivePlannedQuantity}`, tone: 'info' });
  } catch {
    // پروژه‌ی قدیمی بدون برنامه‌ی اقلام
  }
  if (project.status === 'SCHEDULED' || project.status === 'PAUSED')
    open.push({ title: `نصب برنامه‌ریزی‌شده برای ${formatJalali(project.scheduledDate)}`, detail: project.assignedTeamName || undefined, tone: 'info' });
  if (isAwaitingSalesSignoff(project))
    open.push({ title: 'منتظر امضای تحویل کارفرما (کارشناس فروش)', tone: 'warn' });
  if (project.status === 'COMPLETED' && project.qcStatus !== 'APPROVED')
    open.push({ title: project.qcStatus === 'REJECTED' ? 'نیاز به اصلاح پس از بازدید QC' : 'در انتظار بازدید کنترل کیفیت', tone: 'warn' });

  // ---- مراحل
  const allPhases = getAllProjectPhases(project);
  const phases = allPhases.map((ph) => ({
    number: ph.phaseNumber,
    label: `مرحله‌ی ${ph.phaseNumber}`,
    dates: ph.endDate && ph.endDate !== ph.scheduledDate ? `${formatJalali(ph.scheduledDate)} تا ${formatJalali(ph.endDate)}` : formatJalali(ph.scheduledDate),
    team: ph.assignedTeamName || '—',
    status: PROJECT_STATUS_LABELS[ph.status] || ph.status,
    qc: QC_LABEL[ph.qcStatus] || ph.qcStatus,
    isCurrent: ph.isCurrent,
  }));

  const photos = getCombinedProjectPhotos(project);
  const lead = userName(project.leadTechnicianId);
  const summary = [
    { label: 'کد پروژه', value: project.code },
    { label: 'عنوان', value: project.title },
    { label: 'کارفرما', value: project.customerName || '—' },
    { label: 'تلفن', value: project.customerPhone || '—' },
    { label: 'نشانی', value: project.address || '—' },
    { label: 'کارشناس فروش', value: name(project.salesRepName) || '—' },
    { label: 'اقلام', value: formatProductCounts(projectProductCounts(project)) || '—' },
    { label: 'وضعیت', value: PROJECT_STATUS_LABELS[project.status] || project.status },
    { label: 'کنترل کیفیت', value: QC_LABEL[project.qcStatus] || project.qcStatus },
    { label: 'مرحله', value: phases.length > 1 ? `${project.currentPhase || phases.length} از ${phases.length}` : '۱' },
    { label: 'تاریخ نصب', value: phases.find((p) => p.isCurrent)?.dates || formatJalali(project.scheduledDate) },
    { label: 'اکیپ / سرپرست', value: [project.assignedTeamName, lead].filter(Boolean).join(' — ') || '—' },
  ];
  if (manager && project.qcScore) summary.push({ label: 'امتیاز QC', value: `${project.qcScore} از ۵` });

  return {
    summary,
    phases,
    activities,
    overallPercent,
    openItems: open,
    events,
    counts: {
      ticketsOpen: tickets.filter((t) => t.status === 'OPEN').length,
      ticketsClosed: tickets.filter((t) => t.status !== 'OPEN').length,
      stuck: incidents.length,
      beforePhotos: photos.beforePhotos.length,
      afterPhotos: photos.afterPhotos.length,
    },
    beforePhotos: photos.beforePhotos,
    afterPhotos: photos.afterPhotos,
  };
}

export const formatEventTime = (iso: string) => (iso.length > 10 ? formatJalaliDateTime(iso) : formatJalali(iso));
