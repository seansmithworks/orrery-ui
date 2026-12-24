# Thread
**Web source:** `kit/thread/Thread.tsx`, `thread.css`. Checked by `example/kit/chat.kit.spec.ts`. **Native base:** `ScrollView` with a stack inside, since it brings scrolling, rubber band and scroll keys; `List` adds row styling and selection the web part does not have. **iPhone / Mac:** iPhone must also handle the on-screen keyboard; Mac and iPad need the log to take keyboard focus.

## What it does
The scrolling conversation that Messages and Days sit in. It opens at the latest message, follows new content while the person is at the end, and leaves them alone once they scroll up to read.

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `aria-label` | `label: String = "Conversation"` | Names the log (`Thread.tsx:32`) |
| Root `children` | `content:` view builder | Messages and Days only (`thread.catalog.json`) |
| Root `onScroll` | not needed | `onScrollGeometryChange` works from outside |
| Root `className`, div props | not needed | Use view modifiers |
| Day `children` | `OrreryThreadDay(_ title: String)` | The day in words, given by the caller: Today, Monday 14 December (`:129`) |
| Day `dateTime` | not needed | HTML metadata; SwiftUI has no such field |
| (found in the DOM, `:63`) | `turns: [OrreryThreadTurn]` | Proposed: SwiftUI can't inspect its children, so the thread needs each turn's id, role, status and spoken text to know what was added |

The caller gives the height (`thread.css:4`).

## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| following | On open (`Thread.tsx:43`, `:52`); on scrolling to 32 or less from the end (`:21`, `:114`); when the person's own message is added (`:73`) | The person scrolls more than 32 from the end | Any growth keeps the end in view: a streamed word, a new message, an image loading (`:57`) |
| reading back | The person scrolls more than 32 from the end | Any "following" cause | Growth and new replies never move the view |
| focused | Keyboard focus lands on the log (`:97`) | Focus moves on | One focus ring, drawn inside the edge (`thread.css:45`) |

**The trap:** growth itself puts the end more than 32 away. The web only re-checks on a scroll, not on growth (`:44`, `:80`). `onScrollGeometryChange` reports both, so re-check only when the offset moved, or one long paragraph stops the following. Count the content insets when finding the end, or a bar or keyboard inset alone reads as "scrolled up".

**A send often adds two turns at once:** the person's message and an empty reply after it (`Thread.example.tsx:21`). Look at every added turn, not only the last (`Thread.tsx:50`).

## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| Tab reaches the log (`:97`) | `.focusable()` on the scroll view | No, add it |
| Arrows, Page Up/Down, Home, End, Space scroll | Same on Mac and iPad keyboard | Expected once focused; not checked on a device |
| Scrolling past the end does not move the page (`thread.css:13`) | Nested scroll views behave their own way | Check if placed in one |

## VoiceOver
- **Container:** label "Conversation"; contains its children in time order. A Day reads as its text (Proposed: heading trait, so the rotor jumps by day).
- **Announcements, politely** (`Thread.tsx:101`): each turn added after opening is read once. A streaming reply is held until it ends, then read whole (`Message.tsx:58`). Proposed: `AccessibilityNotification.Announcement` at low priority, "author, text", plus the error words when it stopped.
- **Never announced:** what was there on opening, each streamed word, the same finished turn twice. A retried reply is new and is read again when it ends.
- **VoiceOver focus stays put** when a turn is added or the view follows. Proposed: do not auto-scroll away from a message VoiceOver is reading.
- **Custom actions:** none; there is no swipe or drag.

## Dynamic Type
- Messages wrap. The web keeps a Day on one line (`thread.css:36`).
- Proposed: at accessibility sizes a Day wraps instead of running off the edge.
- A text size change is growth: if following, the end stays in view.

## Reduced motion
| Movement | Reduced form |
|---|---|
| Following and jumping to the end are instant on the web (`Thread.tsx:49`) | Same |

Keep it instant for everyone: an animated scroll passes through offsets far from the end, which would read as "scrolled up".

## Touch size
The log has no controls of its own, so `theme.hitTarget` applies only to what is inside it.

## Tokens
| Role | Web | Swift |
|---|---|---|
| Widest the list gets | `--layout-read` | `theme.spacing.layoutRead` |
| Gap between items, end padding | `--space-24` | `theme.spacing.space24` |
| Side padding, room for a focus ring | `--space-8` | `theme.spacing.space8` |
| Day text | `--text-muted`, 13 | `theme.colors.textMuted`, `theme.typography.caption` |
| Day rule, gap to its text | `--line`, `--line-width`, `--space-12` | `theme.colors.line`, `theme.border.lineWidth`, `theme.spacing.space12` |
| Focus ring | `--accent`, `--ring-width` | `theme.colors.accent`, `theme.border.ringWidth` |

**No token yet:** the 32 "still at the end" distance, a plain number in the web code too (`Thread.tsx:21`).

**Draft 128 changes:** when a focused button disappears with its own press (Retry, Try again), keyboard focus goes to the log without scrolling, unless the caller already moved it. Do the same for keyboard and VoiceOver focus. The caller also gets a handle to scroll the log (Proposed: they use `ScrollPosition`).

## Different from the web
- **Loading older turns above.** On the web any added user message jumps to the end, even one put at the top (`:50`). Copying that would throw a person off their place. Proposed: only turns added after the last known one count, for the jump and for announcements, or a page of history is read aloud.
- **Days added later.** The web log also announces a Day when one is added (`thread.catalog.json`). `turns` holds only messages, so this shape leaves it out: see Open 3.
- **The keyboard opens.** The web watches the list's size, not the log's (`:61`). Proposed: if following, a shorter viewport keeps the end in view; if reading back, nothing moves.
- **Lazy stacks.** Estimated heights can make "the end" wrong. Start with a plain stack; go lazy only if long threads need it. Not measured.
- **System anchors.** `defaultScrollAnchor(.bottom)` covers opening at the end. Whether it leaves a reader who scrolled up alone on growth is not checked on a device.

## Open for the design owner
1. A person reading back gets no sign that a reply arrived; the web has none either. Add one on iPhone?
2. Announce the person's own sent message? The web log announces every added turn. The tests assume the same.
3. Announce a Day added after opening, as the web does, or let the next message stand alone?
