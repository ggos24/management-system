import { supabase } from './supabase';
import {
  Task,
  TaskSubtask,
  Team,
  Member,
  Absence,
  Shift,
  LogEntry,
  CustomProperty,
  Notification,
  NotificationCategory,
  NotificationChannel,
  NotificationPreference,
  TaskComment,
  TaskActivity,
  TaskTeamLink,
  TeamHiddenColumn,
  TeamPersonFieldConfig,
  PersonFieldKey,
  Doc,
  DocSection,
  TeamStatus,
  StatusCategory,
  AccessScope,
  UserRole,
  Ticket,
  TicketComment,
  TicketStatus,
  TicketAttachment,
  TaskAccessContext,
  EquipmentItem,
  EquipmentCheckout,
  EquipmentVerification,
  Accreditation,
  Subscription,
  SubscriptionPayment,
} from '../types';
import { toDateOnly } from './utils';

// === Mappers ===

function mapProfile(row: any, teamIds: string[] = [], scheduleSortOrders: Record<string, number> = {}): Member {
  const primaryTeamId = row.team_id || '';
  // Ensure the primary team (profiles.team_id) sorts first in teamIds if both are present
  const ordered = primaryTeamId ? [primaryTeamId, ...teamIds.filter((id) => id !== primaryTeamId)] : teamIds.slice();
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    accessScope: row.access_scope || 'full',
    jobTitle: row.job_title || '',
    birthday: row.birthday || null,
    avatar: row.avatar || '',
    teamId: primaryTeamId,
    teamIds: ordered,
    status: row.status || 'active',
    scheduleSortOrders,
  };
}

function mapNotificationPreference(row: any): NotificationPreference {
  return {
    userId: row.user_id,
    category: row.category,
    channel: row.channel,
    enabled: row.enabled,
  };
}

function mapTeam(row: any): Team {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon || 'Hash',
    scheduleType: row.schedule_type || 'shift-based',
    hidden: row.hidden || false,
    archived: row.archived || false,
    adminOnly: row.admin_only || false,
    rapidResponse: row.rapid_response || false,
    sortOrder: row.sort_order || 0,
  };
}

function mapTask(row: any, assigneeIds: string[], placements: string[]): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    teamId: row.team_id,
    statusId: row.status_id ?? null,
    priority: row.priority || 'medium',
    startDate: row.start_date ? toDateOnly(row.start_date) : null,
    dueDate: toDateOnly(row.due_date),
    doneDate: row.done_date ? toDateOnly(row.done_date) : null,
    assigneeIds,
    placements,
    links: row.links || [],
    contentInfo: {
      type: row.content_type || '',
      editorIds: row.editor_ids || [],
      designerIds: row.designer_ids || [],
      notes: row.notes || '',
      files: row.files || [],
    },
    customFieldValues: row.custom_field_values || {},
    sortOrder: row.sort_order ?? 0,
    createdAt: row.created_at || undefined,
    deletedAt: row.deleted_at || null,
    deletedBy: row.deleted_by || null,
  };
}

function mapAbsence(row: any): Absence {
  return {
    id: row.id,
    memberId: row.member_id,
    type: row.type,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status || 'pending',
    decidedBy: row.decided_by || null,
    decidedAt: row.decided_at || null,
    declineReason: row.decline_reason || null,
  };
}

function mapShift(row: any): Shift {
  return {
    id: row.id,
    memberId: row.member_id,
    teamId: row.team_id || '',
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    shiftType: row.shift_type || undefined,
  };
}

function mapLog(row: any): LogEntry {
  return {
    id: row.id,
    action: row.action,
    details: row.details || '',
    userId: row.user_id || '',
    timestamp: row.timestamp,
    entityType: row.entity_type || '',
  };
}

// === Fetch Functions ===

// PostgREST silently caps every select at the project's `max_rows` ceiling and
// returns the truncated set with NO error. Any bare `.select()` on a table that
// grows past that cap therefore loses rows invisibly (this is what wiped shifts
// from the schedule once the table crossed 1000 rows). `fetchAllPaged` walks the
// full result with `.range()` so the cap can never truncate a fetch again.
const PAGE_SIZE = 1000;

/**
 * Fetch every row of a select, paging past PostgREST's `max_rows` cap.
 *
 * Pass a *factory* that builds a fresh query each call — a PostgREST builder can
 * only be awaited once, so each page needs a new one. The query MUST be ordered
 * by a unique/stable key (e.g. the primary key); without a deterministic tiebreak
 * the `.range()` windows can skip or duplicate rows at page boundaries.
 *
 * Re-throws the PostgrestError exactly like every other fetch* in this file.
 */
async function fetchAllPaged<T = any>(queryFactory: () => any): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await queryFactory().range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data || []) as T[];
    all.push(...page);
    if (page.length < PAGE_SIZE) break; // a short page means we've read the last one
  }
  return all;
}

export async function fetchMembers(): Promise<Member[]> {
  const [{ data: profileRows, error: profileError }, { data: memberRows, error: memberError }] = await Promise.all([
    supabase.from('profiles').select('id, name, role, access_scope, job_title, birthday, avatar, team_id, status'),
    supabase.from('team_members').select('profile_id, team_id, is_primary, sort_order'),
  ]);
  if (profileError) throw profileError;
  if (memberError) throw memberError;

  // Build profile_id -> teamIds[] (primary first) and profile_id -> { team_id: sort_order }
  const teamsByProfile = new Map<string, string[]>();
  const ordersByProfile = new Map<string, Record<string, number>>();
  for (const row of memberRows || []) {
    const list = teamsByProfile.get(row.profile_id) || [];
    if (row.is_primary) list.unshift(row.team_id);
    else list.push(row.team_id);
    teamsByProfile.set(row.profile_id, list);

    const orders = ordersByProfile.get(row.profile_id) || {};
    orders[row.team_id] = row.sort_order ?? 0;
    ordersByProfile.set(row.profile_id, orders);
  }

  return (profileRows || []).map((row) =>
    mapProfile(row, teamsByProfile.get(row.id) || [], ordersByProfile.get(row.id) || {}),
  );
}

export async function fetchTeams(): Promise<Team[]> {
  const { data, error } = await supabase.from('teams').select('*').order('sort_order');
  if (error) throw error;
  return (data || []).map(mapTeam);
}

/** Safe participant directory for related-only accounts. Full accounts may use fetchMembers(). */
export async function fetchVisibleMembers(): Promise<Member[]> {
  const { data, error } = await supabase.rpc('get_visible_profile_summaries');
  if (error) throw error;
  return (data || []).map((row: any) =>
    mapProfile(
      {
        ...row,
        role: row.role || 'user',
        access_scope: row.access_scope || 'full',
        status: row.status || 'active',
      },
      [],
      {},
    ),
  );
}

export async function fetchTaskAccessContexts(): Promise<TaskAccessContext[]> {
  const { data, error } = await supabase.rpc('get_my_task_access_contexts');
  if (error) throw error;
  return (data || []).map((row: any) => ({
    taskId: row.task_id,
    contextTeamId: row.context_team_id,
  }));
}

// Whether tasks.start_date exists yet (migration 20261013000000_task_start_date). Until it does,
// task writes leave the column out (an unknown column fails the whole save) and the UI hides the
// Start date field, so the client can ship before or after the migration is applied.
let taskStartDateColumn = false;

export function isTaskStartDateEnabled(): boolean {
  return taskStartDateColumn;
}

/** start_date for a task write — only once the column exists. */
function startDateField(task: Task): { start_date?: string | null } {
  return taskStartDateColumn ? { start_date: task.startDate ? toDateOnly(task.startDate) : null } : {};
}

async function detectTaskStartDateColumn(sampleRow: Record<string, unknown> | undefined) {
  if (sampleRow) {
    taskStartDateColumn = 'start_date' in sampleRow;
    return;
  }
  // No visible tasks to inspect: ask for the column directly. A missing column is a 400;
  // any failure keeps the feature off, which is always safe, and the next reload retries.
  const { error } = await supabase.from('tasks').select('start_date', { head: true }).limit(1);
  taskStartDateColumn = !error;
}

export async function fetchTasks(): Promise<Task[]> {
  // All three tables grow with content; page them so silent truncation can never
  // drop a task, an assignee link, or a placement chip. Each is ordered by its full
  // primary key (composite PKs included) so the `.range()` windows stay stable.
  const [taskRows, assigneeRows, placementRows] = await Promise.all([
    fetchAllPaged<any>(() => supabase.from('tasks').select('*').is('deleted_at', null).order('sort_order').order('id')),
    fetchAllPaged<any>(() =>
      supabase
        .from('task_assignees')
        .select('task_id, member_id, sort_order')
        .order('sort_order')
        .order('task_id')
        .order('member_id'),
    ),
    fetchAllPaged<any>(() =>
      supabase.from('task_placements').select('task_id, placements(name)').order('task_id').order('placement_id'),
    ),
  ]);

  // Group assignees and placements by task_id
  const assigneesByTask: Record<string, string[]> = {};
  for (const row of assigneeRows || []) {
    if (!assigneesByTask[row.task_id]) assigneesByTask[row.task_id] = [];
    assigneesByTask[row.task_id].push(row.member_id);
  }

  const placementsByTask: Record<string, string[]> = {};
  for (const row of placementRows || []) {
    if (!placementsByTask[row.task_id]) placementsByTask[row.task_id] = [];
    const placementName = (row as any).placements?.name;
    if (placementName) placementsByTask[row.task_id].push(placementName);
  }

  await detectTaskStartDateColumn(taskRows?.[0]);

  return (taskRows || []).map((row) => mapTask(row, assigneesByTask[row.id] || [], placementsByTask[row.id] || []));
}

function mapTaskSubtask(row: any): TaskSubtask {
  return {
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    assigneeId: row.assignee_id,
    createdAt: row.created_at,
    startDate: row.start_date,
    endDate: row.end_date,
    completed: row.completed,
  };
}

