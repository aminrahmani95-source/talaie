/**
 * صفحه‌ها و مودال‌هایی که با تقسیم کد (code-split) بارگذاری می‌شوند.
 * تکنسین‌ها هرگز کد صفحات مدیریتی را دانلود نمی‌کنند؛ هر صفحه فقط هنگام نیاز لود می‌شود.
 */
import React from 'react';
import { applyServiceWorkerUpdate, hasWaitingServiceWorkerUpdate } from './registerServiceWorker';

const CHUNK_RELOAD_KEY = 'talaie_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

function isDynamicImportError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('unable to preload css') ||
    msg.includes('load failed') ||
    msg.includes('chunkloaderror') ||
    msg.includes('loading chunk')
  );
}

function reloadIntoLatestVersion(): void {
  if (hasWaitingServiceWorkerUpdate()) {
    applyServiceWorkerUpdate();
    return;
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          window.setTimeout(() => window.location.reload(), 1200);
        } else {
          reg?.update().catch(() => undefined);
          window.location.reload();
        }
      })
      .catch(() => window.location.reload());
    return;
  }
  window.location.reload();
}

/**
 * پس از انتشار نسخه جدید، تب‌های بازِ قدیمی ممکن است به فایل JS حذف‌شده اشاره کنند.
 * اگر آنلاین هستیم و اخیراً رفرش نکرده‌ایم، ابتدا SW منتظر را فعال و سپس صفحه را تازه می‌کند.
 */
function lazyWithReload<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    loader().catch((err) => {
      if (typeof window !== 'undefined' && navigator.onLine !== false && isDynamicImportError(err)) {
        try {
          const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
          if (Date.now() - lastReload > CHUNK_RELOAD_COOLDOWN_MS) {
            sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
            reloadIntoLatestVersion();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          // ignore storage errors
        }
      }
      throw err;
    })
  );
}

// Code-split Manager Screens so technicians never download manager JS
export const OperationsControlCenter = lazyWithReload(() =>
  import('../components/admin/OperationsControlCenter').then((m) => ({ default: m.OperationsControlCenter }))
);
export const MonthPlanner = lazyWithReload(() =>
  import('../components/admin/MonthPlanner').then((m) => ({ default: m.MonthPlanner }))
);
export const QcDesk = lazyWithReload(() =>
  import('../components/admin/QcDesk').then((m) => ({ default: m.QcDesk }))
);
export const TicketCenter = lazyWithReload(() =>
  import('../components/admin/TicketCenter').then((m) => ({ default: m.TicketCenter }))
);
export const CoordinatorWarehouseView = lazyWithReload(() =>
  import('../components/admin/CoordinatorWarehouseView').then((m) => ({ default: m.CoordinatorWarehouseView }))
);
export const MaterialCenter = lazyWithReload(() =>
  import('../components/admin/MaterialCenter').then((m) => ({ default: m.MaterialCenter }))
);
export const TechniciansManager = lazyWithReload(() =>
  import('../components/admin/TechniciansManager').then((m) => ({ default: m.TechniciansManager }))
);
export const LeaveRequestsManager = lazyWithReload(() =>
  import('../components/admin/LeaveRequestsManager').then((m) => ({ default: m.LeaveRequestsManager }))
);
export const SettingsView = lazyWithReload(() =>
  import('../components/admin/SettingsView').then((m) => ({ default: m.SettingsView }))
);
export const IssuesDesk = lazyWithReload(() =>
  import('../components/admin/IssuesDesk').then((m) => ({ default: m.IssuesDesk }))
);
export const ProjectsHub = lazyWithReload(() =>
  import('../components/admin/ProjectsHub').then((m) => ({ default: m.ProjectsHub }))
);
export const ContinuePickerModal = lazyWithReload(() =>
  import('../components/admin/ContinuePickerModal').then((m) => ({ default: m.ContinuePickerModal }))
);
export const TicketsLettersHub = lazyWithReload(() =>
  import('../components/admin/TicketsLettersHub').then((m) => ({ default: m.TicketsLettersHub }))
);
export const ReferralLettersList = lazyWithReload(() =>
  import('../components/common/ReferralLettersList').then((m) => ({ default: m.ReferralLettersList }))
);
export const StuckProjectsDesk = lazyWithReload(() =>
  import('../components/admin/StuckProjectsDesk').then((m) => ({ default: m.StuckProjectsDesk }))
);
export const PreInstallationModal = lazyWithReload(() =>
  import('../components/admin/PreInstallationModal').then((m) => ({ default: m.PreInstallationModal }))
);
export const PersonnelEvaluationModal = lazyWithReload(() =>
  import('../components/admin/PersonnelEvaluationModal').then((m) => ({ default: m.PersonnelEvaluationModal }))
);
export const FailedOperationsModal = lazyWithReload(() =>
  import('../components/admin/FailedOperationsModal').then((m) => ({ default: m.FailedOperationsModal }))
);
export const PendingOperationsModal = lazyWithReload(() =>
  import('../components/admin/PendingOperationsModal').then((m) => ({ default: m.PendingOperationsModal }))
);
export const CeoMasterRegistry = lazyWithReload(() =>
  import('../components/ceo/CeoMasterRegistry').then((m) => ({ default: m.CeoMasterRegistry }))
);
export const ProjectDossierModal = lazyWithReload(() =>
  import('../components/ceo/ProjectDossierModal').then((m) => ({ default: m.ProjectDossierModal }))
);
export const ProjectPassportPrint = lazyWithReload(() =>
  import('../components/common/ProjectPassportPrint').then((m) => ({ default: m.ProjectPassportPrint }))
);
export const MeasurementDashboard = lazyWithReload(() =>
  import('../components/measurement/MeasurementDashboard').then((m) => ({ default: m.MeasurementDashboard }))
);
export const WarehouseDesk = lazyWithReload(() =>
  import('../components/warehouse/WarehouseDesk').then((m) => ({ default: m.WarehouseDesk }))
);
export const SalesPortal = lazyWithReload(() =>
  import('../components/sales/SalesPortal').then((m) => ({ default: m.SalesPortal }))
);

