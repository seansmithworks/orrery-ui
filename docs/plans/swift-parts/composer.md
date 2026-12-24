# Composer
**Web source:** `kit/composer/Composer.tsx`, `composer.css`, `composer.catalog.json`, `example/kit/chat.kit.spec.ts` (browser tests), and the bare `kit/textarea/Textarea.tsx` inside it. Base: `@ui-sdk/core` 0.1.0-beta.7, read from its built code.
**Native base:** `TextField(_:text:axis: .vertical)` with `.lineLimit(1...8)`: Apple documents that a vertical field grows through the range, then scrolls. Send, Stop and tools are `Button`s in the existing `.orrery` style.
**iPhone / Mac:** they differ on Return, on the hint's words and on touch size (below).
## What it does
Where a person writes a message: a text box that grows with its text, tools at the start, Send at the end, a hint line under it. Send turns into Stop while a reply is being written.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `value`, `onValueChange`, `defaultValue` | `text: Binding<String>` | Every edit reaches the caller (`Composer.tsx:79`) |
| `onSend` | `onSend: (String) -> Void` | Gets the draft as typed, not trimmed (`:85`). Never called for a blank draft, while streaming, or disabled (`:84`) |
| `streaming` | `isStreaming: Bool` | Send becomes Stop if there is an `onStop`; Return sends nothing (`:84`, `:124`) |
| `onStop` | `onStop: (() -> Void)?` | Without it, Send stays in place, disabled (`:124`, `:145`) |
| `label` = "Message" | first argument | The text box's name (`:117`) |
| `placeholder` = "Write a message" | `placeholder` | Shown while empty; never replaces the label |
| `hint` | `hint: String?` | Also read as the box's description; none removes the line (`:118`, `:153`) |
| `tools` | `@ViewBuilder tools` | Buttons at the start; each needs its own accessibility label |
| `disabled` | `isDisabled: Bool` | Blocks typing and sending (`:84`, `:120`), not Stop or the tools (`:123`, `:126`). SwiftUI's `.disabled(_:)` on the whole part would switch those off too |
| `compact` | `isCompact: Bool` | Text and Send share one line; the box still grows, the tools and button sit after the text, level with its last line. Send and Stop are size m (else s), and a disabled Send draws no outline or fill (`composer.css:50-72`) |
| other `<form>` props, `className` | not needed: no form element on Apple | |
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Empty | draft is empty or only spaces and new lines (`:77`) | a visible character is typed | Send disabled |
| Filled | draft has a visible character | sent or cleared | Send enabled |
| Sent | Send or Return while Filled | at once | `onSend` once, then the draft is empty (`:86`) |
| Streaming | caller sets it | caller clears it | Typing still works; the draft is kept; Return neither sends nor adds a line (`chat.kit.spec.ts:129`) |
| Stopped | press Stop | caller clears streaming | `onStop` only: the draft is not sent and not cleared (`Composer.tsx:125`) |
| Disabled | caller | caller | No typing, no sending; Stop still works |
| Full | text passes eight lines (`composer.css:34`) | text gets shorter | The box stops growing and the text scrolls, caret in view |
## Keyboard and pointer
| Web | Native | Free from the system? |
|---|---|---|
| Enter sends (`Composer.tsx:113`) | Return on a hardware keyboard, Mac and iPad | No. Expected from memory: a vertical field sends on Return on the Mac, adds a line on iPhone. Not checked on a device |
| Shift+Enter adds a line | Shift-Return | No: handle it. The Mac's own key is Option-Return, and the web leaves Alt+Enter to the browser, so keep both |
| Command+Enter does not send in this mode (base `input.js`, `submitKey`) | leave to the system | Yes |
| Enter that confirms an input method's word is ignored (base `part.js:463`) | Must not send while text is marked | Test with a Japanese keyboard; `onKeyPress` may not filter it. Not checked |
| Return on a blank draft: nothing, no new line | same | No |
| Send or Stop pressed from the keyboard puts focus back in the box; a pointer press does not | Same. On touch, never raise the keyboard because of a press | No |

`OrrerySubmitShortcut`, `OrreryReturnAction` and `orreryReturnAction` are shared with the [text area](text-area.md): define them once.
## VoiceOver
| Item | Rule |
|---|---|
| Label, value | Box: `label`, then the draft. Buttons: "Send" and "Stop" (`:130`, `:144`), each its own element |
| Traits | System ones. Send is dimmed while it cannot send |
| Hint | The hint line is the box's hint, as the web's `aria-describedby`. Keep the visible line reachable too: a person can turn hints off in VoiceOver |
| Order | Box, tools, Send or Stop, hint line, as in the web's markup |
| Announcements | None on the web composer; the thread announces replies. Proposed: none here either |
| Focus | Proposed: if VoiceOver is on Send when it becomes Stop, it stays on that button |
| Custom actions | None needed: no swipe or drag |
## Dynamic Type
Draft and hint wrap and never truncate; the hint is centered. The cap is eight lines of the current size, so it grows with the text. Proposed: at accessibility sizes, lower the cap so the box and its bar fit above the keyboard; the box scrolls either way.
## Reduced motion
The web has no movement: the box jumps to its new height, and Send and Stop swap (they are two buttons, `Composer.tsx:125`). Proposed: if the native part animates growth or the swap, both become instant.
## Touch size
Every button has a `theme.hitTarget` hit area on iPhone and iPad. The web draws tools and Send at size s, 16 apart so the hit areas do not overlap (`composer.css:6`). Proposed: a press on empty space in the box focuses the text; the web composer does not do this.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Box fill, edge | `--field`, `--field-border`, `--line-width` | `colors.field`, `colors.fieldBorder`, `border.lineWidth` |
| Box corner, inner space; compact: inner space, text inset | `--radius-panel`, `--space-12`; `--space-4`, `--space-12` | `radius.panel`, `spacing.space12`; `spacing.space4`, `spacing.space12` |
| Box to hint, text to bar, side space | `--space-8` | `spacing.space8` |
| Between tools; bar gap | `--space-16`; `--space-12` | `spacing.space16`; `spacing.space12` |
| Widest | `--layout-read` | `spacing.layoutRead` |
| Text; hint | size 16, `--text`; size 13, `--text-muted` | `typography.body`, `colors.text`; `typography.caption`, `colors.textMuted` |
| Placeholder | `--text-muted` | `colors.textMuted` |
| Disabled box; its text | `--layer-1`, `--line`; `--text-muted` | `colors.layer1`, `colors.line`; `colors.textMuted` |
| Focus ring | `--accent`, `--ring-width` | `colors.accent`, `border.ringWidth` |

**No token yet:** none. The eight-line cap is a plain number on the web too.
## Different from the web
| Web | Here | Why |
|---|---|---|
| A caller that owns `value` must clear it in `onSend` (`:74`) | Proposed: the part always clears the binding, then calls `onSend` | One way to use it; the caller can still put the text back when a send fails |
| Default hint "Enter sends. Shift+Enter starts a new line." | Mac: say Return and Shift-Return. iPhone: no such line when Return does not send | The web words would be false there |
| `type="submit"`, `preventDefault` | none | Browser only |
## Open for the design owner
1. iPhone's on-screen Return: new line (common in chat apps) or send, as the web does?
2. Is `compact` the default on iPhone?
3. The ring: on the text alone, as the web's bare box does, or around the whole box?