export async function fetchTaskSubtasks(): Promise<TaskSubtask[]> {
  const rows = await fetchAllPaged<any>(() =>
    supabase.from('task_subtasks').select('*').order('created_at').order('id'),
  );
  return rows.map(mapTaskSubtask);
}

export async function upsertTaskSubtask(subtask: TaskSubtask): Promise<TaskSubtask> {
  const { data, error } = await supabase
    .from('task_subtasks')
    .upsert({
      id: subtask.id,
      task_id: subtask.taskId,
      title: subtask.title.trim(),
      assignee_id: subtask.assigneeId,
      start_date: subtask.startDate,
      end_date: subtask.endDate,
    })
    .select('*')
    .single();
  if (error) throw error;
  return mapTaskSubtask(data);
}

export async function deleteTaskSubtask(id: string): Promise<void> {
  const { error } = await supabase.from('task_subtasks').delete().eq('id', id);
  if (error) throw error;
}

export async function setTaskSubtaskCompletion(id: string, completed: boolean): Promise<TaskSubtask> {
  const { data, error } = await supabase.rpc('set_task_subtask_completion', {
    p_subtask_id: id,
    p_completed: completed,
  });
  if (error) throw error;
  return mapTaskSubtask(data);
}

/** Fetch one task through RLS for deep links. Returns null when missing or unauthorized. */
export async function fetchTaskById(taskId: string, options?: { includeDeleted?: boolean }): Promise<Task | null> {
  const taskQuery = supabase.from('tasks').select('*').eq('id', taskId);
  const [{ data: taskRow, error: taskError }, { data: assigneeRows, error: assigneeError }, placementRows] =
    await Promise.all([
      (options?.includeDeleted ? taskQuery : taskQuery.is('deleted_at', null)).maybeSingle(),
      supabase.from('task_assignees').select('member_id, sort_order').eq('task_id', taskId).order('sort_order'),
      fetchAllPaged<any>(() =>
        supabase
          .from('task_placements')
          .select('task_id, placements(name)')
          .eq('task_id', taskId)
          .order('placement_id'),
      ),
    ]);
  if (taskError) throw taskError;
  if (assigneeError) throw assigneeError;
  if (!taskRow) return null;
  const placements = placementRows
    .map((row) => row.placements?.name)
    .filter((name): name is string => typeof name === 'string');
  return mapTask(
    taskRow,
    (assigneeRows || []).map((row) => row.member_id),
    placements,
  );
}

export async function fetchAbsences(): Promise<Absence[]> {
  // Grows monotonically with every absence request — paged so it never truncates.
  const rows = await fetchAllPaged(() => supabase.from('absences').select('*').order('id'));
  return rows.map(mapAbsence);
}

export async function fetchShifts(): Promise<Shift[]> {
  // Largest growing table (~one row per member/team/working-day). Order by the PK
  // so paging is stable; the order is otherwise irrelevant (consumers index by date).
  const rows = await fetchAllPaged(() => supabase.from('shifts').select('*').order('id'));
  return rows.map(mapShift);
}

export async function fetchLogs(): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data || []).map(mapLog);
}

function mapTeamStatus(row: any): TeamStatus {
  return {
    id: row.id,
    name: row.name,
    category: (row.category as StatusCategory) || 'active',
    sortOrder: row.sort_order ?? 0,
  };
}

export async function fetchTeamStatuses(): Promise<Record<string, TeamStatus[]>> {
  const { data, error } = await supabase
    .from('team_statuses')
    .select('id, team_id, name, category, sort_order')
    .order('sort_order');
  if (error) throw error;

  const result: Record<string, TeamStatus[]> = {};
  for (const row of data || []) {
    const key = row.team_id;
    if (!result[key]) result[key] = [];
    result[key].push(mapTeamStatus(row));
  }
  return result;
}

export async function setStatusCategory(statusId: string, category: StatusCategory) {
  const { error } = await supabase.from('team_statuses').update({ category }).eq('id', statusId);
  return { error };
}

export async function fetchTeamContentTypes(): Promise<Record<string, string[]>> {
  const { data, error } = await supabase.from('team_content_types').select('team_id, name');
  if (error) throw error;

  const result: Record<string, string[]> = {};
  for (const row of data || []) {
    const key = row.team_id;
    if (!result[key]) result[key] = [];
    result[key].push(row.name);
  }
  return result;
}

export async function fetchPermissions(): Promise<
  Record<string, { canCreate: boolean; canEdit: boolean; canDelete: boolean }>
> {
  const { data, error } = await supabase.from('permissions').select('*');
  if (error) throw error;

  const result: Record<string, { canCreate: boolean; canEdit: boolean; canDelete: boolean }> = {};
  for (const row of data || []) {
    result[row.member_id] = {
      canCreate: row.can_create,
      canEdit: row.can_edit,
      canDelete: row.can_delete,
    };
  }
  return result;
}

export async function fetchCustomProperties(): Promise<Record<string, CustomProperty[]>> {
  const { data, error } = await supabase.from('custom_properties').select('*').order('sort_order');
  if (error) throw error;

  const result: Record<string, CustomProperty[]> = {};
  for (const row of data || []) {
    const key = row.team_id;
    if (!result[key]) result[key] = [];
    result[key].push({
      id: row.id,
      name: row.name,
      type: row.type,
      options: row.options || [],
      optionColors: row.option_colors || {},
      sortOrder: row.sort_order ?? 0,
    });
  }
  return result;
}

export async function fetchTeamPlacements(): Promise<Record<string, string[]>> {
  const { data, error } = await supabase.from('team_placements').select('team_id, name').order('sort_order');
  if (error) throw error;

  const result: Record<string, string[]> = {};
  for (const row of data || []) {
    const key = row.team_id;
    if (!result[key]) result[key] = [];
    result[key].push(row.name);
  }
  return result;
}

export async function syncTeamPlacements(teamId: string, names: string[]) {
  await supabase.from('team_placements').delete().eq('team_id', teamId);

  if (names.length > 0) {
    const rows = names.map((name, index) => ({ team_id: teamId, name, sort_order: index }));
    const { error } = await supabase.from('team_placements').insert(rows);
    return { error };
  }
  return { error: null };
}

export async function fetchPlacements(): Promise<string[]> {
  const { data, error } = await supabase.from('placements').select('name').order('sort_order');
  if (error) throw error;
  return (data || []).map((r) => r.name);
}

export async function renamePlacement(oldName: string, newName: string): Promise<void> {
  const { error } = await supabase.from('placements').update({ name: newName }).eq('name', oldName);
  if (error) throw error;
}

export async function deletePlacement(name: string): Promise<void> {
  const { data: placement } = await supabase.from('placements').select('id').eq('name', name).single();
  if (placement) {
    await supabase.from('task_placements').delete().eq('placement_id', placement.id);
    const { error } = await supabase.from('placements').delete().eq('id', placement.id);
    if (error) throw error;
  }
}

export async function addPlacement(name: string): Promise<void> {
  const { error } = await supabase.from('placements').insert({ name });
  if (error) throw error;
}

// === Auth helpers ===

/**
 * The signed-in user's profile, or null when the account genuinely has none.
 *
 * A failed request throws instead of returning null: a network error at app
 * start used to surface as "No profile found for this account. Please contact
 * an administrator." with only a Sign Out button, for a profile that existed.
 */
export async function findProfileByAuthId(authUserId: string): Promise<Member | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('auth_user_id', authUserId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Hydrate teamIds + per-team schedule sort_order from the junction
  const { data: memberships, error: membershipsError } = await supabase
    .from('team_members')
    .select('team_id, is_primary, sort_order')
    .eq('profile_id', data.id);
  // Team membership drives what the user can see and edit; a profile that
  // silently came back without its teams would be worse than a retry.
  if (membershipsError) throw membershipsError;
  const teamIds: string[] = [];
  const orders: Record<string, number> = {};
  for (const row of memberships || []) {
    if (row.is_primary) teamIds.unshift(row.team_id);
    else teamIds.push(row.team_id);
    orders[row.team_id] = row.sort_order ?? 0;
  }
  return mapProfile(data, teamIds, orders);
}

// === Mutation Functions ===

export async function upsertTask(task: Task) {
  const row = {
    id: task.id || undefined,
    title: task.title,
    description: task.description,
    team_id: task.teamId,
    status_id: task.statusId,
    priority: task.priority,
    ...startDateField(task),
    due_date: task.dueDate ? toDateOnly(task.dueDate) : null,
    done_date: task.doneDate ? toDateOnly(task.doneDate) : null,
    content_type: task.contentInfo?.type || null,
    notes: task.contentInfo?.notes || null,
    editor_ids: task.contentInfo?.editorIds || [],
    designer_ids: task.contentInfo?.designerIds || [],
    links: task.links || [],
    files: task.contentInfo?.files || [],
    custom_field_values: task.customFieldValues || {},
    sort_order: task.sortOrder ?? 0,
  };

  const { data, error } = await supabase.from('tasks').upsert(row, { onConflict: 'id' }).select().single();

  return { data, error };
}

/** Atomically persist a task and its assignee/placement junction rows. */
export async function saveTaskWithRelations(task: Task) {
  const taskRow = {
    id: task.id || undefined,
    title: task.title,
    description: task.description,
    team_id: task.teamId,
    status_id: task.statusId,
    priority: task.priority,
    ...startDateField(task),
    due_date: task.dueDate ? toDateOnly(task.dueDate) : null,
    done_date: task.doneDate ? toDateOnly(task.doneDate) : null,
    content_type: task.contentInfo?.type || null,
    notes: task.contentInfo?.notes || null,
    editor_ids: task.contentInfo?.editorIds || [],
    designer_ids: task.contentInfo?.designerIds || [],
    links: task.links || [],
    files: task.contentInfo?.files || [],
    custom_field_values: task.customFieldValues || {},
    sort_order: task.sortOrder ?? 0,
  };
  const { data, error } = await supabase.rpc('save_task_with_relations', {
    p_task: taskRow,
    p_assignee_ids: task.assigneeIds,
    p_placement_names: task.placements,
  });
  if (error) throw error;
  return data;
}

