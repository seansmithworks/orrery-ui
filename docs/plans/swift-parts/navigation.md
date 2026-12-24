# Navigation
**Web source:** `kit/shell/AppShell.tsx`, `kit/shell/shell.css`, `kit/sidebar/Sidebar.tsx`, `kit/sidebar/sidebar.css`, `example/kit/shell.kit.spec.ts`. **Native base:** `NavigationSplitView` with a `List(selection:)` in `.listStyle(.sidebar)`, a `NavigationStack` in the detail column, `DisclosureGroup` for groups, `.inspector` for the aside, `TabView` when tabs are given: the system owns collapse, column width, focus and state restoration. **iPhone / Mac:** iPhone shows one column at a time; iPad follows the size class; Mac keeps the columns and lets a person hide the sidebar.
## What it does
Frames an app: a list of pages in titled sections, the page that is open, and an optional details pane. On a narrow screen the list steps out of the way until asked for.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| AppShell `sidebar` | `sidebar:` builder | Column when wide; behind one control when narrow (`AppShell.tsx:71`) |
| `header` | `.toolbar`, `.searchable` | Search and global actions |
| `children` | detail builder | The open page |
| `aside` | `.inspector(isPresented:)` | Beside the page when wide |
| `asideLabel` ("Details") | accessibility label on the inspector's content | Names the pane (`AppShell.tsx:119`) |
| `tabBar` | tabs builder, `TabView` | Narrow only; replaces the sidebar control, never both (`AppShell.tsx:71`) |
| `menuLabel` ("Menu") | not needed: system does it | The system names its back and sidebar buttons |
| Sidebar `header`, `footer` | builders | Footer stays put while the list scrolls (`sidebar.css:48-56`); proposed `.safeAreaInset(edge: .bottom)` |
| NavList `aria-label` or `aria-labelledby` | accessibility label on the `List` | Required on web: names the navigation (`Sidebar.tsx:59-66`) |
| Section `title` | `Section("Workspace")` | Sentence case, never capitals (`sidebar.css:77`); names its rows |
| Item `href`, `current` | item `id`, one `selection` | Exactly one current page (`sidebar.catalog.json`, a11y) |
| Item `icon` | `Label` image | Decoration, not spoken (`Sidebar.tsx:157`) |
| Item `count` | `.badge(Text)` | 0 is drawn; only "no count" hides it (`Sidebar.tsx:162`) |
| Group `label`, `icon`, `defaultOpen` | group item, `startsOpen: Bool?` | See States |
| `className`, other div props | not needed | |
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Narrow, page showing | launch (`AppShell.tsx:70`) | the person asks for the list | The page is first, not the list. Proposed: `preferredCompactColumn` starts at `.detail` |
| Narrow, list showing | menu button or back | a page is chosen, the current page included, or it is dismissed | Opening or closing a group does not dismiss it: only links do (`AppShell.tsx:104`) |
| Wide | enough width (web: 768px of the shell itself, `shell.css:158`) | too narrow | Same selection on both sides of the change (`shell.kit.spec.ts:229-238`). Proposed: the size class decides, no number of ours |
| Row current | its page is showing | another page is chosen | A press on empty space must not clear it |
| Group open | at first: `startsOpen` if given, else when it holds the current page at any depth (`Sidebar.tsx:183-199`) | its toggle | Later selection changes neither open nor close it |
| Aside | given | not given | Web: below the page when narrow (`shell.css:167`) |
## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| Tab to each row | Tab to the list, Up and Down between rows | yes |
| Enter on a link | selection follows the arrows | yes |
| Enter or Space on a group (`shell.kit.spec.ts:310-323`) | Right opens, Left closes | yes, in a sidebar `List` |
| Escape closes the drawer (`shell.kit.spec.ts:269`) | back, or edge swipe on iPhone | yes |
| none | Control-Command-S hides the sidebar on Mac | add `SidebarCommands()` |

