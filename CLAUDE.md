# CLAUDE.md — Management System

## Project Overview

Notion-style team management & content pipeline tool for media companies. React 19 SPA backed by Supabase (Postgres + Auth + Edge Functions + Storage + Realtime). Features Kanban boards, table views, calendar scheduling, analytics dashboards, in-app + Telegram notifications, docs/knowledge base, and role-based access (admin/editor/user).

## Tech Stack

| Layer     | Tech                                                                            |
| --------- | ------------------------------------------------------------------------------- |
| Framework | React 19, TypeScript 5.8, Vite 6                                                |
| Routing   | React Router 7 (`createBrowserRouter`, path-based routes)                       |
| Styling   | Tailwind CSS v4 (new `@theme`/`@variant`/`@utility` API), class-based dark mode |
| State     | Zustand 5 (3 stores: `authStore`, `dataStore`, `uiStore`)                       |
| Backend   | Supabase (Postgres, Auth, Realtime, Storage, Edge Functions)                    |
| Rich Text | Tiptap (ProseMirror-based, used in docs editor)                                 |
| Charts    | Recharts                                                                        |
| Icons     | Google Material Symbols (Outlined font, wrapped in `components/icons.tsx`)      |
| Toasts    | sonner                                                                          |
| Testing   | Vitest 4, Testing Library, jsdom                                                |
| Linting   | ESLint 9 (flat config) + Prettier (120 cols, single quotes, trailing commas)    |
| CI        | GitHub Actions (lint → test → build), Husky + lint-staged pre-commit            |

## Quick Commands

```bash
npm run dev          # Start dev server (port 3000)
npm run build        # Production build
npm run test:run     # Run tests once
npm run lint         # Lint .ts/.tsx files
npm run format       # Format all files with Prettier
```

## Project Structure

**Source files live at root — no `src/` directory.**

```
/                        Root = source root
├── App.tsx              Thin wrapper: renders RouterProvider
├── routes.tsx           All route definitions (createBrowserRouter)
├── index.tsx            Entry point (ReactDOM.createRoot)
├── app.css              Global styles (Tailwind v4 config, custom theme)
├── types.ts             All TypeScript interfaces/types (single file)
├── constants.ts         Status/priority colors, helper functions
├── layouts/
│   └── AppLayout.tsx    Main authenticated layout (sidebar, header, modals, Outlet)
├── components/          React components (flat structure, ~34 files)
│   ├── ui/              Shared primitives (Button, Input, Label, Badge, Card, FormField, Divider)
│   │   └── index.ts     Barrel export
│   ├── Workspace.tsx    Kanban board + table + calendar (~2800 lines, largest)
│   ├── Dashboard.tsx    Analytics with Recharts
│   ├── Schedule.tsx     Team availability & shift calendar
│   ├── DocsView.tsx     Docs/knowledge-base browser
│   ├── DocsEditor.tsx   Tiptap rich text editor for docs
│   ├── Bin.tsx          Deleted tasks view
│   ├── LoginPage.tsx    Auth: login, set-password, reset-password
│   ├── AuthGuard.tsx    Route protection (redirects unauthenticated)
│   ├── ErrorBoundary.tsx  React error boundary wrapper
│   ├── Header.tsx       Top bar: search, theme toggle, notifications
│   ├── Sidebar.tsx      Navigation with drag-reorder teams
│   ├── Modal.tsx        Reusable modal shell
│   ├── TaskModal.tsx    Task create/edit (lazy-loaded)
│   ├── SettingsModal.tsx  Profile, Telegram, members, logs (lazy-loaded)
│   ├── ManageTeamsModal.tsx  Team CRUD (lazy-loaded)
│   ├── InviteModal.tsx  Invite users via edge function (lazy-loaded)
│   ├── ToolsView.tsx    Admin-only Tools hub (card grid under /tools)
│   ├── AccreditationsTool.tsx  Journalist accreditations register + expiry tracking (Tools)
│   ├── SubscriptionsTool.tsx   Paid services register, payment ledger, spend summary (Tools)
│   ├── SubtaskProgress.tsx     Structured subtask progress chip, inline list, summary bar
│   ├── TaskSubtasksSection.tsx Subtask creation and editing inside TaskModal
│   └── ...              Other: Avatar, CustomSelect, MultiSelect, TagSelect, SimpleDatePicker, etc.
├── stores/              Zustand stores
│   ├── authStore.ts     Session, current user, auth state
│   ├── dataStore.ts     All domain data + CRUD actions (~1200 lines)
│   └── uiStore.ts       UI state, modals, dark mode, notifications
├── hooks/               Custom hooks
│   ├── useAuth.ts       Auth initialization
│   ├── useRealtimeSync.ts  Supabase Realtime subscriptions
│   ├── useTaskDeepLink.ts  React Router task deep link handler
│   └── useHashRedirect.ts  Legacy hash URL → path redirect
├── lib/
│   ├── supabase.ts      Supabase client (single instance)
│   ├── database.ts      All DB queries (~1150 lines, mapper functions)
│   ├── cn.ts            clsx + tailwind-merge utility
│   ├── utils.ts         Absence stats, team slug helpers
│   ├── subtasks.ts      Subtasks = description checklist rows: parse, toggle, tick-only diff
│   └── fetchWithRetry.ts  Retry wrapper (available, not currently used)
├── supabase/
│   ├── functions/       Edge functions (Deno): invite-user, send-telegram, telegram-webhook
│   └── migrations/      27 SQL migrations
└── test/
    ├── setup.ts         Testing Library/jest-dom setup
    └── smoke.test.tsx   Basic import verification tests
```