/** Persist a new task and its draft subtasks in one database transaction. */
export async function saveTaskWithSubtasks(task: Task, subtasks: TaskSubtask[]) {
  const taskRow = {
    id: task.id,
    title: task.title,
    description: task.description,
    team_id: task.teamId,
    status_id: task.statusId,
    priority: task.priority,
    ...startDateField(task),
    due_date: task.dueDate ? toDateOnly(task.dueDate) : null,
    done_date: task.doneDate ? toDateOnly(task.doneDate) : null,
    content_type: task.contentInfo?.type || null,
    notes: task.contentInfo?.notes || null,
    editor_ids: task.contentInfo?.editorIds || [],
    designer_ids: task.contentInfo?.designerIds || [],
    links: task.links || [],
    files: task.contentInfo?.files || [],
    custom_field_values: task.customFieldValues || {},
    sort_order: task.sortOrder ?? 0,
  };
  const { data, error } = await supabase.rpc('save_task_with_subtasks', {
    p_task: taskRow,
    p_assignee_ids: task.assigneeIds,
    p_placement_names: task.placements,
    p_subtasks: subtasks.map(({ id, title, assigneeId, startDate, endDate, completed }) => ({
      id,
      title,
      assigneeId,
      startDate,
      endDate,
      completed,
    })),
  });
  if (error) throw error;
  return data;
}

export async function deleteTask(taskId: string) {
  const { error } = await supabase.from('tasks').delete().eq('id', taskId);
  return { error };
}

export async function softDeleteTask(taskId: string, deletedBy: string) {
  const { error } = await supabase
    .from('tasks')
    .update({ deleted_at: new Date().toISOString(), deleted_by: deletedBy })
    .eq('id', taskId);
  return { error };
}

export async function restoreTask(taskId: string) {
  const { error } = await supabase.from('tasks').update({ deleted_at: null, deleted_by: null }).eq('id', taskId);
  return { error };
}

export async function permanentlyDeleteTask(taskId: string) {
  const { error } = await supabase.from('tasks').delete().eq('id', taskId);
  return { error };
}

export async function permanentlyDeleteTasks(taskIds: string[]) {
  if (taskIds.length === 0) return { error: null };
  const { error } = await supabase.from('tasks').delete().in('id', taskIds);
  return { error };
}

export async function fetchDeletedTasks(): Promise<Task[]> {
  const { data: taskRows, error: taskError } = await supabase
    .from('tasks')
    .select('*')
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false });
  if (taskError) throw taskError;

  // Fetch assignees and placements for deleted tasks
  const taskIds = (taskRows || []).map((r) => r.id);
  if (taskIds.length === 0) return [];

  const { data: assigneeRows } = await supabase
    .from('task_assignees')
    .select('task_id, member_id, sort_order')
    .in('task_id', taskIds)
    .order('sort_order');

  const { data: placementRows } = await supabase
    .from('task_placements')
    .select('task_id, placements(name)')
    .in('task_id', taskIds);

  const assigneesByTask: Record<string, string[]> = {};
  for (const row of assigneeRows || []) {
    if (!assigneesByTask[row.task_id]) assigneesByTask[row.task_id] = [];
    assigneesByTask[row.task_id].push(row.member_id);
  }

  const placementsByTask: Record<string, string[]> = {};
  for (const row of placementRows || []) {
    if (!placementsByTask[row.task_id]) placementsByTask[row.task_id] = [];
    const placementName = (row as any).placements?.name;
    if (placementName) placementsByTask[row.task_id].push(placementName);
  }

  return (taskRows || []).map((row) => mapTask(row, assigneesByTask[row.id] || [], placementsByTask[row.id] || []));
}

export async function fetchDeletedTaskCount(): Promise<number> {
  const { count, error } = await supabase
    .from('tasks')
    .select('*', { count: 'exact', head: true })
    .not('deleted_at', 'is', null);
  if (error) throw error;
  return count || 0;
}

export async function purgeOldDeletedTasks() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from('tasks').delete().not('deleted_at', 'is', null).lt('deleted_at', thirtyDaysAgo);
  return { error };
}

export async function updateTaskSortOrders(updates: { id: string; sort_order: number }[]) {
  if (updates.length === 0) return;
  const { error } = await supabase.from('tasks').upsert(
    updates.map((u) => ({ id: u.id, sort_order: u.sort_order })),
    { onConflict: 'id', ignoreDuplicates: false },
  );
  if (error) throw error;
}

export async function updateTaskStatus(taskId: string, newStatusId: string | null) {
  const { error } = await supabase.from('tasks').update({ status_id: newStatusId }).eq('id', taskId);
  return { error };
}

export async function updateTaskDoneDate(taskId: string, doneDate: string | null) {
  const { error } = await supabase
    .from('tasks')
    .update({ done_date: doneDate ? toDateOnly(doneDate) : null })
    .eq('id', taskId);
  return { error };
}

export async function updateTaskDueDate(taskId: string, dueDate: string) {
  const { error } = await supabase
    .from('tasks')
    .update({ due_date: dueDate ? toDateOnly(dueDate) : null })
    .eq('id', taskId);
  return { error };
}

export async function syncTaskAssignees(taskId: string, memberIds: string[]) {
  // Delete existing
  await supabase.from('task_assignees').delete().eq('task_id', taskId);

  // Insert new
  if (memberIds.length > 0) {
    const rows = memberIds.map((memberId, index) => ({
      task_id: taskId,
      member_id: memberId,
      sort_order: index,
    }));
    const { error } = await supabase.from('task_assignees').insert(rows);
    return { error };
  }
  return { error: null };
}

export async function syncTaskPlacements(taskId: string, placementNames: string[]) {
  // Delete existing
  await supabase.from('task_placements').delete().eq('task_id', taskId);

  if (placementNames.length === 0) return { error: null };

  // Get or create placements
  const { data: existing } = await supabase.from('placements').select('id, name').in('name', placementNames);

  const existingMap = new Map((existing || []).map((p) => [p.name, p.id]));
  const missing = placementNames.filter((n) => !existingMap.has(n));

  if (missing.length > 0) {
    const { data: created } = await supabase
      .from('placements')
      .insert(missing.map((name) => ({ name })))
      .select('id, name');
    for (const p of created || []) {
      existingMap.set(p.name, p.id);
    }
  }

  // Insert junction rows
  const rows = placementNames
    .map((name) => ({ task_id: taskId, placement_id: existingMap.get(name)! }))
    .filter((r) => r.placement_id);

  if (rows.length > 0) {
    const { error } = await supabase.from('task_placements').insert(rows);
    return { error };
  }
  return { error: null };
}

// === Absence mutations ===

/**
 * PostgREST reports a write the RLS policy filtered out as a success with zero
 * rows — no error is raised. An optimistic store update therefore keeps a
 * change the database never accepted, and that client renders it until a full
 * reload while every other client renders the real row. Ask for the affected
 * ids back and treat an empty result as a failure so the caller can roll back.
 */
function assertAffected(rows: { id: string }[] | null, table: string, id: string, action: string): void {
  if (!rows || rows.length === 0) {
    throw new Error(`${table} ${action} for ${id} affected no rows (blocked by RLS or row is gone)`);
  }
}

/**
 * Same check for deletes, minus the false alarm: a delete that hits zero rows
 * because someone else already removed the row has produced the intended state,
 * so only a row that is still there counts as a rejected write.
 */
async function assertDeleted(rows: { id: string }[] | null, table: string, id: string): Promise<void> {
  if (rows && rows.length > 0) return;
  const { data } = await supabase.from(table).select('id').eq('id', id).maybeSingle();
  if (data) throw new Error(`${table} delete for ${id} was blocked by RLS`);
}

export async function upsertAbsence(absence: Absence): Promise<void> {
  const row: Record<string, unknown> = {
    id: absence.id || undefined,
    member_id: absence.memberId,
    type: absence.type,
    start_date: absence.startDate,
    end_date: absence.endDate,
    status: absence.status || 'pending',
  };
  if (absence.decidedBy) row.decided_by = absence.decidedBy;
  if (absence.decidedAt) row.decided_at = absence.decidedAt;
  if (absence.declineReason !== undefined) row.decline_reason = absence.declineReason;
  const { error } = await supabase.from('absences').upsert(row, { onConflict: 'id' }).select('id').single();
  if (error) throw error;
}

export async function updateAbsenceDecision(
  id: string,
  decision: 'approved' | 'declined',
  decidedBy: string,
  reason?: string,
): Promise<void> {
  const row: Record<string, unknown> = {
    status: decision,
    decided_by: decidedBy,
    decided_at: new Date().toISOString(),
  };
  if (reason !== undefined) row.decline_reason = reason;
  const { data, error } = await supabase.from('absences').update(row).eq('id', id).select('id');
  if (error) throw error;
  assertAffected(data, 'absences', id, 'decision');
}

export async function fetchPendingAbsences(): Promise<Absence[]> {
  const { data, error } = await supabase
    .from('absences')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapAbsence);
}

export async function deleteAbsence(id: string): Promise<void> {
  const { data, error } = await supabase.from('absences').delete().eq('id', id).select('id');
  if (error) throw error;
  await assertDeleted(data, 'absences', id);
}

// === Shift mutations ===

export async function upsertShift(shift: Shift): Promise<void> {
  const row = {
    id: shift.id || undefined,
    member_id: shift.memberId,
    team_id: shift.teamId,
    date: shift.date,
    start_time: shift.startTime,
    end_time: shift.endTime,
    shift_type: shift.shiftType || null,
  };
  const { error } = await supabase.from('shifts').upsert(row, { onConflict: 'id' }).select('id').single();
  if (error) throw error;
}

