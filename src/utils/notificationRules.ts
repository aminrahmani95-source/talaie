import type { CeoDirective, MaterialRequest, Project, SalesProjectBooking, ScheduleChangeRequest, Ticket, User } from '../types';
import { isAwaitingQc } from './qcWorkflow';
import { formatJalali } from './jalali';
import { getProjectScheduleDays, scheduleDayLabel } from './multiDay';
import { isAwaitingSalesSignoff, isSignedBySalesRep } from './salesSignoff';
import { isProjectForSalesRep } from './projectDetail';

/**
 * Which changes deserve a phone notification, per role.
 * Pure: compares the previous and the new snapshot of the data and returns the events.
 * Changes this device made itself are filtered out by the caller (see notifications.ts).
 */

export interface NotifySnapshot {
  projects: Project[];
  tickets: Ticket[];
  materialRequests: MaterialRequest[];
  scheduleChangeRequests: ScheduleChangeRequest[];
  /** optional: only devices that sync sales bookings pass them */
  salesBookings?: SalesProjectBooking[];
  /** optional: دستورات پیگیری مدیرعامل */
  ceoDirectives?: CeoDirective[];
}

/** bookings older than this are not announced as new (they arrive late, after login) */
const NEW_BOOKING_WINDOW_MS = 12 * 60 * 60 * 1000;

export interface NotificationEvent {
  /** stable id: the same change never notifies twice */
  id: string;
  /** entity the event is about (used to skip this device's own edits) */
  entityKey: string;
  /** optional project id so tapping the notification opens that exact project */
  projectId?: string;
  title: string;
  body: string;
  /** the tab to open when tapped (manager roles) */
  tab?: string;
  urgent?: boolean;
}

const MANAGER_ROLES = new Set(['QC_MANAGER', 'SCHEDULING_COORDINATOR']);
const FIELD_ROLES = new Set(['TECHNICIAN', 'LEAD_TECHNICIAN']);

export function isProjectMine(p: Project, user: Pick<User, 'id' | 'teamId'>): boolean {
  const techIds = Array.isArray(p.assignedTechnicianIds) ? p.assignedTechnicianIds.filter(Boolean) : [];
  const hasExplicitCrew = techIds.length > 0 || Boolean(p.leadTechnicianId);
  if (hasExplicitCrew) {
    return techIds.includes(user.id) || p.leadTechnicianId === user.id;
  }
  return Boolean(
    user.teamId && p.assignedTeamId && p.assignedTeamId.toUpperCase() === String(user.teamId).toUpperCase(),
  );
}

const label = (p: Pick<Project, 'code' | 'title' | 'customerName'>) =>
  `${p.code ? `${p.code} · ` : ''}${p.title || p.customerName || ''}`;

const isWarehouseTicket = (t: Ticket) => t.assignedRole === 'WAREHOUSE' || Boolean(t.referralNote);

