import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Mail,
  Loader2,
  CheckCircle2,
  Unlink,
  Pencil,
  Check,
  X,
  ChevronDown,
  Plus,
  Trash2,
  Globe,
  Search,
  Users,
  UserMinus,
  Cake,
} from './icons';
import { toast } from 'sonner';
import { Modal } from './Modal';
import { AppearanceSettings } from './AppearanceSettings';
import { Avatar } from './Avatar';
import { AbsenceStatsCard } from './AbsenceStatsCard';
import { CustomSelect } from './CustomSelect';
import { BirthdayInput } from './BirthdayInput';
import { MultiSelect } from './MultiSelect';
import { DateRangeFilter } from './DateRangeFilter';
import { calculateAbsenceStats } from '../lib/utils';
import { formatBirthday } from '../lib/birthday';
import {
  uploadAvatar,
  fetchTelegramLink,
  upsertTelegramLinkCode,
  adminGenerateTelegramLinkCode,
  deleteTelegramLink,
  TelegramLink,
} from '../lib/database';
import { Label, Badge } from './ui';
import { useUiStore } from '../stores/uiStore';
import { useAuthStore } from '../stores/authStore';
import { useDataStore } from '../stores/dataStore';
import { isEditorOrAbove, isAdmin } from '../constants';
import { noAutofillProps } from '../lib/formAutofill';
import { TELEGRAM_BOT_USERNAME } from '../lib/equipment';
import type { AccessScope, LogEntry, Member, NotificationCategory, NotificationChannel, UserRole } from '../types';

type BadgeColor = 'zinc' | 'emerald' | 'red' | 'blue' | 'amber' | 'purple';

type NotificationCategoryRow = {
  category: NotificationCategory;
  label: string;
  description: string;
};

export function getSettingsTabs(accessScope: AccessScope | undefined, role: UserRole | undefined): string[] {
  if (accessScope === 'related_only') return ['My Profile', 'Appearance', 'Notifications'];
  return [
    'My Profile',
    'Appearance',
    'Notifications',
    'Team Members',
    ...(role && isEditorOrAbove(role) ? ['Content'] : []),
    'Logs History',
  ];
}

export function getNotificationCategoryRows(
  accessScope: AccessScope | undefined,
  showAdminCategories: boolean,
): NotificationCategoryRow[] {
  const relatedRows: NotificationCategoryRow[] = [
    { category: 'tasks', label: 'Tasks', description: 'Assigned, status, updates, deletions' },
    { category: 'deadlines', label: 'Due dates', description: 'Reminders 3 days and 1 day before the due date' },
    { category: 'mentions', label: 'Mentions', description: '@mentions in task comments' },
  ];
  if (accessScope === 'related_only') return relatedRows;

  return [
    ...relatedRows,
    {
      category: 'support',
      label: 'Support',
      description: showAdminCategories
        ? 'New tickets, replies, and status changes'
        : 'Replies and status changes on your tickets',
    },
    {
      category: 'schedule',
      label: 'Schedule',
      description: showAdminCategories
        ? 'Absence requests, decisions, and schedule edits'
        : 'Decisions on your absence requests',
    },
    {
      category: 'equipment',
      label: 'Equipment',
      description: showAdminCategories
        ? 'Gear taken and returned, plus a daily overdue digest'
        : 'Gear returned on your behalf, and your overdue items',
    },
    ...(showAdminCategories
      ? ([
          { category: 'members', label: 'Members', description: 'New member invitations' },
          {
            category: 'renewals',
            label: 'Renewals',
            description: 'Daily digest of expiring accreditations and upcoming subscription payments',
          },
        ] as const)
      : []),
  ];
}

function getActionColor(action: string): BadgeColor {
  if (/created|added|invited|approved|restored/i.test(action)) return 'emerald';
  if (/deleted|removed|declined|emptied/i.test(action)) return 'red';
  if (/updated|changed|moved/i.test(action)) return 'blue';
  if (/permission/i.test(action)) return 'amber';
  if (/integration/i.test(action)) return 'purple';
  return 'zinc';
}

const ENTITY_TYPE_OPTIONS = [
  { value: 'all', label: 'All Types' },
  { value: 'task', label: 'Task' },
  { value: 'team', label: 'Team' },
  { value: 'member', label: 'Member' },
  { value: 'schedule', label: 'Schedule' },
  { value: 'integration', label: 'Integration' },
  { value: 'permission', label: 'Permission' },
  { value: 'accreditation', label: 'Accreditation' },
  { value: 'subscription', label: 'Subscription' },
];

// Team Members lines up as columns from lg up: every row shares one grid template so the
// columns line up, without any table lines. Below lg the cells flow and wrap.
const MEMBER_COLUMNS_ADMIN = 'lg:grid-cols-[minmax(10rem,1fr)_11rem_6rem_5.5rem_7.5rem_6.5rem]';
const MEMBER_COLUMNS_BASIC = 'lg:grid-cols-[minmax(10rem,1fr)_6rem]';
const MEMBER_ROW = 'lg:grid lg:items-stretch lg:gap-0';
const MEMBER_CELL = 'min-w-0 items-center lg:flex lg:px-3 lg:py-2.5';