export async function deleteShift(id: string): Promise<void> {
  const { data, error } = await supabase.from('shifts').delete().eq('id', id).select('id');
  if (error) throw error;
  await assertDeleted(data, 'shifts', id);
}

// === Team mutations ===

export async function upsertTeam(team: Team) {
  const row = {
    id: team.id || undefined,
    name: team.name,
    icon: team.icon,
    schedule_type: team.scheduleType,
    hidden: team.hidden || false,
    archived: team.archived || false,
    admin_only: team.adminOnly || false,
    rapid_response: team.rapidResponse || false,
    sort_order: team.sortOrder || 0,
  };
  const { data, error } = await supabase.from('teams').upsert(row, { onConflict: 'id' }).select().single();
  return { data, error };
}

export async function deleteTeam(id: string) {
  const { error } = await supabase.from('teams').delete().eq('id', id);
  return { error };
}

export async function updateTeamSortOrders(teams: Team[]) {
  if (teams.length === 0) return;
  const { error } = await supabase.from('teams').upsert(
    teams.map((t, i) => ({ id: t.id, sort_order: i })),
    { onConflict: 'id', ignoreDuplicates: false },
  );
  if (error) throw error;
}

// === Per-user team ordering ===

export async function fetchUserTeamOrders(
  userId: string,
  context: 'sidebar' | 'schedule' = 'sidebar',
): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('user_team_orders')
    .select('team_id, sort_order')
    .eq('user_id', userId)
    .eq('context', context)
    .order('sort_order');
  if (error) throw error;
  const result: Record<string, number> = {};
  for (const row of data || []) {
    result[row.team_id] = row.sort_order;
  }
  return result;
}

export async function upsertUserTeamOrders(
  userId: string,
  orders: { teamId: string; sortOrder: number }[],
  context: 'sidebar' | 'schedule' = 'sidebar',
) {
  if (orders.length === 0) return;
  const { error } = await supabase.from('user_team_orders').upsert(
    orders.map((o) => ({ user_id: userId, team_id: o.teamId, sort_order: o.sortOrder, context })),
    { onConflict: 'user_id,team_id,context' },
  );
  if (error) throw error;
}

// === Per-account interface preferences ===

/** Postgres "relation does not exist" / PostgREST "table not in schema cache". */
function isMissingTableError(error: { code?: string } | null): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

/**
 * The saved interface size for this account. `undefined` = the preferences table is not
 * deployed yet (keep the device-local value); `null` = nothing saved (use the default).
 */
export async function fetchUiScale(userId: string): Promise<number | null | undefined> {
  const { data, error } = await supabase
    .from('user_ui_preferences')
    .select('ui_scale')
    .eq('user_id', userId)
    .maybeSingle();
  if (isMissingTableError(error)) return undefined;
  if (error) throw error;
  return data?.ui_scale ?? null;
}

/** Returns false when the preferences table is not deployed yet. */
export async function upsertUiScale(userId: string, uiScale: number): Promise<boolean> {
  const { error } = await supabase
    .from('user_ui_preferences')
    .upsert({ user_id: userId, ui_scale: uiScale, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (isMissingTableError(error)) return false;
  if (error) throw error;
  return true;
}

// === Team hidden columns (table view) ===

export async function fetchTeamHiddenColumns(): Promise<TeamHiddenColumn[]> {
  const { data, error } = await supabase.from('team_hidden_columns').select('team_id, column_key');
  if (error) throw error;
  return (data || []).map((row: any) => ({ teamId: row.team_id, columnKey: row.column_key }));
}

export async function hideTeamColumn(teamId: string, columnKey: string, hiddenBy: string | null): Promise<void> {
  const { error } = await supabase
    .from('team_hidden_columns')
    .upsert({ team_id: teamId, column_key: columnKey, hidden_by: hiddenBy }, { onConflict: 'team_id,column_key' });
  if (error) throw error;
}

export async function showTeamColumn(teamId: string, columnKey: string): Promise<void> {
  const { error } = await supabase
    .from('team_hidden_columns')
    .delete()
    .eq('team_id', teamId)
    .eq('column_key', columnKey);
  if (error) throw error;
}

// === Team person-field config (Author / Editor / Designer per team) ===

export async function fetchTeamPersonFieldConfig(): Promise<TeamPersonFieldConfig[]> {
  const { data, error } = await supabase.from('team_person_field_config').select('team_id, field_key, label, hidden');
  if (error) throw error;
  return (data || []).map((row: any) => ({
    teamId: row.team_id,
    fieldKey: row.field_key as PersonFieldKey,
    label: row.label ?? null,
    hidden: !!row.hidden,
  }));
}

export async function upsertTeamPersonFieldConfig(
  teamId: string,
  fieldKey: PersonFieldKey,
  patch: { label?: string | null; hidden?: boolean },
  updatedBy: string | null,
): Promise<void> {
  const row: Record<string, any> = {
    team_id: teamId,
    field_key: fieldKey,
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
  };
  if (patch.label !== undefined) row.label = patch.label;
  if (patch.hidden !== undefined) row.hidden = patch.hidden;
  const { error } = await supabase.from('team_person_field_config').upsert(row, { onConflict: 'team_id,field_key' });
  if (error) throw error;
}

export async function deleteTeamPersonFieldConfig(teamId: string, fieldKey: PersonFieldKey): Promise<void> {
  const { error } = await supabase
    .from('team_person_field_config')
    .delete()
    .eq('team_id', teamId)
    .eq('field_key', fieldKey);
  if (error) throw error;
}

export async function updateMemberScheduleOrders(teamId: string, orders: { memberId: string; sortOrder: number }[]) {
  if (orders.length === 0) return;
  await Promise.all(
    orders.map((o) =>
      supabase
        .from('team_members')
        .update({ sort_order: o.sortOrder })
        .eq('team_id', teamId)
        .eq('profile_id', o.memberId),
    ),
  );
}

// === Member mutations ===

export async function updateMemberAccess(
  memberId: string,
  accessScope: AccessScope,
  teamIds: string[],
  role: UserRole,
): Promise<Member> {
  const { data, error } = await supabase.rpc('set_member_access_scope', {
    p_profile_id: memberId,
    p_access_scope: accessScope,
    p_team_ids: teamIds,
    p_role: role,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Member access RPC returned no profile');
  return mapProfile(row, accessScope === 'related_only' ? [] : teamIds, {});
}

export async function deleteMember(id: string) {
  const { error } = await supabase.from('profiles').delete().eq('id', id);
  return { error };
}

// === Permission mutations ===

export async function upsertPermission(
  memberId: string,
  perms: { canCreate: boolean; canEdit: boolean; canDelete: boolean },
) {
  const row = {
    member_id: memberId,
    can_create: perms.canCreate,
    can_edit: perms.canEdit,
    can_delete: perms.canDelete,
  };
  const { error } = await supabase.from('permissions').upsert(row, { onConflict: 'member_id' });
  return { error };
}

// === Log mutations ===

export async function insertLog(log: Omit<LogEntry, 'id'>) {
  const row: Record<string, unknown> = {
    user_id: log.userId,
    action: log.action,
    details: log.details,
    timestamp: log.timestamp || new Date().toISOString(),
  };
  if (log.entityType) row.entity_type = log.entityType;
  const { data, error } = await supabase.from('activity_log').insert(row).select().single();
  return { data, error };
}

// === Team status mutations ===

export async function addTeamStatus(
  teamId: string,
  name: string,
  sortOrder: number,
  category: StatusCategory = 'active',
): Promise<{ data: TeamStatus | null; error: any }> {
  const { data, error } = await supabase
    .from('team_statuses')
    .insert({ team_id: teamId, name, sort_order: sortOrder, category })
    .select('id, team_id, name, category, sort_order')
    .single();
  if (error || !data) return { data: null, error };
  return { data: mapTeamStatus(data), error: null };
}

export async function renameTeamStatus(statusId: string, newName: string) {
  const { error } = await supabase.from('team_statuses').update({ name: newName }).eq('id', statusId);
  return { error };
}

export async function deleteTeamStatus(statusId: string) {
  const { error } = await supabase.from('team_statuses').delete().eq('id', statusId);
  return { error };
}

export async function reorderTeamStatuses(_teamId: string, idsInOrder: string[]) {
  if (idsInOrder.length === 0) return { error: null };
  // N parallel UPDATEs — upsert won't work here because id-only INSERTs violate
  // NOT NULL on team_id/name before ON CONFLICT can resolve to an UPDATE.
  const results = await Promise.all(
    idsInOrder.map((id, index) => supabase.from('team_statuses').update({ sort_order: index }).eq('id', id)),
  );
  const firstError = results.find((r) => r.error)?.error;
  return { error: firstError ?? null };
}

export async function seedTeamStatuses(
  teamId: string,
  entries: { name: string; category: StatusCategory }[],
): Promise<{ data: TeamStatus[]; error: any }> {
  if (entries.length === 0) return { data: [], error: null };
  const rows = entries.map((entry, index) => ({
    team_id: teamId,
    name: entry.name,
    sort_order: index,
    category: entry.category,
  }));
  const { data, error } = await supabase
    .from('team_statuses')
    .insert(rows)
    .select('id, team_id, name, category, sort_order')
    .order('sort_order');
  if (error || !data) return { data: [], error };
  return { data: data.map(mapTeamStatus), error: null };
}

// === Team content type mutations ===

export async function syncTeamContentTypes(teamId: string, types: string[]) {
  await supabase.from('team_content_types').delete().eq('team_id', teamId);

  if (types.length > 0) {
    const rows = types.map((name) => ({ team_id: teamId, name }));
    const { error } = await supabase.from('team_content_types').insert(rows);
    return { error };
  }
  return { error: null };
}

// === Custom property mutations ===

export async function upsertCustomProperty(teamId: string, prop: CustomProperty) {
  const row = {
    id: prop.id || undefined,
    team_id: teamId,
    name: prop.name,
    type: prop.type,
    options: prop.options || [],
    option_colors: prop.optionColors || {},
    sort_order: prop.sortOrder ?? 0,
  };
  const { data, error } = await supabase.from('custom_properties').upsert(row, { onConflict: 'id' }).select().single();
  if (error) throw error;
  return data;
}

export async function updateCustomPropertySortOrders(updates: { id: string; sort_order: number }[]) {
  if (updates.length === 0) return;
  const { error } = await supabase.from('custom_properties').upsert(
    updates.map((u) => ({ id: u.id, sort_order: u.sort_order })),
    { onConflict: 'id', ignoreDuplicates: false },
  );
  if (error) throw error;
}

export async function deleteCustomProperty(id: string) {
  const { error } = await supabase.from('custom_properties').delete().eq('id', id);
  if (error) throw error;
}

// === Avatar upload ===

export async function updateProfileName(_memberId: string, name: string): Promise<void> {
  const { error } = await supabase.rpc('update_own_profile', {
    p_name: name,
    p_job_title: null,
    p_avatar: null,
  });
  if (error) throw error;
}

export async function updateProfileJobTitle(_memberId: string, jobTitle: string): Promise<void> {
  const { error } = await supabase.rpc('update_own_profile', {
    p_name: null,
    p_job_title: jobTitle,
    p_avatar: null,
  });
  if (error) throw error;
}

/**
 * A member's own birthday. Passing null removes it — which COALESCE inside the
 * RPC cannot express, hence the explicit clear flag.
 */
export async function updateOwnProfileBirthday(birthday: string | null): Promise<void> {
  const { error } = await supabase.rpc('update_own_profile', {
    p_name: null,
    p_job_title: null,
    p_avatar: null,
    p_birthday: birthday,
    p_clear_birthday: birthday === null,
  });
  if (error) throw error;
}

/** Admin-only path: set (or clear, with null) anyone's birthday. */
export async function setMemberBirthday(memberId: string, birthday: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_member_birthday', {
    p_profile_id: memberId,
    p_birthday: birthday,
  });
  if (error) throw error;
}

export async function fetchAllNotificationPreferences(): Promise<NotificationPreference[]> {
  const { data, error } = await supabase.from('notification_preferences').select('user_id, category, channel, enabled');
  if (error) throw error;
  return (data || []).map(mapNotificationPreference);
}

export async function upsertNotificationPreference(pref: NotificationPreference): Promise<void> {
  const { error } = await supabase.from('notification_preferences').upsert({
    user_id: pref.userId,
    category: pref.category,
    channel: pref.channel,
    enabled: pref.enabled,
  });
  if (error) throw error;
}

export async function deleteNotificationPreference(
  userId: string,
  category: NotificationCategory,
  channel: NotificationChannel,
): Promise<void> {
  const { error } = await supabase
    .from('notification_preferences')
    .delete()
    .eq('user_id', userId)
    .eq('category', category)
    .eq('channel', channel);
  if (error) throw error;
}

export async function uploadAvatar(memberId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `avatars/${memberId}.${ext}`;

  const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  // Append cache-buster so the browser loads the new image
  const publicUrl = `${data.publicUrl}?t=${Date.now()}`;

  const { error: updateError } = await supabase.rpc('update_own_profile', {
    p_name: null,
    p_job_title: null,
    p_avatar: publicUrl,
  });
  if (updateError) throw updateError;

  return publicUrl;
}

// === Integration mutations ===

export async function updateIntegrations(integrations: Record<string, boolean>) {
  const { error } = await supabase.from('app_settings').update({ integrations }).eq('id', 1);
  return { error };
}

export async function fetchIntegrations(): Promise<Record<string, boolean>> {
  // maybeSingle() returns data=null (not a PostgREST 406) when the singleton row is
  // missing or the request lands mid-session-teardown, keeping the console clean.
  const { data, error } = await supabase.from('app_settings').select('integrations').eq('id', 1).maybeSingle();
  if (error || !data) return {};
  return data.integrations || {};
}

// === Notification functions ===

function mapNotification(row: any): Notification {
  return {
    id: row.id,
    recipientId: row.recipient_id,
    actorId: row.actor_id,
    type: row.type,
    message: row.message,
    entityData: row.entity_data || {},
    read: row.read,
    createdAt: row.created_at,
  };
}

export async function fetchNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []).map(mapNotification);
}

