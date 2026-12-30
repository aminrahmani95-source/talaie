import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ProjectCard } from '../ProjectCard';
import { TechnicianDashboard, getStaleOpenProjectDate } from '../TechnicianDashboard';
import { OperationsControlCenter } from '../../admin/OperationsControlCenter';
import { localDateKey } from '../../../utils/jalali';
import { Project, SystemSettings, User } from '../../../types';

// سرپرست همین پروژه (فقط او دکمه‌های مراحل کار را دارد)
const mockUser: User = {
  id: 'lead-1',
  name: 'رضا سرپرست',
  phone: '09120000009',
  role: 'LEAD_TECHNICIAN',
  active: true,
  teamId: 'team-1',
};

const crewTechnician: User = {
  id: 'tech-1',
  name: 'علی نصاب',
  phone: '09120000001',
  role: 'TECHNICIAN',
  active: true,
  teamId: 'team-1',
};

const baseProject: Project = {
  id: 'proj-1',
  code: 'P-101',
  title: 'پروژه تست پرده سالن',
  status: 'IN_PROGRESS',
  leadTechnicianId: 'lead-1',
  assignedTechnicianIds: ['lead-1', 'tech-1'],
  assignedTeamId: 'team-1',
  customerName: 'کارفرما تست',
  customerPhone: '09121111111',
  address: 'تهران، خیابان ولیعصر',
  scheduledDate: '1405/08/14',
  scheduledTime: '10:00',
  requiredDurationHours: 4,
  shadePanels: 1,
  curtainPanels: 1,
  proposalImages: [],
  isFullTools: true,
  toolsRequired: [],
  completionPhotos: [],
  qcStatus: 'PENDING',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('ProjectCard Action Hierarchy (Milestone 1A)', () => {
  it('Scenario 1: Project is IN_PROGRESS and before planned end date (multi-day) -> displays both full completion and shift log actions', () => {
    const multiDayProject: Project = {
      ...baseProject,
      scheduledDate: '1405/08/10',
      endDate: '2099/12/29', // Far future ISO/YMD ensuring isBeforeEndDate === true
    };

    const html = renderToString(
      createElement(ProjectCard, {
        project: multiDayProject,
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onOpenDailyLogModal: () => {},
        onUpdateStatus: () => {},
      })
    );

    // Unified InstallationReportModal button is shown for all IN_PROGRESS projects
    expect(html).toContain('ثبت گزارش نصب');
  });

  it('Scenario 2: Project is IN_PROGRESS and on/after planned end date -> displays unified installation report action', () => {
    const finalDayProject: Project = {
      ...baseProject,
      scheduledDate: '1403/01/01',
      endDate: '2020/01/01', // Past date ensuring isBeforeEndDate === false
    };

    const html = renderToString(
      createElement(ProjectCard, {
        project: finalDayProject,
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onOpenDailyLogModal: () => {},
        onUpdateStatus: () => {},
      })
    );

    expect(html).toContain('ثبت گزارش نصب');
  });

  it('Scenario 3: Single-visit project (no endDate) -> displays unified installation report action', () => {
    const singleVisitProject: Project = {
      ...baseProject,
      endDate: undefined,
    };

    const html = renderToString(
      createElement(ProjectCard, {
        project: singleVisitProject,
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onOpenDailyLogModal: () => {},
        onUpdateStatus: () => {},
      })
    );

    expect(html).toContain('ثبت گزارش نصب');
  });

  it('Scenario 4: Multi-visit project when PAUSED -> displays resumption and transit actions', () => {
    const pausedProject: Project = {
      ...baseProject,
      status: 'PAUSED',
      endDate: '2099/12/29',
    };

    const html = renderToString(
      createElement(ProjectCard, {
        project: pausedProject,
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onOpenDailyLogModal: () => {},
        onUpdateStatus: () => {},
      })
    );

    expect(html).toContain('ادامه کار (اعلام حرکت به محل)');
    expect(html).toContain('در محل پروژه هستم (شروع مستقیم ادامه نصب)');
  });

  it('Scenario 5: a crew technician (not the lead) sees the lead and the crew, and only ticket and material/shortage actions', () => {
    const html = renderToString(
      createElement(ProjectCard, {
        project: { ...baseProject, status: 'SCHEDULED', technicalHandover: { isHandoverComplete: true } as any },
        currentUser: crewTechnician,
        users: [mockUser, crewTechnician],
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onOpenDailyLogModal: () => {},
        onUpdateStatus: () => {},
        onOpenMaterialModal: () => {},
      })
    );
    expect(html).toContain('سرپرست: ');
    expect(html).toContain('رضا سرپرست');
    expect(html).toContain('علی نصاب (شما)');
    expect(html).toContain('href="tel:09120000009"');
    expect(html).toContain('ثبت ایراد');
    expect(html).toContain('درخواست متریال / کسری');
    expect(html).not.toContain('حرکت به محل نصب');
    expect(html).not.toContain('ثبت اتمام');
    expect(html).not.toContain('اعلام توقف');
  });

  it('Scenario 6: ProjectCard displays sync warning & retry button when Outbox state is HELD or FAILED', () => {
    const html = renderToString(
      createElement(ProjectCard, {
        project: { ...baseProject, status: 'IN_PROGRESS' },
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
        syncState: { state: 'HELD', count: 1, reason: 'Failed to fetch' },
        onRetrySync: () => {},
      })
    );
    expect(html).toContain('ثبت سرور ناموفق');
    expect(html).toContain('تغییر اخیر این پروژه هنوز روی سرور ثبت نشده است.');
    expect(html).toContain('بررسی و ارسال مجدد');
  });

  it('Scenario 7: OperationsControlCenter distinguishes EN_ROUTE (در مسیر) from IN_PROGRESS (در حال نصب)', () => {
    const manager: User = { id: 'qc-1', name: 'امین', phone: '0912', role: 'QC_MANAGER', active: true };
    const enRouteProj: Project = { ...baseProject, status: 'EN_ROUTE' };
    const htmlEnRoute = renderToString(
      createElement(OperationsControlCenter, {
        currentUser: manager,
        projects: [enRouteProj],
        users: [manager, mockUser],
        tickets: [],
        teamsWithMembers: [
          {
            id: 'team-1',
            name: 'اکیپ نصب 1',
            code: 'TEAM_1',
            technicians: [],
            totalMembers: 1,
            supervisorName: 'رضا سرپرست',
            createdAt: '',
            updatedAt: '',
          },
        ],
        scheduleChangeRequests: [],
        onNavigateTab: () => {},
        onOpenProject: () => {},
      })
    );
    expect(htmlEnRoute).toContain('در مسیر');
    expect(htmlEnRoute).not.toContain('در حال نصب');
  });

  it('Scenario 8: TechnicianDashboard hides CANCELLED projects returned to sales bookings', () => {
    const todayKey = localDateKey();
    const cancelledReturned: Project = {
      ...baseProject,
      id: 'proj-returned',
      code: 'PRJ-RET',
      title: 'پروژه برگشت‌خورده به رزرو',
      status: 'CANCELLED',
      returnedToBookingId: 'booking-1',
      scheduledDate: todayKey,
    };
    const activeScheduled: Project = {
      ...baseProject,
      id: 'proj-active',
      code: 'PRJ-ACT',
      title: 'پروژه فعال امروز',
      status: 'SCHEDULED',
      scheduledDate: todayKey,
    };
    const settings = { visibilityWindowDays: 7 } as SystemSettings;
    const html = renderToString(
      createElement(TechnicianDashboard, {
        currentUser: mockUser,
        settings,
        projects: [cancelledReturned, activeScheduled],
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
      })
    );
    expect(html).toContain('پروژه فعال امروز');
    expect(html).not.toContain('پروژه برگشت‌خورده به رزرو');
    expect(html).not.toContain('PRJ-RET');
  });

  it('Scenario 9: ProjectCard computes multi-day badge relative to viewDateKey and shows execution days', () => {
    const multiDay: Project = {
      ...baseProject,
      id: 'proj-md',
      status: 'SCHEDULED',
      scheduledDate: '2026-12-20',
      endDate: '2026-12-22',
    };
    const html = renderToString(
      createElement(ProjectCard, {
        project: multiDay,
        currentUser: mockUser,
        viewDateKey: '2026-12-21',
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
      })
    );
    expect(html).toContain('پروژه چندروزه');
    expect(html).toContain('روز 2 از 3');
    expect(html).toContain('روزهای اجرا:');
  });

  it('Scenario 10: TechnicianDashboard separates PAUSED multi-day projects from active jobs', () => {
    const todayKey = localDateKey();
    const pausedProj: Project = {
      ...baseProject,
      id: 'proj-paused',
      code: 'PRJ-PAU',
      title: 'پروژه نیمه‌کاره',
      status: 'PAUSED',
      scheduledDate: todayKey,
      endDate: '2099-12-30',
    };
    const settings = { visibilityWindowDays: 7 } as SystemSettings;
    const html = renderToString(
      createElement(TechnicianDashboard, {
        currentUser: mockUser,
        settings,
        projects: [pausedProj],
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
      })
    );
    expect(html).toContain('پروژه نیمه‌کاره');
    expect(html).toContain('ادامه کار (اعلام حرکت به محل)');
  });

  it('Scenario 11: TechnicianDashboard displays overdue SCHEDULED projects from past days', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 2);
    const pastKey = localDateKey(yesterday);
    const overdueProj: Project = {
      ...baseProject,
      id: 'proj-overdue',
      code: 'PRJ-OVD',
      title: 'پروژه عقب‌افتاده تست',
      status: 'SCHEDULED',
      scheduledDate: pastKey,
    };
    const settings = { visibilityWindowDays: 7 } as SystemSettings;
    const html = renderToString(
      createElement(TechnicianDashboard, {
        currentUser: mockUser,
        settings,
        projects: [overdueProj],
        onViewProposal: () => {},
        onOpenToolChecklist: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
      })
    );
    expect(html).toContain('کارهای عقب‌افتاده (شروع‌نشده از روزهای قبل)');
    expect(html).toContain('عقب‌افتاده');
    expect(html).toContain('پروژه عقب‌افتاده تست');
  });

  it('Scenario 12: getStaleOpenProjectDate detects forgotten IN_PROGRESS/EN_ROUTE jobs from previous days', () => {
    const staleBySession: Project = {
      ...baseProject,
      status: 'IN_PROGRESS',
      scheduledDate: '2026-12-10',
      workSessions: [
        { id: 'ws-1', date: '2026-12-18', startedAt: '2026-12-18T08:00:00Z' },
      ],
    };
    const freshBySession: Project = {
      ...baseProject,
      status: 'IN_PROGRESS',
      scheduledDate: '2026-12-18',
      workSessions: [
        { id: 'ws-2', date: '2026-12-19', startedAt: '2026-12-19T08:00:00Z' },
      ],
    };
    const pausedProj: Project = {
      ...baseProject,
      status: 'PAUSED',
      scheduledDate: '2026-12-10',
    };
    expect(getStaleOpenProjectDate(staleBySession, '2026-12-19')).toBe('2026-12-18');
    expect(getStaleOpenProjectDate(freshBySession, '2026-12-19')).toBeNull();
    expect(getStaleOpenProjectDate(pausedProj, '2026-12-19')).toBeNull();
  });

  it('Scenario 13: ProjectCard removes Tools button, shows History button only when reports/tickets exist, and displays specialTools + customToolsNotes', () => {
    const cleanHtml = renderToString(
      createElement(ProjectCard, {
        project: { ...baseProject, specialTools: [], customToolsNotes: '' },
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
        tickets: [],
      })
    );
    expect(cleanHtml).not.toContain('چک‌لیست ابزار مورد نیاز');
    expect(cleanHtml).not.toContain('سوابق (');
    expect(cleanHtml).not.toContain('ابزار خاص مورد نیاز');

    const withHistoryAndToolsHtml = renderToString(
      createElement(ProjectCard, {
        project: {
          ...baseProject,
          specialTools: ['فارسی‌بر', 'دریل سرکج'],
          customToolsNotes: 'مته بلند همراه باشد',
          dailyLogs: [
            {
              id: 'log-1',
              date: '2026-12-28',
              submittedByUserId: mockUser.id,
              submittedByUserName: mockUser.name,
              submittedAt: '2026-12-28T14:00:00Z',
              activitiesSummary: 'نصب مرحله اول',
              installationReport: {
                installedItem: 'شید برقی',
                actionsTaken: 'نصب ریل',
                projectIssues: '-',
                leftoverItems: '-',
                nextActions: '-',
                reportStatus: 'CONTINUING',
                projectType: 'NORMAL',
              },
            },
          ],
        },
        currentUser: mockUser,
        onViewProposal: () => {},
        onOpenTicketModal: () => {},
        onOpenCompletionModal: () => {},
        onUpdateStatus: () => {},
        tickets: [
          {
            id: 't-1',
            projectId: baseProject.id,
            category: 'نقص قطعه',
            description: 'کمبود پایه',
            severity: 'MEDIUM',
            status: 'RESOLVED',
            reportedBy: mockUser.id,
            reportedByName: mockUser.name,
            createdAt: '2026-12-28T10:00:00Z',
            resolutionNote: 'ارسال شد',
          } as any,
        ],
      })
    );
    expect(withHistoryAndToolsHtml).toContain('سوابق (2)');
    expect(withHistoryAndToolsHtml).toContain('ابزار خاص مورد نیاز: فارسی‌بر، دریل سرکج');
    expect(withHistoryAndToolsHtml).toContain('مته بلند همراه باشد');
  });
});
