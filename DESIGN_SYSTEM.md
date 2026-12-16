# Design system

How UNITIES looks, and the rules that keep it consistent. Living reference: run `npm run dev` and open
`/dev/ui` (`components/DesignSystemShowcase.tsx`), which shows every token and component in both themes.

## Three layers

1. **Primitives** — Tailwind's palette (`zinc`, `red`, `emerald`, `amber`, `blue`…), its spacing scale and the
   Inter font. Not used directly in feature code.
2. **Semantic tokens (roles)** — defined once in `app.css`: a `--ds-*` variable per role with a light value in
   `:root` and a dark value in `.dark`, exposed to Tailwind through `@theme inline`. Because the dark value
   lives in the token, role classes need **no `dark:` variant**.
3. **Components** — `components/ui/*`, built only from roles. Feature code (Workspace, Schedule, TaskModal…)
   uses these components and role classes.

A theme or brand change is an edit to layer 2 only.

## Roles

| Role                                   | Classes                                                | Use for                                                       |
| -------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------- |
| `canvas`                               | `bg-canvas`                                            | Page background                                               |
| `surface`                              | `bg-surface`                                           | Cards, modals, panels                                         |
| `surface-raised`                       | `bg-surface-raised`                                    | Popovers, menus, dropdowns                                    |
| `surface-muted`                        | `bg-surface-muted`                                     | Inputs, sunken areas                                          |
| `surface-hover`                        | `hover:bg-surface-hover`                               | Row / list item hover                                         |
| `surface-strong`                       | `bg-surface-strong`                                    | Selected item, chip, hover on a surface                       |
| `surface-stronger`                     | `bg-surface-stronger`                                  | Pressed state, tracks, placeholders                           |
| `surface-inverse`                      | `bg-surface-inverse`                                   | Inverted blocks (tooltip)                                     |
| `fg`                                   | `text-fg`                                              | Main text                                                     |
| `fg-secondary`                         | `text-fg-secondary`                                    | Secondary text                                                |
| `fg-muted`                             | `text-fg-muted`                                        | Labels, meta text                                             |
| `fg-subtle`                            | `text-fg-subtle`                                       | Icons, hints, placeholders                                    |
| `fg-faint`                             | `text-fg-faint`                                        | Disabled text                                                 |
| `fg-inverse`                           | `text-fg-inverse`                                      | Text on `surface-inverse`                                     |
| `line`                                 | `border-line`                                          | Card and panel borders                                        |
| `line-control`                         | `border-line-control`                                  | Input and control borders                                     |
| `line-subtle`                          | `border-line-subtle`, `divide-line-subtle`             | Dividers inside a surface                                     |
| `line-strong`                          | `border-line-strong`                                   | Emphasised borders, toggle track                              |
| `focus`                                | `ring-focus`                                           | Focus ring (always `focus-visible:ring-2 ring-focus`)         |
| `accent` / `accent-fg`                 | `bg-accent text-accent-fg`                             | Primary action. Black/white today; the brand colour goes here |
| `danger`, `success`, `warning`, `info` | `text-danger`, `bg-danger-soft`, `text-danger-strong`… | Status: text/icon, tinted background, text on the tint        |

Text sizes: Tailwind `text-xs`…`text-2xl` (fluid on desktop, see `app.css`) plus `text-caption` (11px) and
`text-micro` (10px). Weights: 400 / 500 / 600 (700 only for page titles). Everything is in rem, so it follows
the per-account interface size (`--ui-scale`, Settings → Appearance).

Layers: `z-modal` for modals, `z-popover` for menus, selects and date pickers (they open above modals).

Radius: `rounded-md` for small controls and menu items, `rounded-lg` for buttons, inputs, cards and menus,
`rounded-full` for avatars, pills and icon buttons.

## Components (`components/ui`)

Button (`primary | secondary | danger | ghost | link`), IconButton, Input, Label, FormField, Badge, Card,
Divider, Toggle, Avatar, Modal, AlertBanner, Tabs (ARIA tabs, arrow keys), SegmentedControl (`track | ghost`).
Import from `components/ui` (the barrel). Each accepts `className` and merges it with `cn()`.

## Rules

- In feature code: no raw `zinc-*`/`gray-*` classes and no hex colours. ESLint warns about raw neutral colours
  outside `components/ui` (the remaining warnings are the backlog to clear).
- A new pattern used in two places becomes a component in `components/ui` (variant map + `cn()`, like Button).
- No `px` for text or text-holding boxes (they don't scale with the interface size).
- Category colours that are data, not UI state (team status colours, `STATUS_COLORS` in `constants.ts`, chart
  colours), stay as palettes in `constants.ts`.

## Starting a new service with this design system

For now the design system is shared by copying files, not through a package (owner decision 2026-12-16).
UNITIES is the master copy: change things here first, then copy them over. A new service needs React,
Tailwind CSS v4, `clsx` and `tailwind-merge`.

Copy these files, keeping the same paths:

| From UNITIES                                                                                                                            | What it is                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `app.css`, from the top through `@utility z-popover`, plus the "Interface size", "Desktop/tablet density" and "Fluid type scale" blocks | Tokens (colours, fonts, type scale, motion, layers), dark mode, interface-size scaling |
| `components/ui/*`                                                                                                                       | Components                                                                             |
| `components/icons.tsx` (only `X`, `User`, `AlertCircle` are needed by `components/ui`)                                                  | Icons                                                                                  |
| `hooks/useExitAnimation.ts`                                                                                                             | Used by Modal                                                                          |
| `lib/cn.ts`                                                                                                                             | Class merging that knows `text-caption` / `text-micro`                                 |
| `lib/uiScale.ts`                                                                                                                        | Interface size: options, apply, local cache                                            |
| `DESIGN_SYSTEM.md`                                                                                                                      | These rules                                                                            |
| the `no-restricted-syntax` rule in `eslint.config.js`                                                                                   | Warns about raw neutral colours                                                        |

Then in the new service:

1. Load the Inter font in `index.html` (the same Google Fonts `<link>` as UNITIES).
2. Import the copied CSS from the entry stylesheet; dark mode is the `dark` class on `<html>`.
3. Call `applyUiScale(readCachedUiScale())` once at startup. To save the size per account, copy the
   `user_ui_preferences` migration and `fetchUiScale` / `upsertUiScale` from `lib/database.ts`, and the
   Appearance settings screen (`components/AppearanceSettings.tsx`).
4. Open `/dev/ui` in both apps side by side (copy `components/DesignSystemShowcase.tsx`) to check they match.

When a token or component changes in UNITIES, copy the changed file to the other services in the same week.
If the services are later merged into one repository, these files become shared packages (`tokens`, `ui`,
`preferences`); see the design-system doc linked from the project.