export async function insertNotification(n: {
  recipientId: string;
  actorId: string | null;
  type: string;
  message: string;
  entityData?: Record<string, any>;
}) {
  const { error } = await supabase.from('notifications').insert({
    recipient_id: n.recipientId,
    actor_id: n.actorId,
    type: n.type,
    message: n.message,
    entity_data: n.entityData || {},
  });
  return { error };
}

export async function insertNotifications(
  rows: {
    recipientId: string;
    actorId: string | null;
    type: string;
    message: string;
    entityData?: Record<string, any>;
  }[],
) {
  if (rows.length === 0) return { error: null };
  const { error } = await supabase.from('notifications').insert(
    rows.map((n) => ({
      recipient_id: n.recipientId,
      actor_id: n.actorId,
      type: n.type,
      message: n.message,
      entity_data: n.entityData || {},
    })),
  );
  return { error };
}

export async function markNotificationRead(id: string) {
  const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
  return { error };
}

export async function markAllNotificationsRead() {
  const { error } = await supabase.from('notifications').update({ read: true }).eq('read', false);
  return { error };
}

// === Telegram link functions ===

export interface TelegramLink {
  id: string;
  profileId: string;
  chatId: number | null;
  linkCode: string | null;
  linkedAt: string | null;
  createdAt: string;
}

function mapTelegramLink(row: any): TelegramLink {
  return {
    id: row.id,
    profileId: row.profile_id,
    chatId: row.chat_id,
    linkCode: row.link_code,
    linkedAt: row.linked_at,
    createdAt: row.created_at,
  };
}

export async function fetchTelegramLink(profileId: string): Promise<TelegramLink | null> {
  const { data, error } = await supabase.from('telegram_links').select('*').eq('profile_id', profileId).maybeSingle();
  if (error) throw error;
  return data ? mapTelegramLink(data) : null;
}

export async function upsertTelegramLinkCode(profileId: string, code: string): Promise<TelegramLink> {
  const { data, error } = await supabase
    .from('telegram_links')
    .upsert(
      {
        profile_id: profileId,
        link_code: code,
        chat_id: null,
        linked_at: null,
      },
      { onConflict: 'profile_id' },
    )
    .select()
    .single();
  if (error) throw error;
  return mapTelegramLink(data);
}

/**
 * Issue a link code on someone else's behalf.
 *
 * telegram_links RLS is self-scoped, so this goes through a SECURITY DEFINER
 * function that re-checks admin rights server-side. It also clears any existing
 * chat_id, which is what makes it double as the re-link path when somebody
 * changes Telegram accounts — the webhook refuses /start CODE while a chat is
 * still attached.
 */
export async function adminGenerateTelegramLinkCode(profileId: string): Promise<string> {
  const { data, error } = await supabase.rpc('admin_generate_telegram_link_code', { p_profile_id: profileId });
  if (error) throw error;
  if (typeof data !== 'string' || !data) throw new Error('No link code returned');
  return data;
}

export async function deleteTelegramLink(profileId: string) {
  const { error } = await supabase.from('telegram_links').delete().eq('profile_id', profileId);
  return { error };
}

// === Task Comments ===

// Explicit FK hints are required because structured mentions introduce a
// second task_comments -> profiles path through task_comment_mentions.
export const TASK_COMMENT_SELECT =
  '*, profiles:profiles!task_comments_user_id_fkey(name, avatar), task_comment_mentions:task_comment_mentions!task_comment_mentions_comment_id_fkey(profile_id)';

function mapComment(row: any): TaskComment {
  return {
    id: row.id,
    taskId: row.task_id,
    userId: row.user_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at || undefined,
    mentionedIds:
      row.mentioned_profile_ids || (row.task_comment_mentions || []).map((mention: any) => mention.profile_id),
    contextTeamId: row.context_team_id || '',
    userName: row.profiles?.name || '',
    userAvatar: row.profiles?.avatar || '',
  };
}

export async function fetchTaskComments(taskId: string): Promise<TaskComment[]> {
  const { data, error } = await supabase
    .from('task_comments')
    .select(TASK_COMMENT_SELECT)
    .eq('task_id', taskId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapComment);
}

async function fetchTaskCommentById(commentId: string): Promise<TaskComment> {
  const { data, error } = await supabase.from('task_comments').select(TASK_COMMENT_SELECT).eq('id', commentId).single();
  if (error) throw error;
  return mapComment(data);
}

function rpcUuid(data: unknown): string {
  if (typeof data === 'string') return data;
  if (Array.isArray(data) && data.length > 0) return String(data[0]?.id || data[0]?.comment_id || data[0]);
  if (data && typeof data === 'object') {
    const row = data as Record<string, unknown>;
    return String(row.id || row.comment_id || '');
  }
  return '';
}

export async function insertTaskComment(
  taskId: string,
  _userId: string,
  content: string,
  contextTeamId: string,
  mentionedIds: string[],
): Promise<TaskComment> {
  const { data, error } = await supabase.rpc('create_task_comment_with_mentions', {
    p_task_id: taskId,
    p_content: content,
    p_context_team_id: contextTeamId,
    p_mentioned_profile_ids: mentionedIds,
  });
  if (error) throw error;
  const commentId = rpcUuid(data);
  if (!commentId) throw new Error('Comment RPC did not return a comment id');
  return fetchTaskCommentById(commentId);
}

