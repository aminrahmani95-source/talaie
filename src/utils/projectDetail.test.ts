import { describe, expect, it } from 'vitest';
import type { Project, Ticket } from '../types';
import { buildProjectDetail, isProjectForSalesRep } from './projectDetail';

const project = {
  id: 'p1',
  code: 'PRJ-1060',
  title: 'ویلا لواسان',
  customerName: 'آقای کریمی',
  customerPhone: '0912',
  address: 'لواسان',
  salesRepName: 'نگار رستمی',
  status: 'STUCK',
  qcStatus: 'NOT_STARTED',
  qcScore: 4,
  qcNotes: 'یادداشت داخلی',
  scheduledDate: '2026-12-05',
  scheduledTime: '09:00',
  assignedTechnicianIds: [],
  assignedTeamName: 'اکیپ ۱',
  shadePanels: 4,
  curtainPanels: 0,
  proposalImages: [],
  completionPhotos: [],
  isFullTools: true,
  toolsRequired: [],
  createdAt: '2026-12-01T08:00:00Z',
  updatedAt: '2026-12-05T10:00:00Z',
  workSessions: [{ date: '2026-12-05', startedAt: '2026-12-05T06:00:00Z', byUserId: 'l', byUserName: 'رضا کریمی' }],
  stuckIncidents: [
    {
      id: 's1',
      stuckAt: '2026-12-05T08:00:00Z',
      category: 'DRYWALL_SUBSTRUCTURE_ISSUE',
      description: 'کناف آماده نیست',
      reportedBy: 'رضا کریمی',
      photos: [],
      resolutionStatus: 'OPEN',
      targetMaxHours: 72,
      rootCause: 'SALES_ORDER_ERROR',
    },
  ],
  teamTransfers: [
    { id: 'tr', fromTeamId: 'a', fromTeamName: 'اکیپ ۲', toTeamId: 'b', toTeamName: 'اکیپ ۱', transferredAt: '2026-12-02T08:00:00Z', transferredByUserId: 'm', transferredByUserName: 'مدیر', reason: 'علت داخلی جابه‌جایی' },
  ],
} as unknown as Project;

const tickets = [
  {
    id: 't1', projectId: 'p1', projectCode: 'PRJ-1060', projectTitle: '', authorId: 'l', authorName: 'رضا کریمی',
    type: 'WALL_ISSUE', category: 'SITE_NOT_READY', description: 'برق موتور نیست', photos: [], status: 'RESOLVED',
    createdAt: '2026-12-05T08:30:00Z', resolvedAt: '2026-12-05T12:00:00Z',
    clientReferral: { letterNo: 'GT/1', letterDate: 'x', subject: 's', actions: ['سیم‌کشی برق'], deadline: 'تا ۲۰ آذر', at: '2026-12-05T12:00:00Z', byUserName: 'مدیر QC' },
  },
  { id: 't2', projectId: 'other', status: 'OPEN', createdAt: '2026-12-05T08:00:00Z', description: 'x', type: 'OTHER', photos: [] },
] as unknown as Ticket[];

describe('project detail report', () => {
  it('puts every event of the project in time order', () => {
    const d = buildProjectDetail(project, { tickets, audience: 'MANAGER' });
    const titles = d.events.map((e) => e.title);
    expect(titles[0]).toBe('ثبت پروژه');
    expect(titles).toContain('شروع کار در محل');
    expect(titles.some((t) => t.startsWith('توقف کار'))).toBe(true);
    expect(titles.some((t) => t.startsWith('ارجاع به کارفرما'))).toBe(true);
    expect(d.events.map((e) => e.at)).toEqual([...d.events.map((e) => e.at)].sort());
    expect(d.counts.ticketsClosed).toBe(1); // ticket of another project is not counted
  });

  it('lists what is still open, including the client actions after a referral letter', () => {
    const d = buildProjectDetail(project, { tickets, audience: 'MANAGER' });
    expect(d.openItems[0].title).toContain('کار متوقف است');
    expect(d.openItems.some((o) => o.title.includes('در انتظار اقدام کارفرما') && (o.detail || '').includes('سیم‌کشی برق'))).toBe(true);
  });

  it('hides internal notes from the sales version', () => {
    const m = JSON.stringify(buildProjectDetail(project, { tickets, audience: 'MANAGER' }));
    const s = JSON.stringify(buildProjectDetail(project, { tickets, audience: 'SALES' }));
    expect(m).toContain('علت داخلی جابه‌جایی');
    expect(m).toContain('امتیاز QC');
    expect(s).not.toContain('علت داخلی جابه‌جایی');
    expect(s).not.toContain('امتیاز QC');
    expect(s).not.toContain('یادداشت داخلی');
  });

  it('decides which projects a sales rep sees', () => {
    const me = { id: 'u-s', name: 'نگار رستمی' };
    expect(isProjectForSalesRep(project, me)).toBe(true); // registered by her
    expect(isProjectForSalesRep({ ...project, salesRepName: 'دیگری' }, me)).toBe(false);
    expect(isProjectForSalesRep({ ...project, salesRepName: 'دیگری' }, me, new Set(['p1']))).toBe(true); // from her booking
    expect(
      isProjectForSalesRep({ ...project, salesRepName: 'دیگری', salesShares: [{ userId: 'u-s', userName: 'x', at: '' }] }, me)
    ).toBe(true); // referred to her
  });
});