export function computeNotificationEvents(
  prev: NotifySnapshot,
  next: NotifySnapshot,
  user: Pick<User, 'id' | 'role' | 'teamId'> & { name?: string },
): NotificationEvent[] {
  const events: NotificationEvent[] = [];
  const role = user.role;
  const prevProjects = new Map(prev.projects.map((p) => [p.id, p]));
  const prevTickets = new Map(prev.tickets.map((t) => [t.id, t]));
  const prevMaterials = new Map(prev.materialRequests.map((m) => [m.id, m]));
  const prevSchedule = new Map(prev.scheduleChangeRequests.map((r) => [r.id, r]));

  // ---------------- projects ----------------
  for (const p of next.projects) {
    const before = prevProjects.get(p.id);
    const key = `project:${p.id}`;

    if (FIELD_ROLES.has(role)) {
      const mineNow = isProjectMine(p, user);
      const mineBefore = before ? isProjectMine(before, user) : false;
      const active = p.status !== 'COMPLETED' && p.status !== 'CANCELLED';
      const isNewContinuationPhase =
        Boolean(before && before.status === 'COMPLETED' && (p.currentPhase || 1) > (before.currentPhase || 1));

      if (mineNow && active && isNewContinuationPhase && p.scheduledDate) {
        events.push({
          id: `phase:${p.id}:${p.currentPhase}:${p.scheduledDate}`,
          entityKey: key,
          title: `ادامه کار (مرحله ${p.currentPhase || 2})`,
          body: `${label(p)} — ${formatJalali(p.scheduledDate)}`,
          urgent: true,
        });
      } else if (mineNow && active && !mineBefore && p.scheduledDate) {
        events.push({
          id: `mission:${p.id}:${p.scheduledDate}`,
          entityKey: key,
          title: 'مأموریت جدید',
          body: `${label(p)} — ${formatJalali(p.scheduledDate)}`,
          urgent: true,
        });
      } else if (mineNow && mineBefore && active && before && before.scheduledDate !== p.scheduledDate && p.scheduledDate) {
        events.push({
          id: `resched:${p.id}:${p.scheduledDate}`,
          entityKey: key,
          title: 'تغییر تاریخ مأموریت',
          body: `${label(p)} — تاریخ جدید: ${formatJalali(p.scheduledDate)}`,
          urgent: true,
        });
      } else if (
        mineNow &&
        mineBefore &&
        active &&
        before &&
        p.scheduledDate &&
        getProjectScheduleDays(before).join(',') !== getProjectScheduleDays(p).join(',')
      ) {
        // تاریخ شروع همان است ولی روزهای اجرا (پایان یا روزهای انتخابی) عوض شده
        const days = getProjectScheduleDays(p);
        events.push({
          id: `days:${p.id}:${days.join(',')}`,
          entityKey: key,
          title: 'تغییر روزهای اجرای مأموریت',
          body: `${label(p)} — ${days.map((d) => scheduleDayLabel(d)).join('، ')}`,
          urgent: true,
        });
      } else if (mineBefore && !mineNow && before && before.status !== 'COMPLETED') {
        events.push({
          id: `unassigned:${p.id}:${p.assignedTeamId || 'none'}`,
          entityKey: key,
          title: 'مأموریت از برنامه‌ی شما خارج شد',
          body: label(p),
        });
      }
      if (mineNow && p.qcStatus === 'REJECTED' && before && before.qcStatus !== 'REJECTED') {
        events.push({
          id: `qc-rejected:${p.id}:${p.updatedAt || ''}`,
          entityKey: key,
          title: 'کار شما در QC رد شد',
          body: `${label(p)} — نیاز به اصلاح دارد`,
          urgent: true,
        });
      }
      if (mineNow && p.status === 'CANCELLED' && before && before.status !== 'CANCELLED') {
        events.push({ id: `cancel:${p.id}`, entityKey: key, title: 'مأموریت لغو شد', body: label(p), urgent: true });
      }
    }

    if (MANAGER_ROLES.has(role)) {
      if (!before) {
        events.push({ id: `new-project:${p.id}`, entityKey: key, title: 'پروژه‌ی جدید ثبت شد', body: label(p), tab: 'control' });
        continue;
      }
      if (p.status === 'STUCK' && before.status !== 'STUCK') {
        const reason = p.stuckIncident?.description || p.stuckIncidents?.[p.stuckIncidents.length - 1]?.description;
        events.push({
          id: `stuck:${p.id}:${p.stuckIncidents?.length || 0}`,
          entityKey: key,
          title: 'توقف کار سر پروژه',
          body: `${label(p)}${reason ? ` — ${reason}` : ''}`,
          tab: 'stuck',
          urgent: true,
        });
      }
      // warehouse confirmed the goods: the job can now be given a team and a date
      if (
        p.technicalHandover?.warehouseConfirmation?.confirmed &&
        !before.technicalHandover?.warehouseConfirmation?.confirmed &&
        p.status !== 'CANCELLED'
      ) {
        events.push({
          id: `goods-in:${p.id}`,
          entityKey: key,
          title: 'کالا به انبار رسید',
          body: `${label(p)}${!p.assignedTeamId || !p.scheduledDate ? ' — آماده‌ی زمان‌بندی' : ''}`,
          tab: 'planner',
        });
      }
      if (p.secondMeasurementDetails?.isReadinessApproved && !before.secondMeasurementDetails?.isReadinessApproved) {
        events.push({
          id: `measured:${p.id}`,
          entityKey: key,
          title: 'اندازه‌گیری دوم انجام شد',
          body: label(p),
          tab: 'control',
        });
      }
      if (isAwaitingQc(p) && !isAwaitingQc(before)) {
        events.push({
          id: `await-qc:${p.id}:${p.completedAt || ''}`,
          entityKey: key,
          title: 'کار تمام شد — منتظر QC',
          body: label(p),
          tab: 'qc',
        });
      }
    }

    // کار دولتی/اداری: نصب تمام شد و امضای کارفرما با کارشناس فروش است
    if (role === 'SALES_REP' && before && !isAwaitingSalesSignoff(before) && isAwaitingSalesSignoff(p)) {
      const fromBookings = new Set(
        (next.salesBookings || [])
          .filter((b) => b.salesRepId === user.id && b.convertedToProjectId)
          .map((b) => b.convertedToProjectId as string),
      );
      if (isProjectForSalesRep(p, { id: user.id, name: user.name || '' }, fromBookings)) {
        events.push({
          id: `sales-signoff:${p.id}:${p.completedAt || ''}`,
          entityKey: key,
          title: 'نصب تمام شد — امضای کارفرما با شما',
          body: `${label(p)}${p.address ? ` — ${p.address}` : ''}`,
          urgent: true,
        });
      }
    }
    if (MANAGER_ROLES.has(role) && before && isAwaitingSalesSignoff(before) && isSignedBySalesRep(p)) {
      events.push({
        id: `sales-signed:${p.id}`,
        entityKey: key,
        title: 'امضای تحویل کارفرما ثبت شد',
        body: `${label(p)} — ${p.customerAcceptance?.representativeName || ''} (${p.customerAcceptance?.collectedBySalesRepName || 'کارشناس فروش'})`,
        tab: 'projects',
      });
    }

    if (role === 'MEASUREMENT_LEAD' && !before && p.status === 'MEASUREMENT_PENDING') {
      events.push({
        id: `measure-visit:${p.id}`,
        entityKey: key,
        title: 'بازدید اندازه‌گیری جدید',
        body: `${label(p)}${p.address ? ` — ${p.address}` : ''}`,
      });
    }

    if (role === 'WAREHOUSE' && !before && p.technicalHandover && !p.technicalHandover.warehouseConfirmation?.confirmed) {
      events.push({
        id: `goods-expected:${p.id}`,
        entityKey: key,
        title: 'پروژه‌ی جدید — منتظر ورود کالا',
        body: label(p),
      });
    }

    if (role === 'WAREHOUSE' && before && p.status === 'SCHEDULED' && before.status !== 'SCHEDULED' && p.scheduledDate) {
      events.push({
        id: `pack:${p.id}:${p.scheduledDate}`,
        entityKey: key,
        title: 'بار جدید برای بسته‌بندی',
        body: `${label(p)} — اعزام ${formatJalali(p.scheduledDate)}`,
      });
    }
  }

  // ---------------- tickets ----------------
  for (const t of next.tickets) {
    if (t.status !== 'OPEN') {
      // ticket closed: tell the field team whose job it was about
      const before = prevTickets.get(t.id);
      if (FIELD_ROLES.has(role) && before && before.status === 'OPEN') {
        const p = next.projects.find((x) => x.id === t.projectId);
        if (p && isProjectMine(p, user)) {
          events.push({
            id: `ticket-done:${t.id}`,
            entityKey: `ticket:${t.id}`,
            title: 'تیکت شما رسیدگی شد',
            body: `${t.projectCode || ''} — ${t.description}`,
          });
        }
      }
      // بازخوردی که کارشناس فروش ثبت کرده بود رسیدگی شد
      if (role === 'SALES_REP' && t.source === 'SALES_FEEDBACK' && t.authorId === user.id && before && before.status === 'OPEN') {
        events.push({
          id: `feedback-done:${t.id}`,
          entityKey: `ticket:${t.id}`,
          title: 'بازخورد کارفرما رسیدگی شد',
          body: `${t.projectCode || ''} — ${t.resolutionNote || t.description}`,
        });
      }
      continue;
    }
    const before = prevTickets.get(t.id);
    const key = `ticket:${t.id}`;
    if (MANAGER_ROLES.has(role) && !before) {
      events.push({
        id: `ticket:${t.id}`,
        entityKey: key,
        projectId: t.projectId,
        title: t.source === 'SALES_FEEDBACK' ? 'بازخورد کارفرما (از کارشناس فروش)' : t.isBlocking ? 'تیکت مسدودکننده' : 'تیکت جدید',
        body: `${t.projectCode || ''} — ${t.description}`,
        tab: 'tickets',
        urgent: Boolean(t.isBlocking),
      });
    }
    if (role === 'WAREHOUSE' && isWarehouseTicket(t) && !(before && isWarehouseTicket(before))) {
      events.push({
        id: `wh-ticket:${t.id}`,
        entityKey: key,
        title: 'ارجاع فوری به انبار',
        body: `${t.projectCode || ''} — ${t.referralNote || t.description}`,
        urgent: true,
      });
    }
  }

  // ---------------- material requests ----------------
  for (const m of next.materialRequests) {
    const before = prevMaterials.get(m.id);
    const key = `material:${m.id}`;
    if (!before && m.status === 'SUBMITTED' && (role === 'WAREHOUSE' || MANAGER_ROLES.has(role))) {
      events.push({
        id: `material:${m.id}`,
        entityKey: key,
        projectId: m.projectId,
        title: m.urgency === 'CRITICAL_BLOCKING' ? 'درخواست متریال بحرانی' : 'درخواست متریال جدید',
        body: `${m.projectCode || ''} — ${m.items.map((i) => i.title).join('، ')}`,
        tab: 'materials',
        urgent: m.urgency !== 'NORMAL',
      });
    }
    if (FIELD_ROLES.has(role) && before && (m.dispatches?.length || 0) > (before.dispatches?.length || 0)) {
      const p = next.projects.find((x) => x.id === m.projectId);
      if (m.requestedByUserId === user.id || (p && isProjectMine(p, user))) {
        events.push({
          id: `dispatch:${m.id}:${m.dispatches?.length}`,
          entityKey: key,
          title: 'متریال برای شما ارسال شد',
          body: `${m.projectCode || ''} — ${m.items.map((i) => i.title).join('، ')}`,
        });
      }
    }
  }

  // ---------------- sales bookings ----------------
  if (next.salesBookings && prev.salesBookings) {
    const prevBookings = new Map(prev.salesBookings.map((b) => [b.id, b]));
    const now = Date.now();
    for (const b of next.salesBookings) {
      const before = prevBookings.get(b.id);
      const key = `booking:${b.id}`;
      const isFresh = now - new Date(b.createdAt).getTime() < NEW_BOOKING_WINDOW_MS;
      if (MANAGER_ROLES.has(role) && !before && !b.convertedToProjectId && isFresh && b.salesRepId !== user.id) {
        events.push({
          id: `booking:${b.id}`,
          entityKey: key,
          title: 'رزرو فروش جدید',
          body: `${b.customerName} — ${b.lathsCount} لت، ${b.jalaliDate || formatJalali(b.requestedDate)}${b.salesRepName ? ` (${b.salesRepName})` : ''}`,
          tab: 'planner',
        });
      }
      if (role === 'SALES_REP' && b.salesRepId === user.id && before && !before.convertedToProjectId && b.convertedToProjectId) {
        events.push({
          id: `booking-scheduled:${b.id}`,
          entityKey: key,
          title: 'رزرو شما وارد برنامه‌ی نصب شد',
          body: `${b.customerName}${b.scheduledInstallationDate ? ` — نصب ${formatJalali(b.scheduledInstallationDate)}` : ''}`,
        });
      }
    }
  }

  // ---------------- schedule change requests ----------------
  for (const r of next.scheduleChangeRequests) {
    const before = prevSchedule.get(r.id);
    if (r.requestedByUserId === user.id && before && before.status === 'PENDING' && r.status !== 'PENDING') {
      events.push({
        id: `sched-answer:${r.id}`,
        entityKey: `schedule:${r.id}`,
        title: r.status === 'APPROVED' ? 'درخواست تغییر برنامه تایید شد' : 'درخواست تغییر برنامه رد شد',
        body: `${r.projectCode || ''} — ${r.customerName || r.projectTitle || ''}`,
        tab: 'planner',
      });
    }
  }
  if (MANAGER_ROLES.has(role)) {
    for (const r of next.scheduleChangeRequests) {
      if (!prevSchedule.has(r.id) && r.status === 'PENDING') {
        events.push({
          id: `sched-req:${r.id}`,
          entityKey: `schedule:${r.id}`,
          title: 'درخواست تغییر برنامه',
          body: `${r.projectCode || ''} — ${r.customerName || ''}`,
          tab: 'planner',
        });
      }
    }
  }

  // ---------------- CEO directives (دستورات پیگیری مدیرعامل) ----------------
  if (next.ceoDirectives && prev.ceoDirectives) {
    const prevDirectives = new Map(prev.ceoDirectives.map((d) => [d.id, d]));
    const nextProjectsById = new Map(next.projects.map((p) => [p.id, p]));
    for (const d of next.ceoDirectives) {
      const before = prevDirectives.get(d.id);
      const proj = nextProjectsById.get(d.projectId);
      const projLabel = proj ? label(proj) : d.projectId;
      const key = `ceo-directive:${d.id}`;

      if (!before && !d.resolvedAt && MANAGER_ROLES.has(role) && d.authorId !== user.id) {
        events.push({
          id: `ceo-dir-new:${d.id}`,
          entityKey: key,
          projectId: d.projectId,
          title: d.priority === 'URGENT' ? 'دستور فوری مدیرعامل' : 'دستور پیگیری مدیرعامل',
          body: `${projLabel} — ${d.message}`,
          tab: 'projects',
          urgent: true,
        });
      }
      if (before && !before.resolvedAt && d.resolvedAt && role === 'CEO' && d.resolvedBy !== user.id) {
        events.push({
          id: `ceo-dir-done:${d.id}:${d.resolvedAt}`,
          entityKey: key,
          projectId: d.projectId,
          title: 'دستور پیگیری انجام شد',
          body: `${projLabel}${d.resolutionNote ? ` — ${d.resolutionNote}` : ''}`,
          tab: 'ceo_home',
        });
      }
    }
  }

  return events;
}