export async function updateTaskComment(
  commentId: string,
  content: string,
  contextTeamId: string,
  mentionedIds: string[],
): Promise<TaskComment> {
  const { data, error } = await supabase.rpc('update_task_comment_with_mentions', {
    p_comment_id: commentId,
    p_content: content,
    p_context_team_id: contextTeamId,
    p_mentioned_profile_ids: mentionedIds,
  });
  if (error) throw error;
  const returnedId = rpcUuid(data) || commentId;
  return fetchTaskCommentById(returnedId);
}

export async function deleteTaskComment(commentId: string) {
  const { error } = await supabase.from('task_comments').delete().eq('id', commentId);
  return { error };
}

// === Task Activity ===

function mapTaskActivity(row: any): TaskActivity {
  return {
    id: row.id,
    taskId: row.task_id,
    userId: row.user_id,
    field: row.field,
    oldValue: row.old_value ?? null,
    newValue: row.new_value ?? null,
    createdAt: row.created_at,
    userName: row.profiles?.name || '',
    userAvatar: row.profiles?.avatar || '',
  };
}

export async function fetchTaskActivity(taskId: string): Promise<TaskActivity[]> {
  const { data, error } = await supabase
    .from('task_activity')
    .select('*, profiles(name, avatar)')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapTaskActivity);
}

export async function insertTaskActivity(
  entries: Array<{ taskId: string; userId: string; field: string; oldValue?: string | null; newValue?: string | null }>,
) {
  if (entries.length === 0) return;
  const rows = entries.map((e) => ({
    task_id: e.taskId,
    user_id: e.userId,
    field: e.field,
    old_value: e.oldValue ?? null,
    new_value: e.newValue ?? null,
  }));
  const { error } = await supabase.from('task_activity').insert(rows);
  if (error) throw error;
}

// === Task Team Links ===

function mapTaskTeamLink(row: any): TaskTeamLink {
  return {
    id: row.id,
    taskId: row.task_id,
    teamId: row.team_id,
    statusId: row.status_id ?? null,
    sortOrder: row.sort_order ?? 0,
    customFieldValues: row.custom_field_values || {},
    addedBy: row.added_by || undefined,
    createdAt: row.created_at,
  };
}

export async function fetchTaskTeamLinks(): Promise<TaskTeamLink[]> {
  // Junction that grows with cross-team task links — paged so it never truncates.
  const rows = await fetchAllPaged(() => supabase.from('task_team_links').select('*').order('id'));
  return rows.map(mapTaskTeamLink);
}

export async function insertTaskTeamLink(
  taskId: string,
  teamId: string,
  statusId: string | null,
  addedBy?: string,
): Promise<TaskTeamLink> {
  const row: Record<string, unknown> = {
    task_id: taskId,
    team_id: teamId,
    status_id: statusId,
  };
  if (addedBy) row.added_by = addedBy;
  const { data, error } = await supabase.from('task_team_links').insert(row).select().single();
  if (error) throw error;
  return mapTaskTeamLink(data);
}

export async function deleteTaskTeamLink(taskId: string, teamId: string) {
  const { error } = await supabase.from('task_team_links').delete().eq('task_id', taskId).eq('team_id', teamId);
  return { error };
}

export async function updateTaskTeamLinkStatus(taskId: string, teamId: string, statusId: string | null) {
  const { error } = await supabase
    .from('task_team_links')
    .update({ status_id: statusId })
    .eq('task_id', taskId)
    .eq('team_id', teamId);
  return { error };
}

/** A linked team's current custom field values for one task, read fresh; null when the link is gone. */
export async function fetchTaskTeamLinkFields(taskId: string, teamId: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from('task_team_links')
    .select('custom_field_values')
    .eq('task_id', taskId)
    .eq('team_id', teamId)
    .maybeSingle();
  if (error) throw error;
  return data ? data.custom_field_values || {} : null;
}

export async function updateTaskTeamLinkFields(taskId: string, teamId: string, values: Record<string, any>) {
  const { error } = await supabase
    .from('task_team_links')
    .update({ custom_field_values: values })
    .eq('task_id', taskId)
    .eq('team_id', teamId);
  if (error) throw error;
}

export async function updateTaskTeamLinkSortOrder(taskId: string, teamId: string, sortOrder: number) {
  const { error } = await supabase
    .from('task_team_links')
    .update({ sort_order: sortOrder })
    .eq('task_id', taskId)
    .eq('team_id', teamId);
  return { error };
}

// === Docs ===

const PRIVATE_ASSET_URL_TTL_SECONDS = 10 * 60;

function privateStorageReference(bucket: string, path: string): string {
  return `storage://${bucket}/${path}`;
}

function storagePathFromValue(bucket: string, value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const storagePrefix = `storage://${bucket}/`;
  if (value.startsWith(storagePrefix)) return value.slice(storagePrefix.length);
  const markers = [
    `/storage/v1/object/public/${bucket}/`,
    `/storage/v1/object/sign/${bucket}/`,
    `/storage/v1/object/authenticated/${bucket}/`,
  ];
  const marker = markers.find((candidate) => value.includes(candidate));
  if (!marker) return null;
  const encodedPath = value.slice(value.indexOf(marker) + marker.length).split('?')[0];
  try {
    return decodeURIComponent(encodedPath);
  } catch {
    return encodedPath;
  }
}

async function createPrivateAssetUrlMap(bucket: string, paths: Iterable<string>): Promise<Map<string, string>> {
  const uniquePaths = [...new Set(paths)].filter(Boolean);
  if (uniquePaths.length === 0) return new Map();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(uniquePaths, PRIVATE_ASSET_URL_TTL_SECONDS);
  if (error) throw error;
  const urls = new Map<string, string>();
  for (const entry of data || []) {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  }
  return urls;
}

type DocImageAttrs = Record<string, unknown> & { src?: string; storagePath?: string };

function visitDocImageAttrs(value: unknown, visit: (attrs: DocImageAttrs) => void): void {
  if (Array.isArray(value)) {
    value.forEach((entry) => visitDocImageAttrs(entry, visit));
    return;
  }
  if (!value || typeof value !== 'object') return;
  const node = value as Record<string, unknown>;
  if (node.type === 'image' && node.attrs && typeof node.attrs === 'object') {
    visit(node.attrs as DocImageAttrs);
  }
  Object.values(node).forEach((entry) => visitDocImageAttrs(entry, visit));
}

function cloneDocContent(content: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(content || {})) as Record<string, unknown>;
}

function transformDocHtml(html: string, transform: (image: HTMLImageElement, path: string | null) => void): string {
  if (!html || typeof DOMParser === 'undefined') return html;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.body.querySelectorAll('img').forEach((image) => {
    const path = image.dataset.storagePath || storagePathFromValue('docs-assets', image.getAttribute('src'));
    transform(image, path || null);
  });
  return parsed.body.innerHTML;
}

function normalizeDocAssetsForStorage(
  content: Record<string, unknown>,
  contentHtml: string,
): { content: Record<string, unknown>; contentHtml: string } {
  const normalizedContent = cloneDocContent(content);
  visitDocImageAttrs(normalizedContent, (attrs) => {
    const path = attrs.storagePath || storagePathFromValue('docs-assets', attrs.src);
    if (!path) return;
    attrs.storagePath = path;
    attrs.src = privateStorageReference('docs-assets', path);
  });
  const normalizedHtml = transformDocHtml(contentHtml, (image, path) => {
    if (!path) return;
    image.dataset.storagePath = path;
    image.setAttribute('src', privateStorageReference('docs-assets', path));
  });
  return { content: normalizedContent, contentHtml: normalizedHtml };
}

async function hydrateDocAssets(docs: Doc[]): Promise<Doc[]> {
  const hydrated = docs.map((doc) => ({
    ...doc,
    content: cloneDocContent(doc.content),
  }));
  const paths = new Set<string>();
  for (const doc of hydrated) {
    visitDocImageAttrs(doc.content, (attrs) => {
      const path = attrs.storagePath || storagePathFromValue('docs-assets', attrs.src);
      if (path) paths.add(path);
    });
    transformDocHtml(doc.contentHtml, (_image, path) => {
      if (path) paths.add(path);
    });
  }
  const signedUrls = await createPrivateAssetUrlMap('docs-assets', paths);
  for (const doc of hydrated) {
    visitDocImageAttrs(doc.content, (attrs) => {
      const path = attrs.storagePath || storagePathFromValue('docs-assets', attrs.src);
      if (!path) return;
      attrs.storagePath = path;
      attrs.src = signedUrls.get(path) || privateStorageReference('docs-assets', path);
    });
    doc.contentHtml = transformDocHtml(doc.contentHtml, (image, path) => {
      if (!path) return;
      image.dataset.storagePath = path;
      image.setAttribute('src', signedUrls.get(path) || privateStorageReference('docs-assets', path));
    });
  }
  return hydrated;
}

