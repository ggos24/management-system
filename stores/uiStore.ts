import { create } from 'zustand';
import { Task, Notification, AccessScope } from '../types';

export type TaskModalData = Partial<Task> & { viewingTeamId?: string };
import * as db from '../lib/database';
import { toast } from 'sonner';
import { applyUiScale, DEFAULT_UI_SCALE, isUiScale, readCachedUiScale, UiScale } from '../lib/uiScale';

interface UiState {
  isDarkMode: boolean;
  /** Interface size in percent (per account; see lib/uiScale.ts). */
  uiScale: UiScale;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  searchQuery: string;
  isNotificationsOpen: boolean;
  notifications: Notification[];
  unreadCount: number;

  // Device-vs-server clock skew in seconds (positive = device clock is ahead).
  // null = not measured yet. Drives ClockSkewBanner.
  clockSkewSeconds: number | null;

  // Modal states
  isTaskModalOpen: boolean;
  /**
   * The last save of the open task found the description edited by someone else
   * in the same place; the draft holds both versions for review. Cleared whenever
   * the modal opens or closes.
   */
  taskModalConflict: boolean;
  taskModalData: TaskModalData;
  isSettingsModalOpen: boolean;
  isLogoutModalOpen: boolean;
  isManageTeamsModalOpen: boolean;
  isInviteModalOpen: boolean;
  isNewTicketModalOpen: boolean;
  isShareOpen: boolean;
  activeSettingsTab: string;

  // Team management UI
  newTeamName: string;
  newTeamIcon: string;
  editingTeamId: string | null;
  teamToDelete: string | null;
  deleteConfirmationInput: string;
  isIconPickerOpen: boolean;

  // Invite form
  inviteForm: {
    email: string;
    name: string;
    role: string;
    accessScope: AccessScope;
    jobTitle: string;
    teamId: string;
  };
  inviteLoading: boolean;
  inviteError: string | null;

  // Actions
  toggleTheme: () => void;
  setUiScale: (scale: UiScale, userId: string | undefined) => Promise<void>;
  loadUiScale: (userId: string, shouldCommit?: () => boolean) => Promise<void>;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setSearchQuery: (query: string) => void;
  setIsNotificationsOpen: (open: boolean) => void;
  loadNotifications: (shouldCommit?: () => boolean) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  setClockSkew: (seconds: number | null) => void;

  setIsTaskModalOpen: (open: boolean) => void;
  setTaskModalConflict: (conflict: boolean) => void;
  setTaskModalData: (data: TaskModalData | ((prev: TaskModalData) => TaskModalData)) => void;
  setIsSettingsModalOpen: (open: boolean) => void;
  setIsLogoutModalOpen: (open: boolean) => void;
  setIsManageTeamsModalOpen: (open: boolean) => void;
  setIsInviteModalOpen: (open: boolean) => void;
  setIsNewTicketModalOpen: (open: boolean) => void;
  setIsShareOpen: (open: boolean) => void;
  setActiveSettingsTab: (tab: string) => void;

  setNewTeamName: (name: string) => void;
  setNewTeamIcon: (icon: string) => void;
  setEditingTeamId: (id: string | null) => void;
  setTeamToDelete: (id: string | null) => void;
  setDeleteConfirmationInput: (input: string) => void;
  setIsIconPickerOpen: (open: boolean) => void;

  setInviteForm: (form: {
    email: string;
    name: string;
    role: string;
    accessScope: AccessScope;
    jobTitle: string;
    teamId: string;
  }) => void;
  setInviteLoading: (loading: boolean) => void;
  setInviteError: (error: string | null) => void;
  resetSessionUi: () => void;
}

