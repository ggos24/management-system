import React from 'react';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  useLocation,
  useParams,
  useNavigate,
  useOutletContext,
} from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { AuthGuard } from './components/AuthGuard';
import { AccountErrorScreen, AuthLoadingScreen } from './components/AuthScreens';
import AppLayout from './layouts/AppLayout';
import LoginPage from './components/LoginPage';
import { RouteError } from './components/RouteError';
import { useAuthStore } from './stores/authStore';
import { useDataStore } from './stores/dataStore';
import { useUiStore } from './stores/uiStore';
import { findTeamByParam, safeRedirectPath } from './lib/utils';
import { isTelegramWebview } from './lib/telegram';

import { DocSection } from './types';
import { isAdmin } from './constants';
import type { TaskModalData } from './stores/uiStore';

const Dashboard = React.lazy(() => import('./components/Dashboard'));
const Workspace = React.lazy(() => import('./components/Workspace'));
const Schedule = React.lazy(() => import('./components/Schedule'));
const Bin = React.lazy(() => import('./components/Bin'));
const DocsView = React.lazy(() => import('./components/DocsView').then((m) => ({ default: m.DocsView })));
const Support = React.lazy(() => import('./components/Support'));
const Equipment = React.lazy(() => import('./components/Equipment'));
const EquipmentRegistryMobile = React.lazy(() => import('./components/EquipmentRegistryMobile'));
const EquipmentScan = React.lazy(() => import('./components/EquipmentScan'));
const EquipmentAudit = React.lazy(() => import('./components/EquipmentAudit'));
const EquipmentLabels = React.lazy(() => import('./components/EquipmentLabels'));
const ToolsView = React.lazy(() => import('./components/ToolsView'));
const EmailTemplateGenerator = React.lazy(() => import('./components/EmailTemplateGenerator'));
const AccreditationsTool = React.lazy(() => import('./components/AccreditationsTool'));
const SubscriptionsTool = React.lazy(() => import('./components/SubscriptionsTool'));
const DesignSystemShowcase = React.lazy(() => import('./components/DesignSystemShowcase'));

// Outlet context type used by route wrappers
interface LayoutContext {
  openTaskModal: (taskOrPreset?: TaskModalData) => void;
  currentView: string;
}

// --- Route wrapper components ---
// These map store data to the existing prop interfaces, keeping page components untouched.

const DashboardRoute: React.FC = () => {
  const { tasks, members, absences, teams, teamStatuses } = useDataStore(
    useShallow((s) => ({
      tasks: s.tasks,
      members: s.members,
      absences: s.absences,
      teams: s.teams,
      teamStatuses: s.teamStatuses,
    })),
  );
  return <Dashboard tasks={tasks} members={members} absences={absences} teams={teams} teamStatuses={teamStatuses} />;
};

const ScheduleRoute: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser)!;
  const {
    members,
    absences,
    shifts,
    teams,
    updateAbsence,
    deleteAbsence,
    approveAbsence,
    declineAbsence,
    cancelAbsence,
    updateShift,
    deleteShift,
    reorderScheduleTeams,
    reorderTeamMembers,
  } = useDataStore(
    useShallow((s) => ({
      members: s.members,
      absences: s.absences,
      shifts: s.shifts,
      teams: s.teams,
      updateAbsence: s.updateAbsence,
      deleteAbsence: s.deleteAbsence,
      approveAbsence: s.approveAbsence,
      declineAbsence: s.declineAbsence,
      cancelAbsence: s.cancelAbsence,
      updateShift: s.updateShift,
      deleteShift: s.deleteShift,
      reorderScheduleTeams: s.reorderScheduleTeams,
      reorderTeamMembers: s.reorderTeamMembers,
    })),
  );
  return (
    <Schedule
      members={members}
      absences={absences}
      shifts={shifts}
      teams={teams}
      userRole={currentUser.role}
      currentUserId={currentUser.id}
      onUpdateAbsence={updateAbsence}
      onDeleteAbsence={deleteAbsence}
      onApproveAbsence={approveAbsence}
      onDeclineAbsence={declineAbsence}
      onCancelAbsence={cancelAbsence}
      onUpdateShift={updateShift}
      onDeleteShift={deleteShift}
      onReorderTeams={reorderScheduleTeams}
      onReorderMembers={reorderTeamMembers}
    />
  );
};

