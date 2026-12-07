# UI guide

Read before writing UI code. The running app is the design reference (browser preview at http://localhost:1420).

## The one-file rule

1. **Tokens** live only in `src/styles/globals.css` (the single source): colours, `--radius` and radius roles, motion variables, and the bridge that points transitions.dev's own colours and corners at our tokens.
2. **Primitives** (shadcn in `src/components/ui/`, transitions.dev snippets) read tokens only.
3. **Features** use primitives and token classes only: no hex, px radii, `rounded-md/lg/xl/full` or durations.

A value with no token gets a token first. Changing the look = editing `globals.css`.

## Rules

- shadcn components and class names (`bg-card`, `text-muted-foreground` …). App tokens: `bubble-in/out`, `success`, `warning`, `highlight`.
- Motion is copied from transitions.dev (`docs/transitions/`), never re-made. Keep its `prefers-reduced-motion` guards.
- No shadows. Separation = surface colour + 1px border.
- No uppercase section labels. Groups are separated by a divider.
- Inputs: `bg-background dark:bg-input/30`. Selected rows: `bg-sidebar-accent`.
- Icons: `reicon-react`.
- Phone = one pane + bottom tabs; 768–1279 = list + one pane; ≥1280 = three panes. Nothing overflows at 390 px.

## Radius roles (from `--radius`)

| Class | Value | For |
|---|---|---|
| `rounded-field` | radius | inputs, composer, tab tracks |
| `rounded-control` | radius − 4px | all buttons, chips, tooltip |
| `rounded-item` | radius − 2px | chat and result rows |
| `rounded-bubble` | radius + 2px | bubbles (`rounded-tl/tr-notch` for the tail) |
| `rounded-surface` | radius + 4px | dialogs, toasts, popovers |
| `rounded-pill` | full | avatars, badges, dots, day labels |

Nested corners are concentric: a control inside a field with `p-1` is field − 4px.

## Spacing (4px steps)

4px inside a run of messages · 8px related items · 12px sender change / sections · 16px panel padding · 24px around day labels.

## Layout

- Edge-to-edge window, panes split by 1px borders. Sidebar 320px, Results 340px, conversation takes the rest.
- Every pane starts with the same 60px header and a border under it.
- **Sidebar:** brand + Choose chats (+) · All/Client/Team · Find a chat · chats (pinned first, pin icon, divider) · footer: sync status, Sync, Theme, Settings.
- **Conversation header:** Starred · Search this chat · Jump to date.
- **Messages:** avatar and name only on the first message of a run. Hover actions: Done, then Star.
- **Composer:** one line at the bottom, centred `max-w-2xl`: Ask/Search toggle · input · send.
- **Results:** snippet first, then chat · date · Done; tabs All / Done / Starred.

## Component map

| UI | shadcn | transitions.dev |
|---|---|---|
| Tabs (chats, results, Ask/Search) | Tabs | 16 tabs-sliding |
| Icon buttons | Button + Tooltip | 17 tooltip |
| Done / Star / theme toggle | Button | 09 icon-swap |
| "Marked as done" + Undo | Sonner | 22 toast + 10 success-check |
| Sync status text | — | 04 text-states-swap |
| Sync / Preparing search progress (`ProgressPanel`, sidebar above footer) | — | 07 panel-reveal + 36 number-subtle-change (bar itself not animated: no snippet) |
| Menus | DropdownMenu | 05 menu-dropdown |
| Settings, Choose chats | Dialog | 06 modal |
| Switching chats, phone panes | — | 08 page-side-by-side (`PageSwap`, pane wrappers) |
| Results loading | Skeleton | 14 skeleton-reveal (keep content in flow) |
| Search clear (×) | Input | 13 input-clear |
| Ask thinking / answer (later) | — | 28 thinking-states · 30 streaming-text |
