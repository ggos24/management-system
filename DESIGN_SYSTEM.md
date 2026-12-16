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

## Sharing with other services

Plan: a monorepo with `packages/tokens` (the token part of `app.css`), `packages/ui` (this folder) and
`packages/preferences` (interface size, theme); see the design-system doc linked from the project.