const MyWorkspaceRoute: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser)!;
  const {
    tasks,
    taskSubtasks,
    members,
    teams,
    updateTaskStatus,
    updateTask,
    toggleTaskSubtask,
    teamStatuses,
    addStatus,
    renameStatus,
    deleteStatus,
    reorderStatuses,
    duplicateStatus,
    setStatusCategory,
    teamProperties,
    addProperty,
    updateProperty,
    deleteProperty,
    reorderProperties,
    reorderTaskInStatus,
    allPlacements,
    teamPlacements,
    teamTypes,
    taskTeamLinks,
    linkTaskToTeam,
    deleteTask,
    teamHiddenColumns,
    hideTeamColumn,
    showTeamColumn,
    teamPersonFieldConfig,
    taskAccessContexts,
  } = useDataStore(
    useShallow((s) => ({
      tasks: s.tasks,
      taskSubtasks: s.taskSubtasks,
      members: s.members,
      teams: s.teams,
      updateTaskStatus: s.updateTaskStatus,
      updateTask: s.updateTask,
      toggleTaskSubtask: s.toggleTaskSubtask,
      teamStatuses: s.teamStatuses,
      addStatus: s.addStatus,
      renameStatus: s.renameStatus,
      deleteStatus: s.deleteStatus,
      reorderStatuses: s.reorderStatuses,
      duplicateStatus: s.duplicateStatus,
      setStatusCategory: s.setStatusCategory,
      teamProperties: s.teamProperties,
      addProperty: s.addProperty,
      updateProperty: s.updateProperty,
      deleteProperty: s.deleteProperty,
      reorderProperties: s.reorderProperties,
      reorderTaskInStatus: s.reorderTaskInStatus,
      allPlacements: s.allPlacements,
      teamPlacements: s.teamPlacements,
      teamTypes: s.teamTypes,
      taskTeamLinks: s.taskTeamLinks,
      linkTaskToTeam: s.linkTaskToTeam,
      deleteTask: s.deleteTask,
      teamHiddenColumns: s.teamHiddenColumns,
      hideTeamColumn: s.hideTeamColumn,
      showTeamColumn: s.showTeamColumn,
      teamPersonFieldConfig: s.teamPersonFieldConfig,
      taskAccessContexts: s.taskAccessContexts,
    })),
  );
  const searchQuery = useUiStore((s) => s.searchQuery);

  const { openTaskModal } = useOutletContext<LayoutContext>();

  // My Workspace: union of all team placements (fallback to global)
  const myPlacements = React.useMemo(() => {
    const all = Object.values(teamPlacements).flat();
    const unique = [...new Set(all)];
    return unique.length > 0 ? unique : allPlacements;
  }, [teamPlacements, allPlacements]);

  return (
    <Workspace
      tasks={tasks}
      taskSubtasks={taskSubtasks}
      teamFilter="my-work"
      teamName="My Workspace"
      members={members}
      currentUserId={currentUser.id}
      onUpdateTaskStatus={(id, status) => updateTaskStatus(id, status)}
      onAddTask={openTaskModal}
      searchQuery={searchQuery}
      onTaskClick={openTaskModal}
      onUpdateTask={updateTask}
      onToggleTaskSubtask={toggleTaskSubtask}
      teamStatuses={teamStatuses}
      onAddStatus={addStatus}
      onRenameStatus={renameStatus}
      onDeleteStatus={deleteStatus}
      onReorderStatuses={reorderStatuses}
      onDuplicateStatus={duplicateStatus}
      onSetStatusCategory={setStatusCategory}
      customProperties={teamProperties['my-work'] || []}
      onAddProperty={(prop) => addProperty('my-work', prop)}
      onUpdateProperty={(prop) => updateProperty('my-work', prop)}
      onDeleteProperty={(id) => deleteProperty('my-work', id)}
      onReorderProperties={(ids) => reorderProperties('my-work', ids)}
      userRole={currentUser.role}
      onReorderTask={reorderTaskInStatus}
      allPlacements={myPlacements}
      teamTypes={teamTypes}
      taskTeamLinks={taskTeamLinks}
      allTeams={teams}
      onLinkTaskToTeam={linkTaskToTeam}
      onDeleteTask={deleteTask}
      allTeamProperties={teamProperties}
      hiddenColumns={teamHiddenColumns['my-work'] || []}
      onHideColumn={(key) => hideTeamColumn('my-work', key)}
      onShowColumn={(key) => showTeamColumn('my-work', key)}
      personFieldConfig={teamPersonFieldConfig['my-work'] || {}}
      taskAccessContexts={taskAccessContexts}
    />
  );
};

