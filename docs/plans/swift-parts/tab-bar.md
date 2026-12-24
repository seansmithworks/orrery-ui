# Tab bar
**Web source:** `kit/tabbar/TabBar.tsx`, `tabbar.css`, `tabbar.catalog.json`; where it shows: `kit/shell/AppShell.tsx`. No base library: plain links.
**Native base:** `TabView(selection:)` with `Tab`, plus a modifier (Proposed: `.orreryTabBar()`), because the system bar already owns the safe area, selection and VoiceOver.
**iPhone / Mac:** iPhone shows the bar. The web hides it on a desktop layout and shows the sidebar (`shell.kit.spec.ts:281`). Proposed: no bottom bar on Mac; the same destinations go in a sidebar. iPad follows its width.
## What it does
Moves between an app's three to five top-level pages. It is navigation, not a panel switcher (`TabBar.tsx:68`); for panels inside one page use Tabs.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `aria-label` / `aria-labelledby` | not needed: system does it | Web needs a name because a page can hold several navs (`TabBar.tsx:7`) |
| Item `href` (required) | `Tab(value:)`, one stable id per page | Says which page opens |
| Item `current` | the `selection` binding | Exactly one is current (catalog, a11y) |
| Item `icon` (required) | `systemImage:` or `image:` | Decoration: hidden from VoiceOver, the label names the item (`TabBar.tsx:58`) |
| Item `children` (required) | the `Tab` title | One short word, always visible, never an icon alone (catalog, a11y) |
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Rest | page is not showing | it opens | Muted label (`tabbar.css:52`) |
| Current | its page is showing | another page shows | Marked for VoiceOver as well as drawn (`TabBar.tsx:55`) |
| Hover | pointer over an item that is not current | pointer leaves | Only with a real pointer (`tabbar.css:105`) |
| Pressed | finger or button down, not current | release | The current item has no pressed look (`tabbar.css:113`) |
| Focused | keyboard focus | focus leaves | Ring stays inside the item, never clipped (`tabbar.css:117`) |

There is no disabled, loading or badge state on the web.
## Keyboard and pointer
| Web key | Native | Free from the system? |
|---|---|---|
| Tab, Shift-Tab: item to item; no arrow keys (`TabBar.tsx:69`) | iPad and Mac: whatever `TabView` or the sidebar does | Expected yes; not checked on a device |
| Return on a link | opens the page | Expected yes; not checked |
## VoiceOver
| Item | Rule |
|---|---|
| Label | The title only. The icon adds nothing |
| Traits | Selected on the current item. System says "tab, 2 of 4" (own knowledge, not checked) |
| Order | Bar order equals page order. Web says to place the bar last in the page (`TabBar.tsx:19`) |
| Announcements, custom actions | None: no swipe or drag |
## Dynamic Type
The web label never wraps and has no truncation rule, so a long word would spill (`tabbar.css:57`). The system bar keeps its label size and shows a large copy on long press at accessibility sizes (own knowledge, not checked). Do not override that. Keep titles to one word in every language.
## Reduced motion
| Movement | Reduced |
|---|---|
| Color fades on label and icon, only when motion is allowed (`tabbar.css:123`) | Change at once. The system bar handles its own |
## Touch size
At least `theme.hitTarget` high, each item an equal share of the width with no gaps (`tabbar.css:35`, `:49`). The system bar should meet this; check on a device. Nothing is smaller on web.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Bar ground, top line | `--layer-1`, `--line`, `--line-width` | `colors.layer1`, `colors.line`, `border.lineWidth` |
| Label at rest, current | `--text-muted`, `--text` | `colors.textMuted`, `colors.text` |
| Current fill, icon on it | `--selected` at `--kit-chosen-fill`, `--on-selected` when solid | `colors.selected`, `colors.onSelected` |
| Icon shape, item corner | `--radius-round`, `--radius-control` | `radius.round`, `radius.control` |
| Gap, padding | `--space-4`, `--space-8` | `spacing.space4`, `spacing.space8` |
| Icon box, glyph | `--space-48`, `--space-32`, `--space-20` | `spacing.space48`, `.space32`, `.space20` |
| Label type | `--type-size-11`, `--kit-weight-label` | `typography.label` |
| Focus ring | `--accent`, `--ring-width` | `colors.accent`, `border.ringWidth` |

**No token yet:** `--orr-hover-mix`, `--orr-press-mix`, `--orr-dur`, `--orr-ease`. `--kit-chosen-fill` (how strong the current fill is) and `--kit-tabbar-active-fill` (0: no fill, a `selected` line along the bar's edge).
## Different from the web
| Web | Here | Why |
|---|---|---|
| Pads itself clear of the home indicator | Do not | The system bar already does; padding twice leaves a gap |
| Current link can be pressed and navigates again | Proposed: pressing the current tab returns to that page's top level | Expected on iPhone (own knowledge); the web has no code for it |
| Always on screen (sticky, `tabbar.css:14`) | Proposed: do not opt in to minimizing on scroll | Keeps the web promise |
## Open for the design owner
- Ground: the web's opaque first layer, or the system's glass?
- Current look: which of the brand's fill, tint or edge line maps to the system bar? `TabView` may only take a tint; the fill behind the icon may have no hook (not checked). The web's round shape is already noted as a clash with square brands (`BACKLOG.md:305`).
- More than five pages: the web says use other navigation. Same rule here?
