# Page header
**Web source:** `kit/pageheader/PageHeader.tsx`, `kit/pageheader/pageheader.css`, `pageheader.catalog.json`. **Native base:** `.navigationTitle`, `.navigationSubtitle` (iOS 26 and later; on macOS already) and `.toolbar` on the page inside the `NavigationStack`: the title, back button and actions then belong to the system bar. **iPhone / Mac:** iPhone shows a large title that shrinks on scroll and a back button; Mac shows title and subtitle in the window's toolbar.
## What it does
Says what page this is, in a word or two with an optional line under it, and holds the page's main actions, the way back up, and an optional row of views.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `title` | `title: String` | Required. The page's one top heading (`PageHeader.tsx:58`); one per page |
| `description` | `subtitle: String?` | One line under the title, muted (`PageHeader.tsx:59`) |
| `breadcrumb` | `trail: [OrreryCrumb]` | Links up the tree, the last one the current page (`PageHeader.tsx:12`) |
| `breadcrumbLabel` ("Breadcrumb") | same, only if a trail is drawn | Names the trail (`PageHeader.tsx:50`) |
| `actions` | `actions: [OrreryPageAction]` | One primary, one or two quiet (`PageHeader.tsx:16`) |
| `tabs` | `views:` builder | Row under the title that switches the page's views; native start: segmented `Picker` |
| `size` m, l (draft 128 only) | `size:` | See Dynamic Type; leave out unless 128 lands |
| `className`, `ref`, other div props | not needed | |
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Title only | nothing else given | | No empty subtitle, trail, action or view row is drawn (`PageHeader.tsx:48-67`) |
| Actions fit | room beside the title | too narrow | Web wraps them to a line below, never hides one (`pageheader.css:78-84`) |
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
- Order: back or trail, title, subtitle, actions, views (`PageHeader.tsx:46-69`). In a system bar the actions may come before a large title; accept that.
- No announcements, swipes or drags in the web code, so no custom actions.
## Dynamic Type
Web title and description wrap and never truncate (no `nowrap` or ellipsis in `pageheader.css`); the trail wraps too (`:38`). System bar titles can cut long text, so keep titles to a word or two. Proposed: where a title or subtitle would be cut at accessibility sizes, draw both in the content so they wrap. The primary action stays reachable at every size. With draft 128, size `l` uses a larger title and steps down when the header is under 440px wide.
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
| Size `l` title, narrow, description (128) | 44, 30, 16 | `theme.typography.title`, `.stat`, `.body` (`stat` is always bold; web uses the brand's title weight) |

**No token yet:** `--kit-font-display`, `--kit-weight-title`, `--kit-layout-gap`, `--kit-layout-rule` (whether a brand is ruled).
## Different from the web
- No drawn trail on iPhone: the back button and its long-press menu do that job. Back follows the stack, not the trail, so a page opened from a link must fill the stack with its ancestors first.
- Actions go in the toolbar, not a wrapping row. The system may move the quiet ones into an overflow menu; never the primary: give it the `.primaryAction` placement and check it on a narrow iPhone and Mac window.
- No `ref` and no landmark: neither exists natively.
## Open for the design owner
1. System title, or a title drawn in the content in the brand's face? The system bar gives little control over the font.
2. Mac and wide iPad: draw the trail, or rely on back and the sidebar?
3. Ruled brands: draw the rule under a system bar, or let the system's scroll edge stand in?