const LogsHistoryTab: React.FC<{ logs: LogEntry[]; members: Member[] }> = ({ logs, members }) => {
  const [searchText, setSearchText] = useState('');
  const [filterEntity, setFilterEntity] = useState('all');
  const [filterUser, setFilterUser] = useState('all');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const searchRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [localSearch, setLocalSearch] = useState('');

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setLocalSearch(val);
    clearTimeout(searchRef.current);
    searchRef.current = setTimeout(() => setSearchText(val), 300);
  }, []);

  const userOptions = useMemo(
    () => [{ value: 'all', label: 'All Users' }, ...members.map((m) => ({ value: m.id, label: m.name }))],
    [members],
  );

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filterUser !== 'all' && log.userId !== filterUser) return false;
      if (filterEntity !== 'all' && (log.entityType || '') !== filterEntity) return false;
      if (searchText) {
        const q = searchText.toLowerCase();
        if (!log.action.toLowerCase().includes(q) && !log.details.toLowerCase().includes(q)) return false;
      }
      if (dateStart || dateEnd) {
        const logDate = log.timestamp.slice(0, 10);
        if (dateStart && logDate < dateStart) return false;
        if (dateEnd && logDate > dateEnd) return false;
      }
      return true;
    });
  }, [logs, filterUser, filterEntity, searchText, dateStart, dateEnd]);

  return (
    <div className="space-y-3 h-full overflow-hidden flex flex-col">
      <Label variant="section" className="flex-shrink-0">
        Activity Logs
      </Label>

      {/* Search */}
      <div className="relative flex-shrink-0">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          name="log-search"
          enterKeyHint="search"
          placeholder="Search logs..."
          value={localSearch}
          onChange={handleSearchChange}
          {...noAutofillProps}
          className="w-full h-9 sm:h-8 pl-8 pr-3 text-sm rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* Filters — three across is unreadable inside the modal on a phone, so the
          date range takes its own row and the two selects share the next. */}
      <div className="grid grid-cols-2 gap-2 flex-shrink-0 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <DateRangeFilter
            startDate={dateStart}
            endDate={dateEnd}
            onChange={(s, e) => {
              setDateStart(s);
              setDateEnd(e);
            }}
          />
        </div>
        <CustomSelect
          value={filterEntity}
          onChange={setFilterEntity}
          options={ENTITY_TYPE_OPTIONS}
          className="min-w-0"
        />
        <CustomSelect
          value={filterUser}
          onChange={setFilterUser}
          options={userOptions}
          searchable
          className="min-w-0"
        />
      </div>

      {/* Result count */}
      <div className="text-[0.6875rem] text-zinc-400 flex-shrink-0">
        Showing {filteredLogs.length} of {logs.length} logs
      </div>

      {/* Log list */}
      <div className="flex-1 overflow-y-auto custom-scrollbar border border-zinc-200 dark:border-zinc-700 rounded-lg">
        {filteredLogs.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-sm text-zinc-400">No matching logs</div>
        ) : (
          filteredLogs.map((log) => {
            const user = members.find((m) => m.id === log.userId);
            return (
              <div
                key={log.id}
                className="p-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div className="flex items-center gap-2 mb-1">
                  <Badge color={getActionColor(log.action)}>{log.action}</Badge>
                  <span className="text-[0.625rem] text-zinc-400">{new Date(log.timestamp).toLocaleString()}</span>
                </div>
                <p className="text-sm text-zinc-800 dark:text-zinc-200">{log.details}</p>
                <div className="flex items-center gap-1.5 mt-2">
                  <Avatar src={user?.avatar} alt={user?.name} size="xs" />
                  <span className="text-xs text-zinc-500">{user?.name || 'Unknown User'}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const SettingsModal: React.FC = () => {
  const { isSettingsModalOpen, setIsSettingsModalOpen, activeSettingsTab, setActiveSettingsTab, setIsInviteModalOpen } =
    useUiStore();
  const currentUser = useAuthStore((s) => s.currentUser);
  const setCurrentUser = useAuthStore((s) => s.setCurrentUser);
  const {
    members,
    absences,
    logs,
    teams,
    removeMember,
    updateMemberAvatar,
    updateMemberName,
    updateMemberJobTitle,
    updateMemberBirthday,
    updateMemberTeams,
    updateMemberRole,
    updateMemberAccess,
    allPlacements,
    addPlacement,
    teamTypes,
    addType,
    deleteType,
    renameType,
    teamPlacements,
    addTeamPlacement,
    deleteTeamPlacement,
    renameTeamPlacement,
    notificationPreferences,
    setNotificationPreference,
  } = useDataStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  // Team Members tab: live filter by name or job title.
  const [memberSearch, setMemberSearch] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [editingJobTitle, setEditingJobTitle] = useState(false);
  const [jobTitleDraft, setJobTitleDraft] = useState('');
  const [editingBirthday, setEditingBirthday] = useState(false);
  const [birthdayDraft, setBirthdayDraft] = useState<string | null>(null);
  // Which member's birthday an admin is editing on the Team Members tab.
  const [editingBirthdayMemberId, setEditingBirthdayMemberId] = useState<string | null>(null);
  const [memberBirthdayDraft, setMemberBirthdayDraft] = useState<string | null>(null);
  const [editingPlacementId, setEditingPlacementId] = useState<string | null>(null);
  const [placementDraft, setPlacementDraft] = useState('');
  const [newPlacementName, setNewPlacementName] = useState('');
  const [selectedContentTeamId, setSelectedContentTeamId] = useState<string>('');
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeDraft, setTypeDraft] = useState('');
  const [newTypeName, setNewTypeName] = useState('');
  const [pendingConversionTeamIds, setPendingConversionTeamIds] = useState<Record<string, string[]>>({});
  const isRelatedOnly = currentUser?.accessScope === 'related_only';

  // Telegram linking state
  const [telegramLink, setTelegramLink] = useState<TelegramLink | null>(null);
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [telegramCode, setTelegramCode] = useState<string | null>(null);
  // Code an admin just issued for another member, keyed by profile id.
  const [issuedCodes, setIssuedCodes] = useState<Record<string, string>>({});

  const loadTelegramLink = useCallback(async () => {
    if (!currentUser) return;
    try {
      const link = await fetchTelegramLink(currentUser.id);
      setTelegramLink(link);
      setTelegramCode(link?.linkCode || null);
    } catch {
      // Non-critical
    }
  }, [currentUser]);

  useEffect(() => {
    if (isSettingsModalOpen && activeSettingsTab === 'Notifications') {
      loadTelegramLink();
    }
  }, [isSettingsModalOpen, activeSettingsTab, loadTelegramLink]);

  // Auto-select first team when Content tab opens
  const nonArchivedTeams = teams.filter((t) => !t.archived);
  useEffect(() => {
    if (
      isSettingsModalOpen &&
      activeSettingsTab === 'Content' &&
      !selectedContentTeamId &&
      nonArchivedTeams.length > 0
    ) {
      setSelectedContentTeamId(nonArchivedTeams[0].id);
    }
  }, [isSettingsModalOpen, activeSettingsTab, selectedContentTeamId, nonArchivedTeams]);

  const generateTelegramCode = async () => {
    if (!currentUser) return;
    setTelegramLoading(true);
    try {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(3)))
        .map((b) => b.toString(36).toUpperCase().padStart(2, '0'))
        .join('')
        .slice(0, 6);
      const link = await upsertTelegramLinkCode(currentUser.id, code);
      setTelegramLink(link);
      setTelegramCode(code);
      toast.success('Code generated');
    } catch {
      toast.error('Failed to generate code');
    } finally {
      setTelegramLoading(false);
    }
  };

  const unlinkTelegram = async () => {
    if (!currentUser) return;
    setTelegramLoading(true);
    try {
      await deleteTelegramLink(currentUser.id);
      setTelegramLink(null);
      setTelegramCode(null);
      toast.success('Telegram unlinked');
    } catch {
      toast.error('Failed to unlink');
    } finally {
      setTelegramLoading(false);
    }
  };

  const handleChangeAvatar = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be under 10 MB');
      return;
    }

    setUploading(true);
    try {
      const publicUrl = await uploadAvatar(currentUser.id, file);
      updateMemberAvatar(currentUser.id, publicUrl);
      setCurrentUser({ ...currentUser, avatar: publicUrl });
      toast.success('Avatar updated');
    } catch {
      toast.error('Failed to upload avatar');
    } finally {
      setUploading(false);
      // Reset so re-selecting the same file triggers onChange
      e.target.value = '';
    }
  };

  const renderSettingsContent = () => {
    if (!currentUser) return null;
    const effectiveTab =
      isRelatedOnly && !['My Profile', 'Appearance', 'Notifications'].includes(activeSettingsTab)
        ? 'My Profile'
        : activeSettingsTab;
    switch (effectiveTab) {
      case 'My Profile': {
        const myAbsenceStats = calculateAbsenceStats(currentUser.id, absences);
        return (
          <div className="space-y-6">
            <div className="flex items-start gap-4 md:gap-5 border-b border-zinc-100 dark:border-zinc-800 pb-6">
              <div className="relative group flex-shrink-0">
                <Avatar src={currentUser.avatar} alt={currentUser.name} size="lg" className="!w-20 !h-20" />
                {/* Desktop: full-overlay hover affordance */}
                <button
                  onClick={handleChangeAvatar}
                  disabled={uploading}
                  className="hidden md:flex absolute inset-0 items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  aria-label="Change avatar"
                >
                  {uploading ? (
                    <Loader2 size={18} className="text-white animate-spin" />
                  ) : (
                    <Pencil size={18} className="text-white" />
                  )}
                </button>
                {/* Mobile: small corner badge so the avatar stays visible */}
                <button
                  onClick={handleChangeAvatar}
                  disabled={uploading}
                  className="md:hidden absolute -bottom-0.5 -right-0.5 w-8 h-8 flex items-center justify-center bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-full border-2 border-white dark:border-zinc-900 shadow-sm"
                  aria-label="Change avatar"
                >
                  {uploading ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelected}
                />
              </div>
              <div className="flex-1 min-w-0 pt-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {editingName ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = nameDraft.trim();
                        if (trimmed && trimmed !== currentUser.name) {
                          updateMemberName(currentUser.id, trimmed);
                          setCurrentUser({ ...currentUser, name: trimmed });
                          toast.success('Name updated');
                        }
                        setEditingName(false);
                      }}
                    >
                      <input
                        autoFocus
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        className="text-lg font-semibold bg-zinc-100 dark:bg-zinc-800 rounded px-2 py-0.5 outline-none focus:ring-2 focus:ring-blue-500 w-48"
                      />
                      <button type="submit" className="text-emerald-500 hover:text-emerald-600">
                        <Check size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingName(false)}
                        className="text-zinc-400 hover:text-zinc-600"
                      >
                        <X size={16} />
                      </button>
                    </form>
                  ) : (
                    <h3
                      className="text-lg font-semibold group flex items-center gap-1.5 cursor-pointer"
                      onClick={() => {
                        setNameDraft(currentUser.name);
                        setEditingName(true);
                      }}
                    >
                      {currentUser.name}
                      <Pencil
                        size={14}
                        className="text-zinc-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      />
                    </h3>
                  )}
                  <span className="text-xs text-zinc-400 dark:text-zinc-500 font-medium capitalize">
                    {currentUser.role === 'admin' ? 'Admin' : currentUser.role === 'editor' ? 'Editor' : 'User'}
                  </span>
                </div>
                {editingJobTitle ? (
                  <form
                    className="flex items-center gap-1.5 mt-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = jobTitleDraft.trim();
                      if (trimmed !== currentUser.jobTitle) {
                        updateMemberJobTitle(currentUser.id, trimmed);
                        setCurrentUser({ ...currentUser, jobTitle: trimmed });
                        toast.success('Job title updated');
                      }
                      setEditingJobTitle(false);
                    }}
                  >
                    <input
                      autoFocus
                      value={jobTitleDraft}
                      onChange={(e) => setJobTitleDraft(e.target.value)}
                      className="text-sm bg-zinc-100 dark:bg-zinc-800 rounded px-2 py-0.5 outline-none focus:ring-2 focus:ring-blue-500 w-48 text-zinc-600 dark:text-zinc-400"
                    />
                    <button type="submit" className="text-emerald-500 hover:text-emerald-600">
                      <Check size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingJobTitle(false)}
                      className="text-zinc-400 hover:text-zinc-600"
                    >
                      <X size={16} />
                    </button>
                  </form>
                ) : (
                  <p
                    className="text-zinc-500 text-sm group flex items-center gap-1.5 cursor-pointer mt-1"
                    onClick={() => {
                      setJobTitleDraft(currentUser.jobTitle || '');
                      setEditingJobTitle(true);
                    }}
                  >
                    {currentUser.jobTitle || 'Add job title...'}
                    <Pencil
                      size={12}
                      className="text-zinc-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                    />
                  </p>
                )}
                {/* External collaborators never see the schedule the highlight
                    lives on, so asking them for a birthday would collect a date
                    nobody in the app would ever look at. */}
                {!isRelatedOnly &&
                  (editingBirthday ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <BirthdayInput value={birthdayDraft} onChange={setBirthdayDraft} />
                      <button
                        type="button"
                        aria-label="Save birthday"
                        disabled={!birthdayDraft}
                        onClick={() => {
                          if (!birthdayDraft) return;
                          updateMemberBirthday(currentUser.id, birthdayDraft);
                          setCurrentUser({ ...currentUser, birthday: birthdayDraft });
                          setEditingBirthday(false);
                          toast.success('Birthday updated');
                        }}
                        className="text-emerald-500 hover:text-emerald-600 disabled:opacity-40 disabled:hover:text-emerald-500"
                      >
                        <Check size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label="Cancel"
                        onClick={() => setEditingBirthday(false)}
                        className="text-zinc-400 hover:text-zinc-600"
                      >
                        <X size={16} />
                      </button>
                      {currentUser.birthday && (
                        <button
                          type="button"
                          onClick={() => {
                            updateMemberBirthday(currentUser.id, null);
                            setCurrentUser({ ...currentUser, birthday: null });
                            setEditingBirthday(false);
                            toast.success('Birthday removed');
                          }}
                          className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ) : (
                    <p
                      className="group mt-1 flex cursor-pointer items-center gap-1.5 text-sm text-zinc-500"
                      onClick={() => {
                        setBirthdayDraft(currentUser.birthday || null);
                        setEditingBirthday(true);
                      }}
                    >
                      <Cake size={13} className="flex-shrink-0 text-fuchsia-500 dark:text-fuchsia-400" />
                      {formatBirthday(currentUser.birthday) || 'Add birthday...'}
                      <Pencil
                        size={12}
                        className="text-zinc-400 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100"
                      />
                    </p>
                  ))}
              </div>
            </div>
            {!isRelatedOnly && (
              <p className="text-xs text-zinc-400 dark:text-zinc-500">
                Your birthday is outlined on the team schedule. Sharing the year is optional — leave it out and only the
                day and month are stored.
              </p>
            )}
            {!isRelatedOnly && (
              <div className="space-y-2">
                <Label variant="section">My Absences</Label>
                <AbsenceStatsCard stats={myAbsenceStats} />
              </div>
            )}
          </div>
        );
      }
      case 'Notifications': {
        const isLinked = telegramLink?.chatId != null;
        const showAdminCategories = isAdmin(currentUser.role);
        const categoryRows = getNotificationCategoryRows(currentUser.accessScope, showAdminCategories);
        const channels: { channel: NotificationChannel; label: string }[] = [
          { channel: 'in_app', label: 'In-app' },
          { channel: 'telegram', label: 'Telegram' },
          { channel: 'email', label: 'Email' },
        ];
        const isEnabled = (category: NotificationCategory, channel: NotificationChannel): boolean => {
          const row = notificationPreferences.find(
            (p) => p.userId === currentUser.id && p.category === category && p.channel === channel,
          );
          return row ? row.enabled : true;
        };

        return (
          <div className="space-y-4">
            <div className="p-4 border border-zinc-200 dark:border-zinc-700 rounded-lg space-y-3">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Send size={16} className="text-[#0088cc]" />
                  <span className="text-sm font-medium">Telegram</span>
                </div>
                {isLinked && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-400 px-2 py-1 rounded-full">
                    <CheckCircle2 size={12} /> Connected
                  </span>
                )}
              </div>

              {isLinked ? (
                <div className="flex items-center justify-between pt-1">
                  <p className="text-xs text-zinc-500">Notifications are being sent to your Telegram.</p>
                  <button
                    onClick={unlinkTelegram}
                    disabled={telegramLoading}
                    className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 disabled:opacity-50"
                  >
                    {telegramLoading ? <Loader2 size={12} className="animate-spin" /> : <Unlink size={12} />}
                    Unlink
                  </button>
                </div>
              ) : telegramCode ? (
                <div className="space-y-3 pt-1">
                  <a
                    href={`https://t.me/${TELEGRAM_BOT_USERNAME}?start=${telegramCode}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 bg-[#0088cc] hover:bg-[#0077b5] text-white text-sm font-medium rounded transition-colors flex items-center justify-center gap-2"
                  >
                    <Send size={14} /> Connect in Telegram
                  </a>
                  <p className="text-xs text-zinc-500 text-center">
                    Click the button above, then press <b>Start</b> in Telegram to link.
                  </p>
                </div>
              ) : (
                <div className="pt-1">
                  <p className="text-xs text-zinc-500 mb-3">
                    Link your Telegram account to receive notifications as messages.
                  </p>
                  <button
                    onClick={generateTelegramCode}
                    disabled={telegramLoading}
                    className="w-full py-2 bg-[#0088cc] hover:bg-[#0077b5] text-white text-sm font-medium rounded transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {telegramLoading && <Loader2 size={14} className="animate-spin" />}
                    Generate Code
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label variant="section">Your Notifications</Label>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {isRelatedOnly
                  ? 'Choose which channels deliver each category.'
                  : 'Choose which channels deliver each category. Schedule edits (admin shift/absence changes) are always in-app only.'}
              </p>
              <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-800/50 text-left">
                      <th className="px-3 py-2 font-medium text-zinc-500 dark:text-zinc-400">Category</th>
                      {channels.map((c) => (
                        <th
                          key={c.channel}
                          className="px-3 py-2 font-medium text-zinc-500 dark:text-zinc-400 text-center w-24"
                        >
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {categoryRows.map(({ category, label, description }) => (
                      <tr key={category}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{label}</div>
                          <div className="text-zinc-500 dark:text-zinc-400">{description}</div>
                        </td>
                        {channels.map((c) => (
                          <td key={c.channel} className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              aria-label={`${label} via ${c.label}`}
                              checked={isEnabled(category, c.channel)}
                              onChange={(e) =>
                                setNotificationPreference(currentUser.id, category, c.channel, e.target.checked)
                              }
                              className="rounded border-zinc-300 dark:border-zinc-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!isLinked && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  <Mail size={12} className="inline -mt-0.5 mr-1 text-zinc-400" />
                  Link Telegram above to actually receive Telegram notifications.
                </p>
              )}
            </div>
          </div>
        );
      }
      case 'Team Members': {
        const memberQuery = memberSearch.trim().toLowerCase();
        const visibleMembers = memberQuery
          ? members.filter(
              (m) =>
                m.name.toLowerCase().includes(memberQuery) || (m.jobTitle || '').toLowerCase().includes(memberQuery),
            )
          : members;
        return (
          <div>
            <div className="relative mb-3">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                name="member-search"
                enterKeyHint="search"
                placeholder="Search people..."
                aria-label="Search team members"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                {...noAutofillProps}
                className="w-full h-9 sm:h-8 pl-8 pr-8 text-sm rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {memberSearch && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setMemberSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X size={12} />
                </button>
              )}
            </div>
            {memberQuery && visibleMembers.length === 0 && (
              <p className="py-6 text-center text-sm text-zinc-400">No people match "{memberSearch.trim()}".</p>
            )}
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              <div
                className={`hidden text-[0.625rem] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 ${MEMBER_ROW} ${isAdmin(currentUser.role) ? MEMBER_COLUMNS_ADMIN : MEMBER_COLUMNS_BASIC}`}
              >
                <div className={MEMBER_CELL}>Member</div>
                {isAdmin(currentUser.role) && (
                  <>
                    <div className={MEMBER_CELL}>Teams</div>
                    <div className={MEMBER_CELL}>Access</div>
                  </>
                )}
                <div className={MEMBER_CELL}>Role</div>
                {isAdmin(currentUser.role) && (
                  <>
                    <div className={MEMBER_CELL}>Telegram</div>
                    <div className={MEMBER_CELL} />
                  </>
                )}
              </div>
              {visibleMembers.map((m) => {
                const isMe = m.id === currentUser.id;
                const canManage = isAdmin(currentUser.role);
                const roleOptions = [
                  { value: 'admin', label: 'Admin' },
                  { value: 'editor', label: 'Editor' },
                  { value: 'user', label: 'User' },
                ];
                // Hidden teams are still valid assignment targets — "hidden" only
                // removes them from the workspace navigation, not from member/team
                // management or the schedule. Archived teams are excluded.
                const teamOptions = teams.filter((t) => !t.archived).map((t) => ({ value: t.id, label: t.name }));
                const roleLabel = m.role === 'admin' ? 'Admin' : m.role === 'editor' ? 'Editor' : 'User';
                const selectedTeamIds =
                  m.accessScope === 'related_only' ? pendingConversionTeamIds[m.id] || [] : m.teamIds;
                const canSetBirthday = canManage && m.accessScope !== 'related_only';
                const birthdayLabel = formatBirthday(m.birthday);
                return (
                  <div key={m.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
                    <div
                      className={`flex flex-col gap-2 px-3 py-2.5 lg:p-0 ${MEMBER_ROW} ${canManage ? MEMBER_COLUMNS_ADMIN : MEMBER_COLUMNS_BASIC}`}
                    >
                      <div className={`flex gap-3 ${MEMBER_CELL}`}>
                        <Avatar src={m.avatar} alt={m.name} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {m.name}
                            {isMe && <span className="text-zinc-400 font-normal ml-1">(you)</span>}
                          </p>
                          {m.jobTitle && <p className="text-xs text-zinc-500 truncate">{m.jobTitle}</p>}
                          {/* Birthdays sit with the name rather than with the
                            access controls: everyone reads them, only admins
                            edit them, and the control strip is already full. */}
                          {canSetBirthday ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBirthdayMemberId(editingBirthdayMemberId === m.id ? null : m.id);
                                setMemberBirthdayDraft(m.birthday || null);
                              }}
                              className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                            >
                              <Cake size={11} className="flex-shrink-0 text-fuchsia-500 dark:text-fuchsia-400" />
                              {birthdayLabel || 'Add birthday'}
                            </button>
                          ) : (
                            birthdayLabel && (
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
                                <Cake size={11} className="flex-shrink-0 text-fuchsia-500 dark:text-fuchsia-400" />
                                {birthdayLabel}
                              </p>
                            )
                          )}
                        </div>
                      </div>
                      {/* lg:contents lifts the cells below into the row's grid. */}
                      <div className="flex flex-wrap items-center gap-2 lg:contents">
                        {canManage ? (
                          <>
                            <div
                              className={`w-full sm:w-auto sm:min-w-[180px] sm:max-w-[260px] lg:w-auto lg:min-w-0 lg:max-w-none ${MEMBER_CELL}`}
                            >
                              <MultiSelect
                                compact
                                icon={Users}
                                label=""
                                options={teamOptions}
                                selected={selectedTeamIds}
                                onChange={(next) => {
                                  if (m.accessScope === 'related_only') {
                                    setPendingConversionTeamIds((current) => ({ ...current, [m.id]: next }));
                                    return;
                                  }
                                  const prev = m.teamIds;
                                  updateMemberTeams(m.id, next);
                                  if (isMe) {
                                    setCurrentUser({ ...currentUser, teamId: next[0] || '', teamIds: next });
                                  }
                                  // Surface what actually changed so admins get clear feedback
                                  const added = next.filter((id) => !prev.includes(id));
                                  const removed = prev.filter((id) => !next.includes(id));
                                  if (added.length > 0) {
                                    const names = added
                                      .map((id) => teams.find((t) => t.id === id)?.name || '')
                                      .join(', ');
                                    toast.success(`${m.name} added to ${names}`);
                                  } else if (removed.length > 0) {
                                    const names = removed
                                      .map((id) => teams.find((t) => t.id === id)?.name || '')
                                      .join(', ');
                                    toast.success(`${m.name} removed from ${names}`);
                                  }
                                }}
                                placeholder={
                                  m.accessScope === 'related_only' ? 'Select team to make internal' : 'No teams'
                                }
                                searchable
                              />
                            </div>
                            {isMe && (
                              <>
                                <div className={`hidden ${MEMBER_CELL}`} />
                                <div className={`flex ${MEMBER_CELL}`}>
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500 font-medium">
                                    {roleLabel}
                                  </span>
                                </div>
                                <div className={`hidden ${MEMBER_CELL}`} />
                                <div className={`hidden ${MEMBER_CELL}`} />
                              </>
                            )}
                            {!isMe && (
                              <>
                                <div className={`flex ${MEMBER_CELL}`}>
                                  <CustomSelect
                                    compact
                                    value={m.accessScope || 'full'}
                                    onChange={(newAccessScope) => {
                                      if (newAccessScope === 'related_only') {
                                        void updateMemberAccess(m.id, 'related_only', [], 'user')
                                          .then(() => {
                                            setPendingConversionTeamIds((current) => ({ ...current, [m.id]: [] }));
                                            toast.success(`${m.name} is now an external collaborator`);
                                          })
                                          .catch(() => undefined);
                                        return;
                                      }
                                      if (selectedTeamIds.length === 0) {
                                        toast.error('Select at least one team before making this member internal');
                                        return;
                                      }
                                      void updateMemberAccess(m.id, 'full', selectedTeamIds, m.role)
                                        .then(() => {
                                          setPendingConversionTeamIds((current) => ({ ...current, [m.id]: [] }));
                                          toast.success(`${m.name} is now an internal member`);
                                        })
                                        .catch(() => undefined);
                                    }}
                                    options={[
                                      { value: 'full', label: 'Internal member' },
                                      { value: 'related_only', label: 'External collaborator' },
                                    ]}
                                    renderValue={(v) => (
                                      <span className="flex items-center gap-1 text-xs">
                                        {v === 'related_only' ? 'External' : 'Internal'}
                                        <ChevronDown size={12} className="text-zinc-400" />
                                      </span>
                                    )}
                                    dropdownMinWidth={170}
                                    className="w-auto"
                                  />
                                </div>
                                <div className={`flex ${MEMBER_CELL}`}>
                                  {m.accessScope === 'related_only' ? (
                                    <span className="text-xs text-zinc-400 dark:text-zinc-500 font-medium">User</span>
                                  ) : (
                                    <CustomSelect
                                      compact
                                      value={m.role}
                                      onChange={(newRole) => {
                                        updateMemberRole(m.id, newRole as UserRole);
                                        toast.success(
                                          `${m.name} is now ${newRole === 'admin' ? 'Admin' : newRole === 'editor' ? 'Editor' : 'User'}`,
                                        );
                                      }}
                                      options={roleOptions}
                                      renderValue={(v) => (
                                        <span className="flex items-center gap-1 text-xs">
                                          {v === 'admin' ? 'Admin' : v === 'editor' ? 'Editor' : 'User'}
                                          <ChevronDown size={12} className="text-zinc-400" />
                                        </span>
                                      )}
                                      dropdownMinWidth={110}
                                      className="w-auto"
                                    />
                                  )}
                                </div>
                                <div className={`flex flex-wrap gap-x-2 gap-y-1 ${MEMBER_CELL}`}>
                                  {/* Most people never open Settings, so they can never
                                  link Telegram themselves — and without a link the
                                  Mini App cannot map them to a profile at all. */}
                                  <button
                                    type="button"
                                    aria-label={`Telegram link code for ${m.name}`}
                                    onClick={async () => {
                                      try {
                                        const code = await adminGenerateTelegramLinkCode(m.id);
                                        setIssuedCodes((previous) => ({ ...previous, [m.id]: code }));
                                      } catch {
                                        toast.error('Could not issue a link code');
                                      }
                                    }}
                                    className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                                  >
                                    <Send size={13} />
                                    {issuedCodes[m.id] ? issuedCodes[m.id] : 'Link code'}
                                  </button>
                                  {issuedCodes[m.id] && (
                                    <a
                                      href={`https://t.me/${TELEGRAM_BOT_USERNAME}?start=${issuedCodes[m.id]}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                    >
                                      Send link
                                    </a>
                                  )}
                                </div>
                                <div className={`flex ${MEMBER_CELL}`}>
                                  {/* Was a bare zinc-400 label that read as disabled text and
                                  gave a tap target under 20px tall on a phone. */}
                                  <button
                                    type="button"
                                    aria-label={`Remove ${m.name}`}
                                    onClick={() => {
                                      if (confirm(`Remove ${m.name} from the team?`)) {
                                        removeMember(m.id, currentUser.id);
                                      }
                                    }}
                                    className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 dark:border-zinc-700 dark:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-900/20"
                                  >
                                    <UserMinus size={13} />
                                    Remove
                                  </button>
                                </div>
                              </>
                            )}
                          </>
                        ) : (
                          <div className={`flex ${MEMBER_CELL}`}>
                            <span className="text-xs text-zinc-400 dark:text-zinc-500 font-medium">{roleLabel}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {editingBirthdayMemberId === m.id && (
                      <div className="mx-3 mb-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-800/50">
                        <BirthdayInput key={m.id} value={memberBirthdayDraft} onChange={setMemberBirthdayDraft} />
                        <button
                          type="button"
                          disabled={!memberBirthdayDraft}
                          onClick={() => {
                            if (!memberBirthdayDraft) return;
                            updateMemberBirthday(m.id, memberBirthdayDraft);
                            if (isMe) setCurrentUser({ ...currentUser, birthday: memberBirthdayDraft });
                            setEditingBirthdayMemberId(null);
                            toast.success(`Birthday saved for ${m.name}`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                        >
                          <Check size={13} />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBirthdayMemberId(null)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          Cancel
                        </button>
                        {m.birthday && (
                          <button
                            type="button"
                            onClick={() => {
                              updateMemberBirthday(m.id, null);
                              if (isMe) setCurrentUser({ ...currentUser, birthday: null });
                              setEditingBirthdayMemberId(null);
                              toast.success(`Birthday removed for ${m.name}`);
                            }}
                            className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {isAdmin(currentUser.role) && (
              <button
                onClick={() => setIsInviteModalOpen(true)}
                className="w-full py-2 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors mt-3"
              >
                + Invite Member
              </button>
            )}
          </div>
        );
      }
      case 'Logs History':
        return <LogsHistoryTab logs={logs} members={members} />;
      case 'Content': {
        const currentTypes = selectedContentTeamId ? teamTypes[selectedContentTeamId] || [] : [];
        const currentPlacements = selectedContentTeamId ? teamPlacements[selectedContentTeamId] || [] : [];
        return (
          <div className="space-y-5">
            {/* Team selector */}
            <div>
              <Label variant="section">Team</Label>
              <CustomSelect
                value={selectedContentTeamId}
                onChange={(id) => {
                  setSelectedContentTeamId(id);
                  setEditingTypeId(null);
                  setEditingPlacementId(null);
                }}
                placeholder="Select team..."
                options={nonArchivedTeams.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>

            {selectedContentTeamId && (
              <>
                {/* Content Types section */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Label variant="section" className="!mb-0">
                      Content Types
                    </Label>
                    <span className="text-xs text-zinc-400">{currentTypes.length}</span>
                  </div>
                  <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800">
                    {currentTypes.map((t) => (
                      <div
                        key={t}
                        className="flex items-center justify-between px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors group"
                      >
                        {editingTypeId === t ? (
                          <form
                            className="flex items-center gap-1.5 flex-1"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = typeDraft.trim();
                              if (trimmed && trimmed !== t) {
                                if (currentTypes.includes(trimmed)) {
                                  toast.error('Content type already exists');
                                  return;
                                }
                                renameType(selectedContentTeamId, t, trimmed);
                                toast.success('Content type renamed');
                              }
                              setEditingTypeId(null);
                            }}
                          >
                            <input
                              autoFocus
                              value={typeDraft}
                              onChange={(e) => setTypeDraft(e.target.value)}
                              className="flex-1 text-sm bg-zinc-100 dark:bg-zinc-800 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button type="submit" className="text-emerald-500 hover:text-emerald-600">
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTypeId(null)}
                              className="text-zinc-400 hover:text-zinc-600"
                            >
                              <X size={14} />
                            </button>
                          </form>
                        ) : (
                          <>
                            <span
                              className="text-sm cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors"
                              onClick={() => {
                                setEditingTypeId(t);
                                setTypeDraft(t);
                              }}
                            >
                              {t}
                            </span>
                            <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => {
                                  setEditingTypeId(t);
                                  setTypeDraft(t);
                                }}
                                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm(`Delete "${t}"?`)) {
                                    deleteType(selectedContentTeamId, t);
                                    toast.success('Content type deleted');
                                  }
                                }}
                                className="p-1 text-zinc-400 hover:text-red-500"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                    {currentTypes.length === 0 && (
                      <div className="px-3 py-4 text-sm text-zinc-400 text-center">No content types yet</div>
                    )}
                  </div>
                  <form
                    className="flex gap-2 mt-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = newTypeName.trim();
                      if (!trimmed) return;
                      if (currentTypes.includes(trimmed)) {
                        toast.error('Content type already exists');
                        return;
                      }
                      addType(selectedContentTeamId, trimmed);
                      setNewTypeName('');
                      toast.success('Content type added');
                    }}
                  >
                    <input
                      value={newTypeName}
                      onChange={(e) => setNewTypeName(e.target.value)}
                      placeholder="New content type..."
                      className="flex-1 text-sm bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={!newTypeName.trim()}
                      className="px-3 py-2 bg-black dark:bg-white text-white dark:text-black text-sm font-medium rounded-lg hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center gap-1.5"
                    >
                      <Plus size={14} /> Add
                    </button>
                  </form>
                </div>

                {/* Placements section */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Globe size={16} className="text-zinc-400" />
                    <Label variant="section" className="!mb-0">
                      Placements
                    </Label>
                    <span className="text-xs text-zinc-400">{currentPlacements.length}</span>
                  </div>
                  <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800">
                    {currentPlacements.map((p) => (
                      <div
                        key={p}
                        className="flex items-center justify-between px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors group"
                      >
                        {editingPlacementId === p ? (
                          <form
                            className="flex items-center gap-1.5 flex-1"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = placementDraft.trim();
                              if (trimmed && trimmed !== p) {
                                if (currentPlacements.includes(trimmed)) {
                                  toast.error('Placement already exists');
                                  return;
                                }
                                renameTeamPlacement(selectedContentTeamId, p, trimmed);
                                toast.success('Placement renamed');
                              }
                              setEditingPlacementId(null);
                            }}
                          >
                            <input
                              autoFocus
                              value={placementDraft}
                              onChange={(e) => setPlacementDraft(e.target.value)}
                              className="flex-1 text-sm bg-zinc-100 dark:bg-zinc-800 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button type="submit" className="text-emerald-500 hover:text-emerald-600">
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPlacementId(null)}
                              className="text-zinc-400 hover:text-zinc-600"
                            >
                              <X size={14} />
                            </button>
                          </form>
                        ) : (
                          <>
                            <span
                              className="text-sm cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors"
                              onClick={() => {
                                setEditingPlacementId(p);
                                setPlacementDraft(p);
                              }}
                            >
                              {p}
                            </span>
                            <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => {
                                  setEditingPlacementId(p);
                                  setPlacementDraft(p);
                                }}
                                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm(`Delete "${p}"? It will be removed from this team.`)) {
                                    deleteTeamPlacement(selectedContentTeamId, p);
                                    toast.success('Placement deleted');
                                  }
                                }}
                                className="p-1 text-zinc-400 hover:text-red-500"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                    {currentPlacements.length === 0 && (
                      <div className="px-3 py-4 text-sm text-zinc-400 text-center">No placements yet</div>
                    )}
                  </div>
                  <form
                    className="flex gap-2 mt-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = newPlacementName.trim();
                      if (!trimmed) return;
                      if (currentPlacements.includes(trimmed)) {
                        toast.error('Placement already exists');
                        return;
                      }
                      addTeamPlacement(selectedContentTeamId, trimmed);
                      // Also add to global placements for task persistence
                      if (!allPlacements.includes(trimmed)) addPlacement(trimmed);
                      setNewPlacementName('');
                      toast.success('Placement added');
                    }}
                  >
                    <input
                      value={newPlacementName}
                      onChange={(e) => setNewPlacementName(e.target.value)}
                      placeholder="New placement..."
                      className="flex-1 text-sm bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={!newPlacementName.trim()}
                      className="px-3 py-2 bg-black dark:bg-white text-white dark:text-black text-sm font-medium rounded-lg hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center gap-1.5"
                    >
                      <Plus size={14} /> Add
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        );
      }
      case 'Appearance':
        return <AppearanceSettings />;
      default:
        return null;
    }
  };

  const tabs = getSettingsTabs(currentUser?.accessScope, currentUser?.role);
  const displayedActiveTab = tabs.includes(activeSettingsTab) ? activeSettingsTab : 'My Profile';

  return (
    <Modal isOpen={isSettingsModalOpen} onClose={() => setIsSettingsModalOpen(false)} title="Settings" size="xl">
      <div className="flex flex-col md:flex-row md:gap-6 md:h-[560px]">
        {/* Mobile: horizontal scrollable tab strip */}
        <div className="md:hidden -mx-4 px-4 mb-4 border-b border-zinc-100 dark:border-zinc-800 overflow-x-auto">
          <div className="flex gap-1 whitespace-nowrap pb-2">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveSettingsTab(tab)}
                className={`px-3 py-2 rounded-md text-sm font-medium transition-colors flex-shrink-0 ${displayedActiveTab === tab ? 'bg-zinc-100 dark:bg-zinc-800 text-black dark:text-white' : 'text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'}`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        {/* Desktop: vertical sidebar */}
        <div className="hidden md:block w-48 border-r border-zinc-100 dark:border-zinc-800 pr-4 space-y-1 shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveSettingsTab(tab)}
              className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors ${displayedActiveTab === tab ? 'bg-zinc-100 dark:bg-zinc-800 text-black dark:text-white' : 'text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'}`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="flex-1 md:overflow-y-auto min-w-0">{renderSettingsContent()}</div>
      </div>
    </Modal>
  );
};
