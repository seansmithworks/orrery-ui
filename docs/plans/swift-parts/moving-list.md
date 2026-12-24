# Moving list
**Web source:** `packages/motion/src/` `MoveList.tsx`, `MoveHandle.tsx`, `DragAway.tsx`, `finger.ts`, `focus.ts`, `move.css`. **Native base:** `List` with `ForEach.onMove` and `.swipeActions`: the system already does reorder, swipe, scrolling while dragging and row motion. **iPhone / Mac:** iPhone swipes and drags; Mac needs the menu and keys in plain reach. For something thrown away outside a list there is no system control: build that one.
## What it does
A list whose rows arrive, leave and change places, by drag, by keys or by a menu. A row, or anything else, can be dragged away; a button always does the same job.
## Inputs
| Web | Swift (proposed) | Must do |
|---|---|---|
| `items`, `getKey` | `Identifiable` data | an id is one row for its whole life |
| `label` | same, on the list | names the list for VoiceOver |
| `children` | row builder | |
| `onMove(key, to)` | `onMove(id, to)` | `to` is the row's **final index**. The system's `onMove` gives an insertion offset: when moving down, subtract 1; its `IndexSet` may hold several selected rows on a Mac (own knowledge), so decide what that does. Without it the list has no handles (`MoveList.tsx:245`) |
| `getName` | `name:` | used in labels and announcements; falls back to the id (`:249`) |
| `MoveHandle` | row menu and custom actions | an error outside a movable list (`MoveHandle.tsx:57`) |
| `DragAway axis`, `only` | list: `edge:` of `swipeActions`; elsewhere: same two | `only` allows one way; the other resists and comes back; start and end follow the reading direction (`DragAway.tsx:211-214`) |
| `actionLabel`, `actionTarget` | same | the button's words, plus what it acts on, for VoiceOver only |
| `onAway` | `() async throws -> Bool` | false, or a thrown error, brings it back (`:178-188`) |
| `className` | not needed: modifiers | |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Arriving | added after first load | lands | nothing moves on first load (`MoveList.tsx:279`); a row added by keys is marked as just landed until the next press (`:366`) |
| Leaving | removed | faded out | unreachable at once (`:403`); put back meanwhile, it turns around from where it is (`DragAway.tsx:120-125`) |
| Held | finger or mouse moved the handle 5 points, mostly up or down (`finger.ts:60-61`) | let go, Escape, window loses focus, system takes the touch | stays under the finger, resists past the ends (`MoveHandle.tsx:117-120`); a second finger changes nothing |
| Making room | the held row's leading edge passes half of a neighbor (`MoveHandle.tsx:124-132`) | | `onMove` is called during the drag, once per place (`:133-137`). The system calls it once, on drop: accept that |
| Refused | the owner does not reorder | | the row returns to where the data says it is |
| Cancelled | Escape, focus lost, touch taken | | goes back beside a neighbor it had, even if rows came or went meanwhile (`home`, `MoveHandle.tsx:36-48`) |
| Swiped, not far | let go short of 96 points and slower than 400 a second | springs back | |
| Thrown | 400 a second outward, or 96 points and not flicked back at 400 (`DragAway.tsx:253-261`) | the answer | `onAway` runs once; it is out of sight and reach until answered |
| Kept | answer is false, or it fails (the error is still thrown on, `:185-188`) | | comes back; focus returns to it if it has not moved since (`:129-134`); the web announces nothing, proposed: say it is back; an answer that arrives after a put-back or a newer call is ignored (`:174-177`) |

Presses that start in a text field select text, never drag (`:208`). A drag that ends on a button inside does not press it (`:286-296`). Outside a list, `onAway` runs once the thing is out of sight, and catching it before then keeps it (`:227-231`); in a list it runs at once so the gap can close (`:190-193`).
## Keyboard and pointer
| Web, focus on the handle (`MoveHandle.tsx:164-182`) | Native |
|---|---|
| Up, Down: one place | not free: in a Mac `List` plain arrows move the selection. Proposed: plain arrows only when a handle itself has focus |
| Home, End: first, last | same |
| with Option, Control or Command: ignored | same |
| Return, Space or click: menu Move up, Move down, Move to the top, Move to the bottom | `Menu` in the row; the same four in the context menu (proposed) |
| Escape: cancel the drag | check on a Mac that the system drag does it |
| Tab to the remove button | same; Delete on the selected row is proposed (`onDeleteCommand`), the web has none |

