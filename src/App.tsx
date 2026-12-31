import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Project,
  ProjectStatus,
  User,
  Ticket,
  SystemSettings,
  HandoverChecklist,
  SiteReadinessInspection,
  PersonnelEvaluation,
  StuckIncident,
  DailyLog,
  DailyActivityProgress,
  InstallationTeam,
  TeamManagementMode,
  TeamMember,
  InstallationTeamWithMembers,
  ScheduleChangeRequest,
  MaterialRequest,
  CustomerAcceptanceRecord,
  UserRole,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  CeoDirective,
  CeoDirectivePriority,
} from './types';
import { StorageService } from './utils/storage';
import { TEST_USERS, DEFAULT_TEAMS, DEFAULT_TEAM_MEMBERS } from './utils/testUsers';
import { SupabaseSyncService, isValidUUID } from './utils/supabase';
import { startSalesBookingSync } from './utils/salesBookingSync';
import {
  setSalesCapacityConfig,
  findBookingForProject,
  canReturnProjectToBooking,
  canSendProjectToBooking,
  unlinkBookingFromProject,
  createSalesBooking,
  deleteSalesBooking,
} from './utils/salesCapacity';
import { getUserDisplayTitle, getUserRoleLabel } from './utils/roleLabels';
import { buildWarehouseReferralTicket } from './utils/ticketFactory';
import { defaultTeamName, nextTeamCode, resolveProjectTeamName, resolveTeamDisplayName } from './utils/teamNaming';
import { getIncompleteActivitiesSummary } from './utils/planProgress';
import { buildActionQueue } from './utils/actionQueue';
import { captureArrayBaseline } from './utils/arrayRebase';
import { useNotificationWatcher } from './hooks/useNotificationWatcher';
import { useSalesBookings } from './hooks/useSalesBookings';
import { NOTIFICATION_OPEN_TAB_EVENT, markLocalChange, type NotificationOpenPayload } from './utils/notifications';
import { NotificationPrompt } from './components/layout/NotificationBell';
import { ServerSetupBanner } from './components/layout/ServerSetupBanner';
import { useTheme } from './hooks/useTheme';
import { useLatestRef } from './hooks/useLatestRef';
import { OfflineBanner } from './components/layout/OfflineBanner';
import { SplashScreen } from './components/layout/SplashScreen';
import { ImpersonationBanner } from './components/layout/ImpersonationBanner';
import { computeNavCounts, isStuckOpen } from './utils/navCounts';
import { Outbox, OutboxMutation, OfflineQueue, OPERATION_FAILED_EVENT, SERVER_COPY_EVENT, getLastServerWriteAt, getLastServerDeleteAt, isRetryableHold } from './utils/offlineQueue';
import type { ProjectSyncBadgeState } from './components/technician/ProjectCard';
import {
  validateProjectPatchRoleGuards,
  validateTicketRoleGuards,
  validateEvaluationRoleGuards,
  validateProjectDeleteRoleGuards,
  isValidStatusTransition,
  isHandoverGatePassed,
} from './utils/roleGuards';
import {
  createConfirmTransferReceiptPayload,
  createManagerOverrideTransferPayload,
  getLatestTeamTransfer,
  isTransferResolved,
} from './utils/teamTransfer';
import {
  canCreateMaterialRequest,
  canConfirmMaterialReceipt,
} from './utils/materialRequests';
import { createDefectResolutionPayload } from './utils/qcWorkflow';
import { buildSalesSignoffPatch, type SalesSignoffInput } from './utils/salesSignoff';
import { collectReferralLetters } from './utils/referralLetters';
import { buildSalesFeedbackTicket } from './utils/salesFeedback';
import { continueLabel, continueModeFor } from './utils/continueWork';
import { getDisplayName } from './utils/technicianName';
import { reportClientError, describeError } from './utils/errorReporter';
import {
  coordinatorTeamIds,
  qcExcludedTeamIds,
  isProjectInScope,
  isTabAllowedForCoordinator,
  isTeamActive,
  scopeMaterialRequests,
  scopeProjects,
  scopeTickets,
  COORDINATOR_READONLY_MESSAGE,
  COORDINATOR_TEAM_REQUIRED_MESSAGE,
  QC_COORDINATOR_ONLY_MESSAGE,
} from './utils/coordinatorScope';
import { buildWarehousePatch, WarehouseAction } from './utils/warehouseStatus';
import { autoResolveStuckPatch } from './utils/stuck';
import { localDateKey, toPersianDigits, formatJalali } from './utils/jalali';
import { Header } from './components/Header';
import { LoginModal } from './components/LoginModal';
import { TechnicianDashboard } from './components/technician/TechnicianDashboard';
import { Toast, ToastMessage, TOAST_EVENT } from './components/Toast';
import { Sidebar } from './components/navigation/Sidebar';
import { BottomNav, ManagerTab } from './components/navigation/BottomNav';
import { DashboardSkeleton } from './components/ui/DashboardSkeleton';
import type { ProjectFormSaveData } from './components/admin/ProjectFormModal';

import {
  OperationsControlCenter,
  MonthPlanner,
  QcDesk,
  StuckProjectsDesk,
  TicketsLettersHub,
  ReferralLettersList,
  ContinuePickerModal,
  TicketCenter,
  MaterialCenter,
  CoordinatorWarehouseView,
  TechniciansManager,
  LeaveRequestsManager,
  SettingsView,
  ProjectsHub,
  PreInstallationModal,
  PersonnelEvaluationModal,
  FailedOperationsModal,
  PendingOperationsModal,
  CeoMasterRegistry,
  ProjectDossierModal,
  ProjectPassportPrint,
  MeasurementDashboard,
  SalesPortal,
  ProjectFormModal,
  ProposalViewerModal,
  TicketModal,
  MaterialRequestModal,
  ToolChecklistDrawer,
  InstallationReportModal,
  HandoverCertificateModal,
  ReportStuckModal,
  ProjectManagerSheet,
  ContinuationPhaseModal,
  CeoExecutiveHome,
  CeoCalendarView,
  CeoProjectsArchive,
  CeoInsightsView,
  CeoClientReportModal,
} from './app/lazyScreens';
import type { CeoProjectFilter } from './components/ceo/CeoProjectsArchive';
import type { InstallationReportSubmitPayload } from './components/technician/InstallationReportModal';
import { formatInstallationReportSummary } from './utils/installationReport';
import {
  buildPausedContinuationDayPatch,
  buildRescheduleCleanupPatch,
  getStaleOpenDateKey,
} from './utils/triageAndDiscipline';

import type { ProjectWorkspaceTab } from './components/admin/ProjectManagerSheet';
import type { ProjectFilter } from './components/project/projectFilters';
import { Section } from './components/ui/Section';
import { isStuckOpen as isProjectStuckOpen } from './utils/navCounts';

// Re-exported for backward compatibility (tests import it from App)
export { getUserRoleLabel } from './utils/roleLabels';

/** true when a Supabase server is configured (otherwise the app runs on local sample data) */
const isServerMode = () => SupabaseSyncService.getClient() !== null;

/** records this device changed (or deleted) on the server after `since` keep their on-screen version */
function keepNewerLocal<T extends { id: string }>(fromServer: T[], onScreen: T[], keyPrefix: string, since: number): T[] {
  const withoutDeleted = fromServer.filter((r) => getLastServerDeleteAt(`${keyPrefix}:${r.id}`) <= since);
  const newer = onScreen.filter(
    (r) =>
      getLastServerWriteAt(`${keyPrefix}:${r.id}`) > since &&
      getLastServerDeleteAt(`${keyPrefix}:${r.id}`) <= since
  );
  if (newer.length === 0) return withoutDeleted;
  const byId = new Map(newer.map((r) => [r.id, r]));
  const result = withoutDeleted.map((r) => byId.get(r.id) ?? r);
  for (const r of newer) {
    if (!withoutDeleted.some((x) => x.id === r.id)) result.unshift(r);
  }
  return result;
}

