# Tabs
**Web source:** `kit/tabs/Tabs.tsx`, `tabs.css`, `tabs.catalog.json`, `example/kit/tabs.kit.spec.ts`; base library `@ui-sdk/react/tabs` (read in another checkout with the same version line).
**Native base:** a segmented `Picker` with `.orreryPicker()` over the panels: the native control for a few views of one thing. `TabView` is the wrong base: on iPhone it is the app's bottom bar.
**iPhone / Mac:** same control. Four web rules may need a custom row, because a segmented picker likely cannot do them (own knowledge, not checked): a disabled tab, a row that scrolls, arrows that move without selecting, a count. See the open list.
## What it does
Shows one of two to six views of the same thing at a time. The views do not have their own address (catalog, useWhen).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `value` + `onValueChange` | `selection: Binding<ID>` | The app owns the choice |
| Root `defaultValue` | the binding's first value | Unset on web: the first enabled tab |
| List `aria-label` / `aria-labelledby` | the picker's title, required | Names the row (catalog, a11y) |
| List `activateOnFocus` | `selectsOnFocus: Bool = false` | Off: arrows move focus, Return or Space selects (`Tabs.tsx:59`) |
| Tab `value`, label | `id`, `title` | Short plain text, no buttons inside |
| Tab `disabled` | `isDisabled` | Cannot be selected, can still be reached |
| Tab `count` (draft 128 only) | `count: Int?` | Part of the tab's name |
| Panel `value` | `@ViewBuilder content: (ID) -> Panel` | Every tab has a panel |
| Panel `keepMounted` | `keepsPanels: Bool = false` | On: hidden panels keep their state |
| `className` | not needed | |

Horizontal only: the web leaves the vertical option out on purpose (`Tabs.tsx:24`).
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Selected | pressed, or Return/Space on it | another is selected | Exactly one panel shows, named by its tab (`tabs.kit.spec.ts:169`) |
| Focused, not selected | arrows reach it | focus moves on | The old panel stays until selected (`tabs.kit.spec.ts:196`) |
| Hover | pointer over an enabled tab | leaves | Real pointer only (`tabs.css:110`) |
| Disabled | app says so | app says so | Press, Return, Space do nothing (`tabs.kit.spec.ts:218`). If the selected tab becomes disabled it stays selected, and the row's one stop moves to the first enabled tab (base library) |
| Selected tab removed | tab list changes | at once | The first enabled tab is selected and the app is told (base library, only when Tabs owns the value; with `value` set, nothing changes). Proposed: do it here too, through the binding |
## Keyboard and pointer
| Web key | Native | Free? |
|---|---|---|
| Tab enters once, on the selected tab; next Tab goes to the panel or into it (`tabs.kit.spec.ts:278`) | same on Mac and iPad. On the web the panel is a stop only when it holds nothing focusable; otherwise Tab goes to its first control (base library). Do the second; a text-only SwiftUI panel is no stop | Partly |
| Left, Right: move focus, wrap at the ends; swapped right to left | same | Segmented picker: likely selects as it moves |
| Home, End | first and last tab, disabled ones included | No |
| Return, Space | select | No, if focus and selection are separate |
| With Command, Control, Option or Shift | ignored | No |
## VoiceOver
| Item | Rule |
|---|---|
| Label | The title. With a count, title then count |
| Traits | Selected on one. Disabled is dimmed and still read, so people learn it exists (`tabs.kit.spec.ts:227`) |
| Container | Tab bar trait on the row if custom, so each reads "tab, 1 of 3" (own knowledge, not checked) |
| Order | Row, then the shown panel. Hidden panels, kept or not, are not reachable |
| Announcements, custom actions | None: the selected trait speaks |
## Dynamic Type
Labels never wrap and never truncate; a row that does not fit scrolls sideways (`tabs.css:31`, `:63`) and a selected tab scrolls fully into view (`tabs.kit.spec.ts:381`). A focused one may stay cut off on main; draft 128 scrolls it fully into view too: do that. A segmented picker truncates instead (own knowledge). At accessibility sizes, Proposed: scroll, never shrink. Panel text wraps.
## Reduced motion
| Movement | Reduced |
|---|---|
| The selected bar slides to the new tab | Jumps (`tabs.css:149`) |
| Label color fades | Changes at once |
| Scrolling a tab into view | Proposed: jump |
## Touch size
Each tab is `theme.hitTarget` high (`tabs.css:58`). A system segmented control is shorter by default (own knowledge): give it the full hit area.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Label at rest; selected or hover | `--text-muted`; `--text` | `colors.textMuted`; `colors.text` |
| Selected bar | `--selected` | `colors.selected` |
| Divider | `--line`, `--line-width` | `colors.line`, `border.lineWidth` |
| Tab side padding; list to panel | `--space-12`; `--space-16` | `spacing.space12`; `spacing.space16` |
| Type, tab and panel | `--type-size-14` | `typography.bodySm` |
| Corner; focus ring | `--radius-control`; `--accent`, `--ring-width` | `radius.control`; `colors.accent`, `border.ringWidth` |

**No token yet:** `--kit-weight-label` at size 14, `--orr-tabs-disabled-share` (50%), `--orr-tabs-bar-weight` (twice `--line-width`), `--orr-dur`, `--orr-ease`. Draft 128's count uses `--type-size-12-5`, the size of `typography.data`.
## Different from the web
| Web | Here | Why |
|---|---|---|
| A panel with nothing focusable in it takes focus and a ring | Not copied by default | VoiceOver reads the text without it; scrolling by keyboard is not checked |
| Panel leaves the page when hidden | A `switch` drops its state too; `keepsPanels` must keep it | Same promise, different means |
## Open for the design owner
- Segmented picker everywhere, a custom underlined row everywhere, or a picker until something does not fit? The last means two looks.
- If the picker wins: may a disabled tab be left out, and may arrows select as they move?