## Architecture Patterns

### Routing

React Router 7 with `createBrowserRouter` in `routes.tsx`. Path-based URLs:

- `/dashboard`, `/workspace`, `/schedule`, `/bin`
- `/teams/:teamId` (slug or UUID)
- `/docs/help`, `/docs/kb`
- Deep links: `/teams/<slug>?task=<taskId>`

Route-level code splitting via `React.lazy()` for Dashboard, Workspace, Schedule, Bin, DocsView. Modals (TaskModal, SettingsModal, ManageTeamsModal, InviteModal) are also lazy-loaded in `AppLayout.tsx`.

Legacy `#hash` URLs are auto-redirected by `useHashRedirect` hook.

### Data Flow

```
Component → Store action (optimistic update) → lib/database.ts → Supabase
                                                                    ↓
Component ← Store state ← Realtime subscription (full refetch) ← Supabase
```

### Store Conventions

- **authStore**: Session & user profile. `loadProfile()` is a standalone async export.
- **dataStore**: All domain data. Actions do optimistic updates, then call DB. On error: rollback or toast. Cross-store access via `useAuthStore.getState()`.
- **uiStore**: UI-only state. All modal open/close booleans, dark mode, search, notifications.

### Database Layer (`lib/database.ts`)

- **All Supabase queries centralized** — components never import `supabase` directly (except auth calls in LoginPage).
- **Mapper functions** (`mapProfile`, `mapTeam`, `mapTask`, etc.) convert snake_case DB rows → camelCase TS objects.
- **Naming**: `fetch*` (reads), `upsert*` (create/update), `sync*` (junction table delete+reinsert), `delete*`, `update*`.

### Notifications

Fire-and-forget pattern. `notify()` inserts DB notification AND sends Telegram via edge function. `notifyMany()` for batch notifications. Self-notifications are filtered out. Non-blocking `.catch(console.error)`.

### Concurrent task edits

Two people can have the same task open. **A task edit is never written back from the copy this tab is holding**: `saveTask` (TaskModal), `updateTask` (inline table/calendar edits, checklist ticks) and `updateLinkedTaskFields` read the server's current copy (`fetchTaskById(id, { includeDeleted: true })`), three-way merge (`lib/taskMerge.ts`: base = what the editor last saw, mine = the edit, theirs = the fresh read) and only then write through `save_task_with_relations`. Plain fields take whichever side changed them, people/placement/link lists combine both sides' additions and removals, custom fields merge per key, `sortOrder` is always the server's, and the description merges block by block after `sanitizeRichTextHtml` normalises all three sides; when both sides rewrote the same paragraph, nothing is written and the modal shows both versions for review (`taskModalConflict`). Writes to one task run one at a time per tab (`enqueueTaskWrite`) — status moves, reorders and bin/restore included, so a merge always reads the server after them. The open modal also pulls other people's saves into fields it has not touched (`rebaseUntouched`). The RPC still writes the full row without a version check, so two saves within one round trip can race, and stale tabs on old bundles keep overwriting until they reload; closing that needs a compare-and-set in the RPC (a migration).

### Subtasks