export const App: React.FC = () => {
  // Session & Authentication via Supabase Auth
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [isSyncedWithServer, setIsSyncedWithServer] = useState<boolean>(false);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [failedQueueCount, setFailedQueueCount] = useState<number>(0);
  const [projectSyncStates, setProjectSyncStates] = useState<Map<string, ProjectSyncBadgeState>>(() => new Map());
  const [isFailedOpsModalOpen, setIsFailedOpsModalOpen] = useState<boolean>(false);
  const [isPendingOpsModalOpen, setIsPendingOpsModalOpen] = useState<boolean>(false);

  // CEO Impersonation Mode (ورود و بازرسی پنل پرسنل توسط مدیرعامل)
  const [impersonatorCeo, setImpersonatorCeo] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('talaie_impersonator_ceo');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  /**
   * Server answer for people, teams and memberships replaces the local copy.
   * null = that request failed, so the cached copy is kept. Local "deleted" markers are
   * cleared because the server list already reflects every deletion.
   */
  const applyServerPeople = useCallback(
    (cloudUsers: User[] | null, cloudTeams: InstallationTeam[] | null, cloudMembers: TeamMember[] | null) => {
      if (cloudUsers) {
        StorageService.clearDeletedUserIds();
        StorageService.saveUsers(cloudUsers);
        setUsers(cloudUsers);
      }
      if (cloudTeams) {
        StorageService.saveTeams(cloudTeams);
        setTeams(cloudTeams);
      }
      if (cloudMembers) {
        StorageService.clearDeletedTeamMemberIds();
        StorageService.saveTeamMembers(cloudMembers);
        setTeamMembers(cloudMembers);
      }
    },
    [],
  );

  /** re-read people/teams from the server right after a change, so the screen shows what was really saved */
  const refreshPeopleFromServer = useCallback(async () => {
    if (!isServerMode()) return;
    const [u, t, m] = await Promise.all([
      SupabaseSyncService.fetchProfiles().catch(() => null),
      SupabaseSyncService.fetchInstallationTeams().catch(() => null),
      SupabaseSyncService.fetchTeamMembers().catch(() => null),
    ]);
    applyServerPeople(u, t, m);
  }, [applyServerPeople]);

  const [users, setUsers] = useState<User[]>(() => {
    const isInitialized = StorageService.isInitialized();
    const stored = StorageService.getUsers();
    const deletedIds = StorageService.getDeletedUserIds();

    // Connected to a server: the people list comes from the server only. Records this
    // device invented (sample people, or ones whose save failed) are dropped, otherwise
    // every phone/PC kept showing its own different list.
    if (isServerMode()) {
      return stored.filter((u) => isValidUUID(u.id));
    }

    // Fresh first run
    if (!isInitialized && stored.length === 0) {
      StorageService.markInitialized(true);
      const initialUsers = TEST_USERS.filter((tu) => !deletedIds.has(tu.id));
      StorageService.saveUsers(initialUsers);
      return initialUsers;
    }

    // Existing storage that predates the isInitialized flag
    if (!isInitialized && stored.length > 0) {
      StorageService.markInitialized(true);
    }

    // Never re-seed deleted test users!
    return stored.filter((u) => !deletedIds.has(u.id));
  });
  const [teams, setTeams] = useState<InstallationTeam[]>(() => {
    const isInitialized = StorageService.isInitialized();
    const stored = StorageService.getTeams();
    if (isServerMode()) return stored.filter((t) => isValidUUID(t.id));
    if (!isInitialized && stored.length === 0) {
      StorageService.saveTeams(DEFAULT_TEAMS);
      return DEFAULT_TEAMS;
    }
    return stored.length > 0 ? stored : (isInitialized ? [] : DEFAULT_TEAMS);
  });
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    const isInitialized = StorageService.isInitialized();
    const stored = StorageService.getTeamMembers();
    const deletedMemberIds = StorageService.getDeletedTeamMemberIds();
    const deletedUserIds = StorageService.getDeletedUserIds();
    if (isServerMode()) return stored.filter((m) => isValidUUID(m.teamId) && isValidUUID(m.userId));
    if (!isInitialized && stored.length === 0) {
      const initialMembers = DEFAULT_TEAM_MEMBERS.filter(
        (m) => !deletedMemberIds.has(m.id) && !deletedUserIds.has(m.userId)
      );
      StorageService.saveTeamMembers(initialMembers);
      return initialMembers;
    }
    return stored.filter((m) => !deletedMemberIds.has(m.id) && !deletedUserIds.has(m.userId));
  });
  const [projects, setProjects] = useState<Project[]>(() => StorageService.getProjects());
  const salesBookings = useSalesBookings();
  const [tickets, setTickets] = useState<Ticket[]>(() => StorageService.getTickets());
  const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [ceoDirectives, setCeoDirectives] = useState<CeoDirective[]>([]);
  const [ceoProjectFilter, setCeoProjectFilter] = useState<CeoProjectFilter>('ALL');
  const [ceoReportProject, setCeoReportProject] = useState<Project | null>(null);
  const [settings, setSettings] = useState<SystemSettings>(() => StorageService.getSettings());
  const [scheduleChangeRequests, setScheduleChangeRequests] = useState<ScheduleChangeRequest[]>([]);

  const hydratedUserIdRef = useRef<string | null>(null);

  // Fast offline restore of user-scoped cached data when user session is active
  useEffect(() => {
    if (currentUser?.id) {
      const cachedProjects = StorageService.getProjects(currentUser.id);
      const cachedTickets = StorageService.getTickets(currentUser.id);
      const cachedMaterials = StorageService.getMaterialRequests(currentUser.id);
      if (cachedProjects.length > 0) {
        setProjects(cachedProjects);
        projectsRef.current = cachedProjects;
      }
      if (cachedTickets.length > 0) {
        setTickets(cachedTickets);
        ticketsRef.current = cachedTickets;
      }
      if (cachedMaterials.length > 0) {
        setMaterialRequests(cachedMaterials);
        materialRequestsRef.current = cachedMaterials;
      }
      hydratedUserIdRef.current = currentUser.id;
    } else {
      hydratedUserIdRef.current = null;
    }
  }, [currentUser?.id]);

  // A person's team lives in team_members on the server, not on their profile. Without this,
  // a team member only saw projects that named them personally (not their team's projects),
  // and could not log, ticket or request material on them from their own phone.
  const teamIdOf = useCallback(
    (userId: string | undefined, fallback?: string) => {
      if (!userId) return fallback;
      const membership = teamMembers.find((m) => m.userId === userId);
      if (membership) return membership.teamId;
      return isServerMode() ? undefined : fallback;
    },
    [teamMembers],
  );

  const usersWithTeams = useMemo(
    () => users.map((u) => {
      const teamId = teamIdOf(u.id, u.teamId);
      return teamId === u.teamId ? u : { ...u, teamId };
    }),
    [users, teamIdOf],
  );

  useEffect(() => {
    if (!currentUser) return;
    const teamId = teamIdOf(currentUser.id, currentUser.teamId);
    if (teamId !== currentUser.teamId) {
      setCurrentUser((prev) => (prev && prev.id === currentUser.id ? { ...prev, teamId } : prev));
    }
  }, [currentUser, teamIdOf]);

  const teamsWithMembers: InstallationTeamWithMembers[] = useMemo(() => {
    return teams.map((team) => {
      const leadMember = teamMembers.find((m) => m.teamId === team.id && m.roleInTeam === 'LEAD');
      const supervisor = leadMember
        ? users.find((u) => u.id === leadMember.userId)
        : team.supervisorId
        ? users.find((u) => u.id === team.supervisorId)
        : undefined;
      const supervisorDisplayName = supervisor ? getDisplayName(supervisor.name) : undefined;
      const dynamicName = resolveTeamDisplayName(
        { ...team, supervisorName: supervisorDisplayName },
        users,
        teamMembers
      );
      const techMembers = teamMembers.filter((m) => m.teamId === team.id && m.roleInTeam === 'TECHNICIAN');
      const technicians = techMembers
        .map((m) => users.find((u) => u.id === m.userId))
        .filter(Boolean) as User[];
      return {
        ...team,
        name: dynamicName,
        supervisor,
        supervisorName: supervisorDisplayName,
        technicians,
        totalMembers: (supervisor ? 1 : 0) + technicians.length,
      };
    });
  }, [teams, teamMembers, users]);

  // Keep a synchronous ref of projects for predictable state updates in handlers
  const projectsRef = useLatestRef(projects);

  // Real warehouse person for auto-referred tickets (previously a hardcoded placeholder user id)
  const warehouseAssignee = useMemo(
    () => users.find((u) => u.role === 'WAREHOUSE' && u.active !== false) || null,
    [users]
  );

  // Synchronous ref of tickets (used by handlers that append tickets after async commits)
  const ticketsRef = useLatestRef(tickets);
  const materialRequestsRef = useLatestRef(materialRequests);
  const impersonatorCeoRef = useLatestRef(impersonatorCeo);

  // Request sequence tracker to drop stale server responses
  const fetchSeqRef = useRef<number>(0);
  const sessionEpochRef = useRef<number>(1);
  const isSyncedWithServerRef = useRef<boolean>(false);
  useEffect(() => {
    isSyncedWithServerRef.current = isSyncedWithServer;
  }, [isSyncedWithServer]);
  const manualReconnectRef = useRef<(() => void) | null>(null);

  // Subscribe to user-scoped offline operations queue counts & per-project sync state
  useEffect(() => {
    if (!currentUser?.id) {
      setPendingQueueCount(0);
      setFailedQueueCount(0);
      setProjectSyncStates(new Map());
      return;
    }
    const uid = currentUser.id;
    const refreshQueueMeta = async () => {
      try {
        const [pendingOps, failedOps] = await Promise.all([
          OfflineQueue.getPendingOperations(uid),
          OfflineQueue.getFailedOperations(uid),
        ]);
        setPendingQueueCount(pendingOps.length);
        setFailedQueueCount(failedOps.length);

        const rank = { SYNCING: 1, WAITING: 2, HELD: 3, FAILED: 4 } as const;
        const nextMap = new Map<string, ProjectSyncBadgeState>();
        const mergeState = (pid: string, state: ProjectSyncBadgeState['state'], reason?: string) => {
          const prev = nextMap.get(pid);
          if (!prev) {
            nextMap.set(pid, { state, count: 1, reason });
            return;
          }
          nextMap.set(pid, {
            state: rank[state] >= rank[prev.state] ? state : prev.state,
            count: prev.count + 1,
            reason: rank[state] >= rank[prev.state] ? (reason || prev.reason) : (prev.reason || reason),
          });
        };

        for (const f of failedOps) {
          if (f.orderingKey?.startsWith('project:')) {
            mergeState(f.orderingKey.slice('project:'.length), 'FAILED', f.errorReason);
          }
        }
        const now = Date.now();
        for (const op of pendingOps) {
          if (!op.orderingKey?.startsWith('project:')) continue;
          const pid = op.orderingKey.slice('project:'.length);
          const isHeld =
            op.executionState === 'UNKNOWN_OUTCOME' ||
            (op.executionState === 'CONFLICT_HOLD' && !isRetryableHold(op));
          if (isHeld) {
            mergeState(pid, 'HELD', op.conflictDetails?.reason || op.lastError || op.unknownReason);
          } else if (
            op.executionState === 'CONFLICT_HOLD' ||
            op.retryCount > 0 ||
            (op.nextRetryAt && op.nextRetryAt > now)
          ) {
            mergeState(pid, 'WAITING', op.conflictDetails?.reason || op.lastError);
          } else {
            mergeState(pid, 'SYNCING');
          }
        }
        setProjectSyncStates(nextMap);
      } catch {
        // ignore IDB transient read errors during refresh
      }
    };

    void refreshQueueMeta();
    const unsubPending = OfflineQueue.subscribePendingCount(() => {
      void refreshQueueMeta();
    });
    const unsubFailed = OfflineQueue.subscribeFailedCount(() => {
      void refreshQueueMeta();
    });
    return () => {
      unsubPending();
      unsubFailed();
    };
  }, [currentUser?.id]);

  // Check Supabase Auth session on initial load and listen to auth changes
  useEffect(() => {
    let active = true;
    SupabaseSyncService.getCurrentSessionUser()
      .then((user) => {
        if (!active) return;
        setCurrentUser((prev) => {
          // Never overwrite an already-authenticated user if onAuthStateChange won the race
          if (!user && prev) return prev;
          if (user && prev && prev.id === user.id) {
            return { ...prev, ...user, teamId: user.teamId ?? prev.teamId };
          }
          return user;
        });
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    const unsubscribeAuth = SupabaseSyncService.onAuthStateChange((user) => {
      if (!active) return;
      setCurrentUser((prevUser) => {
        // Keep impersonated view intact when TOKEN_REFRESHED delivers the real CEO's profile
        if (impersonatorCeoRef.current && user && prevUser && user.id === impersonatorCeoRef.current.id) {
          return prevUser;
        }
        if (prevUser?.id !== user?.id) {
          sessionEpochRef.current++;
        }
        if (user && prevUser && prevUser.id === user.id) {
          return { ...prevUser, ...user, teamId: user.teamId ?? prevUser.teamId };
        }
        return user;
      });
      if (user) {
        setAuthChecking(false);
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  // Fetch data & subscriptions strictly tied to currentUser?.id (runs after login, disconnects on logout)
  useEffect(() => {
    // Never run or clear cache while checking initial auth session
    if (authChecking) {
      return;
    }

    if (!currentUser?.id) {
      setProjects([]);
      projectsRef.current = [];
      setTickets([]);
      ticketsRef.current = [];
      setMaterialRequests([]);
      setLeaveRequests([]);
      materialRequestsRef.current = [];
      setIsSyncedWithServer(false);
      setIsOfflineMode(false);
      return;
    }

    const capturedEpoch = sessionEpochRef.current;
    const capturedUserId = currentUser.id;

    setIsSyncedWithServer(false);

    let quickRetryTimer: number | null = null;
    let quickRetryAttempts = 0;

    // 1. Fetch initial server data after login
    const loadCloudData = async (isManualRetry = false) => {
      const client = SupabaseSyncService.getClient();
      if (!client) {
        setIsSyncedWithServer(true);
        setIsOfflineMode(false);
        return;
      }
      if (isManualRetry) {
        setIsOfflineMode(false);
      }
      const currentSeq = ++fetchSeqRef.current;
      const fetchStartedAt = Date.now();
      try {
        await SupabaseSyncService.ensureFreshSession();

        // Start secondary queries in parallel, but NEVER let a slow secondary query block online status
        const secondaryPromise = Promise.all([
          SupabaseSyncService.fetchTickets().catch(() => null),
          SupabaseSyncService.fetchProfiles().catch(() => null),
          SupabaseSyncService.fetchSettings().catch(() => null),
          SupabaseSyncService.fetchInstallationTeams().catch(() => null),
          SupabaseSyncService.fetchTeamMembers().catch(() => null),
          SupabaseSyncService.fetchScheduleChangeRequests({ strict: true }).catch(() => null),
          SupabaseSyncService.fetchMaterialRequests({ strict: true }).catch(() => null),
          SupabaseSyncService.fetchLeaveRequests({ strict: true }).catch(() => null),
          SupabaseSyncService.fetchCeoDirectives({ strict: true }).catch(() => null),
        ]);

        // Fetch projects with 1x automatic recovery if mobile network/JWT just woke up
        let cloudProjects: Project[];
        try {
          cloudProjects = await SupabaseSyncService.fetchProjects();
        } catch (firstErr) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw firstErr;
          if (SupabaseSyncService.isAuthOrJwtError(firstErr)) {
            await SupabaseSyncService.refreshSessionSafe();
          } else {
            await new Promise((r) => setTimeout(r, 700));
          }
          cloudProjects = await SupabaseSyncService.fetchProjects();
        }

        if (currentSeq !== fetchSeqRef.current || sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;

        // Flip to online immediately once projects arrive (don't stay stuck on "آفلاین" waiting for slow secondary tables)
        const mergedProjects = keepNewerLocal(
          await Outbox.applyPendingToProjects(cloudProjects, undefined, currentUser.id),
          projectsRef.current,
          'project',
          fetchStartedAt,
        );

        if (currentSeq !== fetchSeqRef.current || sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;

        setProjects(mergedProjects);
        projectsRef.current = mergedProjects;
        setIsSyncedWithServer(true);
        setIsOfflineMode(false);
        quickRetryAttempts = 0;

        // Attempt processing any pending offline operations
        SupabaseSyncService.processOfflineQueue(currentUser.id, () => sessionEpochRef.current);

        // Apply secondary tables as soon as they finish
        const [cloudTickets, cloudUsers, cloudSettings, cloudTeams, cloudTeamMembers, cloudScheduleChanges, cloudMaterials, cloudLeaves, cloudCeoDirectives] =
          await secondaryPromise;

        if (currentSeq !== fetchSeqRef.current || sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;

        const baseTickets = cloudTickets ?? StorageService.getTickets(currentUser.id);
        const baseMaterials = cloudMaterials ?? StorageService.getMaterialRequests(currentUser.id);

        const mergedTickets = keepNewerLocal(
          await Outbox.applyPendingToTickets(baseTickets, undefined, currentUser.id),
          ticketsRef.current,
          'ticket',
          fetchStartedAt,
        );
        const mergedMaterialRequests = keepNewerLocal(
          await Outbox.applyPendingToMaterialRequests(baseMaterials, undefined, currentUser.id),
          materialRequestsRef.current,
          'material',
          fetchStartedAt,
        );
        const mergedSettings = cloudSettings
          ? await Outbox.applyPendingToSettings(cloudSettings)
          : undefined;

        if (currentSeq !== fetchSeqRef.current || sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;

        setTickets(mergedTickets);
        ticketsRef.current = mergedTickets;
        setMaterialRequests(mergedMaterialRequests);
        materialRequestsRef.current = mergedMaterialRequests;
        applyServerPeople(cloudUsers, cloudTeams, cloudTeamMembers);
        if (cloudScheduleChanges !== null) {
          setScheduleChangeRequests(cloudScheduleChanges);
        }
        if (cloudLeaves !== null) {
          setLeaveRequests(cloudLeaves);
        }
        if (cloudCeoDirectives !== null) {
          setCeoDirectives(cloudCeoDirectives);
        }
        if (mergedSettings) {
          setSettings((prev) => ({ ...prev, ...mergedSettings }));
        }
      } catch (err) {
        if (currentSeq !== fetchSeqRef.current || sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        console.warn('Initial cloud fetch error (running in offline mode with cached data):', err);

        // If online and the Supabase session itself is dead/expired, break out of the zombie offline state
        // by signing out cleanly so the user can sign in once and immediately return online.
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          const health = await SupabaseSyncService.verifySessionHealth();
          if (currentSeq !== fetchSeqRef.current || sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
          if (health === 'EXPIRED') {
            await SupabaseSyncService.signOut();
            setCurrentUser(null);
            setIsOfflineMode(false);
            showToast('warning', 'نشست ورود روی این گوشی منقضی شده بود؛ لطفاً یک‌بار دیگر وارد شوید.');
            return;
          }
        }

        setIsSyncedWithServer(false);
        setIsOfflineMode(true);
        // Fast auto-retry on mobile wake-up (3s then 8s) instead of staying stuck on "آفلاین" for 30s
        if (quickRetryAttempts < 2 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          const delayMs = quickRetryAttempts === 0 ? 3000 : 8000;
          quickRetryAttempts += 1;
          if (quickRetryTimer !== null) window.clearTimeout(quickRetryTimer);
          quickRetryTimer = window.setTimeout(() => {
            if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
            if (!isSyncedWithServerRef.current) void loadCloudData();
          }, delayMs);
        }
      }
    };

    manualReconnectRef.current = () => {
      quickRetryAttempts = 0;
      void loadCloudData(true);
      SupabaseSyncService.processOfflineQueue(currentUser.id, () => sessionEpochRef.current);
    };

    loadCloudData();

    // On slow/filtered connections the initial fetch can hang for a long time. Instead of showing
    // "syncing…" forever, switch to the honest offline banner after a while; a later successful
    // fetch flips it back automatically.
    const slowSyncTimer = window.setTimeout(() => {
      if (sessionEpochRef.current !== capturedEpoch) return;
      if (!isSyncedWithServerRef.current) setIsOfflineMode(true);
    }, 15000);

    // Re-try fetching cloud data on online event and trigger offline sync
    const handleOnline = () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      loadCloudData();
      SupabaseSyncService.processOfflineQueue(currentUser?.id, () => sessionEpochRef.current);
    };
    window.addEventListener('online', handleOnline);

    const handleSyncTrigger = () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      SupabaseSyncService.processOfflineQueue(currentUser?.id, () => sessionEpochRef.current);
    };
    window.addEventListener('talaie-trigger-offline-sync', handleSyncTrigger);

    const handleLeaseReleased = () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      SupabaseSyncService.processOfflineQueue(currentUser?.id, () => sessionEpochRef.current);
    };
    window.addEventListener('talaie-queue-lease-released', handleLeaseReleased);

    // Poll every 30s if initial sync hasn't settled OR Realtime WebSocket is disconnected
    const intervalId = setInterval(() => {
      const rtDisconnected = SupabaseSyncService.getRealtimeStatus() !== 'CONNECTED';
      if ((!isSyncedWithServerRef.current || rtDisconnected) && typeof navigator !== 'undefined' && navigator.onLine) {
        loadCloudData();
      }
    }, 30000);

    // If Realtime dropped and later reconnects, catch up on any missed project/ticket updates
    let prevRtStatus = SupabaseSyncService.getRealtimeStatus();
    const unsubRealtimeStatus = SupabaseSyncService.onRealtimeStatusChange((rtStatus) => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      if (prevRtStatus === 'DISCONNECTED' && rtStatus === 'CONNECTED' && typeof navigator !== 'undefined' && navigator.onLine) {
        loadCloudData();
      }
      prevRtStatus = rtStatus;
    });

    // 2. Realtime row-by-row subscriptions
    const unsubProjects = SupabaseSyncService.subscribeProjects({
      onInsert: (newProject) => {
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setProjects((prev) => {
          if (prev.some((p) => p.id === newProject.id)) return prev;
          const next = [newProject, ...prev];
          projectsRef.current = next;
          return next;
        });
      },
      onUpdate: async (cloudProject) => {
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        // Our own unsent edits are re-applied on top of the server row. The old rule
        // ("ignore the server if my copy has a later timestamp") compared clocks of two
        // different phones, so a phone whose clock ran ahead stopped receiving updates.
        let updatedProject = cloudProject;
        try {
          const [merged] = await Outbox.applyPendingToProjects([cloudProject], undefined, capturedUserId);
          if (merged) updatedProject = merged;
        } catch {
          // no outbox available: use the server row as-is
        }
        if (sessionEpochRef.current !== capturedEpoch) return;
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === updatedProject.id);
          const next = exists
            ? prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
            : [updatedProject, ...prev];
          projectsRef.current = next;
          return next;
        });
      },
      onDelete: (deletedId) => {
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setProjects((prev) => {
          const next = prev.filter((p) => p.id !== deletedId);
          projectsRef.current = next;
          return next;
        });
      },
    });

    const unsubTickets = SupabaseSyncService.subscribeTickets({
      onInsert: (newTicket) => {
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setTickets((prev) => {
          if (prev.some((t) => t.id === newTicket.id)) return prev;
          return [newTicket, ...prev];
        });
      },
      onUpdate: async (updatedTicket) => {
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        const [merged] = await Outbox.applyPendingToTickets([updatedTicket], undefined, capturedUserId);
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        const nextTicket = merged || updatedTicket;
        // a ticket this device didn't have yet (e.g. created while it was offline) is added, not dropped
        setTickets((prev) => {
          const next = prev.some((t) => t.id === nextTicket.id)
            ? prev.map((t) => (t.id === nextTicket.id ? nextTicket : t))
            : [nextTicket, ...prev];
          ticketsRef.current = next;
          return next;
        });
      },
      onDelete: (deletedId) => {
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setTickets((prev) => {
          const next = prev.filter((t) => t.id !== deletedId);
          ticketsRef.current = next;
          return next;
        });
      },
    });

    const unsubSettings = SupabaseSyncService.subscribeSettings(async (cloudSettings) => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      const merged = await Outbox.applyPendingToSettings(cloudSettings);
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      setSettings((prev) => ({ ...prev, ...merged }));
    });

    const unsubProfiles = SupabaseSyncService.subscribeProfiles((updatedProfiles) => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      if (updatedProfiles && updatedProfiles.length > 0) {
        applyServerPeople(updatedProfiles, null, null);
        const me = updatedProfiles.find((p) => p.id === capturedUserId);
        if (!me || !me.active) {
          if (!impersonatorCeoRef.current) {
            void SupabaseSyncService.signOut();
            setCurrentUser(null);
          }
          return;
        }
        setCurrentUser((prevUser) => {
          if (!prevUser || prevUser.id !== me.id) return prevUser;
          return { ...prevUser, ...me, teamId: prevUser.teamId };
        });
      }
    });

    const unsubTeams = SupabaseSyncService.subscribeTeams(async () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      try {
        const [t, tm] = await Promise.all([
          SupabaseSyncService.fetchInstallationTeams(),
          SupabaseSyncService.fetchTeamMembers(),
        ]);
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        applyServerPeople(null, t, tm);
      } catch (err) {
        console.warn('Realtime teams refresh failed:', err);
      }
    });

    const unsubScheduleChanges = SupabaseSyncService.subscribeScheduleChanges(async () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      try {
        const sc = await SupabaseSyncService.fetchScheduleChangeRequests({ strict: true });
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setScheduleChangeRequests(sc);
      } catch (err) {
        console.warn('Realtime schedule changes refresh failed:', err);
      }
    });

    const unsubMaterials = SupabaseSyncService.subscribeMaterialRequests(async () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      try {
        const cloud = await SupabaseSyncService.fetchMaterialRequests({ strict: true });
        const merged = await Outbox.applyPendingToMaterialRequests(cloud, undefined, capturedUserId);
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setMaterialRequests(merged);
      } catch (err) {
        console.warn('Realtime material requests refresh failed:', err);
      }
    });

    const unsubLeaves = SupabaseSyncService.subscribeLeaveRequests(async () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      try {
        const cloud = await SupabaseSyncService.fetchLeaveRequests({ strict: true });
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setLeaveRequests(cloud);
      } catch (err) {
        console.warn('Realtime leave requests refresh failed:', err);
      }
    });

    const unsubCeoDirectives = SupabaseSyncService.subscribeCeoDirectives(async () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      try {
        const cloud = await SupabaseSyncService.fetchCeoDirectives({ strict: true });
        if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
        setCeoDirectives(cloud);
      } catch (err) {
        console.warn('Realtime CEO directives refresh failed:', err);
      }
    });

    // Phones suspend the realtime connection while the app is in the background, so
    // changes made meanwhile were missed until a manual reload. Catch up on return.
    let lastCatchUp = Date.now();
    const handleVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      // Always try flushing pending offline writes on wake-up
      SupabaseSyncService.processOfflineQueue(currentUser.id, () => sessionEpochRef.current);
      if (Date.now() - lastCatchUp < 5000) return;
      lastCatchUp = Date.now();
      loadCloudData();
    };
    const handleTokenRefreshed = () => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      loadCloudData();
      SupabaseSyncService.processOfflineQueue(currentUser.id, () => sessionEpochRef.current);
    };
    document.addEventListener('visibilitychange', handleVisible);
    window.addEventListener('talaie-token-refreshed', handleTokenRefreshed);

    // The server refused a change for good: the edit shown on this device is not real.
    // Warn once and reload the true state so this device matches the others again.
    let failReloadTimer: number | undefined;
    const handleOperationFailed = (e: Event) => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      const reason = (e as CustomEvent).detail?.reason;
      window.dispatchEvent(
        new CustomEvent(TOAST_EVENT, {
          detail: {
            type: 'error',
            message: `این تغییر روی سرور ثبت نشد${reason ? `: ${reason}` : ''}. اطلاعات دوباره از سرور خوانده شد.`,
          },
        })
      );
      window.clearTimeout(failReloadTimer);
      failReloadTimer = window.setTimeout(() => loadCloudData(), 800);
    };
    window.addEventListener(OPERATION_FAILED_EVENT, handleOperationFailed);

    // A save went through: show the server's copy of that project at once (with this phone's
    // still-unsent changes on top), so the next action starts from what the server really has.
    const handleServerCopy = async (e: Event) => {
      if (sessionEpochRef.current !== capturedEpoch || currentUser?.id !== capturedUserId) return;
      const { orderingKey, record } = ((e as CustomEvent).detail || {}) as { orderingKey?: string; record?: Project };
      if (!orderingKey?.startsWith('project:') || !record?.id) return;
      let fresh: Project = record;
      try {
        const [merged] = await Outbox.applyPendingToProjects([record], undefined, capturedUserId);
        if (merged) fresh = merged;
      } catch {
        // keep the server copy as-is
      }
      if (sessionEpochRef.current !== capturedEpoch) return;
      setProjects((prev) => {
        if (!prev.some((p) => p.id === fresh.id)) return prev;
        const next = prev.map((p) => (p.id === fresh.id ? fresh : p));
        projectsRef.current = next;
        return next;
      });
    };
    window.addEventListener(SERVER_COPY_EVENT, handleServerCopy);

    return () => {
      document.removeEventListener('visibilitychange', handleVisible);
      window.removeEventListener('talaie-token-refreshed', handleTokenRefreshed);
      window.removeEventListener(OPERATION_FAILED_EVENT, handleOperationFailed);
      window.removeEventListener(SERVER_COPY_EVENT, handleServerCopy);
      window.clearTimeout(failReloadTimer);
      unsubMaterials();
      unsubLeaves();
      unsubCeoDirectives();
      manualReconnectRef.current = null;
      if (quickRetryTimer !== null) window.clearTimeout(quickRetryTimer);
      window.clearTimeout(slowSyncTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('talaie-trigger-offline-sync', handleSyncTrigger);
      window.removeEventListener('talaie-queue-lease-released', handleLeaseReleased);
      clearInterval(intervalId);
      unsubRealtimeStatus();
      unsubProjects();
      unsubTickets();
      unsubSettings();
      unsubProfiles();
      unsubTeams();
      unsubScheduleChanges();
    };
  }, [currentUser?.id, authChecking]);

  // Sales capacity bookings: sync local cache <-> Supabase so every device sees the same calendar
  useEffect(() => {
    if (!currentUser || authChecking) return;
    if (!['SALES_REP', 'SALES', 'QC_MANAGER', 'CEO', 'SCHEDULING_COORDINATOR'].includes(currentUser.role)) return;
    return startSalesBookingSync();
  }, [currentUser?.id, currentUser?.role, authChecking]);

  // Installation capacity (teams × laths) set by the QC manager drives the sales calendar
  useEffect(() => {
    const teamNames: Record<string, string> = {};
    for (const t of teamsWithMembers) {
      // sales capacity identifies teams as TEAM_1..n, which is the team's code (server ids are uuids)
      const key = t.code || t.id;
      if (key && t.name) teamNames[key] = t.name;
    }
    setSalesCapacityConfig({
      teamCount: settings.installationTeamCount,
      lathsPerTeam: settings.lathsPerTeamPerDay,
      teamNames,
      workingDays: settings.workingDaysPerWeek,
      mode: settings.salesCapacityMode,
      maxJobsPerDay: settings.maxInstallationsPerDay,
      closedDates: settings.salesClosedDates || {},
    });
  }, [
    settings.installationTeamCount,
    settings.lathsPerTeamPerDay,
    settings.workingDaysPerWeek,
    settings.salesCapacityMode,
    settings.maxInstallationsPerDay,
    settings.salesClosedDates,
    teamsWithMembers,
  ]);

  // Navigation tab for QC Manager / Coordinator - default to Operational Command Center ('control')
  const [activeTab, setActiveTabState] = useState<ManagerTab>('control');
  // QC و موانع دیگر صفحه‌ی جدا نیستند: فیلترهای «پروژه‌ها» و زبانه‌های صفحه‌ی هر پروژه‌اند.
  // 'qc'، 'issues'، 'stuck' و 'tickets' (اعلان‌ها، لینک‌های قدیمی) به همان فیلتر می‌رسند.
  const [projectsFilter, setProjectsFilter] = useState<{ filter?: ProjectFilter; nonce: number }>({ nonce: 0 });
  // صفحه‌ی کامل پروژه (و زبانه‌ای که با آن باز می‌شود)
  const [managedProjectId, setManagedProjectId] = useState<string | null>(null);
  const [managedProjectTab, setManagedProjectTab] = useState<ProjectWorkspaceTab | undefined>(undefined);
  const [managedNonce, setManagedNonce] = useState(0);
  const openProject = useCallback((p: Project, tab?: ProjectWorkspaceTab) => {
    setManagedProjectTab(tab);
    setManagedProjectId(p.id);
    setManagedNonce((n) => n + 1);
  }, []);
  // تقویم از پیشخوان: فرم یک رزرو یا فهرست درخواست‌های تغییر برنامه باز شود
  const [plannerFocus, setPlannerFocus] = useState<{ bookingId?: string; alerts?: boolean; nonce: number }>({ nonce: 0 });
  const setActiveTab = useCallback((tab: ManagerTab) => {
    setPlannerFocus((f) => (f.bookingId || f.alerts ? { nonce: f.nonce + 1 } : f));
    if (tab === 'stuck' || tab === 'tickets' || tab === 'issues' || tab === 'qc') {
      const filter: ProjectFilter = tab === 'qc' ? 'QC' : tab === 'stuck' ? 'STUCK' : tab === 'tickets' ? 'TICKETS' : 'ACTION';
      setProjectsFilter((f) => ({ filter, nonce: f.nonce + 1 }));
      setActiveTabState('projects');
      return;
    }
    if (tab === 'projects') setProjectsFilter((f) => ({ nonce: f.nonce + 1 }));
    setActiveTabState(tab);
  }, []);
  const openProjectsFilter = useCallback((filter: ProjectFilter) => {
    setProjectsFilter((f) => ({ filter, nonce: f.nonce + 1 }));
    setActiveTabState('projects');
  }, []);

  // Each section opens at the top (otherwise the previous page's scroll position was kept)
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab]);

  // Is the server set up for this app version? (checked once per login for managers)
  const [missingMigrations, setMissingMigrations] = useState<string[]>([]);
  useEffect(() => {
    setMissingMigrations([]);
    if (!currentUser || !['QC_MANAGER', 'CEO'].includes(currentUser.role) || !isServerMode()) return;
    let cancelled = false;
    SupabaseSyncService.checkServerSetup().then((r) => {
      if (cancelled || !r) return;
      const missing: string[] = [];
      if (!r.salesBookings) missing.push('023_sales_bookings_server_sync.sql');
      if (r.schemaVersion === null || r.schemaVersion < 25) missing.push('024_personnel_repair.sql');
      if (r.schemaVersion === null || r.schemaVersion < 26) missing.push('025_server_catch_up.sql');
      if (r.schemaVersion === null || r.schemaVersion < 28) missing.push('028_coordinator_scope.sql');
      if (r.schemaVersion === null || r.schemaVersion < 29) missing.push('029_team_shared_management.sql');
      if (r.schemaVersion === null || r.schemaVersion < 32) missing.push('032_sales_signoff.sql');
      if (r.schemaVersion === null || r.schemaVersion < 33) missing.push('033_sales_client_feedback.sql');
      setMissingMigrations(missing);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, currentUser?.role]);

  // ---- هم‌ترازی همیشگی نام اکیپ پروژه‌ها بر اساس نام سرپرست (حذف کامل نمایش عددی اکیپ در کل سامانه) ----
  const normalizedProjects = useMemo(
    () =>
      projects.map((p) => {
        const resolved = resolveProjectTeamName(p, teamsWithMembers, users, teamMembers);
        return resolved && resolved !== p.assignedTeamName ? { ...p, assignedTeamName: resolved } : p;
      }),
    [projects, teamsWithMembers, users, teamMembers]
  );

  // ---- تفکیک کارهای روزانه بین مدیر QC و هماهنگ‌کننده (فقط مدیر QC / فقط هماهنگ‌کننده / هر دو) ----
  const myCoordinatorTeamIds = useMemo(() => coordinatorTeamIds(currentUser, teams), [currentUser, teams]);
  const myQcExcludedTeamIds = useMemo(() => qcExcludedTeamIds(currentUser, teams), [currentUser, teams]);
  const hasScopedDailyView = Boolean(myCoordinatorTeamIds || myQcExcludedTeamIds);
  const viewProjects = useMemo(
    () => scopeProjects(normalizedProjects, myCoordinatorTeamIds, myQcExcludedTeamIds),
    [normalizedProjects, myCoordinatorTeamIds, myQcExcludedTeamIds]
  );
  const viewProjectIds = useMemo(
    () => (hasScopedDailyView ? new Set(viewProjects.map((p) => p.id)) : null),
    [hasScopedDailyView, viewProjects]
  );
  const viewTickets = useMemo(() => scopeTickets(tickets, viewProjectIds), [tickets, viewProjectIds]);
  const viewMaterialRequests = useMemo(
    () => scopeMaterialRequests(materialRequests, viewProjectIds),
    [materialRequests, viewProjectIds]
  );
  /** اکیپ‌هایی که برای برنامه‌ریزی پیشنهاد می‌شوند: فعال، با نام سرپرست، و مطابق محدوده‌ی این کاربر */
  const planningTeams = useMemo(
    () =>
      teamsWithMembers.filter(
        (t) =>
          isTeamActive(t) &&
          (!myCoordinatorTeamIds || myCoordinatorTeamIds.has(t.id)) &&
          (!myQcExcludedTeamIds || !myQcExcludedTeamIds.has(t.id))
      ),
    [teamsWithMembers, myCoordinatorTeamIds, myQcExcludedTeamIds]
  );
  const planningTeamsWithMembers = useMemo(
    () =>
      teamsWithMembers.filter(
        (t) =>
          isTeamActive(t) &&
          (!myCoordinatorTeamIds || myCoordinatorTeamIds.has(t.id)) &&
          (!myQcExcludedTeamIds || !myQcExcludedTeamIds.has(t.id))
      ),
    [teamsWithMembers, myCoordinatorTeamIds, myQcExcludedTeamIds]
  );
  /** پرسنل قابل انتخاب در فرم: برای هماهنگ‌کننده فقط نفرات اکیپ‌های خودش؛ برای مدیر QC بدون نفرات اکیپ اختصاصی هماهنگ‌کننده */
  const planningUsers = useMemo(() => {
    if (myCoordinatorTeamIds) {
      const allowed = new Set(teamMembers.filter((m) => myCoordinatorTeamIds.has(m.teamId)).map((m) => m.userId));
      return usersWithTeams.filter(
        (u) => (u.role !== 'TECHNICIAN' && u.role !== 'LEAD_TECHNICIAN') || allowed.has(u.id)
      );
    }
    if (myQcExcludedTeamIds) {
      const excludedOnly = new Set<string>();
      for (const m of teamMembers) {
        if (myQcExcludedTeamIds.has(m.teamId)) excludedOnly.add(m.userId);
      }
      for (const m of teamMembers) {
        if (!myQcExcludedTeamIds.has(m.teamId)) excludedOnly.delete(m.userId);
      }
      if (excludedOnly.size === 0) return usersWithTeams;
      return usersWithTeams.filter(
        (u) => (u.role !== 'TECHNICIAN' && u.role !== 'LEAD_TECHNICIAN') || !excludedOnly.has(u.id)
      );
    }
    return usersWithTeams;
  }, [usersWithTeams, teamMembers, myCoordinatorTeamIds, myQcExcludedTeamIds]);

  // هماهنگ‌کننده فقط صفحه‌های خودش را دارد (پیوند قدیمی یا دکمه‌ای که به صفحه‌ی دیگر می‌برد → پیشخوان)
  useEffect(() => {
    if (currentUser?.role === 'SCHEDULING_COORDINATOR' && !isTabAllowedForCoordinator(activeTab)) {
      setActiveTabState('control');
    }
  }, [currentUser?.role, activeTab]);

  // Phone notifications: watch every data change for what concerns this person's role
  const notifySnapshot = useMemo(
    () => ({ projects: viewProjects, tickets: viewTickets, materialRequests: viewMaterialRequests, scheduleChangeRequests, salesBookings, ceoDirectives }),
    [viewProjects, viewTickets, viewMaterialRequests, scheduleChangeRequests, salesBookings, ceoDirectives],
  );
  useNotificationWatcher(notifySnapshot, currentUser, isSyncedWithServer);

  // Tapping a notification (in the bell list or on the phone) opens the exact project/ticket/QC/material/booking
  useEffect(() => {
    const findProjectFromNotification = (payload: NotificationOpenPayload): Project | undefined => {
      const all = projectsRef.current;
      if (payload.projectId) {
        const direct = all.find((p) => p.id === payload.projectId);
        if (direct) return direct;
      }
      if (payload.entityKey?.startsWith('project:')) {
        const pid = payload.entityKey.slice('project:'.length);
        const byEntity = all.find((p) => p.id === pid);
        if (byEntity) return byEntity;
      }
      if (payload.entityKey?.startsWith('ticket:') || payload.id?.startsWith('ticket:')) {
        const tid = (payload.entityKey?.startsWith('ticket:')
          ? payload.entityKey.slice('ticket:'.length)
          : payload.id!.slice('ticket:'.length));
        const t = ticketsRef.current.find((x) => x.id === tid);
        if (t?.projectId) {
          const byTicket = all.find((p) => p.id === t.projectId);
          if (byTicket) return byTicket;
        }
      }
      if (payload.entityKey?.startsWith('material:') || payload.id?.startsWith('material:')) {
        const mid = (payload.entityKey?.startsWith('material:')
          ? payload.entityKey.slice('material:'.length)
          : payload.id!.slice('material:'.length));
        const m = materialRequestsRef.current.find((x) => x.id === mid);
        if (m?.projectId) {
          const byMat = all.find((p) => p.id === m.projectId);
          if (byMat) return byMat;
        }
      }
      // Also parse id formats like "await-qc:p-123:...", "stuck:p-123:...", "new-project:p-123", "goods-in:p-123"
      if (payload.id) {
        const parts = payload.id.split(':');
        if (parts.length >= 2 && parts[1]) {
          const byIdPart = all.find((p) => p.id === parts[1]);
          if (byIdPart) return byIdPart;
        }
      }
      // Fallback for previously stored notifications: extract PRJ-xxxx from body
      if (payload.body) {
        const codeMatch = payload.body.match(/PRJ-\d+/i);
        if (codeMatch) {
          const codeUpper = codeMatch[0].toUpperCase();
          const byCode = all.find((p) => (p.code || '').toUpperCase() === codeUpper);
          if (byCode) return byCode;
        }
      }
      return undefined;
    };

    const open = (e: Event) => {
      if (!currentUser || !['QC_MANAGER', 'SCHEDULING_COORDINATOR', 'CEO'].includes(currentUser.role)) return;
      const raw = (e as CustomEvent<string | NotificationOpenPayload>).detail;
      const payload: NotificationOpenPayload = typeof raw === 'string' ? { tab: raw } : (raw || {});
      const id = payload.id || '';
      const tab = payload.tab;

      // 1. Material requests -> open Material Center directly
      if (tab === 'materials' || id.startsWith('material:')) {
        setActiveTab('materials');
        return;
      }

      // 2. Sales booking -> open Planner with that exact booking focused
      if (id.startsWith('booking:')) {
        const bookingId = id.slice('booking:'.length);
        setActiveTab('planner');
        setPlannerFocus((f) => ({ bookingId, nonce: f.nonce + 1 }));
        return;
      }

      // 3. Schedule change requests -> open Planner alerts
      if (id.startsWith('sched-req:') || id.startsWith('sched-answer:')) {
        setActiveTab('planner');
        setPlannerFocus((f) => ({ alerts: true, nonce: f.nonce + 1 }));
        return;
      }

      // 4. Project-linked notifications (tickets, stuck, QC, new project, goods-in, measured, sales-signed)
      const targetProject = findProjectFromNotification(payload);
      if (targetProject) {
        if (tab === 'tickets' || tab === 'stuck' || id.startsWith('ticket:') || id.startsWith('stuck:')) {
          openProject(targetProject, 'issues');
          return;
        }
        if (tab === 'qc' || id.startsWith('await-qc:')) {
          openProject(targetProject, 'qc');
          return;
        }
        openProject(targetProject);
        return;
      }

      // 5. Fallback to tab navigation
      if (tab) {
        setActiveTab(tab as ManagerTab);
      }
    };
    window.addEventListener(NOTIFICATION_OPEN_TAB_EVENT, open);
    // the app was closed and opened from a notification: ./#tab=qc
    const fromHash = /^#tab=([a-z]+)$/.exec(window.location.hash);
    if (fromHash && currentUser) {
      open(new CustomEvent(NOTIFICATION_OPEN_TAB_EVENT, { detail: fromHash[1] }));
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    return () => window.removeEventListener(NOTIFICATION_OPEN_TAB_EVENT, open);
  }, [currentUser, openProject, setActiveTab]);


  // کلیک روی لوگو: هر نقش به صفحه‌ی اصلی خودش برمی‌گردد. homeNonce محتوای صفحه را از نو می‌سازد
  // تا تب‌ها و فیلترهای داخلی (انبار، فروش، اندازه‌گیری، نصاب) هم به حالت اول برگردند.
  const [homeNonce, setHomeNonce] = useState(0);
  const handleGoHome = useCallback(() => {
    const role = currentUser?.role;
    setActiveTab(role === 'CEO' ? 'ceo_home' : role === 'WAREHOUSE' ? 'materials' : 'control');
    setHomeNonce((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentUser?.role]);

  // CEO navigation restriction: 4 clean dedicated tabs (ceo_home, ceo_calendar, ceo_projects, ceo_insights).
  useEffect(() => {
    if (currentUser?.role === 'CEO' && !['ceo_home', 'ceo_calendar', 'ceo_projects', 'ceo_insights'].includes(activeTab)) {
      setActiveTab('ceo_home');
    }
    if (currentUser?.role === 'WAREHOUSE' && !['materials', 'planner'].includes(activeTab)) {
      setActiveTab('materials');
    }
    // تب‌های اختصاصی مدیرعامل و شناسنامه فقط برای نقش مجاز است
    if (
      currentUser &&
      currentUser.role !== 'CEO' &&
      (activeTab === 'registry' ||
        activeTab === 'letters' ||
        activeTab === 'ceo_home' ||
        activeTab === 'ceo_calendar' ||
        activeTab === 'ceo_projects' ||
        activeTab === 'ceo_insights')
    ) {
      setActiveTab('control');
    }
  }, [currentUser?.role, activeTab]);

  // Theme (dark by default; light only when chosen) — see hooks/useTheme
  const { isDarkMode, toggleTheme: handleToggleDarkMode } = useTheme();

  // Modals
  const [isProjectFormOpen, setIsProjectFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [presetDateKey, setPresetDateKey] = useState<string | undefined>(undefined);

  // Viewer and action modals
  const [proposalModalProject, setProposalModalProject] = useState<Project | null>(null);
  const [toolChecklistProject, setToolChecklistProject] = useState<Project | null>(null);
  const [ticketModalProject, setTicketModalProject] = useState<Project | null>(null);
  const [materialModalProject, setMaterialModalProject] = useState<Project | null>(null);
  const [installationReportModal, setInstallationReportModal] = useState<{
    project: Project;
    initialStatus?: 'COMPLETED' | 'CONTINUING' | 'STOPPED';
    forgotStart?: boolean;
  } | null>(null);
  const [certificateModalProject, setCertificateModalProject] = useState<Project | null>(null);
  const [printingPassportProject, setPrintingPassportProject] = useState<Project | null>(null);
  const [preInspectionProject, setPreInspectionProject] = useState<Project | null>(null);
  const [evaluationProject, setEvaluationProject] = useState<Project | null>(null);
  const [stuckModalProject, setStuckModalProject] = useState<Project | null>(null);
  const [continuationModalProject, setContinuationModalProject] = useState<Project | null>(null);
  // تاریخ/اکیپ پیش‌فرض پنجره‌ی «ادامه کار» (مثلاً روزی که در تقویم انتخاب شد)
  const [continuationPreset, setContinuationPreset] = useState<{ date?: string; teamId?: string }>({});
  // تقویم نصب: انتخاب پروژه‌ی تمام‌شده برای ادامه در روزی که زده شد
  const [continuePicker, setContinuePicker] = useState<{ dateKey?: string; teamId?: string } | null>(null);
  // «تأیید QC و ادامه کار»: بعد از تأیید QC همین پروژه، پنجره‌ی ادامه‌ی کار خودکار باز شود
  const [continueAfterQc, setContinueAfterQc] = useState<{ projectId: string; date?: string; teamId?: string } | null>(null);
  useEffect(() => {
    if (!continueAfterQc) return;
    const p = projects.find((x) => x.id === continueAfterQc.projectId);
    if (!p || p.qcStatus === 'REJECTED') {
      setContinueAfterQc(null);
      return;
    }
    if (p.qcStatus === 'APPROVED') {
      setContinuationPreset({ date: continueAfterQc.date, teamId: continueAfterQc.teamId });
      setContinuationModalProject(p);
      setContinueAfterQc(null);
    }
  }, [projects, continueAfterQc]);
  // صفحه‌ی آن پروژه بدون تأیید QC بسته شد: زنجیره‌ی «ادامه بعد از QC» لغو شود
  useEffect(() => {
    if (continueAfterQc && managedProjectId !== continueAfterQc.projectId) setContinueAfterQc(null);
  }, [managedProjectId, continueAfterQc]);

  // Modern Toast notification system
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = (type: ToastMessage['type'], message: string) => {
    setToast({ type, message });
  };

  useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ type?: ToastMessage['type']; message?: string }>;
      if (customEvent.detail?.message) {
        showToast(customEvent.detail.type || 'info', customEvent.detail.message);
      }
    };
    window.addEventListener(TOAST_EVENT, handleToastEvent);
    return () => window.removeEventListener(TOAST_EVENT, handleToastEvent);
  }, []);

  // Lightweight local storage caching (scoped to authenticated user session).
  // نوشتن کل فهرست پروژه‌ها در حافظه‌ی مرورگر کند است (با صدها پروژه چند مگابایت)؛ پس از یک مکث کوتاه
  // و یک بار به ازای چند تغییر پشت‌سرهم انجام می‌شود، و هنگام بستن صفحه هم حتماً ذخیره می‌شود.
  useEffect(() => {
    if (!currentUser?.id) return;
    const userId = currentUser.id;
    const save = () => StorageService.saveProjects(projects, userId);
    const t = setTimeout(save, 400);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pagehide', save);
    };
  }, [projects, currentUser?.id]);

  useEffect(() => {
    if (currentUser?.id && hydratedUserIdRef.current === currentUser.id) {
      StorageService.saveTickets(tickets, currentUser.id);
    }
  }, [tickets, currentUser?.id]);

  useEffect(() => {
    if (currentUser?.id && hydratedUserIdRef.current === currentUser.id) {
      StorageService.saveMaterialRequests(materialRequests, currentUser.id);
    }
  }, [materialRequests, currentUser?.id]);

  useEffect(() => {
    if (currentUser) {
      StorageService.saveSettings(settings);
    }
  }, [settings, currentUser]);

  useEffect(() => {
    if (StorageService.isInitialized()) {
      StorageService.saveTeams(teams);
    }
  }, [teams]);

  useEffect(() => {
    if (StorageService.isInitialized()) {
      StorageService.saveTeamMembers(teamMembers);
    }
  }, [teamMembers]);

  useEffect(() => {
    if (StorageService.isInitialized()) {
      StorageService.saveUsers(users);
    }
  }, [users]);

  // Unified single write path (Outbox Pattern)
  const commit = async (
    mutation: OutboxMutation,
    onOptimisticApply: () => void
  ): Promise<boolean> => {
    if (!currentUser) return false;

    // هماهنگ‌کننده‌ی جدا: فقط اکیپ‌های خودش؛ انبار و متریال فقط دیدن (سرور هم همین را اجرا می‌کند، مایگریشن ۰۲۸)
    const coordIds = coordinatorTeamIds(currentUser, teams);
    const qcExIds = qcExcludedTeamIds(currentUser, teams);
    if (coordIds && (mutation.type === 'CREATE_MATERIAL_REQUEST' || mutation.type === 'PATCH_MATERIAL_REQUEST')) {
      showToast('error', COORDINATOR_READONLY_MESSAGE);
      return false;
    }

    // Absolute deletion guard: physical deletion of material requests is prohibited to preserve audit trail
    if (mutation.type === 'DELETE_MATERIAL_REQUEST') {
      showToast('error', 'حذف فیزیکی درخواست متریال مجاز نمی‌باشد. لطفاً از فرآیند لغو درخواست استفاده نمایید.');
      return false;
    }

    // Client-side role guards: validate before pushing to outbox (including QC_MANAGER so server gates are caught immediately)
    if (true) {
      if (mutation.type === 'PATCH_PROJECT') {
        const projectId = mutation.payload?.id || mutation.orderingKey.replace('project:', '');
        const currentProject = projectsRef.current.find((p) => p.id === projectId);
        if (currentProject) {
          const patch = mutation.payload?.patch || mutation.payload;
          try {
            validateProjectPatchRoleGuards(currentUser, currentProject, patch, currentUser.teamId, {
              coordinatorTeamIds: coordIds,
              qcExcludedTeamIds: qcExIds,
            });
          } catch (err: any) {
            reportClientError({
              context: 'BLOCKED_PATCH_PROJECT',
              projectId,
              message: err?.message || 'خطای عدم دسترسی نقش.',
              details: { role: currentUser.role, status: currentProject.status, fields: Object.keys(patch || {}).slice(0, 25) },
            });
            showToast('error', err.message || 'خطای عدم دسترسی نقش.');
            return false;
          }
        }
      } else if (mutation.type === 'CREATE_PROJECT') {
        if (currentUser.role !== 'QC_MANAGER' && currentUser.role !== 'SCHEDULING_COORDINATOR') {
          showToast('error', 'تنها مدیر ارشد QC یا مسئول هماهنگی مجاز به ثبت پروژه است.');
          return false;
        }
        const newProject = (mutation.payload?.project || mutation.payload) as Project | undefined;
        if (coordIds && !isProjectInScope(newProject, coordIds)) {
          showToast('error', COORDINATOR_TEAM_REQUIRED_MESSAGE);
          return false;
        }
        if (qcExIds && !isProjectInScope(newProject, null, qcExIds)) {
          showToast('error', QC_COORDINATOR_ONLY_MESSAGE);
          return false;
        }
      } else if (mutation.type === 'DELETE_PROJECT') {
        try {
          validateProjectDeleteRoleGuards(currentUser);
        } catch (err: any) {
          showToast('error', err.message || 'دسترسی غیرمجاز: تنها مدیرعامل مجاز به حذف کامل پروژه است.');
          return false;
        }
      } else if (mutation.type === 'APPEND_PROJECT_EVALUATION') {
        try {
          validateEvaluationRoleGuards(currentUser);
        } catch (err: any) {
          showToast('error', err.message || 'خطای عدم دسترسی به ثبت ارزیابی.');
          return false;
        }
      } else if (mutation.type === 'CREATE_TICKET' || mutation.type === 'PATCH_TICKET') {
        const ticket =
          mutation.type === 'PATCH_TICKET'
            ? (() => {
                const ticketId = mutation.payload?.id || mutation.orderingKey.replace('ticket:', '');
                const existing = ticketsRef.current.find((t) => t.id === ticketId);
                return existing
                  ? { ...existing, ...(mutation.payload?.patch || {}) }
                  : (mutation.payload?.patch || mutation.payload);
              })()
            : (mutation.payload?.ticket || mutation.payload);
        const project = projectsRef.current.find((p) => p.id === ticket?.projectId);
        try {
          validateTicketRoleGuards(currentUser, project, ticket, currentUser.teamId, {
            coordinatorTeamIds: coordIds,
            qcExcludedTeamIds: qcExIds,
          });
        } catch (err: any) {
          showToast('error', err.message || 'خطای عدم دسترسی به تیکت.');
          return false;
        }
      } else if (mutation.type === 'CREATE_MATERIAL_REQUEST') {
        if (currentUser.role !== 'QC_MANAGER') {
          const req = (mutation.payload?.request || mutation.payload) as MaterialRequest;
          const project = projectsRef.current.find((p) => p.id === req?.projectId);
          if (!canCreateMaterialRequest(currentUser, project)) {
            showToast('error', 'شما دسترسی مجاز برای ثبت درخواست متریال در این پروژه را ندارید.');
            return false;
          }
        }
      } else if (mutation.type === 'PATCH_MATERIAL_REQUEST') {
        if (currentUser.role !== 'QC_MANAGER' && currentUser.role !== 'WAREHOUSE') {
          const reqId = mutation.payload?.id || mutation.orderingKey.replace('material:', '');
          const original = materialRequestsRef.current.find((r) => r.id === reqId);
          const updated = mutation.payload?.patch || mutation.payload;
          const project = projectsRef.current.find((p) => p.id === (updated?.projectId || original?.projectId));

          // If technician is cancelling their own request
          const isCancellation =
            updated?.status === 'CANCELLED' && original?.requestedByUserId === currentUser.id;

          // If technician is confirming receipt of a dispatch
          const isReceiptConfirmation =
            Boolean(project &&
            canConfirmMaterialReceipt(currentUser, project) &&
            updated?.dispatches?.some((d: any, idx: number) => d.receivedAtSiteConfirmed && !original?.dispatches?.[idx]?.receivedAtSiteConfirmed));

          if (!isCancellation && !isReceiptConfirmation) {
            showToast('error', 'تکنسین تنها مجاز به تایید دریافت محموله کارگاه یا لغو درخواست ثبت‌شده خود است.');
            return false;
          }
        }
      }
    }

    // Baseline snapshot capture for PATCH_PROJECT to support lifecycle conflict detection
    if (mutation.type === 'PATCH_PROJECT' && !mutation.baselineSnapshot) {
      const projectId = mutation.payload?.id || mutation.orderingKey.replace('project:', '');
      const currentProject = projectsRef.current.find((p) => p.id === projectId);
      if (currentProject) {
        mutation.baselineSnapshot = {
          projectId,
          status: currentProject.status,
          updatedAt: currentProject.updatedAt,
          customerSignature: currentProject.customerSignature ? 'present' : 'none',
          dailyLogsCount: currentProject.dailyLogs?.length || 0,
          workSessionsCount: currentProject.workSessions?.length || 0,
          // list items this device knew about, so items other devices add meanwhile are not overwritten
          arrayIds: captureArrayBaseline(currentProject as any, mutation.payload?.patch ?? mutation.payload),
        };
      }
    }

    try {
      // this device's own change must not come back as a notification
      markLocalChange(mutation.orderingKey);
      await Outbox.commit(mutation, currentUser.id, onOptimisticApply);
      return true;
    } catch (err: any) {
      console.error('Outbox commit error:', err);
      const d = describeError(err);
      reportClientError({
        context: `LOCAL_SAVE_${mutation.type}`,
        projectId: mutation.orderingKey.startsWith('project:') ? mutation.orderingKey.slice('project:'.length) : null,
        message: d.message,
        details: { name: d.name, code: d.code },
      });
      showToast('error', 'خطا در ذخیره‌سازی محلی تغییرات. لطفاً مجدداً تلاش نمایید.');
      throw err;
    }
  };

  // Project handlers
  const handleSaveProject = async (data: ProjectFormSaveData) => {
    if (!currentUser) return;
    // New missions can be queued offline (they have their own id, so nothing can be overwritten).
    // Edits still wait for a server sync to avoid clobbering changes made on other devices.
    const canQueueOffline = data.type === 'CREATE_PROJECT' && isOfflineMode;
    if (!isSyncedWithServer && !canQueueOffline) {
      showToast(
        'warning',
        isOfflineMode
          ? 'ویرایش پروژه‌ها بدون اتصال به سرور ممکن نیست. پس از وصل شدن اینترنت دوباره تلاش کنید.'
          : 'اطلاعات در حال دریافت از سرور است، لطفاً چند لحظه صبر کنید.'
      );
      // فرم باز می‌ماند تا چیزی که تایپ شده از دست نرود (قبلاً فرم بسته می‌شد و تغییرات گم می‌شد)
      throw new Error(
        isOfflineMode
          ? 'بدون اینترنت ویرایش ذخیره نمی‌شود. فرم را باز نگه دارید و بعد از اتصال دوباره «ذخیره» بزنید.'
          : 'هنوز اطلاعات از سرور نرسیده. چند ثانیه صبر کنید و دوباره «ذخیره» بزنید.'
      );
    }

    if (data.type === 'CREATE_PROJECT') {
      const newProj = data.project;
      const created = await commit(
        {
          type: 'CREATE_PROJECT',
          orderingKey: `project:${newProj.id}`,
          payload: newProj,
        },
        () => {
          const next = [newProj, ...projectsRef.current];
          setProjects(next);
          projectsRef.current = next;
          setIsProjectFormOpen(false);
          setEditingProject(null);
          setProjectFormInitialData(null);
        }
      );
      if (!created) throw new Error('پروژه ثبت نشد. پیام خطا را ببینید و دوباره تلاش کنید.');
      const createdHook = projectCreatedHookRef.current;
      projectCreatedHookRef.current = null;
      if (createdHook) {
        try {
          createdHook(newProj);
        } catch (hookErr) {
          console.warn('Post-create hook failed:', hookErr);
        }
      }
      showToast(
        'success',
        canQueueOffline
          ? 'پروژه ذخیره شد و پس از اتصال به اینترنت به سرور ارسال می‌شود.'
          : 'پروژه جدید با موفقیت ثبت شد.'
      );
    } else {
      const { id, patch } = data;
      if (Object.keys(patch).length === 0) {
        setIsProjectFormOpen(false);
        setEditingProject(null);
        return;
      }
      const nowIso = new Date().toISOString();
      const existing = projectsRef.current.find((p) => p.id === id);
      const rescheduleCleanup =
        existing && patch.scheduledDate && patch.scheduledDate !== existing.scheduledDate
          ? buildRescheduleCleanupPatch(existing, patch.scheduledDate, localDateKey(), nowIso)
          : {};
      const cleanPatch = { ...rescheduleCleanup, ...patch, updatedAt: nowIso };
      const saved = await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${id}`,
          payload: { id, patch: cleanPatch },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === id ? { ...p, ...cleanPatch } : p
          );
          setProjects(next);
          projectsRef.current = next;
          setIsProjectFormOpen(false);
          setEditingProject(null);
          setProjectFormInitialData(null);
        }
      );
      if (!saved) throw new Error('تغییرات ذخیره نشد. پیام خطا را ببینید و دوباره تلاش کنید.');
      showToast('success', 'تغییرات پروژه با موفقیت ذخیره شد.');
    }
  };

  // اگر ذخیره نشود (نقش، اتصال) خطا می‌دهد تا صفحه‌ها پیام موفقیت نشان ندهند
  const handlePatchProject = async (projectId: string, patch: Partial<Project>) => {
    if (!currentUser) return;
    const cleanPatch = { ...patch, updatedAt: new Date().toISOString() };
    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch: cleanPatch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...cleanPatch } : p
        );
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (!ok) throw new Error('تغییر ثبت نشد.');
  };

  // ---- Manager / Coordinator control ----
  const handleManagerPatch = async (
    projectId: string,
    patch: Record<string, unknown>,
    successMessage: string
  ) => {
    if (!currentUser || (currentUser.role !== 'QC_MANAGER' && currentUser.role !== 'SCHEDULING_COORDINATOR')) return;
    if (!projectsRef.current.some((p) => p.id === projectId)) {
      showToast('error', 'این پروژه دیگر وجود ندارد.');
      setManagedProjectId(null);
      return;
    }
    const target = projectsRef.current.find((p) => p.id === projectId)!;
    // تغییر وضعیت پروژه‌ی متوقف از برگه‌ی مدیریت: توقف باز هم بسته شود
    const resolveStuck = autoResolveStuckPatch(
      target,
      typeof patch.status === 'string' ? patch.status : undefined,
      getDisplayName(currentUser.name) || currentUser.name,
      (typeof patch._auditReason === 'string' && patch._auditReason) || 'وضعیت توسط مدیر تغییر کرد'
    );
    const cleanPatch: Record<string, unknown> = { ...patch, ...(resolveStuck || {}), updatedAt: new Date().toISOString() };
    const { _auditReason: _reason, ...localPatch } = cleanPatch;
    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch: cleanPatch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? ({ ...p, ...localPatch } as Project) : p
        );
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (ok) showToast('success', successMessage);
    return ok;
  };

  // برگرداندن پروژه به سینی رزروها:
  // - اگر از رزرو فروش آمده باشد، همان رزرو آزاد می‌شود.
  // - اگر مدیر دستی ثبت یا لغو کرده باشد، یک رزرو جدید در سینی «منتظر تخصیص» ساخته می‌شود.
  // در هر دو حالت پروژه روی سرور CANCELLED می‌شود تا از داشبورد سرپرست و تقویم نصب حذف شود.
  const handleReturnToBooking = async (project: Project) => {
    if (!currentUser) return;
    if (!canSendProjectToBooking(project)) {
      showToast('error', 'این پروژه قبلاً به رزروها منتقل شده یا تکمیل شده است.');
      return;
    }
    const existingBooking = findBookingForProject(project.id);
    if (existingBooking && canReturnProjectToBooking(project)) {
      const ok = await handleManagerPatch(
        project.id,
        {
          status: 'CANCELLED',
          returnedToBookingId: existingBooking.id,
          returnedToBookingAt: new Date().toISOString(),
          _auditReason: 'برگشت به رزروهای فروش',
        },
        `«${existingBooking.customerName}» به رزروها برگشت و دوباره منتظر تخصیص اکیپ است.`
      );
      if (ok) unlinkBookingFromProject(existingBooking.id);
      return;
    }

    // پروژه‌ی ثبت‌شده توسط مدیر یا لغو‌شده‌ی دستی: انتقال به رزرو جدید
    const requestedDate = project.scheduledDate || localDateKey();
    const lathsCount = Math.max(1, (project.shadePanels || 0) + (project.curtainPanels || 0));
    const isSmart = Boolean(project.mechanismType && /برقی|هوشمند|smart|motor/i.test(project.mechanismType));
    const notes = ['انتقال از تقویم نصب', project.code, project.specialNotes].filter(Boolean).join(' · ');
    const createdBooking = existingBooking || createSalesBooking({
      customerName: project.customerName || project.title,
      customerPhone: project.customerPhone || '',
      address: project.address || '',
      lathsCount,
      isSmart,
      notes,
      requestedDate,
      jalaliDate: formatJalali(requestedDate),
      allocationMode: 'SPREAD_DAILY',
      allocatedTeams: [],
      allocatedDaysCount: 1,
      salesRepId: currentUser.id,
      salesRepName: getDisplayName(currentUser.name) || currentUser.name,
    });

    const ok = await handleManagerPatch(
      project.id,
      {
        status: 'CANCELLED',
        returnedToBookingId: createdBooking.id,
        returnedToBookingAt: new Date().toISOString(),
        _auditReason: 'انتقال دستی به رزروهای فروش',
      },
      `«${createdBooking.customerName}» به رزروها منتقل شد و از داشبورد سرپرست برداشته شد.`
    );
    if (ok && existingBooking) {
      unlinkBookingFromProject(existingBooking.id);
    } else if (!ok && !existingBooking) {
      // Roll back the newly created booking if patching the project failed so no orphan booking syncs
      try {
        deleteSalesBooking(createdBooking.id);
      } catch {
        // ignore rollback error
      }
    }
  };

  const handleManagerDelete = async (
    projectId: string,
    options: { reason: string; deleteTicketsAndFiles: boolean }
  ) => {
    if (!currentUser) return;
    try {
      validateProjectDeleteRoleGuards(currentUser);
    } catch (err: any) {
      showToast('error', err.message || 'دسترسی غیرمجاز: منحصراً مدیرعامل مجاز به حذف پروژه است.');
      return;
    }
    if (!isSyncedWithServer) {
      showToast('warning', 'اطلاعات در حال دریافت از سرور است، لطفاً شکیبا باشید.');
      return;
    }
    const ok = await commit(
      {
        type: 'DELETE_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, reason: options.reason, deleteTicketsAndFiles: options.deleteTicketsAndFiles },
      },
      () => {
        const next = projectsRef.current.filter((p) => p.id !== projectId);
        setProjects(next);
        projectsRef.current = next;
        if (options.deleteTicketsAndFiles) {
          setTickets((prev) => prev.filter((t) => t.projectId !== projectId));
        }
        setManagedProjectId(null);
      }
    );
    if (ok) showToast('success', 'پروژه به‌طور کامل حذف شد.');
  };

  const handleMoveProjectDate = async (projectId: string, newDateKey: string) => {
    if (!currentUser) return;
    const current = projectsRef.current.find((p) => p.id === projectId);
    const patch: Partial<Project> = {
      scheduledDate: newDateKey,
      ...(current?.endDate && current.endDate < newDateKey ? { endDate: newDateKey } : {}),
      ...(current?.scheduledDays?.length ? { scheduledDays: null } : {}),
      updatedAt: new Date().toISOString(),
    };

    await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...patch } : p
        );
        setProjects(next);
        projectsRef.current = next;
      }
    );
  };

  const handleProposeScheduleChange = async (
    projectId: string,
    proposedDate: string,
    proposedEndDate?: string,
    proposedTeamId?: string,
    reason?: string
  ) => {
    try {
      await SupabaseSyncService.proposeScheduleChange(
        projectId,
        proposedDate,
        proposedEndDate,
        proposedTeamId,
        reason || ''
      );
      const reqs = await SupabaseSyncService.fetchScheduleChangeRequests();
      setScheduleChangeRequests(reqs);
      showToast('success', 'پیشنهاد جابجایی زمان‌بندی ثبت شد و جهت بررسی به مدیر QC ارسال گردید.');
    } catch (err: any) {
      showToast('error', err.message || 'خطا در ثبت پیشنهاد جابجایی زمان‌بندی.');
      throw err;
    }
  };

  const handleReviewScheduleChange = async (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ) => {
    try {
      await SupabaseSyncService.reviewScheduleChange(requestId, decision, notes || '');
      const fetchStartedAt = Date.now();
      const [reqs, updatedProjects] = await Promise.all([
        SupabaseSyncService.fetchScheduleChangeRequests(),
        SupabaseSyncService.fetchProjects(),
      ]);
      setScheduleChangeRequests(reqs);
      if (updatedProjects && updatedProjects.length > 0 && currentUser) {
        // همان ادغام بارگذاری اصلی: تغییرهای ارسال‌نشده‌ی این دستگاه از صفحه پاک نشوند
        const merged = keepNewerLocal(
          await Outbox.applyPendingToProjects(updatedProjects, undefined, currentUser.id),
          projectsRef.current,
          'project',
          fetchStartedAt,
        );
        setProjects(merged);
        projectsRef.current = merged;
      }
      showToast(
        decision === 'APPROVED' ? 'success' : 'info',
        decision === 'APPROVED'
          ? 'درخواست جابجایی تایید و زمان‌بندی جدید پروژه اعمال شد.'
          : 'درخواست جابجایی زمان‌بندی رد شد.'
      );
    } catch (err: any) {
      showToast('error', err.message || 'خطا در بررسی درخواست زمان‌بندی.');
      throw err;
    }
  };

  const transitioningLockRef = useRef<Set<string>>(new Set());
  const [inFlightTransitions, setInFlightTransitions] = useState<Set<string>>(new Set());

  const transitionStatus = async (
    projectId: string,
    from: Project['status'],
    to: Project['status']
  ) => {
    if (!currentUser) return;
    if (transitioningLockRef.current.has(projectId)) return;

    const current = projectsRef.current.find((p) => p.id === projectId);
    if (!current) return;

    // Check that current status matches the expected 'from'
    if (current.status !== from) {
      console.warn(`Transition ignored: expected status ${from}, but got ${current.status}`);
      return;
    }

    if (!isValidStatusTransition(from, to)) {
      showToast('error', `انتقال وضعیت از «${from}» به «${to}» مجاز نیست.`);
      return;
    }

    if (['EN_ROUTE', 'IN_PROGRESS'].includes(to)) {
      const latestTransfer = getLatestTeamTransfer(current);
      if (latestTransfer && !isTransferResolved(latestTransfer)) {
        showToast(
          'error',
          'پروژه به اکیپ جدید منتقل شده و در انتظار تایید رسمی تحویل اقلام سر کارگاه یا رفع انسداد مدیر QC است. تا پیش از ثبت تایید، شروع یا ادامه کار مجاز نیست.'
        );
        return;
      }
    }

    // Acquire lock synchronously before any await
    transitioningLockRef.current.add(projectId);
    setInFlightTransitions((prev) => new Set(prev).add(projectId));

    const patch: Partial<Project> = {
      status: to,
      updatedAt: new Date().toISOString(),
    };
    if (to === 'IN_PROGRESS') {
      if (!current.startedAt) {
        patch.startedAt = new Date().toISOString();
      }
      const existingSessions = current.workSessions || [];
      const hasOpenSession = existingSessions.some((s) => !s.endedAt);
      if (!hasOpenSession) {
        const nowIso = new Date().toISOString();
        const todayKey = localDateKey();
        patch.workSessions = [
          ...existingSessions,
          {
            date: todayKey,
            startedAt: nowIso,
            byUserId: currentUser.id,
            byUserName: currentUser.name,
            phaseNumber: current.currentPhase && current.currentPhase > 1 ? current.currentPhase : 1,
          },
        ];
      }
    }

    try {
      await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${projectId}`,
          payload: { id: projectId, patch },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === projectId ? { ...p, ...patch } : p
          );
          setProjects(next);
          projectsRef.current = next;
        }
      );
    } finally {
      transitioningLockRef.current.delete(projectId);
      setInFlightTransitions((prev) => {
        const next = new Set(prev);
        next.delete(projectId);
        return next;
      });
    }
  };

  // فرم واحد و ساده‌شده‌ی گزارش نصب سرپرست (تمام شد / ادامه دارد / متوقف شد)
  const handleSubmitInstallationReport = async (payload: InstallationReportSubmitPayload) => {
    if (!installationReportModal || !currentUser) return;
    const projectId = installationReportModal.project.id;
    let latestProject = projectsRef.current.find((p) => p.id === projectId) || installationReportModal.project;
    const isForgotStartFlow = Boolean(installationReportModal.forgotStart);

    // اگر سرپرست دیروز یادش رفته شروع بزند، به‌صورت خودکار و مجاز مراحل SCHEDULED -> EN_ROUTE -> IN_PROGRESS را عبور می‌دهیم
    if (latestProject.status === 'SCHEDULED' && isForgotStartFlow) {
      if (!isHandoverGatePassed(latestProject)) {
        showToast('warning', 'کالای این کار هنوز در انبار تأیید نشده؛ با مدیر یا انبار هماهنگ کنید.');
        return;
      }
      const step1Ok = await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${projectId}`,
          payload: { id: projectId, patch: { status: 'EN_ROUTE', updatedAt: new Date().toISOString() } },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === projectId ? { ...p, status: 'EN_ROUTE' as ProjectStatus } : p
          );
          setProjects(next);
          projectsRef.current = next;
        }
      );
      if (!step1Ok) throw new Error('ثبت مرحله حرکت انجام نشد.');
      latestProject = projectsRef.current.find((p) => p.id === projectId) || { ...latestProject, status: 'EN_ROUTE' };
    }

    if (latestProject.status === 'EN_ROUTE' && isForgotStartFlow) {
      const startIso = new Date().toISOString();
      const step2Patch: Partial<Project> = {
        status: 'IN_PROGRESS',
        startedAt: latestProject.startedAt || startIso,
        beforePhotos: payload.beforePhotos,
        preInstallPhotosConfirmed: true,
        updatedAt: startIso,
      };
      const step2Ok = await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${projectId}`,
          payload: { id: projectId, patch: step2Patch },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === projectId ? { ...p, ...step2Patch } : p
          );
          setProjects(next);
          projectsRef.current = next;
        }
      );
      if (!step2Ok) throw new Error('ثبت مرحله شروع نصب انجام نشد.');
      latestProject = projectsRef.current.find((p) => p.id === projectId) || { ...latestProject, ...step2Patch };
    }

    if (latestProject.status !== 'IN_PROGRESS') {
      setInstallationReportModal(null);
      showToast('error', 'فقط پروژه‌ی در حال اجرا را می‌توان گزارش نصب ثبت کرد.');
      return;
    }

    const nowIso = new Date().toISOString();
    const todayKey = localDateKey();
    const isStaleForgotEnd = !isForgotStartFlow && Boolean(getStaleOpenDateKey(latestProject, todayKey));

    const existingSessions = latestProject.workSessions || [];
    const lastSessionOpen =
      existingSessions.length > 0 && !existingSessions[existingSessions.length - 1].endedAt;
    const updatedSessions = lastSessionOpen
      ? existingSessions.map((s, idx) =>
          idx === existingSessions.length - 1 ? { ...s, endedAt: nowIso } : s
        )
      : undefined;

    const isLeadCaller =
      currentUser.role === 'LEAD_TECHNICIAN' ||
      latestProject.leadTechnicianId === currentUser.id;

    const summaryText = formatInstallationReportSummary(payload.report);
    const remaining =
      payload.report.reportStatus === 'COMPLETED'
        ? getIncompleteActivitiesSummary(latestProject)
        : { hasIncomplete: false, remainingItems: [], totalRemainingUnits: 0 };

    const newDailyLog: DailyLog = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `log-${Date.now()}`,
      date: todayKey,
      note: payload.report.actionsTaken,
      obstacles:
        payload.report.projectIssues && payload.report.projectIssues !== '-'
          ? payload.report.projectIssues
          : undefined,
      installationReport: payload.report,
      ...(isForgotStartFlow
        ? { disciplineFlag: 'FORGOT_START' as const }
        : isStaleForgotEnd
          ? { disciplineFlag: 'FORGOT_END' as const }
          : {}),
      photos: payload.afterPhotos,
      ...(remaining.hasIncomplete
        ? {
            activityProgress: remaining.remainingItems.map((item) => ({
              activityId: item.activityId,
              activityTitle: item.title,
              completedQuantity: item.remainingQuantity,
              unit: item.unit,
            })),
          }
        : {}),
      ...(isLeadCaller
        ? {
            supervisorConfirmed: true,
            supervisorConfirmedBy: currentUser.name,
            supervisorConfirmedAt: nowIso,
          }
        : { supervisorConfirmed: false }),
      byUserId: currentUser.id,
      byUserName: currentUser.name,
      phaseNumber:
        latestProject.currentPhase && latestProject.currentPhase > 1
          ? latestProject.currentPhase
          : 1,
      createdAt: nowIso,
    };

    const nextDailyLogs = [...(latestProject.dailyLogs || []), newDailyLog];
    let patch: Partial<Project>;
    let successMsg: string;

    if (payload.report.reportStatus === 'COMPLETED') {
      const isUnavailable = payload.handoverSigneeType === 'UNAVAILABLE_EXEMPT';
      const isSalesSignoff = payload.handoverSigneeType === 'SALES_REP_SIGNOFF';
      const customerAcceptance: CustomerAcceptanceRecord = {
        status: isUnavailable ? 'UNAVAILABLE' : isSalesSignoff ? 'PENDING_SALES' : 'ACCEPTED',
        representativeName: payload.representativeName || undefined,
        signature: payload.customerSignature || undefined,
        unavailabilityReason: payload.unavailabilityReason || undefined,
        acceptedAt: isSalesSignoff ? undefined : nowIso,
      };
      patch = {
        status: 'COMPLETED',
        qcStatus: 'PENDING',
        completionNotes: summaryText,
        beforePhotos: payload.beforePhotos,
        afterPhotos: payload.afterPhotos,
        completionPhotos: payload.afterPhotos,
        handoverSigneeType: payload.handoverSigneeType,
        customerSignature: payload.customerSignature,
        representativeName: payload.representativeName,
        unavailabilityReason: payload.unavailabilityReason,
        customerAcceptance,
        completedAt: nowIso,
        updatedAt: nowIso,
        ...(updatedSessions ? { workSessions: updatedSessions } : {}),
        dailyLogs: nextDailyLogs,
      };
      successMsg = 'گزارش نصب ثبت شد و پروژه به کنترل کیفی (QC) ارسال گردید.';
    } else if (payload.report.reportStatus === 'CONTINUING') {
      patch = {
        status: 'PAUSED',
        beforePhotos: payload.beforePhotos,
        afterPhotos: payload.afterPhotos,
        ...(updatedSessions ? { workSessions: updatedSessions } : {}),
        dailyLogs: nextDailyLogs,
        updatedAt: nowIso,
      };
      successMsg = 'گزارش نصب ثبت شد و پروژه در وضعیت «ادامه دارد» قرار گرفت.';
    } else {
      const currentIncidents = Array.isArray(latestProject.stuckIncidents)
        ? latestProject.stuckIncidents
        : latestProject.stuckIncident
          ? [latestProject.stuckIncident]
          : [];
      const newIncident: StuckIncident = {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `stuck-${Date.now()}`,
        stuckAt: nowIso,
        category: 'OTHER',
        description:
          payload.report.projectIssues && payload.report.projectIssues !== '-'
            ? payload.report.projectIssues
            : payload.report.actionsTaken,
        reportedBy: currentUser.name,
        photos: payload.afterPhotos,
        resolutionStatus: 'OPEN',
        targetMaxHours: 72,
        previousStatus: latestProject.status,
        phaseNumber:
          latestProject.currentPhase && latestProject.currentPhase > 1
            ? latestProject.currentPhase
            : 1,
      };
      patch = {
        status: 'STUCK',
        beforePhotos: payload.beforePhotos,
        afterPhotos: payload.afterPhotos,
        ...(updatedSessions ? { workSessions: updatedSessions } : {}),
        dailyLogs: nextDailyLogs,
        stuckIncidents: [...currentIncidents, newIncident],
        updatedAt: nowIso,
      };
      successMsg = 'گزارش توقف پروژه ثبت شد و برای پیگیری ارسال گردید.';
    }

    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...patch } : p
        );
        setProjects(next);
        projectsRef.current = next;
        setInstallationReportModal(null);
      }
    );
    if (!ok) {
      throw new Error('ثبت گزارش نصب انجام نشد. پیام خطا را بررسی کنید.');
    }
    showToast('success', successMsg);
  };

  // اعلام سرپرست برای کارهای شروع‌نشده‌ی دیروز: «نرسیدیم بریم»
  const handleReportMissedVisit = async (project: Project) => {
    if (!currentUser) return;
    const latest = projectsRef.current.find((p) => p.id === project.id) || project;
    const nowIso = new Date().toISOString();
    const todayKey = localDateKey();
    const isLeadCaller =
      currentUser.role === 'LEAD_TECHNICIAN' || latest.leadTechnicianId === currentUser.id;
    const missedLog: DailyLog = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `missed-${Date.now()}`,
      date: todayKey,
      note: 'اعلام سرپرست: نرسیدیم به محل پروژه برویم (نیاز به انتقال تاریخ)',
      disciplineFlag: 'MISSED_VISIT',
      photos: [],
      ...(isLeadCaller
        ? { supervisorConfirmed: true, supervisorConfirmedBy: currentUser.name, supervisorConfirmedAt: nowIso }
        : { supervisorConfirmed: false }),
      byUserId: currentUser.id,
      byUserName: currentUser.name,
      phaseNumber: latest.currentPhase && latest.currentPhase > 1 ? latest.currentPhase : 1,
      createdAt: nowIso,
    };
    const patch: Partial<Project> = {
      dailyLogs: [...(latest.dailyLogs || []), missedLog],
      updatedAt: nowIso,
    };
    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${project.id}`,
        payload: { id: project.id, patch },
      },
      () => {
        const next = projectsRef.current.map((p) => (p.id === project.id ? { ...p, ...patch } : p));
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (ok) {
      showToast('info', 'ثبت شد که نرسیدید بروید؛ برای مدیر در میز تصفیه نمایش داده می‌شود.');
    }
  };

  // میز تصفیه کارهای بلاتکلیف مدیر: انتقال ۱-کلیکی به فردا یا تاریخ دلخواه
  const handleTriageReschedule = async (project: Project, targetDateKey: string) => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    const cleanup = buildRescheduleCleanupPatch(project, targetDateKey, localDateKey(), nowIso, true);
    const patch: Partial<Project> = {
      ...cleanup,
      scheduledDate: targetDateKey,
      endDate: targetDateKey,
      scheduledDays: null,
      status: 'SCHEDULED',
      updatedAt: nowIso,
    };
    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${project.id}`,
        payload: { id: project.id, patch },
      },
      () => {
        const next = projectsRef.current.map((p) => (p.id === project.id ? { ...p, ...patch } : p));
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (ok) {
      showToast('success', `پروژه «${project.title || project.customerName}» به تاریخ جدید منتقل شد.`);
    }
  };

  // میز تصفیه کارهای بلاتکلیف مدیر: بستن سریع (انجام شده) و ارسال به QC
  const handleTriageQuickClose = async (project: Project) => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    const existingSessions = project.workSessions || [];
    const updatedSessions = existingSessions.some((s) => !s.endedAt)
      ? existingSessions.map((s) => (!s.endedAt ? { ...s, endedAt: nowIso } : s))
      : existingSessions;
    const patch: Partial<Project> = {
      status: 'COMPLETED',
      qcStatus: 'PENDING',
      completedAt: nowIso,
      completionNotes: project.completionNotes || 'بستن سریع از میز تصفیه کارهای بلاتکلیف توسط مدیر',
      workSessions: updatedSessions,
      updatedAt: nowIso,
    };
    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${project.id}`,
        payload: { id: project.id, patch },
      },
      () => {
        const next = projectsRef.current.map((p) => (p.id === project.id ? { ...p, ...patch } : p));
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (ok) {
      showToast('success', `پروژه «${project.title || project.customerName}» بسته شد و به QC ارسال گردید.`);
    }
  };

  // کارهای دولتی/اداری: کارشناس فروش امضای تحویل را از کارفرما می‌گیرد
  const handleSalesSignoff = async (project: Project, input: SalesSignoffInput): Promise<boolean> => {
    if (!currentUser) return false;
    const patch = buildSalesSignoffPatch(project, input, currentUser);
    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${project.id}`,
        payload: { id: project.id, patch },
      },
      () => {
        const next = projectsRef.current.map((p) => (p.id === project.id ? { ...p, ...patch } : p));
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (ok) showToast('success', `امضای تحویل «${project.title}» ثبت شد.`);
    return ok;
  };

  // Pre-Installation site readiness inspection handler (Task 4)
  const handleSavePreInspection = async (
    inspection: SiteReadinessInspection,
    newScheduledDate?: string
  ) => {
    if (!preInspectionProject || !currentUser) return;
    const projectId = preInspectionProject.id;
    const current = projectsRef.current.find((p) => p.id === projectId);

    const isPassed = inspection.status === 'PASSED' || Boolean(inspection.isReady);

    const effectiveStart = newScheduledDate || current?.scheduledDate;
    const patch: Partial<Project> = {
      scheduledDate: effectiveStart,
      ...(newScheduledDate && current?.endDate && current.endDate < newScheduledDate
        ? { endDate: newScheduledDate }
        : {}),
      ...(newScheduledDate && current?.scheduledDays?.length ? { scheduledDays: null } : {}),
      siteReadiness: inspection,
      updatedAt: new Date().toISOString(),
    };

    // Only change status if current status is MEASUREMENT_PENDING or SCHEDULED
    if (current && (current.status === 'MEASUREMENT_PENDING' || current.status === 'SCHEDULED')) {
      patch.status = (isPassed ? 'SCHEDULED' : 'MEASUREMENT_PENDING') as Project['status'];
    }

    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...patch } : p
        );
        setProjects(next);
        projectsRef.current = next;
        setPreInspectionProject(null);
      }
    );
    if (!ok) return;
    showToast('success', 'برگه بازبینی و آمادگی فیزیکی بستر نصب با موفقیت در سرور ثبت شد.');
  };

  // 360-degree Personnel evaluation handler (atomic append via append_project_evaluation RPC)
  const handleSaveEvaluation = async (evaluation: PersonnelEvaluation) => {
    if (!evaluationProject || !currentUser) return;
    const projectId = evaluationProject.id;

    const ok = await commit(
      {
        type: 'APPEND_PROJECT_EVALUATION',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, evaluation },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId
            ? {
                ...p,
                evaluations: [...(p.evaluations || []), evaluation],
                updatedAt: new Date().toISOString(),
              }
            : p
        );
        setProjects(next);
        projectsRef.current = next;
        setEvaluationProject(null);
      }
    );
    if (!ok) return;
    showToast('success', `ارزیابی عملکرد ${evaluation.userName} با موفقیت در سرور ثبت گردید.`);
  };

  // On-site acute stoppage / Stuck report handler (<72h KPI) with Inter-Team Handover
  const handleReportStuck = (project: Project) => {
    setStuckModalProject(project);
  };

  const handleConfirmReportStuck = async (incident: StuckIncident, handoverPayload?: any) => {
    if (!stuckModalProject || !currentUser) return;
    const projectId = stuckModalProject.id;
    const current = projectsRef.current.find((p) => p.id === projectId);

    // Capture previous status
    const previousStatus = incident.previousStatus || current?.status || 'IN_PROGRESS';
    const incidentWithPrevious: StuckIncident = {
      ...incident,
      previousStatus,
      phaseNumber: current?.currentPhase && current.currentPhase > 1 ? current.currentPhase : 1,
    };

    // Append to stuckIncidents array while keeping stuckIncident for backward compatibility
    const existingIncidents =
      current?.stuckIncidents || (current?.stuckIncident ? [current.stuckIncident] : []);
    const updatedIncidents = [...existingIncidents, incidentWithPrevious];

    const nowIso = new Date().toISOString();
    const existingSessions = current?.workSessions || [];
    const lastSessionOpen =
      existingSessions.length > 0 && !existingSessions[existingSessions.length - 1].endedAt;
    const closedSessions = lastSessionOpen
      ? existingSessions.map((s, idx) =>
          idx === existingSessions.length - 1 ? { ...s, endedAt: nowIso } : s
        )
      : undefined;

    const patch: Partial<Project> = {
      status: 'STUCK',
      stuckIncidents: updatedIncidents,
      ...(closedSessions ? { workSessions: closedSessions } : {}),
      updatedAt: nowIso,
    };

    if (handoverPayload) {
      patch.interTeamHandover = {
        ...handoverPayload,
        reportedByUserId: currentUser.id,
      };
    }

    const ok = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...patch, stuckIncident: incidentWithPrevious } : p
        );
        setProjects(next);
        projectsRef.current = next;
        setStuckModalProject(null);
      }
    );
    if (!ok) return;

    let createdWarehouseTicket = false;
    // If stoppage is due to missing parts or shortage, auto-generate urgent ticket for warehouse
    if (
      handoverPayload?.requiredParts ||
      incident.category === 'HARDWARE_SHORTAGE' ||
      incident.category === 'FABRIC_SHORTAGE'
    ) {
      const partsText = handoverPayload?.requiredParts
        ? `کسری قطعه سر پروژه: ${handoverPayload.requiredParts}`
        : incident.description;
      const autoTicket = buildWarehouseReferralTicket({
        idPrefix: 'ticket-stuck',
        projectId,
        project: current,
        description: partsText,
        blockingReason: `توقف کار در پروژه ${current?.code || current?.title} به علت کسری قطعات: ${partsText}`,
        referralNote: `ارجاع خودکار سیستمی ناشی از اعلام توقف کار سر پروژه: ${partsText}`,
        historyNote: `اعلام توقف کار و ارسال مستقیم به کارتابل انبار: ${partsText}`,
        reporter: currentUser,
        warehouseAssignee,
      });

      createdWarehouseTicket = await commit(
        {
          type: 'CREATE_TICKET',
          orderingKey: `ticket:${autoTicket.id}`,
          payload: autoTicket,
        },
        () => {
          const nextTickets = [autoTicket, ...ticketsRef.current];
          setTickets(nextTickets);
          ticketsRef.current = nextTickets;
        }
      );
    }

    showToast(
      'warning',
      createdWarehouseTicket
        ? 'پروژه به فهرست پروژه‌های متوقف‌شده ارجاع یافت و درخواست قطعه در کارتابل انبار ثبت گردید.'
        : 'پروژه به فهرست پروژه‌های متوقف‌شده ارجاع یافت.'
    );
  };

  // Refer stuck project to warehouse from StuckProjectsDesk
  const handleReferProjectToWarehouse = async (project: Project, note: string) => {
    if (!currentUser) return;
    const urgentTicket = buildWarehouseReferralTicket({
      projectId: project.id,
      project,
      description: note,
      blockingReason: `ارجاع توقف پروژه ${project.code || project.title} به انبار: ${note}`,
      referralNote: note,
      historyNote: `دستور مدیر فنی به انبار: ${note}`,
      reporter: currentUser,
      warehouseAssignee,
    });

    const ok = await commit(
      {
        type: 'CREATE_TICKET',
        orderingKey: `ticket:${urgentTicket.id}`,
        payload: urgentTicket,
      },
      () => {
        const next = [urgentTicket, ...ticketsRef.current];
        setTickets(next);
        ticketsRef.current = next;
      }
    );
    if (!ok) return;
    showToast('success', `تیکت اولویت فوری برای انباردار صادر و در کارتابل انبار قرار گرفت.`);
  };

  // Pre-Install Photos Confirmation and Start Execution Gate
  const handleSavePreInstallPhotosAndStart = async (projectId: string, photos: string[]) => {
    if (!currentUser) return;
    if (transitioningLockRef.current.has(projectId)) return;

    const current = projectsRef.current.find((p) => p.id === projectId);
    if (!current) {
      throw new Error('پروژه یافت نشد. لطفاً صفحه را تازه کنید.');
    }

    if (current.status !== 'IN_PROGRESS' && !isValidStatusTransition(current.status, 'IN_PROGRESS')) {
      const msg = `شروع نصب از وضعیت فعلی (${current.status}) مجاز نیست.`;
      showToast('error', msg);
      throw new Error(msg);
    }

    const latestTransfer = getLatestTeamTransfer(current);
    if (latestTransfer && !isTransferResolved(latestTransfer)) {
      const msg =
        'پروژه به اکیپ جدید منتقل شده و در انتظار تایید رسمی تحویل اقلام سر کارگاه یا رفع انسداد مدیر QC است.';
      showToast('error', msg);
      throw new Error(msg);
    }

    transitioningLockRef.current.add(projectId);
    setInFlightTransitions((prev) => new Set(prev).add(projectId));

    const nowIso = new Date().toISOString();
    const existingSessions = current.workSessions || [];
    const hasOpenSession = existingSessions.some((s) => !s.endedAt);
    const updatedSessions = hasOpenSession
      ? existingSessions
      : [
          ...existingSessions,
          {
            date: localDateKey(),
            startedAt: nowIso,
            byUserId: currentUser.id,
            byUserName: currentUser.name,
            phaseNumber: current.currentPhase && current.currentPhase > 1 ? current.currentPhase : 1,
          },
        ];

    const patch: Partial<Project> = {
      status: 'IN_PROGRESS',
      // the modal already lists the photos the job had; join without repeats or empty entries
      beforePhotos: Array.from(new Set([...(current.beforePhotos || []), ...photos].filter(Boolean))),
      preInstallPhotosConfirmed: true,
      startedAt: current.startedAt || nowIso,
      ...(hasOpenSession ? {} : { workSessions: updatedSessions }),
      updatedAt: nowIso,
    };

    try {
      const ok = await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${projectId}`,
          payload: { id: projectId, patch },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === projectId ? { ...p, ...patch } : p
          );
          setProjects(next);
          projectsRef.current = next;
        }
      );
      if (!ok) {
        throw new Error('شروع کار ثبت نشد. پیام خطا را بررسی کنید.');
      }
      showToast(
        isOfflineMode || (typeof navigator !== 'undefined' && !navigator.onLine)
          ? 'info'
          : 'success',
        isOfflineMode || (typeof navigator !== 'undefined' && !navigator.onLine)
          ? 'عکس‌های قبل از نصب روی گوشی ذخیره شد و با وصل اینترنت به سرور ارسال می‌شود.'
          : 'عکس‌های قبل از نصب تایید و درخواست شروع کار به سرور ارسال شد.'
      );
    } finally {
      transitioningLockRef.current.delete(projectId);
      setInFlightTransitions((prev) => {
        const next = new Set(prev);
        next.delete(projectId);
        return next;
      });
    }
  };

  const handleRetryProjectSync = async (projectId: string) => {
    if (!currentUser) return;
    const res = await SupabaseSyncService.reconcileProjectSync(projectId, currentUser.id);
    if (res.offline) {
      showToast('warning', 'اینترنت برقرار نیست؛ با اتصال اینترنت دوباره تلاش کنید.');
    } else if (res.acknowledged > 0 && res.requeued === 0 && res.failedMoved === 0) {
      showToast('success', 'تغییرات قبلاً روی سرور ثبت شده بود و با گوشی همگام شد.');
    } else {
      showToast('info', 'درخواست دوباره برای ثبت در سرور ارسال شد.');
    }
  };

  // 2nd Measurement Lead: Save verification and readiness checks
  const handleSaveMeasurement = async (projectId: string, details: any) => {
    if (!currentUser) return;
    const current = projectsRef.current.find((p) => p.id === projectId);
    if (!current) return;

    const shouldTransitionToScheduled =
      current.status === 'MEASUREMENT_PENDING' &&
      Boolean(details?.isReadinessApproved) &&
      Boolean(current.scheduledDate);

    const patch: Partial<Project> = {
      secondMeasurementDetails: details,
      updatedAt: new Date().toISOString(),
      ...(shouldTransitionToScheduled ? { status: 'SCHEDULED' } : {}),
    };

    const okMeasurement = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...patch } : p
        );
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (!okMeasurement) {
      throw new Error('تاییدیه اندازه‌گیری ذخیره نشد.');
    }
    showToast('success', 'تاییدیه اندازه‌گیری دوم و ارزیابی بستر فضا با موفقیت ذخیره شد.');
  };

  // انبار: یک مسیر واحد برای همه‌ی اقدام‌ها (ورود کالا، ورود ناقص، لغو، بستن بار، تحویل به اکیپ).
  // patch از utils/warehouseStatus ساخته می‌شود تا میز انبار، فرم مأموریت و کارت سرپرست یک داده را بنویسند.
  const handleWarehouseAction = async (projectId: string, action: WarehouseAction) => {
    if (!currentUser) return;
    const current = projectsRef.current.find((p) => p.id === projectId);
    if (!current) return;
    const displayName = getDisplayName(currentUser.name) || currentUser.name;
    const patch = buildWarehousePatch(current, action, currentUser, displayName, new Date().toISOString());

    const okWarehouse = await commit(
      {
        type: 'PATCH_PROJECT',
        orderingKey: `project:${projectId}`,
        payload: { id: projectId, patch },
      },
      () => {
        const next = projectsRef.current.map((p) =>
          p.id === projectId ? { ...p, ...patch } : p
        );
        setProjects(next);
        projectsRef.current = next;
      }
    );
    if (!okWarehouse) return;

    const name = current.code || current.title;
    switch (action.kind) {
      case 'RECEIPT':
        if (action.partial) showToast('info', `ورود ناقص ${name} ثبت شد؛ پروژه منتظر بقیه‌ی بار می‌ماند.`);
        else if (action.acceptShortage) showToast('warning', `کالای ${name} با کسری تأیید شد؛ اکیپ می‌تواند اعزام شود.`);
        else showToast('success', `ورود کالای ${name} تأیید شد؛ اکیپ می‌تواند اعزام شود.`);
        break;
      case 'REVOKE_RECEIPT':
        showToast('info', `تأیید ورود کالای ${name} لغو شد.`);
        break;
      case 'PACK':
        showToast('success', `بار ${name} آماده شد.`);
        break;
      case 'UNPACK':
        showToast('info', `بار ${name} باز شد.`);
        break;
      case 'HAND_OVER':
        showToast('success', action.via === 'LEAD' ? `تحویل بار ${name} ثبت شد.` : `بار ${name} تحویل اکیپ شد.`);
        break;
    }
  };

  // Warehouse: Resolve urgent site ticket
  const handleResolveWarehouseTicket = async (
    ticketId: string,
    action: 'SUPPLIED' | 'DISPATCHED_COURIER' | 'DELAYED',
    payload?: {
      courierInfo?: string;
      trackingCode?: string;
      delayReason?: string;
      estimatedAvailableDate?: string;
    }
  ) => {
    if (!currentUser) return;
    const ticket = ticketsRef.current.find((t) => t.id === ticketId);
    if (!ticket) return;

    let resolutionText = '';
    let status: Ticket['status'] = 'OPEN';
    if (action === 'SUPPLIED') {
      resolutionText = `تحویل حضوری از انبار: قطعه توسط انباردار (${currentUser.name}) تامین و تحویل گردید.`;
      status = 'RESOLVED';
    } else if (action === 'DISPATCHED_COURIER') {
      resolutionText = `ارسال با پیک/اسنپ به کارگاه: ${payload?.courierInfo || ''} — کد رهگیری: ${payload?.trackingCode || 'ندارد'} (ثبت شده توسط ${currentUser.name})`;
      status = 'RESOLVED';
    } else if (action === 'DELAYED') {
      resolutionText = `تاخیر در تامین: ${payload?.delayReason || 'عدم موجودی فعلی'}. تاریخ تخمینی موجودی: ${payload?.estimatedAvailableDate || 'نامشخص'}`;
      status = 'OPEN';
    }

    const patch: Partial<Ticket> = {
      status,
      resolutionNote: resolutionText,
      resolvedAt: status === 'RESOLVED' ? new Date().toISOString() : undefined,
      verifiedByUserId: currentUser.id,
      verifiedByUserName: currentUser.name,
      actionHistory: [
        ...(ticket.actionHistory || []),
        {
          id: `act-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action,
          byUserId: currentUser.id,
          byUserName: currentUser.name,
          note: resolutionText,
        },
      ],
    };

    const ok = await commit(
      {
        type: 'PATCH_TICKET',
        orderingKey: `ticket:${ticketId}`,
        payload: { id: ticketId, patch },
      },
      () => {
        const next = ticketsRef.current.map((t) => (t.id === ticketId ? { ...t, ...patch } : t));
        setTickets(next);
        ticketsRef.current = next;
      }
    );
    if (!ok) return;
    showToast('success', 'وضعیت تیکت انبار با موفقیت به‌روزرسانی شد.');
  };

  // Acknowledge receipt of transferred project by receiving lead technician (Phase P2.2)
  const handleConfirmTransferReceipt = async (project: Project) => {
    if (!currentUser) return;
    try {
      const patch = createConfirmTransferReceiptPayload(project, currentUser, currentUser.teamId);
      const ok = await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${project.id}`,
          payload: { id: project.id, patch },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === project.id ? { ...p, ...patch } : p
          );
          setProjects(next);
          projectsRef.current = next;
        }
      );
      if (!ok) return;
      showToast('success', 'تحویل‌گیری رسمی کار و اقلام توسط سرپرست اکیپ با موفقیت ثبت شد.');
    } catch (err: any) {
      showToast('error', err.message || 'خطا در ثبت تحویل‌گیری');
    }
  };

  // Manager override for pending team transfer (Phase P2.2 Hardening)
  const handleManagerOverrideTransfer = async (project: Project, reason: string) => {
    if (!currentUser || currentUser.role !== 'QC_MANAGER') return;
    try {
      const patch = createManagerOverrideTransferPayload({ project, user: currentUser, reason });
      const ok = await commit(
        {
          type: 'PATCH_PROJECT',
          orderingKey: `project:${project.id}`,
          payload: { id: project.id, patch },
        },
        () => {
          const next = projectsRef.current.map((p) =>
            p.id === project.id ? { ...p, ...patch } : p
          );
          setProjects(next);
          projectsRef.current = next;
        }
      );
      if (!ok) return;
      showToast('success', 'رفع انسداد مدیریتی انتقال با موفقیت ثبت شد.');
    } catch (err: any) {
      showToast('error', err.message || 'خطا در رفع انسداد مدیریتی انتقال');
    }
  };

  // Ticket handlers
  const handleCreateTicket = async (newTicket: Ticket): Promise<boolean> => {
    if (!currentUser) return false;
    const ok = await commit(
      {
        type: 'CREATE_TICKET',
        orderingKey: `ticket:${newTicket.id}`,
        payload: newTicket,
      },
      () => {
        const next = [newTicket, ...ticketsRef.current];
        setTickets(next);
        ticketsRef.current = next;
        setTicketModalProject(null);
      }
    );
    if (!ok) return false;
    showToast(
      newTicket.isBlocking ? 'warning' : 'success',
      newTicket.isBlocking
        ? 'ایراد متوقف‌کننده ثبت شد و با اولویت بالا به مدیر QC اطلاع داده شد.'
        : 'گزارش ایراد ثبت شد و به مدیر QC اطلاع داده شد.'
    );
    return true;
  };

  const handleUpdateTicket = async (updatedTicket: Ticket): Promise<boolean> => {
    if (!currentUser) return false;
    const existing = ticketsRef.current.find((t) => t.id === updatedTicket.id);
    const diff: Partial<Ticket> = {};
    if (!existing) {
      Object.assign(diff, updatedTicket);
    } else {
      (Object.keys(updatedTicket) as (keyof Ticket)[]).forEach((k) => {
        if (JSON.stringify(updatedTicket[k]) !== JSON.stringify(existing[k])) {
          (diff as any)[k] = updatedTicket[k];
        }
      });
    }

    const ok = await commit(
      {
        type: 'PATCH_TICKET',
        orderingKey: `ticket:${updatedTicket.id}`,
        payload: { id: updatedTicket.id, patch: diff },
      },
      () => {
        const next = ticketsRef.current.map((t) => (t.id === updatedTicket.id ? { ...t, ...diff } : t));
        setTickets(next);
        ticketsRef.current = next;
      }
    );
    if (!ok) return false;
    showToast('success', 'تیکت با موفقیت به‌روزرسانی شد.');
    return true;
  };

  // Material Request handlers (Phase P2.3)
  const handleCreateMaterialRequest = async (newRequest: MaterialRequest): Promise<boolean> => {
    if (!currentUser) return false;
    const ok = await commit(
      {
        type: 'CREATE_MATERIAL_REQUEST',
        orderingKey: `material:${newRequest.id}`,
        payload: newRequest,
      },
      () => {
        const next = [newRequest, ...materialRequestsRef.current];
        setMaterialRequests(next);
        materialRequestsRef.current = next;
        setMaterialModalProject(null);
      }
    );
    if (!ok) return false;
    showToast('success', 'درخواست متریال با موفقیت ثبت و جهت آماده‌سازی به دفتر ارسال شد.');
    return true;
  };

  const handleUpdateMaterialRequest = async (updatedRequest: MaterialRequest): Promise<boolean> => {
    if (!currentUser) return false;
    const existing = materialRequestsRef.current.find((r) => r.id === updatedRequest.id);
    const isFieldTech = currentUser.role === 'LEAD_TECHNICIAN' || currentUser.role === 'TECHNICIAN';
    const techAllowed = new Set(['status', 'dispatches', 'updatedAt']);
    const diff: Record<string, any> = {};
    if (!existing) {
      Object.assign(diff, updatedRequest);
    } else {
      (Object.keys(updatedRequest) as (keyof MaterialRequest)[]).forEach((k) => {
        if (JSON.stringify(updatedRequest[k]) !== JSON.stringify(existing[k])) {
          if (!isFieldTech || techAllowed.has(k)) {
            diff[k] = updatedRequest[k];
          }
        }
      });
    }
    if (!diff.updatedAt) diff.updatedAt = new Date().toISOString();

    const ok = await commit(
      {
        type: 'PATCH_MATERIAL_REQUEST',
        orderingKey: `material:${updatedRequest.id}`,
        payload: { id: updatedRequest.id, patch: diff },
      },
      () => {
        const next = materialRequestsRef.current.map((r) => (r.id === updatedRequest.id ? updatedRequest : r));
        setMaterialRequests(next);
        materialRequestsRef.current = next;
      }
    );
    if (!ok) return false;
    showToast('success', 'درخواست متریال با موفقیت به‌روزرسانی شد.');
    return true;
  };

  const handleResolveDefect = async (
    projectId: string,
    defectId: string,
    resolutionNotes: string,
    photos?: string[]
  ) => {
    if (!currentUser) return;
    const project = projectsRef.current.find((p) => p.id === projectId);
    if (!project) return;
    try {
      const payload = createDefectResolutionPayload({
        project,
        defectId,
        resolutionNotes,
        resolutionPhotos: photos,
        user: currentUser,
      });
      await handlePatchProject(projectId, payload);
      showToast('success', 'اقدام اصلاحی و رفع نقص با موفقیت ثبت شد.');
    } catch (err: any) {
      showToast('error', err.message || 'خطا در ثبت رفع نقص');
    }
  };

  // Settings handler
  const handleUpdateSettings = async (newSettings: SystemSettings) => {
    if (!currentUser) return;
    // Only the fields that were really changed are written over the server copy, so a
    // device with an older copy cannot undo someone else's latest settings change.
    const changedKeys = (Object.keys(newSettings) as (keyof SystemSettings)[]).filter(
      (k) => JSON.stringify(newSettings[k]) !== JSON.stringify(settings[k]),
    );
    const ok = await commit(
      {
        type: 'UPDATE_SETTINGS',
        orderingKey: 'settings',
        payload: { settings: newSettings, changedKeys },
      },
      () => {
        setSettings(newSettings);
        StorageService.saveSettings(newSettings);
      }
    );
    if (!ok) return;
    showToast('success', 'تنظیمات با موفقیت در سیستم ثبت شد.');
  };

  // User handlers
  const handleSaveUser = (user: User) => {
    const isFieldRole = user.role === 'LEAD_TECHNICIAN' || user.role === 'TECHNICIAN';
    const effectiveUser: User = {
      ...user,
      teamId: isFieldRole ? user.teamId : undefined,
      updatedAt: new Date().toISOString(),
    };

    // Remove from deletion blacklist if previously deleted
    StorageService.removeDeletedUserId(effectiveUser.id);

    if (!isFieldRole) {
      // Office / Management roles cannot be attached to installation field teams
      setTeamMembers((prev) => {
        const filtered = prev.filter((m) => m.userId !== user.id);
        StorageService.saveTeamMembers(filtered);
        return filtered;
      });
      setTeams((prev) => {
        const updated = prev.map((t) =>
          t.supervisorId === user.id
            ? {
                ...t,
                supervisorId: undefined,
                name: defaultTeamName(t.code),
              }
            : t
        );
        StorageService.saveTeams(updated);
        return updated;
      });
    } else if (user.role === 'TECHNICIAN') {
      // Regular technician cannot be the supervisor of any team
      setTeams((prev) => {
        const updated = prev.map((t) =>
          t.supervisorId === user.id
            ? {
                ...t,
                supervisorId: undefined,
                name: defaultTeamName(t.code),
              }
            : t
        );
        StorageService.saveTeams(updated);
        return updated;
      });
      setTeamMembers((prev) => {
        const updated = prev.map((m) =>
          m.userId === user.id ? { ...m, roleInTeam: 'TECHNICIAN' as const } : m
        );
        StorageService.saveTeamMembers(updated);
        return updated;
      });
    }

    setUsers((prev) => {
      const exists = prev.some((u) => u.id === effectiveUser.id);
      let updated: User[];
      if (exists) {
        updated = prev.map((u) => (u.id === effectiveUser.id ? effectiveUser : u));
      } else {
        updated = [...prev, effectiveUser];
      }
      StorageService.saveUsers(updated);
      return updated;
    });

    if (currentUser && currentUser.id === effectiveUser.id) {
      setCurrentUser(effectiveUser);
    }
    showToast('success', `اطلاعات و نقش ${getDisplayName(effectiveUser.name)} با موفقیت ثبت و ذخیره شد.`);
    void refreshPeopleFromServer();
  };

  const handleDeleteUser = (userId: string) => {
    // 1. Add to deletion blacklist (tombstones)
    StorageService.addDeletedUserId(userId);

    // 2. Remove user from state and storage
    setUsers((prev) => {
      const filtered = prev.filter((u) => u.id !== userId);
      StorageService.saveUsers(filtered);
      return filtered;
    });

    // 3. Clean up team membership
    setTeamMembers((prev) => {
      const removedMembers = prev.filter((m) => m.userId === userId);
      for (const m of removedMembers) {
        StorageService.addDeletedTeamMemberId(m.id);
      }
      const filtered = prev.filter((m) => m.userId !== userId);
      StorageService.saveTeamMembers(filtered);
      return filtered;
    });

    // 4. Clean up team supervisor role if applicable
    setTeams((prevTeams) => {
      const updatedTeams = prevTeams.map((t) =>
        t.supervisorId === userId
          ? { ...t, supervisorId: undefined, name: defaultTeamName(t.code) }
          : t
      );
      StorageService.saveTeams(updatedTeams);
      return updatedTeams;
    });
    void refreshPeopleFromServer();
  };

  const handleCreateTeam = async (): Promise<{ success: boolean; error?: string }> => {
    const code = nextTeamCode(teams);
    let name = defaultTeamName(code);
    if (teams.some((t) => t.name === name)) name = `${name} (${code})`;
    let created: InstallationTeam = {
      id: code,
      name,
      code,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (SupabaseSyncService.getClient()) {
      const res = await SupabaseSyncService.createInstallationTeam(name, code);
      if (!res.success || !res.data) {
        showToast('error', `اکیپ ساخته نشد: ${res.error || 'خطای نامشخص'}`);
        return { success: false, error: res.error };
      }
      created = res.data;
    }
    setTeams((prev) => {
      const updated = [...prev, created].sort((a, b) =>
        String(a.code).localeCompare(String(b.code), undefined, { numeric: true }),
      );
      StorageService.saveTeams(updated);
      return updated;
    });
    showToast('success', `«${created.name}» ساخته شد. اعضا را از همین کارت اضافه کنید.`);
    void refreshPeopleFromServer();
    return { success: true };
  };

  const handleDeleteTeam = async (teamId: string): Promise<{ success: boolean; error?: string }> => {
    if (teamMembers.some((m) => m.teamId === teamId)) {
      const error = 'اول اعضای این اکیپ را خارج کنید.';
      showToast('error', error);
      return { success: false, error };
    }
    if (SupabaseSyncService.getClient()) {
      const res = await SupabaseSyncService.deleteInstallationTeam(teamId);
      if (!res.success) {
        showToast('error', `اکیپ حذف نشد: ${res.error || 'خطای نامشخص'}`);
        return { success: false, error: res.error };
      }
    }
    setTeams((prev) => {
      const updated = prev.filter((t) => t.id !== teamId);
      StorageService.saveTeams(updated);
      return updated;
    });
    showToast('success', 'اکیپ حذف شد.');
    void refreshPeopleFromServer();
    return { success: true };
  };

  /** مسئول برنامه‌ریزی (هماهنگ‌کننده)، حالت مدیریت و فعال/غیرفعال بودن اکیپ — فقط مدیر QC / مدیرعامل */
  const handleUpdateTeamAssignment = async (
    teamId: string,
    patch: { coordinatorId?: string | null; managementMode?: TeamManagementMode; active?: boolean }
  ): Promise<boolean> => {
    if (!currentUser || (currentUser.role !== 'QC_MANAGER' && currentUser.role !== 'CEO')) {
      showToast('error', 'فقط مدیر QC می‌تواند اکیپ‌ها را تنظیم کند.');
      return false;
    }
    try {
      if (SupabaseSyncService.getClient()) await SupabaseSyncService.updateTeamAssignment(teamId, patch);
    } catch (err: any) {
      showToast('error', err?.message || 'تغییر اکیپ ذخیره نشد.');
      return false;
    }
    setTeams((prev) => {
      const updated = prev.map((t) =>
        t.id === teamId
          ? {
              ...t,
              ...(patch.coordinatorId !== undefined ? { coordinatorId: patch.coordinatorId || null } : {}),
              ...(patch.managementMode !== undefined ? { managementMode: patch.managementMode } : {}),
              ...(patch.active !== undefined ? { active: patch.active } : {}),
              updatedAt: new Date().toISOString(),
            }
          : t
      );
      StorageService.saveTeams(updated);
      return updated;
    });
    showToast('success', 'تنظیم اکیپ ذخیره شد.');
    return true;
  };

  const handleAssignTeamMember = async (
    teamId: string,
    userId: string,
    roleInTeam: 'LEAD' | 'TECHNICIAN'
  ) => {
    if (SupabaseSyncService.getClient()) {
      const res = await SupabaseSyncService.adminAssignTeamMember(teamId, userId, roleInTeam);
      if (!res.success) {
        const error = `انتساب روی سرور انجام نشد: ${res.error || 'خطای نامشخص'}`;
        showToast('error', error);
        return { success: false, error };
      }
    }

    setTeamMembers((prev) => {
      const filtered = prev.filter((m) => m.userId !== userId);
      const withoutExistingLead = roleInTeam === 'LEAD'
        ? filtered.filter((m) => !(m.teamId === teamId && m.roleInTeam === 'LEAD'))
        : filtered;
      const newMemberId = `tm-${Date.now()}-${userId}`;
      StorageService.removeDeletedTeamMemberId(newMemberId);
      const updated: TeamMember[] = [
        ...withoutExistingLead,
        {
          id: newMemberId,
          teamId,
          userId,
          roleInTeam,
          joinedAt: new Date().toISOString(),
        },
      ];
      StorageService.saveTeamMembers(updated);
      return updated;
    });

    if (roleInTeam === 'LEAD') {
      const supervisor = users.find((u) => u.id === userId);
      const supervisorName = supervisor ? getDisplayName(supervisor.name) : '';
      setTeams((prev) => {
        const updated = prev.map((t) =>
          t.id === teamId
            ? {
                ...t,
                supervisorId: userId,
                name: supervisorName ? `اکیپ نصب ${supervisorName}` : t.name,
              }
            : t
        );
        StorageService.saveTeams(updated);
        return updated;
      });
    }

    setUsers((prev) => {
      const updated = prev.map((u) => {
        if (u.id === userId) {
          const newRole: UserRole =
            roleInTeam === 'LEAD'
              ? 'LEAD_TECHNICIAN'
              : u.role === 'LEAD_TECHNICIAN'
              ? 'TECHNICIAN'
              : u.role;
          return { ...u, teamId, role: newRole };
        }
        return u;
      });
      StorageService.saveUsers(updated);
      return updated;
    });

    showToast('success', 'عضو با موفقیت به اکیپ انتساب یافت.');
    void refreshPeopleFromServer();
    return { success: true };
  };

  const handleRemoveTeamMember = async (userId: string) => {
    if (SupabaseSyncService.getClient()) {
      const res = await SupabaseSyncService.adminRemoveTeamMember(userId);
      if (!res.success) {
        const error = `حذف از اکیپ روی سرور انجام نشد: ${res.error || 'خطای نامشخص'}`;
        showToast('error', error);
        return { success: false, error };
      }
    }

    setTeamMembers((prev) => {
      const removedMember = prev.find((m) => m.userId === userId);
      if (removedMember) {
        StorageService.addDeletedTeamMemberId(removedMember.id);
      }
      const updated = prev.filter((m) => m.userId !== userId);
      StorageService.saveTeamMembers(updated);

      if (removedMember && removedMember.roleInTeam === 'LEAD') {
        setTeams((prevTeams) => {
          const updatedTeams = prevTeams.map((t) =>
            t.id === removedMember.teamId && t.supervisorId === userId
              ? { ...t, supervisorId: undefined, name: defaultTeamName(t.code) }
              : t
          );
          StorageService.saveTeams(updatedTeams);
          return updatedTeams;
        });
      }

      return updated;
    });

    setUsers((prev) => {
      const updated = prev.map((u) => (u.id === userId ? { ...u, teamId: undefined } : u));
      StorageService.saveUsers(updated);
      return updated;
    });

    showToast('success', 'عضو با موفقیت از اکیپ حذف شد.');
    void refreshPeopleFromServer();
    return { success: true };
  };

  // Clear local device cache & reload from cloud with atomic coordinated outbox safety
  const handleResetData = async () => {
    try {
      const pendingCount = await OfflineQueue.getPendingCount();
      const failedCount = await OfflineQueue.getFailedCount();

      if (pendingCount > 0 || failedCount > 0) {
        const confirmed = window.confirm(
          `هشدار مهم: تعداد ${toPersianDigits(pendingCount)} تغییر ارسال‌نشده و ${toPersianDigits(failedCount)} عملیات ناموفق در صف آفلاین این دستگاه وجود دارد.\n\n` +
          `در صورت پاک‌سازی کش (Reset)، تمام این تغییرات برای همیشه از بین خواهند رفت و به سرور ارسال نخواهند شد.\n\n` +
          `آیا با اطمینان کامل می‌خواهید داده‌ها و صف‌های ارسال‌نشده را حذف کرده و از سرور بازخوانی کنید؟`
        );
        if (!confirmed) {
          return;
        }
      } else {
        const confirmed = window.confirm(
          'آیا مایلید حافظه محلی (کش) این مرورگر پاک‌سازی شود و داده‌ها مجدداً از سرور ابری دریافت شوند؟'
        );
        if (!confirmed) {
          return;
        }
      }

      await StorageService.executeFullReset();
      window.location.reload();
    } catch (err: any) {
      console.error('Coordinated reset failed:', err);
      window.alert(
        `خطا در پاک‌سازی حافظه دستگاه:\n${err?.message || 'عملیات با خطا متوقف شد.'}\n\nجهت حفظ یکپارچگی داده‌ها، صفحه بارگذاری مجدد نشد. لطفاً مجدداً تلاش کنید.`
      );
    }
  };

  // Open Project Form Modal
  const [projectFormInitialData, setProjectFormInitialData] = useState<Partial<Project> | null>(null);

  // کاری که باید «بعد از» ثبت واقعی پروژه جدید انجام شود (مثلاً پیوند رزرو فروش)؛
  // اگر فرم بدون ذخیره بسته شود، اجرا نمی‌شود.
  const projectCreatedHookRef = useRef<((project: Project) => void) | null>(null);

  const handleOpenNewProject = (
    dateKey?: string,
    initialData?: Partial<Project>,
    onCreated?: (project: Project) => void
  ) => {
    projectCreatedHookRef.current = onCreated || null;
    setEditingProject(null);
    setProjectFormInitialData(initialData || null);
    setPresetDateKey(dateKey);
    setIsProjectFormOpen(true);
  };

  const handleOpenEditProject = (project: Project) => {
    projectCreatedHookRef.current = null;
    setEditingProject(project);
    setIsProjectFormOpen(true);
  };

  // CEO Impersonation Handlers (ورود و بازرسی مستقیم پنل پرسنل)
  const handleImpersonateUser = (targetUser: User) => {
    if (!currentUser) return;
    const ceoToSave = impersonatorCeo || currentUser;
    setImpersonatorCeo(ceoToSave);
    try {
      localStorage.setItem('talaie_impersonator_ceo', JSON.stringify(ceoToSave));
    } catch (e) {
      console.warn('Could not persist impersonator CEO:', e);
    }

    sessionEpochRef.current++;
    setCurrentUser(targetUser);

    if (targetUser.role === 'CEO') {
      setActiveTab('ceo_home');
    } else if (targetUser.role === 'WAREHOUSE') {
      setActiveTab('materials');
    } else if (targetUser.role === 'QC_MANAGER') {
      setActiveTab('control');
    } else if (targetUser.role === 'SCHEDULING_COORDINATOR') {
      setActiveTab('planner');
    } else if (targetUser.role === 'MEASUREMENT_LEAD') {
      setActiveTab('control');
    }

    showToast(
      'info',
      `ورود به پنل «${getDisplayName(targetUser.name)}» (${getUserDisplayTitle(targetUser)}) انجام شد.`
    );
  };

  // ================= CEO DIRECTIVES HANDLERS =================
  const handleCreateCeoDirective = async (input: {
    projectId: string;
    message: string;
    priority: CeoDirectivePriority;
  }): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'CEO') {
      showToast('error', 'ثبت دستور مدیریتی منحصراً در اختیار مدیرعامل است.');
      return false;
    }
    const now = new Date().toISOString();
    const id = `dir-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const draft: CeoDirective = {
      id,
      projectId: input.projectId,
      authorId: currentUser.id,
      authorName: currentUser.name,
      message: input.message.trim(),
      priority: input.priority,
      createdAt: now,
      updatedAt: now,
    };

    if (isServerMode()) {
      const res = await SupabaseSyncService.createCeoDirective({
        id,
        projectId: input.projectId,
        authorId: currentUser.id,
        authorName: currentUser.name,
        message: draft.message,
        priority: draft.priority,
      });
      if (!res.ok) {
        showToast('error', res.error || 'خطا در ثبت دستور مدیرعامل روی سرور.');
        return false;
      }
      const saved = res.data || draft;
      setCeoDirectives((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
      showToast('success', 'دستور پیگیری ثبت شد و اعلان آن برای تیم عملیات ارسال گردید.');
      return true;
    }

    setCeoDirectives((prev) => [draft, ...prev]);
    showToast('success', 'دستور پیگیری ثبت شد.');
    return true;
  };

  const handleResolveCeoDirective = async (
    directiveId: string,
    resolved: boolean,
    resolutionNote?: string
  ): Promise<boolean> => {
    if (!currentUser || !['QC_MANAGER', 'SCHEDULING_COORDINATOR', 'CEO'].includes(currentUser.role)) {
      return false;
    }
    const now = new Date().toISOString();
    if (isServerMode()) {
      const res = await SupabaseSyncService.resolveCeoDirective(directiveId, {
        resolved,
        resolvedBy: currentUser.id,
        resolvedByName: currentUser.name,
        resolutionNote,
      });
      if (!res.ok) {
        showToast('error', res.error || 'خطا در بروزرسانی وضعیت دستور.');
        return false;
      }
    }
    setCeoDirectives((prev) =>
      prev.map((d) =>
        d.id === directiveId
          ? resolved
            ? {
                ...d,
                resolvedAt: now,
                resolvedBy: currentUser.id,
                resolvedByName: currentUser.name,
                resolutionNote: resolutionNote?.trim() || undefined,
                updatedAt: now,
              }
            : {
                ...d,
                resolvedAt: undefined,
                resolvedBy: undefined,
                resolvedByName: undefined,
                resolutionNote: undefined,
                updatedAt: now,
              }
          : d
      )
    );
    showToast('success', resolved ? 'دستور پیگیری مدیرعامل به عنوان «انجام شد» ثبت گردید.' : 'دستور دوباره بازگشایی شد.');
    return true;
  };

  const handleDeleteCeoDirective = async (directiveId: string): Promise<boolean> => {
    if (!currentUser || !['CEO', 'QC_MANAGER'].includes(currentUser.role)) return false;
    if (isServerMode()) {
      const res = await SupabaseSyncService.deleteCeoDirective(directiveId);
      if (!res.ok) {
        showToast('error', res.error || 'خطا در حذف دستور.');
        return false;
      }
    }
    setCeoDirectives((prev) => prev.filter((d) => d.id !== directiveId));
    showToast('info', 'دستور مدیریتی حذف شد.');
    return true;
  };

  const handleExitImpersonation = () => {
    if (!impersonatorCeo) return;
    sessionEpochRef.current++;
    const restoredCeo = { ...impersonatorCeo };
    setCurrentUser(restoredCeo);
    setImpersonatorCeo(null);
    try {
      localStorage.removeItem('talaie_impersonator_ceo');
    } catch (e) {
      console.warn('Could not clear impersonator CEO:', e);
    }
    setActiveTab(restoredCeo.role === 'CEO' ? 'ceo_home' : 'control');
    showToast('success', `به حساب ${getUserDisplayTitle(restoredCeo)} بازگشتید.`);
  };

  const handleLogout = async () => {
    setImpersonatorCeo(null);
    try {
      localStorage.removeItem('talaie_impersonator_ceo');
    } catch {}

    if (pendingQueueCount > 0) {
      const confirmed = window.confirm(
        'تغییرات ذخیره‌نشده روی این دستگاه دارید که در صورت خروج ممکن است بعداً با اکانت دیگر ارسال نشود. آیا مطمئن هستید که می‌خواهید خارج شوید؟'
      );
      if (!confirmed) {
        return;
      }
    }
    sessionEpochRef.current++;
    await SupabaseSyncService.signOut();
    setCurrentUser(null);
    setProjects([]);
    projectsRef.current = [];
    setTickets([]);
    setMaterialRequests([]);
    setIsSyncedWithServer(false);
    showToast('info', 'با موفقیت از حساب کاربری خارج شدید.');
  };

  const handleLoginSuccess = (u: User) => {
    // Do NOT copy previous in-memory user's projects/tickets/materials into the new user's cache keys
    setCurrentUser(u);
  };

  // Splash screen while checking persistent session
  // شمارنده‌های منو (یک منبع برای سایدبار، نوار پایین و پیشخوان). فقط وقتی داده عوض شود دوباره حساب می‌شود؛
  // قبلاً در هر رندر App کل صف اقدام از نو ساخته می‌شد.
  const navBadgeCounts = useMemo(() => {
    const base = computeNavCounts(viewProjects, viewTickets, viewMaterialRequests);
    // «موانع»: هر پروژه یک بار، چه توقف باز داشته باشد چه تیکت باز
    const keys = new Set<string>();
    for (const p of viewProjects) if (isStuckOpen(p)) keys.add(p.id);
    for (const t of viewTickets) if (t.status === 'OPEN') keys.add(t.projectId || t.id);
    return {
      ...base,
      actionQueueCount: buildActionQueue(viewProjects, viewTickets, salesBookings, !hasScopedDailyView).length,
      issuesCount: keys.size,
    };
  }, [viewProjects, viewTickets, viewMaterialRequests, salesBookings, hasScopedDailyView]);

  const pendingLeaveCount = useMemo(
    () => leaveRequests.filter((r) => r.status === 'PENDING').length,
    [leaveRequests]
  );

  const handleSubmitLeaveRequest = useCallback(
    async (payload: {
      leaveType: LeaveType;
      startDate: string;
      endDate: string;
      daysCount: number;
      jalaliMonthKey: string;
      reason: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'ابتدا وارد حساب کاربری شوید.' };
      const id = `lv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const res = await SupabaseSyncService.createLeaveRequest({
        id,
        userId: currentUser.id,
        userName: currentUser.name,
        userRole: currentUser.role,
        teamId: currentUser.teamId,
        leaveType: payload.leaveType,
        startDate: payload.startDate,
        endDate: payload.endDate,
        daysCount: payload.daysCount,
        jalaliMonthKey: payload.jalaliMonthKey,
        reason: payload.reason,
        status: 'PENDING',
      });
      if (!res.ok || !res.data) {
        return { ok: false, error: res.error || 'خطا در ثبت درخواست مرخصی.' };
      }
      setLeaveRequests((prev) => [res.data!, ...prev.filter((x) => x.id !== res.data!.id)]);
      window.dispatchEvent(
        new CustomEvent(TOAST_EVENT, {
          detail: { type: 'success', message: 'درخواست مرخصی ثبت شد و برای بررسی مدیریت ارسال گردید.' },
        })
      );
      return { ok: true };
    },
    [currentUser]
  );

  const handleCancelPendingLeaveRequest = useCallback(
    async (leaveId: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await SupabaseSyncService.updateLeaveRequestStatus(leaveId, {
        status: 'CANCELLED',
      });
      if (!res.ok) {
        window.dispatchEvent(
          new CustomEvent(TOAST_EVENT, {
            detail: { type: 'error', message: res.error || 'خطا در لغو درخواست مرخصی.' },
          })
        );
        return res;
      }
      setLeaveRequests((prev) =>
        prev.map((r) => (r.id === leaveId ? { ...r, status: 'CANCELLED', updatedAt: new Date().toISOString() } : r))
      );
      window.dispatchEvent(
        new CustomEvent(TOAST_EVENT, {
          detail: { type: 'info', message: 'درخواست مرخصی لغو شد.' },
        })
      );
      return { ok: true };
    },
    []
  );

  const handleUpdateLeaveStatus = useCallback(
    async (
      leaveId: string,
      status: LeaveStatus,
      reviewNote?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'دسترسی نامعتبر.' };
      const res = await SupabaseSyncService.updateLeaveRequestStatus(leaveId, {
        status,
        reviewedBy: currentUser.id,
        reviewedByName: currentUser.name,
        reviewNote,
      });
      if (!res.ok) {
        window.dispatchEvent(
          new CustomEvent(TOAST_EVENT, {
            detail: { type: 'error', message: res.error || 'خطا در تغییر وضعیت مرخصی.' },
          })
        );
        return res;
      }
      const now = new Date().toISOString();
      setLeaveRequests((prev) =>
        prev.map((r) =>
          r.id === leaveId
            ? {
                ...r,
                status,
                reviewedBy: currentUser.id,
                reviewedByName: currentUser.name,
                reviewedAt: now,
                reviewNote: reviewNote ?? r.reviewNote,
                updatedAt: now,
              }
            : r
        )
      );
      const msg =
        status === 'APPROVED'
          ? 'مرخصی تأیید شد.'
          : status === 'REJECTED'
            ? 'درخواست مرخصی رد شد.'
            : 'مرخصی لغو شد و سهمیه کاربر بازگشت.';
      window.dispatchEvent(
        new CustomEvent(TOAST_EVENT, {
          detail: { type: status === 'APPROVED' ? 'success' : 'info', message: msg },
        })
      );
      return { ok: true };
    },
    [currentUser]
  );

  if (authChecking) {
    return <SplashScreen />;
  }

  // If no user is authenticated, render the dedicated secure login page
  if (!currentUser) {
    return (
      <LoginModal
        users={usersWithTeams}
        isOpen={true}
        isStandalone={true}
        onSelectUser={handleLoginSuccess}
      />
    );
  }

  const { openTicketCount, openStuckCount, pendingQcCount, pendingMaterialCount, actionQueueCount, issuesCount } = navBadgeCounts;

  const isQcManager = currentUser.role === 'QC_MANAGER';
  const isCoordinator = currentUser.role === 'SCHEDULING_COORDINATOR';
  const isCeo = currentUser.role === 'CEO';
  // کار تمام‌شده‌ای که ایراد دارد: اعزام اکیپ برای رفع (همان «مرحله‌ی جدید کار»)
  const startServiceForProject =
    isQcManager || isCoordinator
      ? (projectId: string) => {
          const p = projectsRef.current.find((x) => x.id === projectId);
          if (p) handleContinueWork(p);
        }
      : undefined;
  const isWarehouse = currentUser.role === 'WAREHOUSE';
  const isManagerOrCoordinator = isQcManager || isCoordinator || isCeo || isWarehouse;
  // «ادامه کار» برای کار تمام‌شده: تأییدشده ← مستقیم پنجره‌ی ادامه؛ منتظر QC ← اول فرم QC، بعد خودکار ادامه
  const continueModeOf = (p: Project) => continueModeFor(p, currentUser, teams);
  const handleContinueWork = (p: Project, preset: { date?: string; teamId?: string } = {}) => {
    const mode = continueModeOf(p);
    if (mode === 'CONTINUE') {
      setContinuationPreset(preset);
      setContinuationModalProject(p);
    } else if (mode === 'QC_THEN_CONTINUE') {
      setContinueAfterQc({ projectId: p.id, ...preset });
      openProject(p, 'qc');
      showToast('info', 'اول QC این کار را تأیید کنید؛ بعد از تأیید، پنجره‌ی ادامه‌ی کار خودکار باز می‌شود.');
    }
  };

  return (
    <div
      className={`min-h-screen w-full max-w-full overflow-x-hidden app-bg text-ink flex flex-col font-sans selection:bg-brand selection:text-on-brand transition-colors duration-150 ${
        isManagerOrCoordinator ? 'lg:pr-[248px]' : ''
      }`}
    >
      {/* Skip to Content for Accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-50 focus:px-3.5 focus:py-2 focus:bg-brand focus:text-on-brand focus:font-black focus:rounded-md focus:shadow-xl focus:ring-1 focus:ring-brand"
      >
        پرش به محتوای اصلی صفحه
      </a>

      <ImpersonationBanner
        viewedUser={currentUser}
        impersonator={impersonatorCeo}
        onExit={handleExitImpersonation}
      />

      {/* App Header */}
      <Header
        currentUser={currentUser}
        isOfflineMode={isOfflineMode}
        isSyncing={!isSyncedWithServer && !isOfflineMode}
        onRetryConnect={() => manualReconnectRef.current?.()}
        pendingQueueCount={pendingQueueCount}
        failedQueueCount={failedQueueCount}
        onOpenFailedOperations={() => setIsFailedOpsModalOpen(true)}
        onOpenPendingOperations={() => setIsPendingOpsModalOpen(true)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
        onLogout={handleLogout}
        impersonatorCeo={impersonatorCeo}
        onExitImpersonation={handleExitImpersonation}
        onGoHome={handleGoHome}
        hasSidebar={isManagerOrCoordinator}
      />

      <OfflineBanner visible={isOfflineMode} onRetry={() => manualReconnectRef.current?.()} />

      {/* Main Body */}
      <main key={homeNonce} id="main-content" className="@container flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 focus:outline-none">
        <ServerSetupBanner missing={missingMigrations} />
        {/* پیشنهاد روشن کردن اعلان فقط در صفحه‌ی اصلی؛ قبلاً بالای همه‌ی صفحه‌ها جا می‌گرفت */}
        {!impersonatorCeo && currentUser.role !== 'CEO' && (!isManagerOrCoordinator || activeTab === 'control' || (isWarehouse && activeTab === 'materials')) && (
          <NotificationPrompt userId={currentUser.id} />
        )}
        {currentUser.role === 'MEASUREMENT_LEAD' ? (
          // ================= 2ND MEASUREMENT & SITE READINESS DESK =================
          <React.Suspense fallback={<DashboardSkeleton />}>
            <MeasurementDashboard
              currentUser={currentUser}
              projects={projects}
              onSaveMeasurement={handleSaveMeasurement}
              onViewProposal={(p) => setProposalModalProject(p)}
            />
          </React.Suspense>
        ) : currentUser.role === 'SALES_REP' || (currentUser.role as string) === 'SALES' ? (
          // ================= SALES REPRESENTATIVE DESK =================
          <React.Suspense fallback={<DashboardSkeleton />}>
            <SalesPortal
              currentUser={currentUser}
              projects={projects}
              tickets={tickets}
              materialRequests={materialRequests}
              users={usersWithTeams}
              onSalesSignoff={handleSalesSignoff}
              onSalesFeedback={async (project, input) => {
                const ticket = buildSalesFeedbackTicket(project, currentUser, input);
                const ok = await commit(
                  { type: 'CREATE_TICKET', orderingKey: `ticket:${ticket.id}`, payload: ticket },
                  () => setTickets((prev) => [ticket, ...prev])
                );
                if (ok) showToast('success', 'بازخورد کارفرما برای مدیریت ثبت شد؛ نتیجه را در گزارش همین پروژه می‌بینید.');
                return ok;
              }}
            />
          </React.Suspense>
        ) : isManagerOrCoordinator ? (
          // ================= MANAGER / COORDINATOR VIEW =================
          <div className="flex gap-6 pb-28 lg:pb-6">
            <Sidebar
              onGoHome={handleGoHome}
              currentUser={currentUser}
              activeTab={activeTab}
              onSelectTab={(tab) => setActiveTab(tab)}
              userRole={currentUser.role}
              pendingQcCount={pendingQcCount}
              openStuckCount={openStuckCount}
              openTicketCount={openTicketCount}
              pendingMaterialCount={pendingMaterialCount}
              pendingLeaveCount={pendingLeaveCount}
              actionQueueCount={actionQueueCount}
              issuesCount={issuesCount}
            />

            {/* sized by the space left next to the sidebar, not by the window (see CLAUDE.md) */}
            <div className="@container flex-1 min-w-0">
              <React.Suspense fallback={<DashboardSkeleton />}>
                {activeTab === 'ceo_home' && isCeo && (
                  <CeoExecutiveHome
                    currentUser={currentUser}
                    projects={normalizedProjects}
                    tickets={tickets}
                    directives={ceoDirectives}
                    onOpenProject={(p) => openProject(p)}
                    onExportReport={(p) => setCeoReportProject(p)}
                    onNavigateTab={(tab, projectFilter) => {
                      if (projectFilter) setCeoProjectFilter(projectFilter);
                      setActiveTab(tab);
                    }}
                  />
                )}

                {activeTab === 'ceo_calendar' && isCeo && (
                  <CeoCalendarView
                    projects={normalizedProjects}
                    onOpenProject={(p) => openProject(p)}
                    onExportReport={(p) => setCeoReportProject(p)}
                  />
                )}

                {activeTab === 'ceo_projects' && isCeo && (
                  <CeoProjectsArchive
                    projects={normalizedProjects}
                    tickets={tickets}
                    directives={ceoDirectives}
                    initialFilter={ceoProjectFilter}
                    onOpenProject={(p) => openProject(p)}
                    onExportReport={(p) => setCeoReportProject(p)}
                  />
                )}

                {activeTab === 'ceo_insights' && isCeo && (
                  <CeoInsightsView
                    projects={normalizedProjects}
                    tickets={tickets}
                    materialRequests={materialRequests}
                    directives={ceoDirectives}
                    teams={teamsWithMembers}
                    users={usersWithTeams}
                    teamMembers={teamMembers}
                  />
                )}

                {activeTab === 'registry' && (
                  isCeo || isQcManager ? (
                    <CeoMasterRegistry
                      currentUser={currentUser}
                      projects={projects}
                      users={usersWithTeams}
                      tickets={tickets}
                      fetchAudit={(id) => SupabaseSyncService.fetchProjectAudit(id)}
                    />
                  ) : (
                    <div className="bg-surface border border-rose-500/30 rounded-2xl p-8 text-center text-rose-400 space-y-2">
                      <p className="font-bold text-base">دسترسی غیرمجاز</p>
                      <p className="text-xs text-ink-2">
                        مشاهده شناسنامه رسمی و داشبورد جامع مدیر کل منحصراً در اختیار مدیرعامل و مدیر QC است.
                      </p>
                    </div>
                  )
                )}

                {activeTab === 'control' && (
                  <OperationsControlCenter
                    currentUser={currentUser}
                    allProjectsVisible={!hasScopedDailyView}
                    projects={viewProjects}
                    users={usersWithTeams}
                    tickets={viewTickets}
                    teamsWithMembers={planningTeamsWithMembers}
                    scheduleChangeRequests={scheduleChangeRequests}
                    materialRequests={viewMaterialRequests}
                    salesBookings={salesBookings}
                    settings={settings}
                    onNavigateTab={(tab) => setActiveTab(tab)}
                    onOpenProject={(p) => openProject(p)}
                    onOpenQcProject={(p) => openProject(p, 'qc')}
                    onOpenIssue={(tab, projectId) => {
                      const target = projectId ? viewProjects.find((p) => p.id === projectId) : undefined;
                      if (target) openProject(target, 'issues');
                      else setActiveTab(tab);
                    }}
                    onOpenProjectsFilter={openProjectsFilter}
                    onEditProject={isCeo ? undefined : handleOpenEditProject}
                    onOpenScheduleRequests={() => {
                      setActiveTab('planner');
                      setPlannerFocus((f) => ({ alerts: true, nonce: f.nonce + 1 }));
                    }}
                    onOpenBooking={(bookingId) => {
                      setActiveTab('planner');
                      setPlannerFocus((f) => ({ bookingId, nonce: f.nonce + 1 }));
                    }}
                    onNewProject={handleOpenNewProject}
                    onRescheduleProject={isQcManager || isCoordinator ? handleTriageReschedule : undefined}
                    onQuickCloseProject={isQcManager || isCoordinator ? handleTriageQuickClose : undefined}
                    onReturnToBooking={isQcManager || isCoordinator ? handleReturnToBooking : undefined}
                  />
                )}

                {activeTab === 'planner' && (
                  <MonthPlanner
                    key={plannerFocus.nonce}
                    onContinueProject={
                      isQcManager || isCoordinator ? (dateKey, teamId) => setContinuePicker({ dateKey, teamId }) : undefined
                    }
                    focusBookingId={plannerFocus.bookingId}
                    openAlertsOnMount={Boolean(plannerFocus.alerts)}
                    allProjectsVisible={isWarehouse ? true : !hasScopedDailyView}
                    projects={isWarehouse ? projects : viewProjects}
                    users={usersWithTeams}
                    teams={isWarehouse ? teamsWithMembers.filter(isTeamActive) : planningTeamsWithMembers}
                    currentUser={currentUser}
                    settings={settings}
                    scheduleChangeRequests={scheduleChangeRequests}
                    leaveRequests={leaveRequests}
                    onUpdateSettings={isQcManager ? handleUpdateSettings : undefined}
                    onNewProject={isCeo || isWarehouse ? undefined : handleOpenNewProject}
                    onEditProject={isCeo || isWarehouse ? undefined : handleOpenEditProject}
                    onManageProject={(p) => openProject(p)}
                    onMoveProjectDate={isCeo || isWarehouse ? undefined : handleMoveProjectDate}
                    onViewProposal={(p) => setProposalModalProject(p)}
                    onOpenPreInspection={isCeo || isWarehouse ? undefined : (p) => setPreInspectionProject(p)}
                    onProposeScheduleChange={isCeo || isCoordinator || isWarehouse ? undefined : handleProposeScheduleChange}
                    onReviewScheduleChange={isCeo || isCoordinator || isWarehouse ? undefined : handleReviewScheduleChange}
                    onReturnToBooking={isQcManager || isCoordinator ? handleReturnToBooking : undefined}
                  />
                )}

                {activeTab === 'leaves' && (isQcManager || isCeo || isCoordinator) && (
                  <LeaveRequestsManager
                    currentUser={currentUser}
                    leaveRequests={leaveRequests}
                    projects={projects}
                    settings={settings}
                    onUpdateLeaveStatus={handleUpdateLeaveStatus}
                  />
                )}

                {activeTab === 'letters' && isCeo && (
                  <TicketsLettersHub
                    projects={projects}
                    tickets={tickets}
                    users={usersWithTeams}
                    currentUser={currentUser}
                    readOnly
                    onUpdateTicket={handleUpdateTicket}
                    onOpenProject={(p) => openProject(p, 'issues')}
                  />
                )}

                {activeTab === 'projects' && (
                  <ProjectsHub
                    key={projectsFilter.nonce}
                    initialFilter={projectsFilter.filter}
                    onNewProject={isCeo ? undefined : () => handleOpenNewProject()}
                    currentUser={currentUser}
                    projects={isCoordinator ? viewProjects : projects}
                    users={usersWithTeams}
                    teams={teams}
                    tickets={isCoordinator ? viewTickets : tickets}
                    materialRequests={materialRequests}
                    canSeeRegistry={isQcManager || isCeo}
                    fetchAudit={(id) => SupabaseSyncService.fetchProjectAudit(id)}
                    onOpenProject={(p, tab) => openProject(p, tab)}
                    onStartContinuationPhase={isQcManager || isCoordinator ? (p) => handleContinueWork(p) : undefined}
                    lettersCount={collectReferralLetters(isCoordinator ? viewProjects : projects, isCoordinator ? viewTickets : tickets).length}
                    renderTicketsLetters={() => (
                      <TicketsLettersHub
                        embedded
                        projects={isCoordinator ? viewProjects : projects}
                        tickets={isCoordinator ? viewTickets : tickets}
                        users={usersWithTeams}
                        currentUser={currentUser}
                        readOnly={isCeo}
                        onUpdateTicket={handleUpdateTicket}
                        onOpenProject={(p) => openProject(p, 'issues')}
                        onStartService={startServiceForProject}
                        onNavigateTab={(tab) => setActiveTab(tab)}
                      />
                    )}
                  />
                )}

                {activeTab === 'materials' && isCoordinator && (
                  <CoordinatorWarehouseView
                    projects={viewProjects}
                    materialRequests={viewMaterialRequests}
                    onOpenProject={(p) => openProject(p)}
                  />
                )}

                {activeTab === 'materials' && !isCoordinator && (
                  <MaterialCenter
                    materialRequests={materialRequests}
                    currentUser={currentUser}
                    users={usersWithTeams}
                    tickets={tickets}
                    projects={projects}
                    onUpdateMaterialRequest={handleUpdateMaterialRequest}
                    onResolveTicket={handleResolveWarehouseTicket}
                    onWarehouseAction={handleWarehouseAction}
                    onViewProposal={(p) => setProposalModalProject(p)}
                    onOpenTicketModal={(p) => setTicketModalProject(p)}
                    onNavigateTab={(tab) => setActiveTab(tab)}
                  />
                )}

                {activeTab === 'technicians' && (
                  <TechniciansManager
                    users={usersWithTeams}
                    teams={teams}
                    teamMembers={teamMembers}
                    currentUserId={currentUser.id}
                    onSaveUser={handleSaveUser}
                    onDeleteUser={handleDeleteUser}
                    onAssignTeamMember={handleAssignTeamMember}
                    onRemoveTeamMember={handleRemoveTeamMember}
                    onCreateTeam={handleCreateTeam}
                    onDeleteTeam={handleDeleteTeam}
                    onImpersonateUser={currentUser.role === 'CEO' || currentUser.role === 'QC_MANAGER' || Boolean(impersonatorCeo) ? handleImpersonateUser : undefined}
                    readOnly={!isQcManager && !isCeo}
                  />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    settings={settings}
                    projects={projects}
                    onUpdateProjects={(migrated) => {
                      // انتقال عکس‌ها چند دقیقه طول می‌کشد؛ فقط فیلدهای عکس از نتیجه برداشته می‌شود تا
                      // تغییرهایی که در این فاصله رسیده‌اند (و صف ارسال) از روی صفحه پاک نشوند.
                      const byId = new Map(migrated.map((p) => [p.id, p]));
                      const photoKeys = ['beforePhotos', 'afterPhotos', 'completionPhotos', 'proposalImages', 'unavailabilityPhotos'] as const;
                      const next = projectsRef.current.map((p) => {
                        const m = byId.get(p.id);
                        if (!m) return p;
                        const patch: Partial<Project> = {};
                        for (const k of photoKeys) if (k in m) (patch as any)[k] = (m as any)[k];
                        return { ...p, ...patch };
                      });
                      setProjects(next);
                      projectsRef.current = next;
                    }}
                    isDarkMode={isDarkMode}
                    onToggleDarkMode={handleToggleDarkMode}
                    onUpdateSettings={handleUpdateSettings}
                    onResetData={handleResetData}
                    canEditCapacity={isQcManager}
                    canEdit={isQcManager}
                    definedTeamCount={teams.filter(isTeamActive).length}
                    teamsWithMembers={teamsWithMembers}
                    coordinators={usersWithTeams.filter((u) => u.role === 'SCHEDULING_COORDINATOR' && u.active !== false)}
                    onUpdateTeamAssignment={isQcManager || isCeo ? handleUpdateTeamAssignment : undefined}
                    showClientErrors={isQcManager}
                    onManageProject={(p) => openProject(p)}
                  />
                )}

                {activeTab === 'sales' && (
                  <SalesPortal
                    currentUser={currentUser}
                    readOnly={isCoordinator}
                    onSetDayClosed={
                      isQcManager
                        ? (dateKey, reason) => {
                            const today = localDateKey(new Date());
                            // روزهای گذشته از فهرست پاک می‌شوند تا تنظیمات بی‌دلیل بزرگ نشود
                            const next = Object.fromEntries(
                              Object.entries(settings.salesClosedDates || {}).filter(([d]) => d >= today)
                            );
                            if (reason === null) delete next[dateKey];
                            else next[dateKey] = reason;
                            void handleUpdateSettings({ ...settings, salesClosedDates: next });
                          }
                        : undefined
                    }
                  />
                )}
              </React.Suspense>
            </div>

            <BottomNav
              activeTab={activeTab}
              onSelectTab={(tab) => setActiveTab(tab)}
              userRole={currentUser.role}
              pendingQcCount={pendingQcCount}
              openStuckCount={openStuckCount}
              openTicketCount={openTicketCount}
              pendingMaterialCount={pendingMaterialCount}
              pendingLeaveCount={pendingLeaveCount}
              actionQueueCount={actionQueueCount}
              issuesCount={issuesCount}
            />
          </div>
        ) : (
          // ================= TECHNICIAN & LEAD VIEW =================
          <div className="max-w-3xl mx-auto pb-8">
            <TechnicianDashboard
              currentUser={currentUser}
              settings={settings}
              projects={normalizedProjects}
              onViewProposal={(p) => setProposalModalProject(p)}
              onOpenToolChecklist={(p) => setToolChecklistProject(p)}
              onOpenTicketModal={(p) => setTicketModalProject(p)}
              onOpenCompletionModal={(p) =>
                setInstallationReportModal({ project: p })
              }
              onOpenDailyLogModal={(p) =>
                setInstallationReportModal({ project: p, initialStatus: 'CONTINUING' })
              }
              onOpenForgotStartReport={(p) =>
                setInstallationReportModal({ project: p, initialStatus: 'COMPLETED', forgotStart: true })
              }
              onReportMissedVisit={handleReportMissedVisit}
              onUpdateStatus={transitionStatus}
              onSavePreInstallPhotosAndStart={handleSavePreInstallPhotosAndStart}
              inFlightTransitions={inFlightTransitions}
              projectSyncStates={projectSyncStates}
              onRetryProjectSync={handleRetryProjectSync}
              onOpenCertificate={(p) => setCertificateModalProject(p)}
              onReportStuck={handleReportStuck}
              onConfirmTransfer={handleConfirmTransferReceipt}
              materialRequests={materialRequests}
              onOpenMaterialModal={(p) => setMaterialModalProject(p)}
              onResolveDefect={handleResolveDefect}
              tickets={tickets}
              users={users}
              leaveRequests={leaveRequests}
              onSubmitLeave={handleSubmitLeaveRequest}
              onCancelPendingLeave={handleCancelPendingLeaveRequest}
              ceoDirectives={ceoDirectives}
            />
          </div>
        )}
      </main>

      {/* Modals with Lazy Suspense */}
      <React.Suspense fallback={null}>
        {isProjectFormOpen && (
          <ProjectFormModal
            project={editingProject}
            initialData={projectFormInitialData}
            defaultDate={presetDateKey}
            users={planningUsers}
            teams={
              editingProject?.assignedTeamId && !planningTeams.some((t) => t.id === editingProject.assignedTeamId)
                ? [...planningTeams, ...teams.filter((t) => t.id === editingProject.assignedTeamId)]
                : planningTeams
            }
            teamMembers={teamMembers}
            settings={settings}
            projects={viewProjects}
            leaveRequests={leaveRequests}
            currentUser={currentUser}
            onClose={() => {
              projectCreatedHookRef.current = null;
              setIsProjectFormOpen(false);
              setEditingProject(null);
              setProjectFormInitialData(null);
              setPresetDateKey(undefined);
            }}
            onSave={handleSaveProject}
          />
        )}

        {proposalModalProject && (
          <ProposalViewerModal
            images={proposalModalProject.proposalImages}
            projectTitle={proposalModalProject.title}
            onClose={() => setProposalModalProject(null)}
          />
        )}

        {toolChecklistProject && (
          <ToolChecklistDrawer
            project={toolChecklistProject}
            onClose={() => setToolChecklistProject(null)}
          />
        )}

        {ticketModalProject && (
          <TicketModal
            project={ticketModalProject}
            currentUser={currentUser}
            onClose={() => setTicketModalProject(null)}
            onSubmit={handleCreateTicket}
          />
        )}

        {materialModalProject && currentUser && (
          <MaterialRequestModal
            project={materialModalProject}
            currentUser={currentUser}
            onClose={() => setMaterialModalProject(null)}
            onSubmit={handleCreateMaterialRequest}
          />
        )}

        {installationReportModal && (
          <InstallationReportModal
            project={installationReportModal.project}
            initialStatus={installationReportModal.initialStatus}
            onClose={() => setInstallationReportModal(null)}
            onSubmit={handleSubmitInstallationReport}
          />
        )}

        {(isQcManager || isCoordinator || isCeo || isWarehouse) && managedProjectId && currentUser && (() => {
          const managed = normalizedProjects.find((p) => p.id === managedProjectId);
          if (!managed) return null;
          if (currentUser.role === 'CEO' || currentUser.role === 'WAREHOUSE') {
            return (
              <ProjectDossierModal
                project={managed}
                users={usersWithTeams}
                tickets={currentUser.role === 'CEO' ? tickets : undefined}
                projects={normalizedProjects}
                initialTab={currentUser.role === 'CEO' && managedProjectTab === 'issues' ? 'tickets' : undefined}
                currentUser={currentUser}
                directives={currentUser.role === 'CEO' ? ceoDirectives : []}
                onCreateDirective={currentUser.role === 'CEO' ? handleCreateCeoDirective : undefined}
                onResolveDirective={currentUser.role === 'CEO' ? handleResolveCeoDirective : undefined}
                onDeleteDirective={currentUser.role === 'CEO' ? handleDeleteCeoDirective : undefined}
                onExportReport={currentUser.role === 'CEO' ? () => setCeoReportProject(managed) : undefined}
                onClose={() => setManagedProjectId(null)}
                fetchAudit={(id) => SupabaseSyncService.fetchProjectAudit(id)}
                onPrintCertificate={() => {
                  const targetProj = managed;
                  setManagedProjectId(null);
                  const isQcApproved = targetProj.status === 'COMPLETED' && targetProj.qcStatus === 'APPROVED';
                  if (!isQcApproved) {
                    showToast(
                      'warning',
                      'چاپ شناسنامه رسمی منحصراً پس از اتمام کامل پروژه و صدور تأییدیه نهایی کنترل کیفی (QC) مجاز می‌باشد.'
                    );
                    return;
                  }
                  setPrintingPassportProject(targetProj);
                }}
              />
            );
          }
          const isQcExcludedProject = Boolean(
            myQcExcludedTeamIds && managed.assignedTeamId && myQcExcludedTeamIds.has(managed.assignedTeamId)
          );
          return (
            <ProjectManagerSheet
              key={`${managed.id}-${managedNonce}`}
              initialTab={managedProjectTab}
              project={managed}
              users={usersWithTeams}
              tickets={isQcExcludedProject ? tickets : viewTickets}
              materialRequests={materialRequests}
              teams={teamsWithMembers}
              currentUser={currentUser}
              ceoDirectives={ceoDirectives}
              onResolveCeoDirective={handleResolveCeoDirective}
              onDeleteCeoDirective={handleDeleteCeoDirective}
              restricted={isCoordinator || isQcExcludedProject}
              readOnlyReason={isQcExcludedProject ? QC_COORDINATOR_ONLY_MESSAGE : undefined}
              isOnline={typeof navigator === 'undefined' || navigator.onLine}
              onClose={() => setManagedProjectId(null)}
              onEditInfo={(p) => handleOpenEditProject(p)}
              onApplyPatch={handleManagerPatch}
              onReturnToBooking={isQcManager || isCoordinator ? handleReturnToBooking : undefined}
              onDeleteProject={isCeo || isQcManager ? handleManagerDelete : undefined}
              onOpenCertificate={(p) => setCertificateModalProject(p)}
              onViewProposal={(p) => setProposalModalProject(p)}
              onStartContinuationPhase={
                isQcManager || isCoordinator
                  ? (p) => setContinuationModalProject(p)
                  : undefined
              }
              fetchAudit={(id) => SupabaseSyncService.fetchProjectAudit(id)}
              layout="workspace"
              continueAction={(() => {
                const mode = isQcExcludedProject ? null : continueModeOf(managed);
                return mode ? { label: continueLabel(managed, mode), onClick: () => handleContinueWork(managed) } : null;
              })()}
              qcContinueHint={continueAfterQc?.projectId === managed.id}
              renderIssuesPanel={(p) => {
                // مدیرعامل و اکیپ‌هایی که با هماهنگ‌کننده است: فقط دیدن
                const issuesReadOnly = isCeo || isQcExcludedProject;
                const projectTickets = tickets.filter((t) => t.projectId === p.id);
                const projectLetters = collectReferralLetters(projects, tickets, p.id);
                const stuck = isProjectStuckOpen(p) && !issuesReadOnly;
                return (
                  <React.Suspense fallback={<DashboardSkeleton />}>
                    <div className="grid grid-cols-1 @min-[900px]:grid-cols-2 gap-4 items-start">
                      {stuck && (
                        <Section title="توقف کار" description="مهلت رفع هر توقف 72 ساعت است.">
                          <StuckProjectsDesk
                            singleProjectId={p.id}
                            projects={projects}
                            currentUser={currentUser}
                            onPatchProject={handlePatchProject}
                            onReferToWarehouse={handleReferProjectToWarehouse}
                          />
                        </Section>
                      )}
                      <Section
                        title={`تیکت‌ها (${projectTickets.length})`}
                        description={projectTickets.length ? 'همه‌ی تیکت‌های این پروژه، باز و بسته.' : 'برای این پروژه تیکتی ثبت نشده است.'}
                        className={stuck ? '' : '@min-[900px]:col-span-2'}
                      >
                        {projectTickets.length > 0 && (
                          <TicketCenter
                            compact
                            readOnly={issuesReadOnly}
                            tickets={projectTickets}
                            projects={projects}
                            currentUser={currentUser}
                            users={usersWithTeams}
                            onUpdateTicket={handleUpdateTicket}
                            onStartService={issuesReadOnly ? undefined : startServiceForProject}
                            onNavigateTab={(tab) => {
                              setManagedProjectId(null);
                              setActiveTab(tab);
                            }}
                          />
                        )}
                      </Section>
                      <Section
                        title={`نامه‌های ارجاع به کارفرما (${projectLetters.length})`}
                        description="نامه‌هایی که از روی تیکت یا توقف کار برای کارفرمای این پروژه صادر شده‌اند."
                        className="@min-[900px]:col-span-2"
                      >
                        <ReferralLettersList entries={projectLetters} projects={projects} />
                      </Section>
                    </div>
                  </React.Suspense>
                );
              }}
              renderQcPanel={
                isCeo || isQcExcludedProject
                  ? undefined
                  : (p) => (
                      <React.Suspense fallback={<DashboardSkeleton />}>
                        <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
                          <QcDesk
                            singleProjectId={p.id}
                            projects={projects}
                            users={usersWithTeams}
                            currentUser={currentUser}
                            onPatchProject={handlePatchProject}
                            onViewProposal={(pp) => setProposalModalProject(pp)}
                            onOpenCertificate={(pp) => setCertificateModalProject(pp)}
                            onOpenEvaluation={isCoordinator ? undefined : (pp) => setEvaluationProject(pp)}
                            onStartContinuationPhase={isQcManager || isCoordinator ? (pp) => setContinuationModalProject(pp) : undefined}
                          />
                        </div>
                      </React.Suspense>
                    )
              }
            />
          );
        })()}

        {continuePicker && currentUser && (
          <ContinuePickerModal
            projects={viewProjects.filter((p) => p.status === 'PAUSED' || p.status === 'COMPLETED')}
            teams={planningTeams}
            continueModeOf={(p) => continueModeFor(p, currentUser, teams)}
            dateKey={continuePicker.dateKey}
            teamId={continuePicker.teamId}
            teamName={teams.find((t) => t.id === continuePicker.teamId)?.name}
            onClose={() => setContinuePicker(null)}
            onPick={(p, selection) => {
              const preset = { date: selection.dateKey || continuePicker.dateKey, teamId: selection.teamId ?? continuePicker.teamId };
              setContinuePicker(null);

              if (p.status === 'PAUSED') {
                const targetDate = preset.date || localDateKey();
                const pickedTeam = preset.teamId
                  ? planningTeamsWithMembers.find((t) => t.id === preset.teamId)
                  : undefined;
                const patch = buildPausedContinuationDayPatch(
                  p,
                  targetDate,
                  pickedTeam
                    ? {
                        id: pickedTeam.id,
                        name: pickedTeam.name,
                        leadTechnicianId: pickedTeam.supervisor?.id,
                        assignedTechnicianIds: [
                          ...(pickedTeam.supervisor ? [pickedTeam.supervisor.id] : []),
                          ...pickedTeam.technicians.map((m) => m.id),
                        ],
                      }
                    : undefined
                );
                void commit(
                  {
                    type: 'PATCH_PROJECT',
                    orderingKey: `project:${p.id}`,
                    payload: { id: p.id, patch },
                  },
                  () => {
                    const next = projectsRef.current.map((x) =>
                      x.id === p.id ? { ...x, ...patch } : x
                    );
                    setProjects(next);
                    projectsRef.current = next;
                  }
                ).then((ok) => {
                  if (ok) {
                    showToast(
                      'success',
                      `روز ادامه‌ی کار (${formatJalali(targetDate)}${pickedTeam ? ` · ${pickedTeam.name}` : ''}) برای پروژه‌ی نیمه‌کاره «${p.title}» ثبت شد.`
                    );
                  }
                });
                return;
              }

              const mode = continueModeFor(p, currentUser, teams);
              if (mode === 'CONTINUE') {
                setContinuationPreset(preset);
                setContinuationModalProject(p);
              } else if (mode === 'QC_THEN_CONTINUE') {
                setContinueAfterQc({ projectId: p.id, ...preset });
                openProject(p, 'qc');
                showToast('info', 'اول QC این کار را تأیید کنید؛ بعد از تأیید، پنجره‌ی ادامه‌ی کار با همین روز خودکار باز می‌شود.');
              }
            }}
          />
        )}

        {continuationModalProject && currentUser && (
          <ContinuationPhaseModal
            project={continuationModalProject}
            users={planningUsers}
            teams={planningTeams}
            teamMembers={teamMembers}
            settings={settings}
            projects={viewProjects}
            currentUser={currentUser}
            initialDate={continuationPreset.date}
            initialTeamId={continuationPreset.teamId}
            onClose={() => {
              setContinuationModalProject(null);
              setContinuationPreset({});
            }}
            onConfirm={async (projectId, patch, successMsg) => {
              const ok = await handleManagerPatch(projectId, patch, successMsg);
              if (!ok) return;
              setContinuationModalProject(null);
              setContinuationPreset({});
              setManagedProjectId(null);
            }}
          />
        )}

        {certificateModalProject && (
          <HandoverCertificateModal
            project={certificateModalProject}
            users={usersWithTeams}
            onClose={() => setCertificateModalProject(null)}
          />
        )}

        {printingPassportProject && (
          <ProjectPassportPrint
            project={printingPassportProject}
            users={usersWithTeams}
            onClose={() => setPrintingPassportProject(null)}
          />
        )}

        {ceoReportProject && currentUser && (
          <CeoClientReportModal
            project={ceoReportProject}
            currentUser={currentUser}
            tickets={tickets}
            directives={ceoDirectives}
            onClose={() => setCeoReportProject(null)}
          />
        )}

        {preInspectionProject && (
          <PreInstallationModal
            project={preInspectionProject}
            currentUser={currentUser}
            isOpen={!!preInspectionProject}
            onClose={() => setPreInspectionProject(null)}
            onSaveInspection={handleSavePreInspection}
            onCreateTicket={async ({ projectId, title, description }) => {
              const ticketId = 't-' + Date.now();
              const proj = projectsRef.current.find((p) => p.id === projectId);
              await handleCreateTicket({
                id: ticketId,
                projectId,
                projectCode: proj?.code || '',
                projectTitle: proj?.title || '',
                authorId: currentUser?.id || '',
                authorName: currentUser?.name || '',
                type: 'WALL_ISSUE',
                description: `${title}: ${description}`,
                photos: [],
                status: 'OPEN',
                createdAt: new Date().toISOString(),
              });
            }}
          />
        )}

        {evaluationProject && (
          <PersonnelEvaluationModal
            project={evaluationProject}
            users={usersWithTeams}
            currentUser={currentUser}
            isOpen={!!evaluationProject}
            onClose={() => setEvaluationProject(null)}
            onSaveEvaluation={handleSaveEvaluation}
          />
        )}

        {stuckModalProject && (
          <ReportStuckModal
            project={stuckModalProject}
            isOpen={!!stuckModalProject}
            reporterName={getDisplayName(currentUser.name)}
            onClose={() => setStuckModalProject(null)}
            onSubmit={handleConfirmReportStuck}
          />
        )}

        {/* Failed Operations Modal for QC Manager */}
        <FailedOperationsModal
          isOpen={isFailedOpsModalOpen}
          onClose={() => setIsFailedOpsModalOpen(false)}
          currentUserId={currentUser?.id}
          onActionComplete={() => {
            const uid = currentUser?.id;
            OfflineQueue.getFailedCount(uid).then(setFailedQueueCount);
            OfflineQueue.getPendingCount(uid).then(setPendingQueueCount);
          }}
        />

        {/* Pending Operations Modal */}
        <PendingOperationsModal
          isOpen={isPendingOpsModalOpen}
          onClose={() => setIsPendingOpsModalOpen(false)}
          currentUserId={currentUser?.id}
          onActionComplete={() => {
            const uid = currentUser?.id;
            OfflineQueue.getFailedCount(uid).then(setFailedQueueCount);
            OfflineQueue.getPendingCount(uid).then(setPendingQueueCount);
          }}
        />
      </React.Suspense>

      {/* Floating System Toast */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default App;