// Code-split Modals loaded on demand
export const ProjectFormModal = lazyWithReload(() =>
  import('../components/admin/ProjectFormModal').then((m) => ({ default: m.ProjectFormModal }))
);
export const ProposalViewerModal = lazyWithReload(() =>
  import('../components/ProposalViewerModal').then((m) => ({ default: m.ProposalViewerModal }))
);
export const TicketModal = lazyWithReload(() =>
  import('../components/TicketModal').then((m) => ({ default: m.TicketModal }))
);
export const MaterialRequestModal = lazyWithReload(() =>
  import('../components/technician/MaterialRequestModal').then((m) => ({ default: m.MaterialRequestModal }))
);
export const ToolChecklistDrawer = lazyWithReload(() =>
  import('../components/technician/ToolChecklistDrawer').then((m) => ({ default: m.ToolChecklistDrawer }))
);
export const InstallationReportModal = lazyWithReload(() =>
  import('../components/technician/InstallationReportModal').then((m) => ({ default: m.InstallationReportModal }))
);
export const InstallationReportsExportModal = lazyWithReload(() =>
  import('../components/admin/InstallationReportsExportModal').then((m) => ({ default: m.InstallationReportsExportModal }))
);
export const HandoverCertificateModal = lazyWithReload(() =>
  import('../components/HandoverCertificateModal').then((m) => ({ default: m.HandoverCertificateModal }))
);
export const ReportStuckModal = lazyWithReload(() =>
  import('../components/technician/ReportStuckModal').then((m) => ({ default: m.ReportStuckModal }))
);
export const ProjectManagerSheet = lazyWithReload(() =>
  import('../components/admin/ProjectManagerSheet').then((m) => ({ default: m.ProjectManagerSheet }))
);
export const ContinuationPhaseModal = lazyWithReload(() =>
  import('../components/admin/ContinuationPhaseModal').then((m) => ({ default: m.ContinuationPhaseModal }))
);

// Dedicated Executive CEO Experience (4 clean tabs + branded client report export)
export const CeoExecutiveHome = lazyWithReload(() =>
  import('../components/ceo/CeoExecutiveHome').then((m) => ({ default: m.CeoExecutiveHome }))
);
export const CeoCalendarView = lazyWithReload(() =>
  import('../components/ceo/CeoCalendarView').then((m) => ({ default: m.CeoCalendarView }))
);
export const CeoProjectsArchive = lazyWithReload(() =>
  import('../components/ceo/CeoProjectsArchive').then((m) => ({ default: m.CeoProjectsArchive }))
);
export const CeoInsightsView = lazyWithReload(() =>
  import('../components/ceo/CeoInsightsView').then((m) => ({ default: m.CeoInsightsView }))
);
export const CeoClientReportModal = lazyWithReload(() =>
  import('../components/ceo/CeoClientReportModal').then((m) => ({ default: m.CeoClientReportModal }))
);