Structured subtasks live in `public.task_subtasks`, linked to a task, with an optional assignee, automatic creation timestamp, optional planned start/end dates (`end_date` is labelled "Due date" in the UI), and completion state. Progress counts only these rows. `TaskSubtasksSection` manages them in TaskModal. The `SubtaskProgress` chip (chevron + ring + `done/total`) is a dropdown toggle: on the board and mobile list `SubtaskList` renders the subtasks as rows hanging under the card; in the table `renderSubtaskTableRow` (Workspace.tsx) renders one real row per subtask under the parent, aligned with the parent's columns (tick in the subtask column, assignee/created/start/due in theirs). Subtasks are still behind `SUBTASKS_ENABLED` (`lib/features.ts`: on in dev and Vercel previews, off in production). A new task and its draft subtasks save atomically through `save_task_with_subtasks`. Full-access users manage all fields; a related-only user with task access can toggle completion only on a subtask assigned to them through `set_task_subtask_completion`. Realtime refetches `task_subtasks` after changes. Description checklists remain interactive HTML in `tasks.description` via `toggleDescriptionChecklist`, but never contribute to structured subtask progress or subtask completion activity.

### Task dates

A task has three dates, shown left to right in the table as its timeline: **Created** (`created_at`, automatic), **Start date** (`tasks.start_date`, user-set) and **Due date** (`tasks.due_date`, user-set — the old "Deadline"; call it "Due date" in every user-facing string). `done_date` is the automatic completion stamp (set/cleared by `resolveDoneDate` in `dataStore.ts` when a task crosses the `completed` category); it feeds Dashboard stats and the late/on-time label but is **never shown or edited in the UI** (the old "Pub Date" column/field is gone, and `doneDate` activity entries are filtered out of the task activity feed). A start date may not fall after the due date (`isDateOrderValid` in `lib/utils.ts`, enforced in TaskModal, the table and the board — deliberately not a DB constraint, so stale tabs never start failing saves). The deadline bar fills across the start→due window when a start date is set.

`start_date` arrives in `20261013000000_task_start_date.sql`, which also teaches `save_task_with_relations` the field (preserving it when an older client omits the key). The client detects the column (`isTaskStartDateEnabled()` in `lib/database.ts`, mirrored as `taskStartDateEnabled` in the data store): until the migration is applied, task writes leave `start_date` out and the Start date UI stays hidden, so client and migration can ship in either order. These dates prepare for a Gantt view and for tracking shared creative people across teams.

### Permissions

Three roles: `admin`, `editor`, `user`. Helper functions in `constants.ts`:

- `isAdmin(role)` — admin only
- `isEditorOrAbove(role)` — admin or editor

Schedule management (shifts, absences for others) is admin-only. Non-admins can only submit absence requests for themselves.

## Naming Conventions

| What          | Convention                                                       | Example                                             |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| Components    | PascalCase files, named exports, `React.FC<Props>`               | `TaskModal.tsx`, `export const TaskModal: React.FC` |
| UI primitives | `React.forwardRef`, accept `className`, use `cn()`               | `components/ui/Button.tsx`                          |
| Stores        | `use{Name}Store`, `create<StateType>()`                          | `useDataStore`                                      |
| Hooks         | `use{Name}`                                                      | `useRealtimeSync`                                   |
| DB functions  | `fetch*/upsert*/sync*/delete*/update*`                           | `fetchTasks`, `upsertTask`                          |
| Types         | PascalCase interfaces, camelCase props                           | `interface Task { teamId: string }`                 |
| DB columns    | snake_case (mapped in database.ts)                               | `team_id` → `teamId`                                |
| CSS           | Tailwind utility-first, semantic role classes (DESIGN_SYSTEM.md) | `bg-surface text-fg-muted border-line`              |

## Styling Rules

- **Tailwind CSS v4** — uses `@import 'tailwindcss'`, `@theme {}`, `@variant dark` in `app.css`
- **Dark mode**: Class-based (`.dark` on `<html>`), toggled in uiStore. Always include `dark:` variants.
- **Design system**: read `DESIGN_SYSTEM.md` before touching UI. Colours come from semantic role classes defined in `app.css` (`bg-surface`, `text-fg-muted`, `border-line`, `ring-focus`, `text-danger`…); they switch with the theme by themselves, so they need no `dark:` variant. Don't add raw `zinc-*` classes or hex colours in feature code (ESLint warns). Live reference: `/dev/ui` in `npm run dev`.
- **UI primitives** in `components/ui/` (import from `components/ui`): use these instead of duplicating inline classes.
  - `<Button variant="primary|secondary|ghost|danger|link" size="sm|md">`, `<IconButton>`
  - `<Input>`, `<Label variant="form|section">`, `<FormField label="..." required>`, `<Toggle>`
  - `<Badge color="zinc|emerald|red|blue|amber|purple">`, `<Card padding hoverable>`, `<Divider>`, `<Avatar>`
  - `<Modal>`, `<AlertBanner>`, `<Tabs>` (settings-style tab list), `<SegmentedControl variant="track|ghost">` (view/mode switch)
