import React, { useState } from 'react';
import { BarChart3, ClipboardList, FileCheck2, FileText, List, Plus } from 'lucide-react';
import type { InstallationTeam, MaterialRequest, Project, ProjectAuditRecord, Ticket, User } from '../../types';
import { ProjectsReport } from './ProjectsReport';
import { InstallationReportsExportModal } from './InstallationReportsExportModal';
import { ExecutiveAnalytics } from './ExecutiveAnalytics';
import { CeoMasterRegistry } from '../ceo/CeoMasterRegistry';
import { toPersianDigits } from '../../utils/jalali';
import { canUserStartContinuationPhase } from '../../utils/workPhases';
import { ProjectsBoard } from '../project/ProjectsBoard';
import type { ProjectFilter } from '../project/projectFilters';
import { TabBar } from '../ui/TabBar';
import { Button } from '../ui/Button';
import { DashboardTitle } from '../ui/DashboardTitle';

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
  onOpenProject: (project: Project, tab?: 'issues' | 'qc') => void;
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
}) => {
  const [tab, setTab] = useState<HubTab>('list');
  const [groupExportOpen, setGroupExportOpen] = useState(false);
  const isQcManager = currentUser.role === 'QC_MANAGER';

  return (
    <div className="space-y-4">
      <DashboardTitle
        title="پروژه‌ها"
        showDate={false}
        meta={`${toPersianDigits(projects.length)} پروژه`}
        action={
          isQcManager || onNewProject ? (
            <div className="flex items-center gap-2 shrink-0">
              {isQcManager && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ClipboardList className="w-4 h-4" />}
                  onClick={() => setGroupExportOpen(true)}
                  className="shrink-0"
                >
                  خروجی گزارش نصب
                </Button>
              )}
              {onNewProject && (
                <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => onNewProject()} className="shrink-0">
                  پروژه جدید
                </Button>
              )}
            </div>
          ) : undefined
        }
      />
      <TabBar<HubTab>
        ariaLabel="پروژه‌ها و گزارش"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'list', label: 'فهرست', icon: <List className="w-4 h-4" /> },
          {
            id: 'letters',
            label: 'تیکت‌ها',
            icon: <FileText className="w-4 h-4" />,
            hidden: !renderTicketsLetters,
            count: lettersCount || undefined,
            tone: 'neutral',
          },
          { id: 'report', label: 'گزارش', icon: <BarChart3 className="w-4 h-4" /> },
          { id: 'registry', label: 'شناسنامه', icon: <FileCheck2 className="w-4 h-4" />, hidden: !canSeeRegistry },
        ]}
      />

      {tab === 'list' ? (
        <ProjectsBoard projects={projects} tickets={tickets} initialFilter={initialFilter} onOpenProject={onOpenProject} />
      ) : tab === 'letters' && renderTicketsLetters ? (
        renderTicketsLetters()
      ) : tab === 'report' || !canSeeRegistry ? (
        <div className="space-y-6">
          <ExecutiveAnalytics
            projects={projects}
            tickets={tickets}
            materialRequests={materialRequests}
          />
          <ProjectsReport
            projects={projects}
            users={users}
            onOpenProject={onOpenProject}
            canContinueProject={
              onStartContinuationPhase
                ? (p) => canUserStartContinuationPhase(currentUser, p, teams)
                : undefined
            }
            onStartContinuationPhase={onStartContinuationPhase}
          />
        </div>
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

      {groupExportOpen && isQcManager && (
        <InstallationReportsExportModal
          projects={projects}
          issuerName={currentUser.name}
          onClose={() => setGroupExportOpen(false)}
        />
      )}
    </div>
  );
};
