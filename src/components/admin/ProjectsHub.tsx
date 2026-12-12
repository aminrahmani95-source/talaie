import React, { useMemo, useState } from 'react';
import { BarChart3, FileCheck2, FileText, List, Plus } from 'lucide-react';
import type { InstallationTeam, MaterialRequest, Project, ProjectAuditRecord, Ticket, User } from '../../types';
import { ProjectsReport } from './ProjectsReport';
import { CeoMasterRegistry } from '../ceo/CeoMasterRegistry';
import { computeSlaMetrics } from '../../utils/sla';
import { toPersianDigits } from '../../utils/jalali';
import { canUserStartContinuationPhase } from '../../utils/workPhases';
import { ProjectsBoard } from '../project/ProjectsBoard';
import type { ProjectFilter } from '../project/projectFilters';
import { TabBar } from '../ui/TabBar';
import { Button } from '../ui/Button';
import type { ProjectWorkspaceTab } from './ProjectManagerSheet';
import type { ContinueMode } from '../../utils/continueWork';

type HubTab = 'list' | 'letters' | 'report' | 'registry';

/**
 * «پروژه‌ها و گزارش»: گزارش دوره‌ای (برنامه‌ریزی‌شده، تمام‌شده، متوقف) و فهرست کامل پروژه‌ها با شناسنامه.
 * قبلاً گزارش زیر پیشخوان پنهان بود و شناسنامه یک منوی جدا.
 */
export const ProjectsHub: React.FC<{
  currentUser: User;
  projects: Project[];
  users: User[];
  teams?: InstallationTeam[];
  tickets: Ticket[];
  materialRequests: MaterialRequest[];
  /** فقط مدیر QC و مدیرعامل شناسنامه‌ی رسمی را می‌بینند */
  canSeeRegistry: boolean;
  fetchAudit: (projectId: string) => Promise<ProjectAuditRecord[]>;
  onOpenProject: (project: Project, tab?: ProjectWorkspaceTab) => void;
  /** میان‌برهای پنل کنار فهرست */
  onEditProject?: (project: Project) => void;
  continueModeOf?: (project: Project) => ContinueMode | null;
  onContinueWork?: (project: Project) => void;
  onOpenCertificate?: (project: Project) => void;
  onStartContinuationPhase?: (project: Project) => void;
  /** فیلتر اولیه‌ی فهرست (از کاشی‌های پیشخوان یا اعلان) */
  initialFilter?: ProjectFilter;
  onNewProject?: () => void;
  /** «تیکت‌ها و نامه‌ها»: همه‌ی تیکت‌ها و نامه‌های ارجاع به کارفرما */
  renderTicketsLetters?: () => React.ReactNode;
  /** تعداد نامه‌های صادرشده (روی زبانه) */
  lettersCount?: number;
}> = ({
  currentUser,
  projects,
  users,
  teams = [],
  tickets,
  materialRequests,
  canSeeRegistry,
  fetchAudit,
  onOpenProject,
  onStartContinuationPhase,
  initialFilter,
  onNewProject,
  renderTicketsLetters,
  lettersCount,
  onEditProject,
  continueModeOf,
  onContinueWork,
  onOpenCertificate,
}) => {
  const [tab, setTab] = useState<HubTab>('list');

  const kpis = useMemo(() => {
    const sla = computeSlaMetrics(tickets);
    const rated = projects.filter((p) => p.customerSatisfaction && p.customerSatisfaction > 0);
    const avg = rated.length ? Number((rated.reduce((s, p) => s + (p.customerSatisfaction || 0), 0) / rated.length).toFixed(1)) : 0;
    return [
      { label: 'کل پروژه‌های ثبت‌شده', value: toPersianDigits(projects.length) },
      { label: 'تأیید نهایی QC', value: toPersianDigits(projects.filter((p) => p.qcStatus === 'APPROVED').length), tone: 'text-emerald-600 dark:text-emerald-300' },
      { label: 'رضایت مشتری', value: avg > 0 ? `${toPersianDigits(avg)} از 5` : '—' },
      { label: 'تیکت‌های حل‌شده در مهلت', value: `${toPersianDigits(sla.onTimeRate)}٪`, tone: 'text-emerald-600 dark:text-emerald-300' },
      { label: 'تیکت‌های عقب‌افتاده', value: toPersianDigits(sla.openOverdue), tone: sla.openOverdue ? 'text-rose-600 dark:text-rose-300' : undefined },
      {
        label: 'متریال تحویل‌شده به کارگاه',
        value: toPersianDigits(materialRequests.filter((r) => r.status === 'DELIVERED_CONFIRMED').length),
      },
    ];
  }, [projects, tickets, materialRequests]);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-[24px] leading-tight font-black text-ink">پروژه‌ها</h1>
          <p className="text-[12.5px] text-ink-3 mt-0.5">هر پروژه را باز کنید تا همه‌ی کارهایش را در یک صفحه ببینید.</p>
        </div>
        {onNewProject && (
          <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => onNewProject()} className="shrink-0">
            پروژه جدید
          </Button>
        )}
      </div>
      <TabBar<HubTab>
        ariaLabel="پروژه‌ها و گزارش"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'list', label: 'فهرست پروژه‌ها', icon: <List className="w-4 h-4" /> },
          {
            id: 'letters',
            label: 'تیکت‌ها و نامه‌ها',
            icon: <FileText className="w-4 h-4" />,
            hidden: !renderTicketsLetters,
            count: lettersCount || undefined,
            tone: 'neutral',
          },
          { id: 'report', label: 'گزارش دوره‌ای', icon: <BarChart3 className="w-4 h-4" /> },
          { id: 'registry', label: 'شناسنامه‌ها', icon: <FileCheck2 className="w-4 h-4" />, hidden: !canSeeRegistry },
        ]}
      />

      {tab === 'list' ? (
        <ProjectsBoard
          projects={projects}
          tickets={tickets}
          materialRequests={materialRequests}
          users={users}
          initialFilter={initialFilter}
          onOpenProject={onOpenProject}
          onEdit={onEditProject}
          continueModeOf={continueModeOf}
          onContinue={onContinueWork}
          onOpenCertificate={onOpenCertificate}
        />
      ) : tab === 'letters' && renderTicketsLetters ? (
        renderTicketsLetters()
      ) : tab === 'report' || !canSeeRegistry ? (
        <>
          <ProjectsReport
            projects={projects}
            onOpenProject={onOpenProject}
            canContinueProject={
              onStartContinuationPhase
                ? (p) => canUserStartContinuationPhase(currentUser, p, teams)
                : undefined
            }
            onStartContinuationPhase={onStartContinuationPhase}
          />
          <section className="bg-surface rounded-xl border border-line p-3 sm:p-4">
            <h3 className="text-sm font-black text-ink mb-3">شاخص‌های کلی (همه‌ی زمان‌ها)</h3>
            <div className="grid grid-cols-2 @min-[700px]:grid-cols-3 gap-2">
              {kpis.map((k) => (
                <div key={k.label} className="p-3 rounded-lg bg-sunken border border-line">
                  <div className={`text-xl font-black tabular-nums ${k.tone || 'text-ink'}`}>{k.value}</div>
                  <div className="text-[12px] text-ink-2 mt-1">{k.label}</div>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <CeoMasterRegistry
          currentUser={currentUser}
          projects={projects}
          users={users}
          teams={teams}
          fetchAudit={fetchAudit}
          onStartContinuationPhase={onStartContinuationPhase}
          tickets={tickets}
        />
      )}
    </div>
  );
};
