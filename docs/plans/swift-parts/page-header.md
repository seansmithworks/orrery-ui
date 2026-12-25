# Page header
**Web source:** `kit/pageheader/PageHeader.tsx`, `kit/pageheader/pageheader.css`, `pageheader.catalog.json`. **Native base:** `.navigationTitle`, `.navigationSubtitle` (iOS 26 and later; on macOS already) and `.toolbar` on the page inside the `NavigationStack`: the title, back button and actions then belong to the system bar. **iPhone / Mac:** iPhone shows a large title that shrinks on scroll and a back button; Mac shows title and subtitle in the window's toolbar.
## What it does
Says what page this is, in a word or two with an optional line under it, and holds the page's main actions, the way back up, and an optional row of views.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `title` | `title: String` | Required. The page's one top heading (`PageHeader.tsx:68`); one per page |
| `description` | `subtitle: String?` | One line under the title, muted (`PageHeader.tsx:69`) |
| `breadcrumb` | `trail: [OrreryCrumb]` | Links up the tree, the last one the current page (`PageHeader.tsx:17`) |
| `breadcrumbLabel` ("Breadcrumb") | same, only if a trail is drawn | Names the trail (`PageHeader.tsx:60`) |
| `actions` | `actions: [OrreryPageAction]` | One primary, one or two quiet (`PageHeader.tsx:21`) |
| `tabs` | `views:` builder | Row under the title that switches the page's views; native start: segmented `Picker` |
| `size` m (default), l | `size:` | `l` is the large title; build it |
| `className`, `ref`, other div props | not needed | |
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Title only | nothing else given | | No empty subtitle, trail, action or view row is drawn (`PageHeader.tsx:58-77`) |
| Actions fit | room beside the title | too narrow | Web wraps them to a line below, never hides one (`pageheader.css:79-85`) |
| Views given | `tabs` set | | The header drops its own rule and the space above it (`pageheader.css:26-29`) |
| Ruled brand | brand draws rules | | Rule under the header, unless views are given (`pageheader.css:16-20`) |
| Scrolled | content moves | back to top | Web scrolls the header away with the page (no sticky rule). Native: title stays in the bar |
## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| Tab through trail, actions, views | same order on Mac and iPad with full keyboard access | yes |
| Enter on a trail link | Command-[ goes back | Proposed; add it if the stack does not |
| none | shortcut on the primary action, such as Command-N | Proposed; the caller sets it |

Trail links firm from muted to `text` on hover (`pageheader.css:68-72`). System claims are general knowledge, not checked on a device.
## VoiceOver
- Title: header trait (web h1), from the system title; add `.isHeader` if drawn in content. Subtitle is read after it.
- Trail, if drawn: a container named by the label; the slash is not spoken; the last item is the current page and not a button (proposed; web's example keeps it a link with `aria-current="page"`).
- Every action keeps a text label, even when the bar shows only its icon.
- Order: back or trail, title, subtitle, actions, views (`PageHeader.tsx:52-79`). In a system bar the actions may come before a large title; accept that.
- No announcements, swipes or drags in the web code, so no custom actions.
## Dynamic Type
Web title and description wrap and never truncate (no `nowrap` or ellipsis in `pageheader.css`); the trail wraps too (`:38`). System bar titles can cut long text, so keep titles to a word or two. Proposed: where a title or subtitle would be cut at accessibility sizes, draw both in the content so they wrap. The primary action stays reachable at every size. Size `l` uses a larger, tightly tracked, balanced title, steps down when the header is under 440 wide, and aligns actions to the bottom of the title block instead of its center (`pageheader.css:106-126`).
## Reduced motion
The web header has no movement. Native title shrinking on scroll follows the finger and is the system's.
## Touch size
Trail links are 13px text with a `theme.hitTarget` tall press area (`pageheader.css:60-64`): do the same with a content shape on iPhone and iPad. Bar buttons get the system's size.
## Tokens
| Role | Web | Swift |
|---|---|---|
| Title | `--type-size-25`, `--text` | `theme.typography.lead`, `theme.colors.text` |
| Description | `--type-size-14`, `--text-muted` | `theme.typography.bodySm`, `theme.colors.textMuted` |
| Trail, its current item, slash | `--type-size-13`, `--text-muted`, `--text`, `--line-strong` | `theme.typography.caption`, `theme.colors.textMuted`, `.text`, `.lineStrong` |
| Rule | `--line-strong` | `theme.colors.lineStrong`, `theme.border.lineWidth` |
| Trail focus ring | `--accent`, `--ring-width`, `--radius-tick` | `theme.colors.accent`, `theme.border.ringWidth`, `theme.radius.tick` |
| Gaps: title to description, trail items, actions, row | 4, 8, 12, 16 | `theme.spacing.space4`, `.space8`, `.space12`, `.space16` |
| Size `l` title, narrow, description | 44, 30, 16 | `theme.typography.title`, `.stat`, `.body` (`stat` is always bold; web uses the brand's title weight) |

**No token yet:** `--kit-font-display`, `--kit-weight-title`, `--tracking-tight` (check the generated `typography.title` before adding any), and every `--kit-layout-*` below.

## Page spacing
The page around the header owns these (`kit/layout/layout.css`). Swift has no token for the `--kit-layout-*` hooks (they differ by brand): generate them; do not hard-code.

| Space | Web | On a phone (under 480 wide) |
|---|---|---|
| Between the page's blocks | `--kit-layout-section-gap` | at most `spacing.space40` |
| Header to content | `--kit-layout-header-gap`, else the section gap. Size `l`, and a header with nothing after it or a `Bleed` after it, keep the section gap | at most `spacing.space24` |
| Page top | `--kit-layout-gutter` | at most `spacing.space24` |
| Side margin | `--grid-margin`, else `--kit-layout-gutter` | follows the grid |
| Inside the header and inside a section | `--kit-layout-gap` | in a section at most `spacing.space16` |

The content column is at most `--kit-layout-max-width`, placed by `--kit-layout-lead` (0 starts at the leading margin, 0.5 centers). `--kit-layout-split` (pane ratio), `--kit-layout-seam` (between panes) and `--kit-layout-rule` (ruled brand) complete the set.
## Different from the web
- No drawn trail on iPhone: the back button and its long-press menu do that job. Back follows the stack, not the trail, so a page opened from a link must fill the stack with its ancestors first.
- Actions go in the toolbar, not a wrapping row. The system may move the quiet ones into an overflow menu; never the primary: give it the `.primaryAction` placement and check it on a narrow iPhone and Mac window.
- No `ref` and no landmark: neither exists natively.
## Open for the design owner
1. System title, or a title drawn in the content in the brand's face? The system bar gives little control over the font.
2. Mac and wide iPad: draw the trail, or rely on back and the sidebar?
3. Ruled brands: draw the rule under a system bar, or let the system's scroll edge stand in?