- **AlertBanner pattern** (variant map + props): Follow this for any new component with variants.
- **Font**: Inter (Google Fonts)
- **Icons**: import from `./icons`, never from `lucide-react` (the package is removed). `components/icons.tsx` maps each Lucide-style name (`Trash2`, `Plus`, `X`…) to a Material Symbol (Outlined, weight 400, grade 0, optical size 20; font loaded in `index.html`, styled by `.material-symbol` in `app.css`). Icons are font glyphs rendered as `<span>`, not `<svg>`: size them with the `size` prop (px, converted to rem), not `h-*/w-*` classes. New icon: pick a name on fonts.google.com/icons and add one `createIcon('<symbol_name>', '<ExportName>')` line. Team/doc icons are stored in the DB by these export names (see `IconComponent.tsx`), so don't rename existing exports.
- **Desktop density**: from 768px up, `html { font-size: 80% }` in `app.css`, so everything sized in rem renders at 80% (phones stay 100%). Text sizes `text-xs`…`text-2xl` are also fluid between 1280px and 1920px. **Don't use px for text** (`text-[10px]`) or for small boxes that hold text — px doesn't shrink with the page and overflows its rem-sized container. Use rem (`text-[0.625rem]` = 10px at 100%). Large layout widths may stay in px.

## Environment Variables

```
VITE_SUPABASE_URL=        # Supabase project URL
VITE_SUPABASE_ANON_KEY=   # Supabase anon key
```

Typed in `vite-env.d.ts`. Example in `.env.example`.

## Supabase Backend

### Key Tables

`profiles`, `teams`, `tasks`, `task_assignees`, `task_team_links`, `placements`, `task_placements`, `team_statuses`, `team_content_types`, `custom_properties`, `absences`, `shifts`, `permissions`, `activity_log`, `notifications`, `telegram_links`, `task_comments`, `docs`, `user_team_orders`, `accreditations`, `subscriptions`, `subscription_payments`, `renewal_reminders`

### RLS Policy Model

- SELECT: full-access members see everything; external collaborators (`access_scope = 'related_only'`) are narrowed to the rows granted to them — see `is_full_access()` and the `*_select_scope` policies
- Mutations: team-scoped for regular users, unrestricted for admins
- Admin check: `is_admin()` helper function
- **`profiles` has no UPDATE policy at all** — `20260811000000_external_collaborator_access.sql` dropped every policy on the table and recreated only SELECT, INSERT and DELETE. A direct `from('profiles').update(...)` is therefore refused by RLS, and PostgREST reports that refusal as success with zero rows affected, so it fails silently. Every profile write goes through a `SECURITY DEFINER` RPC instead:
  - `update_own_profile(p_name, p_job_title, p_avatar, p_birthday, p_clear_birthday)` — the caller's own row
  - `set_member_access_scope(p_profile_id, p_access_scope, p_team_ids, p_role)` — admin: role, access scope, team membership
  - `set_member_birthday(p_profile_id, p_birthday)` — admin: anyone's birthday
- Per-user data (e.g. `user_team_orders`): `user_id = (SELECT id FROM profiles WHERE auth_user_id = auth.uid())`

### Edge Functions (Deno)

- `invite-user` — Admin-only user invitation
- `send-telegram` — Send Telegram notifications to linked users
- `telegram-webhook` — Public webhook for `/start CODE` linking flow

### Scheduled jobs (Vercel Cron)

