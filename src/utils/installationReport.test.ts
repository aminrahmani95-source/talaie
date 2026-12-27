import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type { Project } from '../types';
import {
  buildDefaultInstalledItem,
  buildDefaultProjectType,
  buildGroupInstallationReportRows,
  buildInstallationReportWorkbook,
  extractProjectInstallationReports,
  formatInstallationReportSummary,
  getMultiDayReportContext,
} from './installationReport';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-1',
    code: 'PRJ-1001',
    title: 'پروژه تست طلایی',
    customerName: 'خانم احمدی',
    customerPhone: '09120000000',
    address: 'تهران',
    shadePanels: 2,
    curtainPanels: 3,
    railCount: 4,
    proposalImages: [],
    scheduledDate: '2026-12-20',
    scheduledTime: '09:30',
    assignedTeamId: 'team-1',
    assignedTeamName: 'اکیپ اول',
    assignedTechnicianIds: ['u-1'],
    isFullTools: true,
    toolsRequired: [],
    status: 'IN_PROGRESS',
    completionPhotos: [],
    qcStatus: 'NOT_STARTED',
    createdAt: '2026-12-19T08:00:00Z',
    ...overrides,
  };
}

describe('installationReport utilities', () => {
  it('suggests installed item and project type from project specs', () => {
    const p1 = makeProject({ railCount: 4, curtainPanels: 3, shadePanels: 2, mechanismType: 'موتور سامفی' });
    expect(buildDefaultInstalledItem(p1)).toBe('ریل و پرده و شید و موتور و برقی');
    expect(buildDefaultProjectType(p1)).toBe('NORMAL');

    const p2 = makeProject({ qcStatus: 'REJECTED' });
    expect(buildDefaultProjectType(p2)).toBe('CORRECTIVE');

    const p3 = makeProject({ currentPhase: 2 });
    expect(buildDefaultProjectType(p3)).toBe('COMPLEMENTARY');
  });

  it('extracts structured 7-column reports in chronological order and ignores legacy logs', () => {
    const p = makeProject({
      dailyLogs: [
        {
          id: 'legacy-1',
          date: '2026-12-19',
          note: 'لاگ قدیمی بدون ساختار ۷ ستونی',
          photos: [],
          byUserId: 'u-1',
          byUserName: 'سجاد رحمتی',
          createdAt: '2026-12-19T15:00:00Z',
        },
        {
          id: 'rep-2',
          date: '2026-12-21',
          photos: ['a.jpg'],
          byUserId: 'u-1',
          byUserName: 'سجاد رحمتی',
          createdAt: '2026-12-21T16:00:00Z',
          installationReport: {
            installedItem: 'پرده دکوری',
            actionsTaken: 'نصب پرده دکوری و اتوکشی کامل',
            projectIssues: '-',
            leftoverItems: '-',
            nextActions: '-',
            reportStatus: 'COMPLETED',
            projectType: 'COMPLEMENTARY',
          },
        },
        {
          id: 'rep-1',
          date: '2026-12-20',
          photos: ['b.jpg'],
          byUserId: 'u-1',
          byUserName: 'سجاد رحمتی',
          createdAt: '2026-12-20T16:00:00Z',
          installationReport: {
            installedItem: 'ریل و پرده',
            actionsTaken: 'نصب ۴ عدد ریل هلندی',
            projectIssues: 'یک تخته دکور آماده نبود',
            leftoverItems: '-',
            nextActions: 'نصب دکور پس از ارسال',
            reportStatus: 'CONTINUING',
            projectType: 'NORMAL',
          },
        },
      ],
    });

    const rows = extractProjectInstallationReports(p);
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe('rep-1');
    expect(rows[1].id).toBe('rep-2');
    expect(formatInstallationReportSummary(rows[0].report)).toContain('آیتم نصب‌شده: ریل و پرده');
    expect(formatInstallationReportSummary(rows[0].report)).toContain('وضعیت: ادامه دارد | نوع: عادی');
  });

  it('filters group rows by single date, range, team, and query, and builds valid RTL Excel workbooks', async () => {
    const p1 = makeProject({
      id: 'p-1',
      assignedTeamId: 'team-1',
      assignedTeamName: 'اکیپ سجاد',
      dailyLogs: [
        {
          id: 'r-1',
          date: '2026-12-20',
          photos: [],
          byUserId: 'u-1',
          byUserName: 'سجاد رحمتی',
          createdAt: '2026-12-20T14:00:00Z',
          installationReport: {
            installedItem: 'ریل و پرده',
            actionsTaken: 'نصب ریل هلندی',
            projectIssues: '-',
            leftoverItems: '-',
            nextActions: '-',
            reportStatus: 'COMPLETED',
            projectType: 'NORMAL',
          },
        },
      ],
    });
    const p2 = makeProject({
      id: 'p-2',
      code: 'PRJ-1002',
      title: 'پروژه دوم',
      assignedTeamId: 'team-2',
      assignedTeamName: 'اکیپ حمیدرضا',
      dailyLogs: [
        {
          id: 'r-2',
          date: '2026-12-22',
          photos: [],
          byUserId: 'u-2',
          byUserName: 'حمیدرضا ترکمنی',
          createdAt: '2026-12-22T14:00:00Z',
          installationReport: {
            installedItem: 'شید',
            actionsTaken: 'نصب ۳ شید برقی',
            projectIssues: 'برق پنجره قطع بود',
            leftoverItems: 'یک عدد ریموت',
            nextActions: 'تست موتور پس از وصل برق',
            reportStatus: 'STOPPED',
            projectType: 'CORRECTIVE',
          },
        },
      ],
    });

    const singleDay = buildGroupInstallationReportRows([p1, p2], {
      dateMode: 'SINGLE',
      singleDate: '2026-12-20',
    });
    expect(singleDay.map((r) => r.id)).toEqual(['r-1']);

    const byTeam = buildGroupInstallationReportRows([p1, p2], {
      dateMode: 'ALL',
      teamKey: 'team-2',
    });
    expect(byTeam.map((r) => r.id)).toEqual(['r-2']);

    const byRange = buildGroupInstallationReportRows([p1, p2], {
      dateMode: 'RANGE',
      dateFrom: '2026-12-20',
      dateTo: '2026-12-22',
    });
    expect(byRange).toHaveLength(2);

    const wb = buildInstallationReportWorkbook(ExcelJS, {
      mode: 'group',
      title: 'گزارش گروهی نصب',
      subtitle: 'تست',
      rows: byRange,
    });
    const ws = wb.getWorksheet('گزارش نصب');
    expect(ws).toBeTruthy();
    expect(ws!.views[0].rightToLeft).toBe(true);
    expect(ws!.getRow(4).getCell(4).value).toBe('آیتم نصب شده');
    expect(ws!.getRow(4).getCell(10).value).toBe('نوع پروژه');
    expect(ws!.getRow(5).getCell(9).value).toBe('متوقف شد');
  });

  it('defaults multi-day projects before their final day to CONTINUING and final/single-day to COMPLETED', () => {
    const multiDay = makeProject({
      scheduledDate: '2026-12-27',
      endDate: '2026-12-29',
    });
    const day1 = getMultiDayReportContext(multiDay, '2026-12-27');
    expect(day1.isMultiDay).toBe(true);
    expect(day1.isBeforeFinalDay).toBe(true);
    expect(day1.defaultStatus).toBe('CONTINUING');
    expect(day1.currentDayIndex).toBe(1);
    expect(day1.totalDays).toBe(3);
    expect(day1.remainingDaysAfterToday).toBe(2);

    const day3 = getMultiDayReportContext(multiDay, '2026-12-29');
    expect(day3.isBeforeFinalDay).toBe(false);
    expect(day3.defaultStatus).toBe('COMPLETED');

    const singleDay = makeProject({ scheduledDate: '2026-12-27', endDate: '2026-12-27' });
    const single = getMultiDayReportContext(singleDay, '2026-12-27');
    expect(single.isMultiDay).toBe(false);
    expect(single.defaultStatus).toBe('COMPLETED');
  });
});