A menu item that would change nothing is disabled (`:211`). Keys keep focus on the handle, scroll the row into view (`MoveList.tsx:193-198`) and move with no animation. After a removal, focus goes to the same control in the next row, then the previous, then the list; if something else already took focus, leave it (`:202-234`). Outside a list, focus goes to the next control on the page, then the previous (`DragAway.tsx:157`).
## VoiceOver
| Item | Rule |
|---|---|
| Handle | "Move \<name\>", button with a menu; hint on the web: "Press the up and down arrow keys to move it, or Enter for a menu." Write a touch hint for iPhone |
| Remove | "\<actionLabel\> \<actionTarget\>" |
| Order | row content, then its buttons, in list order |
| Moved | "\<name\> moved to 2 of 5." after each step, and once at the end of a drag, only if the place changed (`MoveHandle.tsx:87, 148-150`) |
| Cancelled | "\<name\> is back where it was." only if it had moved (`:155-159`) |
| At an end | nothing is said (`:84`) |
| Priority | web is a polite status, spoken again when the words repeat (`MoveList.tsx:133`). Proposed: `AccessibilityNotification.Announcement` with an `AttributedString` whose `accessibilitySpeechAnnouncementPriority` is `.low` (it waits for other speech; own knowledge) |

**Custom actions (proposed, required):** the row carries Move up, Move down, Move to the top, Move to the bottom and the remove action, each present only when it can do something. The system already offers `swipeActions` buttons to VoiceOver as actions (own knowledge, check): do not list remove twice. If the system also announces a reorder, say it once, not twice (check on a device).
## Dynamic Type
Row content takes the free width and may shrink (`.orr-drag-away__content`: `flex: 1 1 auto; min-width: 0`); the web sets no truncation. Rows grow in height. Proposed: at accessibility sizes buttons go under the content rather than squeezing it.
## Reduced motion
| Movement | Reduced |
|---|---|
| row arrives or leaves | fades in place; the gap closes in one step after the fade (`MoveList.tsx:168-170`) |
| neighbors, landing | instant |
| dragging a row | web: it steps from place to place (`MoveHandle.tsx:121`). System drag still follows the finger: accept |
| swipe outside a list | does not follow; dims toward half as the finger nears 96 points (`DragAway.tsx:244-250`) |

Jobs used: enter, exit, shift, release (see `motion.md`).
## Touch size
Handle and remove button are the small quiet button on the web. Hit area at least `theme.hitTarget` each way, not overlapping each other.
## Tokens
| Web | Swift |
|---|---|
| held row: `--floating`, `--line`, `--line-width`, `--radius-control` | `theme.colors.floating`, `.line`, `theme.border.lineWidth`, `theme.radius.control` |
| just landed by keys: `--text-muted` line | `theme.colors.textMuted` |
| focus: `--accent`, `--ring-width` | `theme.colors.accent`, `theme.border.ringWidth` |
| `--space-8`, `--space-12` | `theme.spacing.space8`, `.space12` |

**No token yet:** `--shadow-lift`; 5 point drag start, 96 points and 400 a second (`src/motion.ts:146, 161-162`); half dimming.
## Different from the web
- Inside a `List`, let `swipeActions` decide how far is far enough. The 96 and 400 rule is only for a thrown thing outside a list.
- `swipeActions` sit behind a gesture, so the visible button stays, or the menu holds the action. A swipe is never the only way.
- A `.destructive` swipe button may take the row out before the answer is in (own knowledge, check): a refusal must still bring it back.
- Do not port row measuring, the "gap half open" fade or coming back from the side it was thrown off: the system animates its own rows.
## Open for the design owner
- Always show a handle, or on iPhone rely on the system's press and hold plus the menu.
- Mac: which keys move a selected row, since plain arrows select.
- The remove button: always visible as on the web, or in the row's menu.