`vercel.json` declares the crons; each `path` is a serverless function in `api/*.ts` (`deadline-reminders`, `equipment-overdue`, `renewal-reminders`), all meant to run at `0 8 * * *` UTC (11:00 Europe/Kyiv in summer, 10:00 in winter — Vercel crons are UTC-only and do not follow DST). Vercel injects `Authorization: Bearer ${CRON_SECRET}`; the handlers use the service-role client and dedup through a claim table (`task_deadline_reminders`, `renewal_reminders`) or a `last_*_ping_at` column, so re-running one is idempotent. Trigger one by hand with `curl -H "Authorization: Bearer $CRON_SECRET" $PUBLIC_APP_ORIGIN/api/<name>`. **`api/*.ts` run as native Node ESM** (`package.json` has `"type": "module"`): a relative import from `lib/` must carry an explicit `.js` extension (`'../lib/renewals.js'`) — Vercel compiles and renames the `.ts` sources, and an extensionless specifier crashes the deployed function on load with a 500 before the auth check runs; Vite and Vitest resolve either form, so the mistake only shows in production. **The Vercel Hobby plan caps a project at two cron entries** and a third fails the deploy — chain an extra handler from an existing one instead (`api/renewal-reminders.ts` exports `runRenewalReminders()` for exactly that).

### Realtime

Subscribed tables (see `hooks/useRealtimeSync.ts`): `tasks`, `task_comments`, `tickets`, `profiles`, `team_members`, `absences`, `shifts`, `task_team_links`, `team_statuses`, `team_placements`, `team_hidden_columns`, `team_person_field_config`, `notifications`, `task_access_revisions`, `accreditations`, `subscriptions` (the last two are admin-only and refetched only for admins). Strategy: full refetch on any change event.

Every (re)subscribe of the private `task-access-*` channel — i.e. every reconnect after sleep, a network change or a dropped socket — runs a full `reloadData()`. **A failed fetch must never be committed as an empty value**: `loadAllData` keeps the slice the store already holds when its fetch rejects, and `reloadData` throws `DataReloadError` so `useRealtimeSync` retries with backoff. Falling back to `[]` there emptied every board and table in long-open tabs until a manual reload. Likewise `lib/supabase.ts` wraps `fetch` (`lib/sessionGuardedFetch.ts`) so a REST/Storage/Functions request that supabase-js downgraded to the anon key after a failed token refresh is rejected instead of returning RLS's empty 200, and a token refresh the auth server failed to answer (408, 429, any 5xx) is reported to auth-js as a network failure — auth-js otherwise deletes the stored session on a 500 or a rate limit; after a 429 refreshes pause until `Retry-After`. Sign-outs go through `authStore.logout()`, which falls back to `signOutOnThisDevice()` (`lib/supabase.ts`) when `signOut()` cannot reach the server — auth-js removes nothing from storage in that case.

**A subscription only fires if the table is a member of the `supabase_realtime` publication.** Subscribing to a table that is not published attaches without error and then silently receives nothing — clients keep the snapshot they loaded until a full page reload. Any table added to `useRealtimeSync` therefore needs `ALTER PUBLICATION supabase_realtime ADD TABLE` in the same migration (see `20260818000000_realtime_publication_backfill.sql`).

## Code Style

- **Prettier**: 120 char width, single quotes, semicolons, trailing commas (all), 2-space indent
- **ESLint**: `@typescript-eslint/no-explicit-any` = warn, `@typescript-eslint/no-unused-vars` = warn (prefix `_` to suppress)
- **ESLint strict React rules** (errors, not warnings):
  - `react-hooks/set-state-in-effect` — Do NOT call `setState` directly in a `useEffect` body. Move state resets into event handlers instead of reacting to state changes in effects.
  - `react-hooks/refs` — Do NOT pass functions that read `.current` from refs to render-prop callbacks (e.g. `renderTrigger`). The linter traces ref access through closures. Use `useLayoutEffect` for synchronous ref reads after state changes instead.
- **Imports**: No path aliases used in practice (despite `@/*` config). Use relative paths.
- **Exports**: Named exports for components. `export default` only on page-level components (Dashboard, Workspace, Schedule, LoginPage).
- **No barrel exports** at component root — import directly from file, except `components/ui/index.ts`.

## Build & Code Splitting

Vite builds with manual chunk splitting configured in `vite.config.ts`:

- `vendor-recharts` — Recharts library
- `vendor-supabase` — Supabase client
- `vendor-tiptap` — Tiptap editor extensions

Route components and modals are lazy-loaded via `React.lazy()` to keep all chunks under 500KB.

## PWA

The app ships as an installable PWA via `vite-plugin-pwa` (configured in `vite.config.ts`). Manifest metadata (name, theme color, icons) lives in that plugin block — it is the single source of truth. A service worker is generated by Workbox at build time; `registerType: 'prompt'` means users see a sonner toast on update rather than an auto-reload (protects Tiptap/modal unsaved state). `components/PWAUpdater.tsx` drives the prompt; `components/OfflineBanner.tsx` shows a thin banner when `navigator.onLine` is false. Supabase calls intentionally bypass the SW (different origin) — the cached shell opens but data requires network.

