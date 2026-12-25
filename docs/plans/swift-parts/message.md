# Message
**Web source:** `kit/message/Message.tsx`, `message.css`; the copy button in `kit/copy.tsx`. Checked by `example/kit/chat.kit.spec.ts`. **Native base:** none exists, so a plain container view holding the body, a `Text` for the time and `Button`s in `.orrery(.quiet, size: .s)`; Try again is the web's default, `.orrery(.secondary, size: .s)` (`:159`). **iPhone / Mac:** same parts and order. Hover and the Tab order are Mac and iPad pointer or keyboard only.

## What it does
One turn of a conversation: author, body, time and actions. It shows a caret while the reply arrives and an error line if the reply stops.

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `role` | `role: OrreryMessageRole = .assistant` | `.user` or `.assistant`; look is the brand's, never a parameter (`Message.tsx:55`) |
| `author` | `author: String? = nil` | Replaces You or Assistant as the message's name (`:44`, `:154`); always spoken, even where the brand hides it |
| `time` | `time: Date? = nil` | Hour and minute in the reader's locale (`:182`); nil draws nothing. The web also drops an unreadable date (`:49`); `Date` removes that case |
| `status` | `status: OrreryMessageStatus = .done` | `.done`, `.streaming`, `.error` |
| `error` | `error: String` | Default "This reply stopped before it finished." (`:72`); shown only in `.error` |
| `onRetry` | `onRetry: (() -> Void)?` | Adds Retry to a done assistant message and Try again to the error line (`:102`, `:166`) |
| `onFeedback` | `onFeedback: ((OrreryMessageFeedback?) -> Void)?` | Adds both feedback buttons; called with the pick, or nil when taken back (`:88`) |
| `copyText` | `copyText: String?` | What Copy writes. See "Different from the web" for the default |
| `copyText={false}` | `showsCopy: Bool = true` | False leaves Copy out. A done message with nothing else then has no actions line |
| `actions` | trailing `actions:` view builder | After the kit's own, in the same row, any role, only when done (`:191`) |
| `children` | `content:` view builder, plus a `String` form | The body |
| `className`, article props | not needed | Use view modifiers |

## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| done | `status` is `.done` | `status` changes | Assistant: Copy, then Retry, then Good reply, Bad reply, then the caller's (`:94-191`). User: only the caller's |
| streaming | `.streaming` | `status` changes | Caret after the last word (`message.css:162`); no actions, the caller's included; time still shows |
| error | `.error` | `status` changes | Body so far stays; error line under it; Try again with `onRetry`, for either role (`:184-193`); no other actions |
| feedback picked | Press Good or Bad | Same button again, or the other one | At most one is on (`:113`). The message owns this state, not the caller (`:107`) |
| copied (`OrreryCopyState`, shared with the code block) | The copy succeeded | Focus or pointer leaves the button (`copy.tsx:99`) | Label is "Copied"; no timer. A failed copy changes nothing (`copy.tsx:95`) |

## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| Tab through actions in reading order | Same | Yes, with full keyboard access on |
| Enter or Space presses | Space, on iPad with Full Keyboard Access | Yes, not checked on a device |
| Hover strengthens an action's ink (`message.css:266`) | `onHover` or the style's hover state | No: today's quiet style always draws `text` ink and sets no hover state itself (`Button.swift`) |

Actions are always visible, never revealed on hover. The web sets no shortcuts; add none.

## VoiceOver
- **Container:** contains its children (Proposed: `.accessibilityElement(children: .contain)`), labeled with the author (`:169`). The author is not read a second time. Check on a device that VoiceOver speaks the container's label; if not, keep the author as its own element.
- **Order:** author, body, error line, Try again, time, actions.
- **Actions:** labels "Copy" / "Copied", "Retry", "Good reply", "Bad reply". Feedback uses the selected or toggle trait for its on state (web `aria-pressed`), and its thumb fills, so the state is not color alone (`copy.css:20`). The caller labels its own buttons.
- **Streaming:** nothing is spoken word by word; the finished message is read once, whole (`:58`, `:140`). Thread owns that announcement. Hide the caret.
- **Copied:** announce "Copied" once, politely, at low priority (`copy.tsx:104`).
- **Custom actions:** none needed: there is no swipe or drag, and every action is a button.

An action's focus ring is drawn inside its box, so a scrolling thread cannot clip it.

## Dynamic Type
- Body, author and error wrap; nothing truncates (`message.css:75`, `:131`). Long unbroken words break.
- The error line and the time row wrap onto more lines when short of room (`message.css:194`, `:208`, `:225`).
- A brand's fixed author column may leave too little width at accessibility sizes; see Open 3.

## Reduced motion
| Movement | Reduced form |
|---|---|
| Caret blinks on a hard step, no fade (`message.css:180`) | Caret stays, held still and visible |

## Touch size
Every action gets at least `theme.hitTarget` on iPhone and iPad. The web draws 32 high with a 44 hit area and spaces them so areas never overlap (`message.css:13`). The small native button may be shorter than 44: not checked on a device.

## Tokens
| Role | Web | Swift |
|---|---|---|
| Body | `--text`, 16 | `theme.colors.text`, `theme.typography.body` |
| Author, time | `--text-muted`, 13 | `theme.colors.textMuted`, `theme.typography.caption` |
| Error line | `--negative`, 14 | `theme.colors.negative`, `theme.typography.bodySm` |
| Action ink, then hover, then an on feedback button | `--text-muted`, `--text`, chosen ink | `theme.colors.textMuted`, `theme.colors.text`; the chosen ink has no token |
| Between actions; time to actions | `--space-16`; `--space-12` | `theme.spacing.space16`; `.space12` |
| Bubble fill; a brand may fill it with the chosen color | `--layer-2`; `--selected`, `--on-selected` | `theme.colors.layer2`; `colors.selected`, `colors.onSelected` |
| Inline code | `--layer-1`, `--radius-tick` | `theme.colors.layer1`, `theme.radius.tick` |
| Gaps, least height of the actions line | `--space-4`, `-8`, `-12`, `-16`, `-24`, `-32`, `-72` | `theme.spacing.space4` and so on |

**No token yet:** `--kit-message-label-width`, `--kit-message-align-user`, `--kit-message-bubble`, `--kit-message-radius`, `--kit-message-bubble-selected` (the brand's column, end-aligned or bubble style), `--font-mono`, `--layout-measure`, `--kit-weight-label`, `--orr-spin-dur` (the blink clock). The `kit-message` values must reach `OrreryTheme` first, or brands can't differ.


## Different from the web
- **Copy's default text.** The web reads the drawn text at the press (`:98`). SwiftUI can't read text back from a view. The `String` form copies its string; with a custom body, `copyText` is needed, and without it Copy is left out.
- **Leaving "Copied".** Touch has no pointer leave. One answer for this part and the code block: see Open 1 in [code block](code-block.md).
- **Selecting text.** Free on the web. Proposed: `.textSelection(.enabled)` on the body.

## Open for the design owner
1. After Retry, the web keeps the old feedback pick, since only a press changes it (`:107`). Keep it, or clear it when a new reply starts? The tests assume keep.
2. How the brand's three message styles hold up at iPhone width.
3. Where the author goes at accessibility sizes in a brand with an author column.
