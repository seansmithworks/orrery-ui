# EmptyState

> The web part is still a draft (draft 129). Lines below cite "draft 129, file:line" and can move until it merges.

**Web source:** draft 129 `kit/emptystate/EmptyState.tsx`, `emptystate.css`, `emptystate.catalog.json`, `EmptyState.example.tsx`, `emptystate.test.tsx`. **Native base:** `ContentUnavailableView` (label, description, actions): it has the same three parts. It centers itself and usually shows a picture, which the web part rules out (`EmptyState.tsx:26-27`), so see Open. **iPhone / Mac:** the same; only the width of the space differs.

## What it does
Stands where a list, table or page's content would be: says why there is nothing, and the one thing to do next.

## Inputs
| Web | Swift (proposed) | Must do |
|---|---|---|
| `kind` | `.first`, `.none`, `.error` | Required, no default. Only error draws a sign (`EmptyState.tsx:50-52`). Beware `.none` when the value is optional; proposed name `.noMatches` |
| `title` | `String` or `Text` | Required; says what is so: "No invoices yet" |
| `description` | `Text?` | Absent means no line and no gap (`EmptyState.tsx:54-56`) |
| `actions` | `@ViewBuilder`, may be empty | One next step, at most one quieter button after it (`EmptyState.tsx:18`); empty means no row and no gap (`:57-59`) |
| `level` 2 3 4 | `headingLevel: AccessibilityHeadingLevel = .h2` | Changes what is read, never the size (`EmptyState.tsx:20`) |
| `className`, `ref`, other attributes | not needed: SwiftUI modifiers do it | |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| First | nothing has been made yet | the first item exists | Says what will be here and how to start (`emptystate.catalog.json:38`) |
| No matches | a search or filter finds none | results, or it is cleared | Title names what was asked; action clears it (`:39`) |
| Error | content did not load | it loads | Sign drawn; action tries again (`:40`). Not for an error while content is still there: that is Callout (`:44`) |

It has no states of its own; its buttons have theirs (`emptystate.css:1`). Loading is not one: the web part has no loading kind, so the owner of the content must not show this while waiting (proposed rule).

## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| Tab reaches the actions | Tab with keyboard navigation on | Yes |
| Space, Return press | native `Button` | Yes |
| After "Clear search" focus returns to the search field, since the button is about to go (`EmptyState.example.tsx:24-28`) | `@FocusState` on the caller's field | No: the caller does it; document it on the part |

## VoiceOver
- **Title:** `.isHeader` plus `.accessibilityHeading(level)`; one under the heading it sits beneath, so none is skipped (`emptystate.catalog.json:53`).
- **Order:** title, description, actions. Do not combine them into one element: the title must stay a heading and the buttons must stay buttons.
- **Sign:** hidden (`emptystate.test.tsx:31-38`); the title carries the meaning.
- **Announcements:** none by itself. The caller announces: a count as results change ("0 people"), politely, from something always on screen (`emptystate.catalog.json:54`); an error that replaces content after the page has loaded, at once (`:55`). Proposed: `AccessibilityNotification.Announcement`, `.low` for the count (`.default` interrupts, by Apple's docs) and `.high` for the error. Not checked on a device.
- No swipes, so no custom actions.

## Dynamic Type
- Title and description wrap and never truncate; long words break (`emptystate.css:17`).
- Web stacks the actions, each as wide as the state and the main one first, when the state itself is under 440 wide, not the screen (`emptystate.css:5,53-59`). Proposed: the same on this part's own width, and always at accessibility sizes.
- Proposed: the caller puts it in a scroll view when it fills a page, so a very large title is never cut off.

## Reduced motion
No movement in the web code. Proposed: none added here; a caller that swaps content for it uses a fade at most.

## Touch size
Each action at least `theme.hitTarget` tall; the part adds nothing else to tap.

## Tokens
| Role | Path |
|---|---|
| Title, description | `theme.colors.text`, `theme.colors.textMuted`; `theme.typography.subhead` (17), `theme.typography.bodySm` (14) |
| Sign (error only) | `theme.colors.negative` |
| Above and below; under the sign; title to description; to actions; between actions | `theme.spacing.space32`, `space12`, `space4`, `space20`, `space12` |

**No token yet:** reading width of the words (six 72 steps, "un-dialed", `emptystate.css:26-30`), the 440 width where actions stack, title weight and family (`--kit-weight-title`, `--kit-font-display`), sign size (24, `EmptyState.tsx:51`).

## Different from the web
- `level` maps to an accessibility heading only; there is no page outline to fit into.
- Passing `role="alert"` through (`emptystate.test.tsx:49-54`) has no match: use an announcement.

## Open for the design owner
1. `ContentUnavailableView` centered as on every iPhone and Mac app, or the web's leading edge with no picture? The second needs a plain stack instead of the system view.
2. Web's own text disagrees on the main action: the catalog says a primary button for all three kinds (`emptystate.catalog.json:26`), the example uses primary only for first (`EmptyState.example.tsx:56,66,75`).