Icons live in `public/` (`favicon.ico`, `pwa-*.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`) and are generated from `public/logo.svg` via `npm run generate-pwa-assets` (config in `pwa-assets.config.ts`, preset `minimal-2023`). Regenerate and commit when the logo changes. `devOptions.enabled` is `false` so the SW stays out of `npm run dev`; test PWA behavior via `npm run build && npm run preview`.

## Testing

Minimal test coverage. Vitest with jsdom and Testing Library. Run with `npm run test:run`. Current tests are smoke-level only (import verification in `test/smoke.test.tsx`).

## Working with This Codebase

### Adding a New Component

1. Create `components/YourComponent.tsx` with `React.FC<Props>` and named export
2. Use UI primitives from `components/ui/` instead of inline Tailwind for buttons, inputs, labels, badges, cards, dividers
3. Use role classes (`bg-surface`, `text-fg`) — they cover dark mode; a raw colour that has no role yet needs its `dark:` pair

### Adding a New Route/View

1. Create component in `components/` with `React.lazy()` wrapper in `routes.tsx`
2. Add route definition in `routes.tsx` under the `AppLayout` children
3. Add sidebar entry in `Sidebar.tsx`
4. Navigate via `useNavigate()` from React Router

### Adding a New Store Action

1. Add to `dataStore.ts` following optimistic update pattern
2. Call corresponding `lib/database.ts` function
3. Handle errors with toast or state rollback

### Adding a New DB Query

1. Add to `lib/database.ts` with a mapper function for snake_case → camelCase
2. Follow naming: `fetch*` / `upsert*` / `delete*` / `sync*`

### Adding a New Supabase Table

1. Create migration in `supabase/migrations/`
2. Add RLS policies (SELECT for authenticated, mutations based on role)
3. Use `(SELECT id FROM profiles WHERE auth_user_id = auth.uid())` for user-scoped RLS — NOT `auth.uid()` directly (profiles.id differs from auth.uid)
4. Add mapper and fetch/upsert functions to `lib/database.ts`
5. Add Realtime subscription in `hooks/useRealtimeSync.ts` if needed — and add the table to the `supabase_realtime` publication in the migration, or the subscription silently never fires

### Adding a column to `profiles`

The table has no UPDATE policy (see **RLS Policy Model**), so a new column is readable the moment it exists but **not writable until an RPC gains a parameter for it**. A `from('profiles').update(...)` added alongside the column looks like it works and changes nothing.

1. `ALTER TABLE public.profiles ADD COLUMN ...` in a migration
2. Give the column a write path — add a parameter to `update_own_profile` for self-service, and/or a dedicated admin RPC alongside `set_member_access_scope`. Adding a parameter means `DROP FUNCTION` then recreate: extra parameters produce an _overload_, and the existing call then resolves ambiguously
3. `COALESCE(p_new, p.existing)` cannot blank a column — a field the user can clear needs its own `p_clear_*` flag
4. `REVOKE ALL ... FROM PUBLIC, anon, authenticated` then `GRANT EXECUTE ... TO authenticated` on the new signature, matching `20260813000000_harden_function_privileges.sql`
5. Add the column to the `fetchMembers` select list and to `mapProfile` in `lib/database.ts`

**Apply the migration before merging to `main`.** Vercel deploys production from `main`, and `fetchMembers` names its columns explicitly — a deployed bundle selecting a column the database does not have gets a 400, which throws out of `fetchMembers` and takes down the whole data bootstrap, not just the new field.

### Breaking schema changes (drop / rename columns)

PWA SW strategy auto-activates new versions, but the **already-loaded page** keeps the old JS bundle in memory until the user reloads. Therefore a column drop or rename must NEVER ship in the same release that introduces the replacement — old clients on a stale tab still issue queries against the removed column and crash (see incident around `tasks.status` → `tasks.status_id` rollout).

Two-phase rollout for any breaking column change:

1. **Release A** — add the new column / FK, backfill it, deploy code that reads both old and new (mapper falls back). Old column stays alive.
2. **Wait ≥ 1 week** so SW-updated clients finish reloading.
3. **Release B** — drop the legacy column. Now even cached tabs talk to the new schema.

Audit/log columns that store frozen labels can be skipped (see how `notifications.entity_data` was left untouched in `20260508000000_status_id_fk.sql`).
