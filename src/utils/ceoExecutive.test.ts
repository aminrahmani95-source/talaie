import { describe, it, expect } from 'vitest';
import type { CeoDirective, Project, Ticket } from '../types';
import {
  computeMonthlyTrend,
  getCeoAttentionItems,
  getCeoFriendlyStatus,
  getJalaliMonthGrid,
  getJalaliMonthLength,
  groupProjectsByScheduleDate,
  searchCeoProjects,
  shiftJalaliMonth,
} from './ceoExecutive';
import { buildCeoReportPayload } from './ceoClientReport';
import { computeNotificationEvents } from './notificationRules';
import { getBottomBarIds, getNavSections } from '../components/navigation/navConfig';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-1',
    code: 'PRJ-1001',
    title: 'پروژه زعفرانیه',
    customerName: 'آقای کریمی',
    customerPhone: '09121112233',
    address: 'تهران، زعفرانیه، پلاک ۱۰',
    status: 'SCHEDULED',
    qcStatus: 'PENDING',
    scheduledDate: '2026-12-31',
    scheduledTime: '09:00',
    assignedTeamName: 'اکیپ نصب سجاد رحمتی',
    assignedTechnicianIds: [],
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('CEO Executive Panel & Client Report', () => {
  it('exposes exactly 4 clean CEO tabs in sidebar and mobile bottom bar', () => {
    const sections = getNavSections('CEO', {});
    expect(sections).toHaveLength(1);
    expect(sections[0].items.map((i) => i.id)).toEqual([
      'ceo_home',
      'ceo_calendar',
      'ceo_projects',
      'ceo_insights',
    ]);
    expect(getBottomBarIds('CEO')).toEqual([
      'ceo_home',
      'ceo_calendar',
      'ceo_projects',
      'ceo_insights',
    ]);
  });

  it('normalizes Persian/Arabic characters and digits in instant client search', () => {
    const projects = [
      makeProject({ id: 'p-1', code: 'PRJ-1026', customerName: 'آقای کریمی', title: 'برج سپید' }),
      makeProject({ id: 'p-2', code: 'PRJ-1108', customerName: 'خانم موسوی', title: 'نیاوران' }),
    ];

    expect(searchCeoProjects(projects, 'كريمي').map((p) => p.id)).toEqual(['p-1']);
    expect(searchCeoProjects(projects, '۱۰۲۶').map((p) => p.id)).toEqual(['p-1']);
    expect(searchCeoProjects(projects, 'موسوی نیاوران').map((p) => p.id)).toEqual(['p-2']);
  });

  it('maps project statuses to plain executive Persian without technical jargon', () => {
    expect(getCeoFriendlyStatus(makeProject({ status: 'COMPLETED', qcStatus: 'APPROVED' })).group).toBe('APPROVED');
    expect(getCeoFriendlyStatus(makeProject({ status: 'IN_PROGRESS' })).label).toContain('در حال نصب');
    expect(getCeoFriendlyStatus(makeProject({ status: 'STUCK' })).group).toBe('ATTENTION');
  });

  it('builds exact Jalali month calendars for past and future dates including leap Esfand', () => {
    // 1403 is a Persian leap year (Esfand = 30 days), 1404 is non-leap (Esfand = 29 days)
    expect(getJalaliMonthLength(1403, 12)).toBe(30);
    expect(getJalaliMonthLength(1404, 12)).toBe(29);
    expect(getJalaliMonthLength(1405, 1)).toBe(31);
    expect(getJalaliMonthLength(1405, 10)).toBe(30);

    const grid = getJalaliMonthGrid(1405, 10, '2026-12-31');
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => c.isCurrentMonth)).toHaveLength(30);
    expect(grid.some((c) => c.isToday)).toBe(true);

    expect(shiftJalaliMonth(1405, 1, -1)).toEqual({ jy: 1404, jm: 12 });
    expect(shiftJalaliMonth(1405, 12, 1)).toEqual({ jy: 1406, jm: 1 });
  });

  it('groups multi-day projects on every scheduled day sorted earliest time first', () => {
    const pLate = makeProject({ id: 'p-late', scheduledDate: '2026-12-31', scheduledTime: '14:00' });
    const pEarly = makeProject({
      id: 'p-early',
      scheduledDate: '2026-12-31',
      endDate: '2027-01-01',
      scheduledTime: '08:30',
    });
    const map = groupProjectsByScheduleDate([pLate, pEarly]);
    expect(map.get('2026-12-31')?.map((p) => p.id)).toEqual(['p-early', 'p-late']);
    expect(map.get('2027-01-01')?.map((p) => p.id)).toEqual(['p-early']);
  });

  it('strictly hides internal tickets, stuck reasons, issues, and CEO directives in CLIENT report mode', () => {
    const project = makeProject({
      id: 'p-client',
      stuckIncidents: [
        {
          id: 'st-1',
          stuckAt: '2026-12-31T08:00:00.000Z',
          category: 'MISSING_PARTS',
          description: 'کمبود ریل در انبار داخلی',
          reportedBy: 'u-lead',
          photos: [],
          resolutionStatus: 'OPEN',
          targetMaxHours: 72,
        },
      ],
      dailyLogs: [
        {
          id: 'log-1',
          date: '2026-12-31',
          createdAt: '2026-12-31T12:00:00.000Z',
          loggedBy: 'سجاد رحمتی',
          notes: 'خلاصه',
          installationReport: {
            installedItem: 'ریل و پرده پذیرایی',
            actionsTaken: 'نصب کامل ریل‌های برقی و پرده پذیرایی انجام شد',
            projectIssues: 'تأخیر داخلی کارگاه دوخت',
            leftoverItems: 'یک عدد پایه دیواری',
            nextActions: 'تنظیم نهایی ریموت',
            reportStatus: 'CONTINUING',
            projectType: 'NORMAL',
          },
        },
      ],
    });
    const tickets: Ticket[] = [
      {
        id: 't-1',
        projectId: 'p-client',
        projectCode: 'PRJ-1001',
        projectTitle: 'پروژه زعفرانیه',
        authorId: 'u-1',
        authorName: 'سجاد رحمتی',
        type: 'DAMAGED_MATERIAL',
        description: 'ایراد داخلی دوخت',
        photos: [],
        status: 'OPEN',
        isBlocking: true,
        createdAt: '2026-12-31T09:00:00.000Z',
      },
    ];
    const directives: CeoDirective[] = [
      {
        id: 'd-1',
        projectId: 'p-client',
        authorId: 'u-ceo',
        authorName: 'امید طلایی',
        message: 'کارفرما عصبانی است، تا فردا حل شود',
        priority: 'URGENT',
        createdAt: '2026-12-31T10:00:00.000Z',
        updatedAt: '2026-12-31T10:00:00.000Z',
      },
    ];

    const clientPayload = buildCeoReportPayload({
      project,
      tickets,
      directives,
      audience: 'CLIENT',
      issuerName: 'امید طلایی',
    });

    expect(clientPayload.internalTickets).toHaveLength(0);
    expect(clientPayload.internalDirectives).toHaveLength(0);
    expect(clientPayload.internalStuckReason).toBe('');
    expect(clientPayload.installations[0].issues).toBeUndefined();
    expect(clientPayload.installations[0].workDone).toContain('نصب کامل ریل‌های برقی');
    expect(clientPayload.issuerName).toBe('امید طلایی');

    const internalPayload = buildCeoReportPayload({
      project,
      tickets,
      directives,
      audience: 'INTERNAL',
      issuerName: 'امید طلایی',
    });

    expect(internalPayload.internalTickets).toHaveLength(1);
    expect(internalPayload.internalDirectives).toHaveLength(1);
    expect(internalPayload.internalStuckReason).toBe('کمبود ریل در انبار داخلی');
    expect(internalPayload.installations[0].issues).toBe('تأخیر داخلی کارگاه دوخت');
  });

  it('notifies QC_MANAGER on new CEO directive and notifies CEO when resolved', () => {
    const project = makeProject({ id: 'p-1', code: 'PRJ-1001', title: 'برج سپید' });
    const openDir: CeoDirective = {
      id: 'dir-1',
      projectId: 'p-1',
      authorId: 'u-ceo',
      authorName: 'امید طلایی',
      message: 'فردا با کارفرما تماس بگیرید',
      priority: 'URGENT',
      createdAt: '2026-12-31T10:00:00.000Z',
      updatedAt: '2026-12-31T10:00:00.000Z',
    };

    const managerEvents = computeNotificationEvents(
      { projects: [project], tickets: [], materialRequests: [], scheduleChangeRequests: [], ceoDirectives: [] },
      { projects: [project], tickets: [], materialRequests: [], scheduleChangeRequests: [], ceoDirectives: [openDir] },
      { id: 'u-qc', role: 'QC_MANAGER' }
    );

    expect(managerEvents).toHaveLength(1);
    expect(managerEvents[0].title).toBe('دستور فوری مدیرعامل');
    expect(managerEvents[0].projectId).toBe('p-1');
    expect(managerEvents[0].urgent).toBe(true);

    const resolvedDir: CeoDirective = {
      ...openDir,
      resolvedAt: '2026-12-31T11:00:00.000Z',
      resolvedBy: 'u-qc',
      resolvedByName: 'امین رحمانی',
      resolutionNote: 'تماس گرفته شد و هماهنگ شد',
    };

    const ceoEvents = computeNotificationEvents(
      { projects: [project], tickets: [], materialRequests: [], scheduleChangeRequests: [], ceoDirectives: [openDir] },
      { projects: [project], tickets: [], materialRequests: [], scheduleChangeRequests: [], ceoDirectives: [resolvedDir] },
      { id: 'u-ceo', role: 'CEO' }
    );

    expect(ceoEvents).toHaveLength(1);
    expect(ceoEvents[0].title).toBe('دستور پیگیری انجام شد');
    expect(ceoEvents[0].body).toContain('تماس گرفته شد');
  });

  it('computes attention items and 6-month Jalali trend accurately', () => {
    const p1 = makeProject({ id: 'p-1', status: 'COMPLETED', qcStatus: 'APPROVED', scheduledDate: '2026-12-31' });
    const p2 = makeProject({
      id: 'p-2',
      status: 'STUCK',
      stuckIncidents: [
        {
          id: 'st-2',
          stuckAt: '2026-12-31T08:00:00.000Z',
          category: 'SITE_NOT_READY',
          description: 'آماده نبودن برق',
          reportedBy: 'u-lead',
          photos: [],
          resolutionStatus: 'OPEN',
          targetMaxHours: 72,
        },
      ],
      scheduledDate: '2026-12-31',
    });
    const trend = computeMonthlyTrend([p1, p2], 6, new Date(2026, 11, 31, 12, 0, 0));
    expect(trend).toHaveLength(6);
    const last = trend[trend.length - 1];
    expect(last.total).toBe(2);
    expect(last.completed).toBe(1);
    expect(last.qcApproved).toBe(1);

    const attention = getCeoAttentionItems([p1, p2], [], []);
    expect(attention).toHaveLength(1);
    expect(attention[0].project.id).toBe('p-2');
    expect(attention[0].kind).toBe('STUCK');
  });
});