const TeamWorkspaceRoute: React.FC = () => {
  const { teamId: teamParam } = useParams<{ teamId: string }>();
  const currentUser = useAuthStore((s) => s.currentUser)!;
  const {
    tasks,
    taskSubtasks,
    members,
    teams,
    updateTaskStatus,
    updateTask,
    toggleTaskSubtask,
    teamStatuses,
    addStatus,
    renameStatus,
    deleteStatus,
    reorderStatuses,
    duplicateStatus,
    setStatusCategory,
    teamProperties,
    addProperty,
    updateProperty,
    deleteProperty,
    reorderProperties,
    reorderTaskInStatus,
    allPlacements,
    teamPlacements,
    teamTypes,
    taskTeamLinks,
    linkTaskToTeam,
    deleteTask,
    teamHiddenColumns,
    hideTeamColumn,
    showTeamColumn,
    teamPersonFieldConfig,
  } = useDataStore(
    useShallow((s) => ({
      tasks: s.tasks,
      taskSubtasks: s.taskSubtasks,
      members: s.members,
      teams: s.teams,
      updateTaskStatus: s.updateTaskStatus,
      updateTask: s.updateTask,
      toggleTaskSubtask: s.toggleTaskSubtask,
      teamStatuses: s.teamStatuses,
      addStatus: s.addStatus,
      renameStatus: s.renameStatus,
      deleteStatus: s.deleteStatus,
      reorderStatuses: s.reorderStatuses,
      duplicateStatus: s.duplicateStatus,
      setStatusCategory: s.setStatusCategory,
      teamProperties: s.teamProperties,
      addProperty: s.addProperty,
      updateProperty: s.updateProperty,
      deleteProperty: s.deleteProperty,
      reorderProperties: s.reorderProperties,
      reorderTaskInStatus: s.reorderTaskInStatus,
      allPlacements: s.allPlacements,
      teamPlacements: s.teamPlacements,
      teamTypes: s.teamTypes,
      taskTeamLinks: s.taskTeamLinks,
      linkTaskToTeam: s.linkTaskToTeam,
      deleteTask: s.deleteTask,
      teamHiddenColumns: s.teamHiddenColumns,
      hideTeamColumn: s.hideTeamColumn,
      showTeamColumn: s.showTeamColumn,
      teamPersonFieldConfig: s.teamPersonFieldConfig,
    })),
  );
  const searchQuery = useUiStore((s) => s.searchQuery);

  const { openTaskModal } = useOutletContext<LayoutContext>();

  const team = teamParam ? findTeamByParam(teams, teamParam) : undefined;

  if (!team || (team.adminOnly && !isAdmin(currentUser.role))) {
    return <Navigate to="/workspace" replace />;
  }

  // Use per-team placements, fallback to global
  const teamPlacementList = teamPlacements[team.id] || allPlacements;

  return (
    <Workspace
      key={team.id}
      tasks={tasks}
      taskSubtasks={taskSubtasks}
      teamFilter={team.id}
      teamName={team.name}
      members={members}
      currentUserId={currentUser.id}
      onUpdateTaskStatus={(id, status) => updateTaskStatus(id, status, team.id)}
      onAddTask={openTaskModal}
      searchQuery={searchQuery}
      onTaskClick={(task) => openTaskModal({ ...task, viewingTeamId: team.id })}
      onUpdateTask={updateTask}
      onToggleTaskSubtask={toggleTaskSubtask}
      teamStatuses={teamStatuses}
      onAddStatus={addStatus}
      onRenameStatus={renameStatus}
      onDeleteStatus={deleteStatus}
      onReorderStatuses={reorderStatuses}
      onDuplicateStatus={duplicateStatus}
      onSetStatusCategory={setStatusCategory}
      customProperties={teamProperties[team.id] || []}
      onAddProperty={(prop) => addProperty(team.id, prop)}
      onUpdateProperty={(prop) => updateProperty(team.id, prop)}
      onDeleteProperty={(id) => deleteProperty(team.id, id)}
      onReorderProperties={(ids) => reorderProperties(team.id, ids)}
      userRole={currentUser.role}
      onReorderTask={reorderTaskInStatus}
      allPlacements={teamPlacementList}
      teamTypes={teamTypes}
      taskTeamLinks={taskTeamLinks}
      allTeams={teams}
      onLinkTaskToTeam={linkTaskToTeam}
      onDeleteTask={deleteTask}
      allTeamProperties={teamProperties}
      hiddenColumns={teamHiddenColumns[team.id] || []}
      onHideColumn={(key) => hideTeamColumn(team.id, key)}
      onShowColumn={(key) => showTeamColumn(team.id, key)}
      personFieldConfig={teamPersonFieldConfig[team.id] || {}}
    />
  );
};

