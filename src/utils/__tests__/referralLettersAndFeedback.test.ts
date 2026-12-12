import { describe, it, expect } from 'vitest';
import type { Project, Ticket, User } from '../../types';
import { buildClientLetterDraft } from '../clientLetter';
import { buildReferralRecord, collectReferralLetters, issuedLetterText, letterSearchText } from '../referralLetters';
import { buildSalesFeedbackTicket, validateSalesFeedback } from '../salesFeedback';
import { validateTicketRoleGuards } from '../roleGuards';
import { computeNotificationEvents } from '../notificationRules';

const qc = { id: 'u-q', name: 'مهندس رحمانی', role: 'QC_MANAGER', active: true } as User;
const rep = { id: 'u-s', name: 'نگار رستمی', role: 'SALES_REP', active: true } as User;

const project = (over: Partial<Project> = {}): Project =>
  ({
    id: 'p1',
    code: 'PRJ-1',
    title: 'ویلا لواسان',
    customerName: 'آقای فرهمند',
    address: 'لواسان',
    status: 'COMPLETED',
    qcStatus: 'APPROVED',
    salesRepName: 'نگار رستمی',
    stuckIncidents: [],
    ...over,
  }) as Project;

const ticket = (over: Partial<Ticket> = {}): Ticket =>
  ({
    id: 't1',
    projectId: 'p1',
    projectCode: 'PRJ-1',
    projectTitle: 'ویلا لواسان',
    authorId: 'u-l',
    authorName: 'رضا',
    type: 'WALL_ISSUE',
    category: 'SITE_NOT_READY',
    description: 'کناف آماده نیست',
    photos: [],
    status: 'RESOLVED',
    createdAt: '2026-12-01T08:00:00.000Z',
    ...over,
  }) as Ticket;

const draft = buildClientLetterDraft(
  { key: 'ticket-t1', kind: 'TICKET', projectCode: 'PRJ-1', projectTitle: 'ویلا لواسان', customerName: 'آقای فرهمند' },
  { today: '1405/09/20', signerName: 'مهندس رحمانی' }
);

describe('referral letter archive', () => {
  it('keeps the full letter text with the record', () => {
    const edited = { ...draft, intro: 'متن ویرایش‌شده', deadline: 'تا ۲۵ آذر' };
    const r = buildReferralRecord(edited, qc, '2026-12-11T10:00:00.000Z');
    expect(r.letter?.intro).toBe('متن ویرایش‌شده');
    expect(r.deadline).toBe('تا ۲۵ آذر');
    expect(r.byUserName).toBeTruthy();
  });

  it('collects letters from tickets and stoppages, newest first, per project', () => {
    const r1 = buildReferralRecord(draft, qc, '2026-12-05T10:00:00.000Z');
    const r2 = buildReferralRecord({ ...draft, letterNo: 'GT/2' }, qc, '2026-12-09T10:00:00.000Z');
    const p = project({
      stuckIncidents: [
        { id: 's1', stuckAt: '2026-12-08', category: 'POWER_FAILURE', description: 'برق نیست', reportedBy: 'x', photos: [], resolutionStatus: 'RESOLVED', targetMaxHours: 72, clientReferral: r2 },
      ],
    });
    const other = project({ id: 'p2', code: 'PRJ-2' });
    const list = collectReferralLetters([p, other], [ticket({ clientReferral: r1 }), ticket({ id: 't2' })]);
    expect(list.map((e) => e.kind)).toEqual(['STUCK', 'TICKET']);
    expect(collectReferralLetters([p, other], [ticket({ clientReferral: r1 })], 'p2')).toHaveLength(0);
    expect(letterSearchText(list[1])).toContain('PRJ-1');
  });

  it('shows the stored text, or rebuilds older letters from their saved number and actions', () => {
    const stored = collectReferralLetters([project()], [ticket({ clientReferral: buildReferralRecord({ ...draft, intro: 'X' }, qc) })])[0];
    expect(issuedLetterText(stored).intro).toBe('X');
    const old = collectReferralLetters(
      [project()],
      [ticket({ clientReferral: { letterNo: 'GT/OLD', letterDate: '1405/09/01', subject: 'موضوع قدیمی', actions: ['سیم‌کشی برق'], at: '2026-11-22' } })]
    )[0];
    const text = issuedLetterText(old, project());
    expect(text.letterNo).toBe('GT/OLD');
    expect(text.subject).toBe('موضوع قدیمی');
    expect(text.actions).toBe('سیم‌کشی برق');
    expect(text.recipient).toContain('فرهمند');
  });
});

describe('client feedback reported by the sales rep', () => {
  const input = { kind: 'ISSUE' as const, description: 'موتور شید بالا نمی‌رود', urgent: true, photos: [] };

  it('becomes an open ticket for management', () => {
    const t = buildSalesFeedbackTicket(project(), rep, input, '2026-12-12T09:00:00.000Z');
    expect(t).toMatchObject({ status: 'OPEN', source: 'SALES_FEEDBACK', category: 'CLIENT_FEEDBACK', authorId: 'u-s', isBlocking: false });
    expect(t.description).toContain('[فوری]');
    expect(t.resolutionDeadline).toBeTruthy();
    expect(validateSalesFeedback({ ...input, description: ' ' })).toBeTruthy();
  });

  it('the sales rep may only create feedback tickets, never resolve or edit others', () => {
    const t = buildSalesFeedbackTicket(project(), rep, input);
    expect(() => validateTicketRoleGuards(rep, project(), t)).not.toThrow();
    expect(() => validateTicketRoleGuards(rep, project(), { ...t, status: 'RESOLVED' })).toThrow();
    expect(() => validateTicketRoleGuards(rep, project(), ticket({ status: 'OPEN' }))).toThrow();
    expect(() => validateTicketRoleGuards(rep, project(), { ...t, authorId: 'someone-else' })).toThrow();
  });

  it('managers are told about it, and the rep is told when it is handled', () => {
    const empty = { projects: [project()], materialRequests: [], scheduleChangeRequests: [] };
    const t = buildSalesFeedbackTicket(project(), rep, input);
    const m = computeNotificationEvents({ ...empty, tickets: [] }, { ...empty, tickets: [t] }, qc);
    expect(m.map((e) => e.title)).toContain('بازخورد کارفرما (از کارشناس فروش)');
    const done = { ...t, status: 'RESOLVED' as const, resolutionNote: 'اکیپ اعزام و موتور تنظیم شد' };
    const r = computeNotificationEvents({ ...empty, tickets: [t] }, { ...empty, tickets: [done] }, rep);
    expect(r.map((e) => e.title)).toContain('بازخورد کارفرما رسیدگی شد');
  });
});