const getInitialDarkMode = () => {
  const stored = localStorage.getItem('theme');
  if (stored) return stored === 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

// Apply dark class immediately to avoid flash
if (getInitialDarkMode()) {
  document.documentElement.classList.add('dark');
}

// Same for the interface size: paint at the last size used on this device; the account's
// saved value is loaded after sign-in (loadUiScale).
const initialUiScale = readCachedUiScale();
applyUiScale(initialUiScale);

export const useUiStore = create<UiState>((set, get) => ({
  isDarkMode: getInitialDarkMode(),
  uiScale: initialUiScale,
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  searchQuery: '',
  isNotificationsOpen: false,
  notifications: [],
  unreadCount: 0,
  clockSkewSeconds: null,

  isTaskModalOpen: false,
  taskModalConflict: false,
  taskModalData: {},
  isSettingsModalOpen: false,
  isLogoutModalOpen: false,
  isManageTeamsModalOpen: false,
  isInviteModalOpen: false,
  isNewTicketModalOpen: false,
  isShareOpen: false,
  activeSettingsTab: 'My Profile',

  newTeamName: '',
  newTeamIcon: 'Hash',
  editingTeamId: null,
  teamToDelete: null,
  deleteConfirmationInput: '',
  isIconPickerOpen: false,

  inviteForm: { email: '', name: '', role: 'user', accessScope: 'full', jobTitle: '', teamId: '' },
  inviteLoading: false,
  inviteError: null,

  // Actions
  toggleTheme: () => {
    const newMode = !get().isDarkMode;
    set({ isDarkMode: newMode });
    document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', newMode ? 'dark' : 'light');
  },
  setUiScale: async (scale, userId) => {
    const previous = get().uiScale;
    if (scale === previous) return;
    set({ uiScale: scale });
    applyUiScale(scale);
    if (!userId) return;
    try {
      const saved = await db.upsertUiScale(userId, scale);
      if (!saved) console.warn('user_ui_preferences is not deployed yet; interface size kept on this device only');
    } catch (e) {
      console.error(e);
      // Only roll back if nothing newer was picked while the save was in flight.
      if (get().uiScale === scale) {
        set({ uiScale: previous });
        applyUiScale(previous);
      }
      toast.error('Could not save interface size');
    }
  },
  loadUiScale: async (userId, shouldCommit = () => true) => {
    try {
      const saved = await db.fetchUiScale(userId);
      if (saved === undefined || !shouldCommit()) return; // table not deployed: keep device value
      const scale = isUiScale(saved) ? saved : DEFAULT_UI_SCALE;
      set({ uiScale: scale });
      applyUiScale(scale);
    } catch (e) {
      console.error(e); // keep the device-local value
    }
  },
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setIsNotificationsOpen: (open) => set({ isNotificationsOpen: open }),

  loadNotifications: async (shouldCommit = () => true) => {
    try {
      const notifications = await db.fetchNotifications();
      if (!shouldCommit()) return;
      const unreadCount = notifications.filter((n) => !n.read).length;
      set({ notifications, unreadCount });
    } catch (e) {
      console.error('Failed to load notifications:', e);
    }
  },

  markNotificationRead: (id) => {
    const { notifications } = get();
    const updated = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    const unreadCount = updated.filter((n) => !n.read).length;
    set({ notifications: updated, unreadCount });
    db.markNotificationRead(id).catch(console.error);
  },

  markAllNotificationsRead: () => {
    const { notifications } = get();
    const updated = notifications.map((n) => ({ ...n, read: true }));
    set({ notifications: updated, unreadCount: 0 });
    db.markAllNotificationsRead().catch(console.error);
  },

  setClockSkew: (seconds) => set({ clockSkewSeconds: seconds }),

  setIsTaskModalOpen: (open) => set({ isTaskModalOpen: open, taskModalConflict: false }),
  setTaskModalConflict: (taskModalConflict) => set({ taskModalConflict }),
  setTaskModalData: (data) =>
    set((state) => ({
      taskModalData: typeof data === 'function' ? data(state.taskModalData) : data,
    })),
  setIsSettingsModalOpen: (open) => set({ isSettingsModalOpen: open }),
  setIsLogoutModalOpen: (open) => set({ isLogoutModalOpen: open }),
  setIsManageTeamsModalOpen: (open) => set({ isManageTeamsModalOpen: open }),
  setIsInviteModalOpen: (open) => set({ isInviteModalOpen: open }),
  setIsNewTicketModalOpen: (open) => set({ isNewTicketModalOpen: open }),
  setIsShareOpen: (open) => set({ isShareOpen: open }),
  setActiveSettingsTab: (tab) => set({ activeSettingsTab: tab }),

  setNewTeamName: (name) => set({ newTeamName: name }),
  setNewTeamIcon: (icon) => set({ newTeamIcon: icon }),
  setEditingTeamId: (id) => set({ editingTeamId: id }),
  setTeamToDelete: (id) => set({ teamToDelete: id }),
  setDeleteConfirmationInput: (input) => set({ deleteConfirmationInput: input }),
  setIsIconPickerOpen: (open) => set({ isIconPickerOpen: open }),

  setInviteForm: (form) => set({ inviteForm: form }),
  setInviteLoading: (loading) => set({ inviteLoading: loading }),
  setInviteError: (error) => set({ inviteError: error }),
  resetSessionUi: () =>
    set({
      searchQuery: '',
      mobileSidebarOpen: false,
      isNotificationsOpen: false,
      notifications: [],
      unreadCount: 0,
      isTaskModalOpen: false,
      taskModalData: {},
      isSettingsModalOpen: false,
      isLogoutModalOpen: false,
      isManageTeamsModalOpen: false,
      isInviteModalOpen: false,
      isNewTicketModalOpen: false,
      isShareOpen: false,
      activeSettingsTab: 'My Profile',
      inviteForm: { email: '', name: '', role: 'user', accessScope: 'full', jobTitle: '', teamId: '' },
      inviteLoading: false,
      inviteError: null,
    }),
}));