function mapDoc(row: any): Doc {
  return {
    id: row.id,
    parentId: row.parent_id || null,
    section: row.section,
    title: row.title,
    slug: row.slug,
    content: row.content || {},
    contentHtml: row.content_html || '',
    description: row.description || null,
    icon: row.icon || null,
    isFolder: row.is_folder || false,
    sortOrder: row.sort_order ?? 0,
    createdBy: row.created_by || null,
    updatedBy: row.updated_by || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchDocs(section: DocSection): Promise<Doc[]> {
  const { data, error } = await supabase
    .from('docs')
    .select('*')
    .eq('section', section)
    .order('sort_order')
    .order('title');
  if (error) throw error;
  return hydrateDocAssets((data || []).map(mapDoc));
}

export async function fetchDoc(id: string): Promise<Doc | null> {
  const { data, error } = await supabase.from('docs').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? (await hydrateDocAssets([mapDoc(data)]))[0] : null;
}

export async function searchDocs(query: string, section?: DocSection): Promise<Doc[]> {
  let q = supabase.from('docs').select('*').textSearch('search_vector', query, { type: 'plain' });
  if (section) q = q.eq('section', section);
  const { data, error } = await q.order('updated_at', { ascending: false });
  if (error) throw error;
  return hydrateDocAssets((data || []).map(mapDoc));
}

export async function upsertDoc(
  doc: Partial<Doc> & { section: DocSection; title: string; slug: string },
  userId: string,
): Promise<Doc> {
  const normalizedAssets = normalizeDocAssetsForStorage(doc.content || {}, doc.contentHtml || '');
  const row: Record<string, unknown> = {
    section: doc.section,
    title: doc.title,
    slug: doc.slug,
    parent_id: doc.parentId || null,
    content: normalizedAssets.content,
    content_html: normalizedAssets.contentHtml,
    description: doc.description || null,
    icon: doc.icon || null,
    is_folder: doc.isFolder || false,
    sort_order: doc.sortOrder ?? 0,
    updated_by: userId,
  };
  if (doc.id) {
    row.id = doc.id;
  } else {
    row.created_by = userId;
  }
  const { data, error } = await supabase.from('docs').upsert(row, { onConflict: 'id' }).select().single();
  if (error) throw error;
  return (await hydrateDocAssets([mapDoc(data)]))[0];
}

export async function deleteDoc(id: string): Promise<void> {
  const { error } = await supabase.from('docs').delete().eq('id', id);
  if (error) throw error;
}

export async function uploadDocImage(file: File): Promise<{ path: string; signedUrl: string }> {
  const path = `${crypto.randomUUID()}-${file.name}`;
  const { error } = await supabase.storage.from('docs-assets').upload(path, file);
  if (error) throw error;
  const signedUrls = await createPrivateAssetUrlMap('docs-assets', [path]);
  const signedUrl = signedUrls.get(path);
  if (!signedUrl) throw new Error('Unable to sign uploaded document image');
  return { path, signedUrl };
}

// === Support Tickets ===

function serializeTicketAttachments(
  attachments: TicketAttachment[],
): Array<Omit<TicketAttachment, 'url'> | TicketAttachment> {
  return attachments.map((attachment) => {
    const path = attachment.path || storagePathFromValue('ticket-attachments', attachment.url) || undefined;
    if (!path) return attachment;
    return {
      name: attachment.name,
      path,
      size: attachment.size,
      type: attachment.type,
    };
  });
}

async function hydrateTicketAttachments(tickets: Ticket[]): Promise<Ticket[]> {
  const paths = new Set<string>();
  for (const ticket of tickets) {
    for (const attachment of ticket.attachments) {
      const path = attachment.path || storagePathFromValue('ticket-attachments', attachment.url);
      if (path) paths.add(path);
    }
  }
  const signedUrls = await createPrivateAssetUrlMap('ticket-attachments', paths);
  return tickets.map((ticket) => ({
    ...ticket,
    attachments: ticket.attachments.map((attachment) => {
      const path = attachment.path || storagePathFromValue('ticket-attachments', attachment.url) || undefined;
      return path
        ? {
            ...attachment,
            path,
            url: signedUrls.get(path) || privateStorageReference('ticket-attachments', path),
          }
        : attachment;
    }),
  }));
}

function mapTicket(row: any): Ticket {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    category: row.category,
    priority: row.priority || 'medium',
    status: row.status || 'open',
    reporterId: row.reporter_id,
    assigneeId: row.assignee_id ?? null,
    attachments: row.attachments || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at || undefined,
    resolvedAt: row.resolved_at ?? null,
    resolvedBy: row.resolved_by ?? null,
  };
}

export async function fetchTickets(): Promise<Ticket[]> {
  const { data, error } = await supabase.from('tickets').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return hydrateTicketAttachments((data || []).map(mapTicket));
}

export async function fetchTicketById(id: string): Promise<Ticket | null> {
  const { data, error } = await supabase.from('tickets').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? (await hydrateTicketAttachments([mapTicket(data)]))[0] : null;
}

export async function insertTicket(input: {
  title: string;
  description: string;
  category: Ticket['category'];
  priority: Ticket['priority'];
  reporterId: string;
  attachments?: TicketAttachment[];
}): Promise<Ticket> {
  const { data, error } = await supabase
    .from('tickets')
    .insert({
      title: input.title,
      description: input.description,
      category: input.category,
      priority: input.priority,
      reporter_id: input.reporterId,
      attachments: serializeTicketAttachments(input.attachments || []),
    })
    .select()
    .single();
  if (error) throw error;
  return (await hydrateTicketAttachments([mapTicket(data)]))[0];
}

/** Partial update of a ticket (status, priority, assignee, title, description, attachments, resolution). */
export async function updateTicket(
  id: string,
  patch: Partial<{
    title: string;
    description: string;
    category: Ticket['category'];
    priority: Ticket['priority'];
    status: TicketStatus;
    assigneeId: string | null;
    attachments: TicketAttachment[];
    resolvedAt: string | null;
    resolvedBy: string | null;
  }>,
) {
  const row: Record<string, any> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.category !== undefined) row.category = patch.category;
  if (patch.priority !== undefined) row.priority = patch.priority;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.assigneeId !== undefined) row.assignee_id = patch.assigneeId;
  if (patch.attachments !== undefined) row.attachments = serializeTicketAttachments(patch.attachments);
  if (patch.resolvedAt !== undefined) row.resolved_at = patch.resolvedAt;
  if (patch.resolvedBy !== undefined) row.resolved_by = patch.resolvedBy;
  const { error } = await supabase.from('tickets').update(row).eq('id', id);
  return { error };
}

export async function deleteTicket(id: string) {
  const { error } = await supabase.from('tickets').delete().eq('id', id);
  return { error };
}

export async function uploadTicketAttachment(file: File): Promise<TicketAttachment> {
  const path = `tickets/${crypto.randomUUID()}-${file.name}`;
  const { error } = await supabase.storage.from('ticket-attachments').upload(path, file);
  if (error) throw error;
  const signedUrls = await createPrivateAssetUrlMap('ticket-attachments', [path]);
  const signedUrl = signedUrls.get(path);
  if (!signedUrl) throw new Error('Unable to sign uploaded ticket attachment');
  return { name: file.name, path, url: signedUrl, size: file.size, type: file.type };
}

// === Ticket Comments (mirrors task_comments) ===

function mapTicketComment(row: any): TicketComment {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    userId: row.user_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at || undefined,
    userName: row.profiles?.name || '',
    userAvatar: row.profiles?.avatar || '',
  };
}

export async function fetchTicketComments(ticketId: string): Promise<TicketComment[]> {
  const { data, error } = await supabase
    .from('ticket_comments')
    .select('*, profiles(name, avatar)')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapTicketComment);
}

export async function insertTicketComment(ticketId: string, userId: string, content: string): Promise<TicketComment> {
  const { data, error } = await supabase
    .from('ticket_comments')
    .insert({ ticket_id: ticketId, user_id: userId, content })
    .select('*, profiles(name, avatar)')
    .single();
  if (error) throw error;
  return mapTicketComment(data);
}

export async function updateTicketComment(commentId: string, content: string): Promise<TicketComment> {
  const { data, error } = await supabase
    .from('ticket_comments')
    .update({ content, updated_at: new Date().toISOString() })
    .eq('id', commentId)
    .select('*, profiles(name, avatar)')
    .single();
  if (error) throw error;
  return mapTicketComment(data);
}

export async function deleteTicketComment(commentId: string) {
  const { error } = await supabase.from('ticket_comments').delete().eq('id', commentId);
  return { error };
}

// === Equipment ===

