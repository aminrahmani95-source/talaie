import type { ClientReferralRecord, Project, StuckIncident, Ticket, User } from '../types';
import { buildClientLetterDraft, splitActions, type ClientLetterDraft, type ClientLetterSource } from './clientLetter';
import { letterSourceFromStuck, letterSourceFromTicket } from './clientLetterSources';
import { getDisplayName } from './technicianName';

/**
 * بایگانی نامه‌های ارجاع به کارفرما: نامه‌هایی که از روی تیکت یا توقف کار صادر و ثبت شده‌اند.
 * از این نسخه متن کامل هر نامه روی سرور (داخل خود تیکت یا مورد توقف) می‌ماند؛
 * نامه‌های قدیمی‌تر از روی شماره، تاریخ، موضوع و اقدامات ثبت‌شده بازسازی می‌شوند.
 */

/** رکورد ارجاع که هنگام ثبت نامه ذخیره می‌شود (همراه متن کامل نامه) */
export function buildReferralRecord(
  draft: ClientLetterDraft,
  user: Pick<User, 'id' | 'name'> | null | undefined,
  at: string = new Date().toISOString()
): ClientReferralRecord {
  return {
    letterNo: draft.letterNo,
    letterDate: draft.date,
    subject: draft.subject,
    actions: splitActions(draft.actions),
    deadline: draft.deadline.trim() || undefined,
    byUserId: user?.id,
    byUserName: user ? getDisplayName(user.name) : 'مدیریت QC',
    at,
    letter: { ...draft },
  };
}

export interface ReferralLetterEntry {
  /** کلید یکتا برای فهرست */
  id: string;
  kind: 'TICKET' | 'STUCK';
  projectId: string;
  projectCode: string;
  projectTitle: string;
  customerName?: string;
  record: ClientReferralRecord;
  ticket?: Ticket;
  incident?: StuckIncident;
}

function incidentsOf(p: Project): StuckIncident[] {
  if (Array.isArray(p.stuckIncidents) && p.stuckIncidents.length) return p.stuckIncidents;
  return p.stuckIncident ? [p.stuckIncident] : [];
}

/** همه‌ی نامه‌های صادرشده، جدیدترین اول؛ با projectId فقط نامه‌های همان پروژه */
export function collectReferralLetters(projects: Project[], tickets: Ticket[], projectId?: string): ReferralLetterEntry[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const out: ReferralLetterEntry[] = [];
  for (const t of tickets) {
    if (!t.clientReferral) continue;
    if (projectId && t.projectId !== projectId) continue;
    const p = byId.get(t.projectId);
    out.push({
      id: `ticket-${t.id}`,
      kind: 'TICKET',
      projectId: t.projectId,
      projectCode: p?.code || t.projectCode,
      projectTitle: p?.title || t.projectTitle,
      customerName: p?.customerName,
      record: t.clientReferral,
      ticket: t,
    });
  }
  for (const p of projects) {
    if (projectId && p.id !== projectId) continue;
    for (const inc of incidentsOf(p)) {
      if (!inc.clientReferral) continue;
      out.push({
        id: `stuck-${p.id}-${inc.id}`,
        kind: 'STUCK',
        projectId: p.id,
        projectCode: p.code,
        projectTitle: p.title,
        customerName: p.customerName,
        record: inc.clientReferral,
        incident: inc,
      });
    }
  }
  return out.sort((a, b) => (b.record.at || '').localeCompare(a.record.at || ''));
}

/** منبع نامه (عکس‌ها، نشانی و …) برای نمایش و چاپ */
export function letterSourceForEntry(e: ReferralLetterEntry, project?: Project | null): ClientLetterSource {
  if (e.kind === 'TICKET' && e.ticket) return letterSourceFromTicket(e.ticket, project);
  const p: Project =
    project ||
    ({ id: e.projectId, code: e.projectCode, title: e.projectTitle, customerName: e.customerName || '' } as Project);
  return letterSourceFromStuck(p, e.incident);
}

/** متن نامه همان‌طور که صادر شد؛ برای نامه‌های قدیمی بدون متن کامل، از اطلاعات ثبت‌شده بازسازی می‌شود */
export function issuedLetterText(e: ReferralLetterEntry, project?: Project | null): ClientLetterDraft {
  const r = e.record;
  if (r.letter) return r.letter;
  const base = buildClientLetterDraft(letterSourceForEntry(e, project), {
    today: r.letterDate,
    signerName: r.byUserName,
  });
  return {
    ...base,
    letterNo: r.letterNo,
    date: r.letterDate,
    subject: r.subject || base.subject,
    actions: r.actions.length ? r.actions.join('\n') : base.actions,
    deadline: r.deadline || '',
  };
}

/** متن جستجو برای فهرست کلی */
export function letterSearchText(e: ReferralLetterEntry): string {
  return [
    e.projectCode,
    e.projectTitle,
    e.customerName,
    e.record.letterNo,
    e.record.subject,
    e.record.actions.join(' '),
    e.record.byUserName,
  ]
    .filter(Boolean)
    .join(' ');
}