const DocsRoute: React.FC<{ section: DocSection }> = ({ section }) => {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();
  const basePath = section === 'help' ? '/docs/help' : '/docs/kb';
  return (
    <DocsView section={section} docId={docId} onNavigate={(id) => navigate(id ? `${basePath}/${id}` : basePath)} />
  );
};

const EquipmentRoute: React.FC = () => (isTelegramWebview() ? <EquipmentRegistryMobile /> : <Equipment />);

// Admin-only gate for the Tools section
const AdminGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const currentUser = useAuthStore((s) => s.currentUser);
  if (!currentUser || !isAdmin(currentUser.role)) {
    return <Navigate to="/workspace" replace />;
  }
  return <>{children}</>;
};

// Related-only collaborators can use My Workspace, but cannot enter broader app sections.
export const FullAccessGuard: React.FC = () => {
  const accessScope = useAuthStore((s) => s.currentUser?.accessScope);
  const location = useLocation();
  const layoutContext = useOutletContext<LayoutContext>();
  const teams = useDataStore((s) => s.teams);
  if (accessScope !== 'related_only') return <Outlet context={layoutContext} />;

  const incoming = new URLSearchParams(location.search);
  const taskId = incoming.get('task');
  if (!taskId) return <Navigate to="/workspace" replace />;

  const redirect = new URLSearchParams({ task: taskId });
  let contextTeamId = incoming.get('context');
  if (!contextTeamId) {
    const teamParam = location.pathname.match(/^\/teams\/([^/]+)/)?.[1];
    const team = teamParam ? findTeamByParam(teams, decodeURIComponent(teamParam)) : undefined;
    contextTeamId = team?.id ?? null;
  }
  if (contextTeamId) redirect.set('context', contextTeamId);
  return <Navigate to={{ pathname: '/workspace', search: `?${redirect.toString()}` }} replace />;
};

const BinRoute: React.FC = () => {
  const loadDeletedTasks = useDataStore((s) => s.loadDeletedTasks);
  React.useEffect(() => {
    loadDeletedTasks();
  }, [loadDeletedTasks]);
  return <Bin />;
};