function mapEquipmentItem(row: any): EquipmentItem {
  return {
    id: row.id,
    assetCode: row.asset_code,
    name: row.name,
    category: row.category,
    serialNumber: row.serial_number || '',
    notes: row.notes || '',
    status: row.status || 'active',
    labelsPrintedAt: row.labels_printed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEquipmentCheckout(row: any): EquipmentCheckout {
  return {
    id: row.id,
    itemId: row.item_id,
    holderId: row.holder_id ?? null,
    holderName: row.holder_name || '',
    checkoutGroupId: row.checkout_group_id ?? null,
    recordedBy: row.recorded_by ?? null,
    purpose: row.purpose || '',
    taskId: row.task_id ?? null,
    checkedOutAt: row.checked_out_at,
    expectedReturnAt: row.expected_return_at ?? null,
    checkedInAt: row.checked_in_at ?? null,
    checkedInBy: row.checked_in_by ?? null,
    checkinNote: row.checkin_note || '',
    needsRepair: row.needs_repair ?? false,
  };
}

function mapEquipmentVerification(row: any): EquipmentVerification {
  return {
    id: row.id,
    itemId: row.item_id,
    verifiedBy: row.verified_by ?? null,
    verifiedAt: row.verified_at,
  };
}

export async function fetchEquipmentItems(): Promise<EquipmentItem[]> {
  const { data, error } = await supabase.from('equipment_items').select('*').order('asset_code');
  if (error) throw error;
  return (data || []).map(mapEquipmentItem);
}

/**
 * Everything the registry needs to render current state: every open checkout
 * (the current holder is derived from these) plus any closed one still flagged
 * for repair, so a returned-but-broken unit keeps its flag until an admin acts.
 */
export async function fetchEquipmentCheckouts(): Promise<EquipmentCheckout[]> {
  const { data, error } = await supabase
    .from('equipment_checkouts')
    .select('*')
    .or('checked_in_at.is.null,needs_repair.is.true')
    .order('checked_out_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapEquipmentCheckout);
}

/** Full custody history for one unit, newest first. */
export async function fetchEquipmentHistory(itemId: string): Promise<EquipmentCheckout[]> {
  const { data, error } = await supabase
    .from('equipment_checkouts')
    .select('*')
    .eq('item_id', itemId)
    .order('checked_out_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapEquipmentCheckout);
}

/**
 * Recent audit evidence only. Anything older than the window is stale by
 * definition, so there is no reason to pull the whole append-only history.
 */
export async function fetchRecentEquipmentVerifications(sinceDays = 90): Promise<EquipmentVerification[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('equipment_verifications')
    .select('*')
    .gte('verified_at', since)
    .order('verified_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapEquipmentVerification);
}

export async function upsertEquipmentItem(item: Partial<EquipmentItem> & { id?: string }): Promise<EquipmentItem> {
  const payload: Record<string, any> = {
    asset_code: item.assetCode,
    name: item.name,
    category: item.category,
    serial_number: item.serialNumber || null,
    notes: item.notes || null,
    status: item.status || 'active',
  };
  if (item.id) payload.id = item.id;
  const { data, error } = await supabase.from('equipment_items').upsert(payload).select().single();
  if (error) throw error;
  return mapEquipmentItem(data);
}

export async function deleteEquipmentItem(id: string) {
  const { error } = await supabase.from('equipment_items').delete().eq('id', id);
  return { error };
}

/**
 * Stamped only after a physical print is confirmed — never on preview. Freezing
 * asset_code is the point: printed stickers encode it.
 */
export async function markEquipmentLabelsPrinted(itemIds: string[]): Promise<void> {
  if (itemIds.length === 0) return;
  const { error } = await supabase
    .from('equipment_items')
    .update({ labels_printed_at: new Date().toISOString() })
    .in('id', itemIds);
  if (error) throw error;
}

/** Clearing the stamp is the deliberate first step of an intentional reprint. */
export async function clearEquipmentLabelsPrinted(itemId: string): Promise<void> {
  const { error } = await supabase.from('equipment_items').update({ labels_printed_at: null }).eq('id', itemId);
  if (error) throw error;
}

export interface CheckoutInput {
  itemIds: string[];
  holderId: string;
  recordedBy: string;
  purpose?: string;
  taskId?: string | null;
  expectedReturnAt: string | null;
  checkoutGroupId?: string | null;
}

/** One scan session becomes N rows under a single group id. */
export async function checkoutEquipment(input: CheckoutInput): Promise<EquipmentCheckout[]> {
  const groupId = input.checkoutGroupId ?? crypto.randomUUID();
  const rows = input.itemIds.map((itemId) => ({
    item_id: itemId,
    holder_id: input.holderId,
    // Placeholder: a BEFORE INSERT trigger derives the real snapshot from holder_id.
    holder_name: '',
    checkout_group_id: groupId,
    recorded_by: input.recordedBy,
    purpose: input.purpose || null,
    task_id: input.taskId || null,
    expected_return_at: input.expectedReturnAt,
  }));
  const { data, error } = await supabase.from('equipment_checkouts').insert(rows).select();
  if (error) throw error;
  return (data || []).map(mapEquipmentCheckout);
}

export async function checkinEquipment(
  checkoutId: string,
  options: { checkedInBy: string; note?: string; needsRepair?: boolean },
): Promise<EquipmentCheckout> {
  const { data, error } = await supabase
    .from('equipment_checkouts')
    .update({
      checked_in_at: new Date().toISOString(),
      checked_in_by: options.checkedInBy,
      checkin_note: options.note || null,
      needs_repair: options.needsRepair ?? false,
    })
    .eq('id', checkoutId)
    .is('checked_in_at', null)
    .select()
    .single();
  if (error) throw error;
  return mapEquipmentCheckout(data);
}

/**
 * Hand-to-hand on location. Closing and reopening must be atomic: a lost race
 * would leave the gear in someone's hands while the registry says shelf.
 */
export async function transferEquipment(checkoutId: string, newHolderId: string): Promise<EquipmentCheckout> {
  const { data, error } = await supabase.rpc('transfer_equipment', {
    p_checkout_id: checkoutId,
    p_new_holder_id: newHolderId,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Transfer returned no checkout');
  return mapEquipmentCheckout(row);
}

export async function markItemVerified(itemId: string, verifiedBy: string): Promise<EquipmentVerification> {
  const { data, error } = await supabase
    .from('equipment_verifications')
    .insert({ item_id: itemId, verified_by: verifiedBy })
    .select()
    .single();
  if (error) throw error;
  return mapEquipmentVerification(data);
}

// === Renewals: accreditations & subscriptions (Tools, admin-only) ===

function mapAccreditation(row: any): Accreditation {
  return {
    id: row.id,
    holderId: row.holder_id ?? null,
    holderName: row.holder_name || '',
    kind: row.kind,
    validUntil: row.valid_until ?? null,
    notes: row.notes || '',
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubscription(row: any): Subscription {
  return {
    id: row.id,
    serviceName: row.service_name,
    // numeric arrives as a string over PostgREST and in realtime payloads.
    amount: Number(row.amount),
    currency: row.currency,
    billingPeriod: row.billing_period,
    nextPaymentDate: row.next_payment_date ?? null,
    ownerId: row.owner_id ?? null,
    status: row.status,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubscriptionPayment(row: any): SubscriptionPayment {
  return {
    id: row.id,
    subscriptionId: row.subscription_id,
    paidAt: row.paid_at,
    amount: Number(row.amount),
    currency: row.currency,
    note: row.note || '',
    recordedBy: row.recorded_by ?? null,
    createdAt: row.created_at,
  };
}

export async function fetchAccreditations(): Promise<Accreditation[]> {
  const { data, error } = await supabase
    .from('accreditations')
    .select('*')
    .order('valid_until', { ascending: true, nullsFirst: false })
    .order('holder_name');
  if (error) throw error;
  return (data || []).map(mapAccreditation);
}

export async function fetchSubscriptions(): Promise<Subscription[]> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .order('next_payment_date', { ascending: true, nullsFirst: false })
    .order('service_name');
  if (error) throw error;
  return (data || []).map(mapSubscription);
}

export type AccreditationInput = Partial<Accreditation> & { id?: string; createdBy?: string | null };

export async function upsertAccreditation(input: AccreditationInput): Promise<Accreditation> {
  const payload: Record<string, any> = {
    holder_id: input.holderId || null,
    kind: input.kind || 'other',
    valid_until: input.validUntil || null,
    notes: input.notes?.trim() || null,
  };
  // holder_name is trigger-owned and never sent. An existing row goes through
  // UPDATE rather than upsert: for a former member (holder_id NULL) an upsert
  // would run the INSERT trigger first and be refused. `.single()` turns an
  // RLS-filtered zero-row write into an error instead of a silent no-op.
  //
  // issuer is a retired column that is still NOT NULL — the two-phase rule in
  // CLAUDE.md keeps the drop out of this release — so an insert has to name it.
  // status keeps its 'active' default; pending / revoked no longer exist.
  const { data, error } = input.id
    ? await supabase.from('accreditations').update(payload).eq('id', input.id).select().single()
    : await supabase
        .from('accreditations')
        .insert({ ...payload, issuer: '', holder_name: '', created_by: input.createdBy ?? null })
        .select()
        .single();
  if (error) throw error;
  return mapAccreditation(data);
}

export async function deleteAccreditation(id: string): Promise<void> {
  const { data, error } = await supabase.from('accreditations').delete().eq('id', id).select('id');
  if (error) throw error;
  await assertDeleted(data, 'accreditations', id);
}

export async function upsertSubscription(input: Partial<Subscription> & { id?: string }): Promise<Subscription> {
  // The retired columns (category, plan, account_email, payment_method,
  // website_url, document_url) are left out: every one is nullable or carries a
  // default, so an insert that never names them is fine. They stay in the table
  // until a later release, per the two-phase rule in CLAUDE.md.
  const payload: Record<string, any> = {
    service_name: (input.serviceName || '').trim(),
    amount: input.amount ?? 0,
    currency: input.currency || 'USD',
    billing_period: input.billingPeriod || 'monthly',
    next_payment_date: input.nextPaymentDate || null,
    owner_id: input.ownerId || null,
    status: input.status || 'active',
    notes: input.notes?.trim() || null,
  };
  if (input.id) payload.id = input.id;
  const { data, error } = await supabase.from('subscriptions').upsert(payload).select().single();
  if (error) throw error;
  return mapSubscription(data);
}

export async function deleteSubscription(id: string): Promise<void> {
  const { data, error } = await supabase.from('subscriptions').delete().eq('id', id).select('id');
  if (error) throw error;
  await assertDeleted(data, 'subscriptions', id);
}

/** Payment ledger for one subscription, newest first. Loaded on demand. */
export async function fetchSubscriptionPayments(subscriptionId: string): Promise<SubscriptionPayment[]> {
  const { data, error } = await supabase
    .from('subscription_payments')
    .select('*')
    .eq('subscription_id', subscriptionId)
    .order('paid_at', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapSubscriptionPayment);
}

export interface RecordPaymentInput {
  subscriptionId: string;
  paidAt: string; // YYYY-MM-DD
  amount?: number;
  note?: string;
}

/**
 * Insert the payment and roll next_payment_date forward in ONE transaction.
 * Two client writes could leave a payment recorded with the date unchanged.
 */
export async function recordSubscriptionPayment(input: RecordPaymentInput): Promise<Subscription> {
  const { data, error } = await supabase.rpc('record_subscription_payment', {
    p_subscription_id: input.subscriptionId,
    p_paid_at: input.paidAt,
    p_amount: input.amount ?? null,
    p_note: input.note ?? null,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Recording the payment returned no subscription');
  return mapSubscription(row);
}

/** Removes a mistaken ledger entry. Does NOT move next_payment_date back. */
export async function deleteSubscriptionPayment(id: string): Promise<void> {
  const { data, error } = await supabase.from('subscription_payments').delete().eq('id', id).select('id');
  if (error) throw error;
  await assertDeleted(data, 'subscription_payments', id);
}