Hover firms a row that is not current; touch never sticks in hover (`sidebar.css:199-205`). All system claims here are general knowledge, not checked on a device.
## VoiceOver
- Row: label is the page name; the count follows ("Signals 3", `shell.kit.spec.ts:336`). Proposed: count as the value, so the caller can word it ("3 unread").
- Current row: selected trait, the native form of `aria-current="page"` (`Sidebar.tsx:153`). Section titles: header trait, from the system section header; on web a plain span that names its list (`Sidebar.tsx:110-116`). Group: expanded or collapsed, from `DisclosureGroup`.
- Order: sidebar header, list, footer; then toolbar, page, aside.
- When the list closes after a choice, web focus returns to the menu button (`shell.kit.spec.ts:232`). Proposed: let the system move focus to the new page; no announcement of ours. No swipe or drag, so no custom actions.
## Dynamic Type
Web labels never wrap (`sidebar.css:128`) and have no ellipsis. Proposed: one line at ordinary sizes, wrapping at accessibility sizes; the count and chevron are never pushed off. Rows grow; the footer must not cover the last row.
## Reduced motion
| Movement | Reduced form |
|---|---|
| Drawer slides in (`shell.css:141`) | Fade only (`dialog.css:132-149`). Native push and column moves: system setting |
| Chevron turns, row color eases (`sidebar.css:218-227`) | Instant change |
## Touch size
`theme.hitTarget` is the least row height on iPhone and iPad, group toggles included (`sidebar.css:115`). On Mac use the system row height, as `TextField.swift` does. Nothing is smaller on web.
## Tokens
| Role | Web | Swift |
|---|---|---|
| Page ground / stepped ground | `--page`, `--layer-1` | `theme.colors.page`, `.layer1` |
| Row text, hovered, section title | `--text-muted`, `--text`, `--text-muted` | `theme.colors.textMuted`, `.text`, `.textMuted` |
| Current fill and its text | `--selected`, `--on-selected` | `theme.colors.selected`, `.onSelected` |
| Current text in a brand with no fill | `--text` (`sidebar.css:182-187`) | `theme.colors.text` |
| Focus ring | `--accent`, `--ring-width` | `theme.colors.accent`, `theme.border.ringWidth` |
| Region rule, footer hairline | `--line-strong`, `--line`, `--line-width` | `theme.colors.lineStrong`, `.line`, `theme.border.lineWidth` |
| Row corner | `--radius-control` | `theme.radius.control` |
| Row / title and count / header size | 14 / 13 / 17 | `theme.typography.bodySm` / `.caption` / `.subhead` |
| Aside width | `--layout-rail` | `theme.spacing.layoutRail` |

**No token yet:** `--kit-sidebar-width`, `--kit-layout-step`, `--kit-layout-rule`, `--kit-layout-gap`, `--kit-layout-gutter` (not the same as `spacing.layoutGutter`), `--kit-nav-active-fill`, `-weight`, `-underline`, `--kit-font-display`, `--kit-weight-title`, `--kit-weight-label`, hover and press mixes.
## Different from the web
- No hand-built drawer or menu button: the split view collapses by itself.
- The web renders the sidebar twice (`AppShell.tsx:81`, `:108`), so column and drawer keep separate open groups. Keep one state.
- Pressing the current row may not change a `List` selection, so "close the list" cannot hang on selection change alone (general knowledge; check on a device).
- A numeric `.badge(0)` hides itself (general knowledge); pass `Text` to show 0.
- Draft 128: the drawer and chevron mirror in right-to-left (free natively); a current fill may be a light tint with ordinary `text` on it, `onSelected` only on a solid fill; rows outside a section are no longer list items (no native effect).
## Open for the design owner
1. Current row: system highlight tinted by the brand, or the brand's fill, weight and underline (needs the tokens above)?
2. Sidebar ground: system glass, or `page` / `layer1`?
3. iPhone aside: below the page as on web, or the sheet the system inspector turns into? A sheet needs a button to open it and must start closed, or it covers the page.
4. If a link opens a page inside a closed group, should the group open? The web leaves it closed and the current row hidden.
5. Is a count of 0 worth showing?