export const LoginRoute: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const currentUser = useAuthStore((s) => s.currentUser);
  const isLoading = useAuthStore((s) => s.isLoading);
  const profileError = useAuthStore((s) => s.profileError);
  const location = useLocation();

  // Only redirect if fully authenticated (session + profile loaded)
  if (session && currentUser) {
    const next = safeRedirectPath(new URLSearchParams(location.search).get('next'));
    return <Navigate to={next ?? '/workspace'} replace />;
  }

  // Signed in on this page and now loading the profile. Show the same screens
  // AuthGuard would: otherwise a slow or failed load leaves the finished login
  // form on screen with no sign of what is happening.
  if (session && profileError) {
    const retry = () => {
      const state = useAuthStore.getState();
      state.setIsLoading(true);
      void state.initData(session.user.id);
    };
    return <AccountErrorScreen message={profileError} onRetry={retry} />;
  }
  if (session && isLoading) return <AuthLoadingScreen />;

  return (
    <LoginPage
      onLogin={async (newSession) => {
        const state = useAuthStore.getState();
        state.setIsLoading(true);
        state.setSession(newSession);
        await state.initData(newSession.user.id);
      }}
    />
  );
};

export const router = createBrowserRouter([
  // Design-system reference, local development only (npm run dev → /dev/ui).
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/ui',
          element: (
            <React.Suspense fallback={null}>
              <DesignSystemShowcase />
            </React.Suspense>
          ),
        },
      ]
    : []),
  {
    path: '/login',
    element: <LoginRoute />,
    errorElement: <RouteError />,
  },
  {
    element: <AuthGuard />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/workspace" replace /> },
          { path: 'workspace', element: <MyWorkspaceRoute /> },
          {
            element: <FullAccessGuard />,
            children: [
              { path: 'dashboard', element: <DashboardRoute /> },
              { path: 'schedule', element: <ScheduleRoute /> },
              { path: 'support', element: <Support /> },
              // Same route, two shapes: the desktop table answers a manager's
              // questions; inside Telegram the registry is three phone-sized
              // lists (with you / available / with others). Branching here keeps
              // both components hook-clean and separately code-split.
              { path: 'equipment', element: <EquipmentRoute /> },
              // Static segment outranks the dynamic one, so /equipment/scan is
              // the manual-entry screen and /equipment/CAM-012 is a scanned unit.
              { path: 'equipment/scan', element: <EquipmentScan /> },
              { path: 'equipment/audit', element: <EquipmentAudit /> },
              { path: 'equipment/labels', element: <EquipmentLabels /> },
              { path: 'equipment/:assetCode', element: <EquipmentScan /> },
              {
                path: 'tools',
                element: (
                  <AdminGuard>
                    <ToolsView />
                  </AdminGuard>
                ),
              },
              {
                path: 'tools/email-template',
                element: (
                  <AdminGuard>
                    <EmailTemplateGenerator />
                  </AdminGuard>
                ),
              },
              {
                path: 'tools/accreditations',
                element: (
                  <AdminGuard>
                    <AccreditationsTool />
                  </AdminGuard>
                ),
              },
              {
                path: 'tools/subscriptions',
                element: (
                  <AdminGuard>
                    <SubscriptionsTool />
                  </AdminGuard>
                ),
              },
              { path: 'bin', element: <BinRoute /> },
              {
                path: 'docs',
                element: <Outlet />,
                children: [
                  { path: 'help', element: <DocsRoute section="help" /> },
                  { path: 'help/:docId', element: <DocsRoute section="help" /> },
                  { path: 'kb', element: <DocsRoute section="knowledge-base" /> },
                  { path: 'kb/:docId', element: <DocsRoute section="knowledge-base" /> },
                ],
              },
              { path: 'teams/:teamId', element: <TeamWorkspaceRoute /> },
            ],
          },
          { path: '*', element: <Navigate to="/workspace" replace /> },
        ],
      },
    ],
  },
]);
