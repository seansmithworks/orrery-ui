# Text area
**Web source:** `kit/textarea/Textarea.tsx`, `textarea.css`, `textarea.catalog.json`, `kit/field/Field.tsx` and `field.css` (label, description, error; not `Input`). Base: `@ui-sdk/core` 0.1.0-beta.7, read from its built code and docs. Rows marked **128** come from open draft 128 (`origin/kit/landing`), not from main.
**Native base:** `TextField(_:text:axis: .vertical)` with `lineLimit`: it has a placeholder, scrolls past its limit (Apple docs), and takes the focus ring and fill of the existing `orreryField()` (`TextField.swift:7`).
**iPhone / Mac:** Return must add a line on both. From memory a vertical field submits on Return on the Mac; if so, use `TextEditor` there, with a placeholder of our own and Tab moving focus instead of typing a tab. Not checked on a device.
## What it does
Free text over several lines (a note, feedback), with a visible label, an optional description, and an error said in words.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `Field.Label` | first argument | Always visible, and the box's name; a press on it focuses the box (`Field.tsx:70`) |
| `value`, `onValueChange`, `defaultValue` | `text: Binding<String>` | Every edit reaches the caller |
| `rows` = 3 | `rows: Int = 3` | Lines visible before the text scrolls (`Textarea.tsx:12`, `:23`) |
| `autoResize` (base) | `grows: Bool = false`, `maxLines: Int?` | Grows and shrinks with the text up to the cap, then scrolls. Proposed: `rows` is the smallest size |
| `placeholder` | `placeholder: String?` | Shown while empty; never replaces the label |
| `readOnly` | `isReadOnly: Bool` | Cannot be edited; still takes focus and can be selected and copied (`textarea.catalog.json`). `.disabled(_:)` is wrong here: it blocks focus. From memory SwiftUI has no read-only mode for a field; not checked |
| `Field.Root disabled`, `disabled` | `.disabled(_:)` | No editing, no focus; the label is muted too (`field.css:114`) |
| `Field.Description` | `description: String?` | A line under the box, also read as part of its description |
| `Field.Root invalid`, `Field.Error match` | `error: String?` | nil: valid. Words: invalid, and shown. Empty: invalid with no words |
| `submitShortcut`, `onSubmit` (base) | `submitShortcut: OrrerySubmitShortcut?`, `onSubmit` | None: Return adds a line. `.commandReturn`: Command-Return submits, Return adds a line. `.returnKey` is the composer's |
| `match` as a browser check name, `name`, `required` | not needed: no browser form. The app decides when `error` is set | |
| `bare` | internal, for the composer only | No edge, fill or padding; keeps the focus ring (`textarea.css:77`) |
| `className`, `render` | not needed | |
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Rest | start | any below | |
| Hover | pointer over an editable box | pointer leaves | Not on read-only or disabled (`textarea.css:38`); **128:** nor on invalid |
| Focus | press or keyboard | focus moves | The one ring; also on read-only (`textarea.css:44`) |
| Invalid | the app sets `error` | the app clears it | The value stays; the words say what to fix. The edge changes but the box does not move (`textarea.css:49`) |
| Read-only | caller | caller | Value in full text color (`textarea.css:54`) |
| Disabled | caller | caller | Value kept, muted (`textarea.css:62`) |
| Scrolling | text passes the visible lines | text gets shorter | Caret stays in view |

Description and error together: main shows both. **128:** the error takes the description's place on screen while VoiceOver still gets both, and an error with no words leaves the description showing. An alert sign stands before the words (`Field.tsx:60`); hide it from VoiceOver. Build the 128 rule; the tests follow it.
## Keyboard and pointer
| Web | Native | Free from the system? |
|---|---|---|
| Enter adds a line (no shortcut set) | Return | iPhone: expected. Mac: see the top. Not checked |
| Mod+Enter submits, if set; not with Shift (base `input.js`, `submitKey`) | Command-Return | No |
| Enter that confirms an input method's word is ignored (base `part.js:463`) | same | Test with a Japanese keyboard |
| Tab moves on | Tab | `TextField`: expected. `TextEditor`: no, it types a tab |
| Drag the corner to make the box taller (`textarea.css:22`) | none | See "Different" |
| On a blocked form submit, the first invalid control takes focus (base docs) | the form moves focus | No: the screen owns this |

`OrrerySubmitShortcut`, `OrreryReturnAction` and `orreryReturnAction` are shared with the [composer](composer.md): define them once.
## VoiceOver
| Item | Rule |
|---|---|
| Label, value | The field's label, then the text. The visible label is not a second stop |
| Hint | Description, then error, both even when only the error shows |
| Traits | System ones; disabled adds dimmed. Read-only must still be reachable and say its text; Proposed: value says "read-only" if the system does not |
| Order | Proposed: label and box are one stop, then the visible line under it. Keep that line reachable: a person can turn hints off in VoiceOver, and the error must not be lost |
| Invalid | The web sets `aria-invalid`. From memory iOS has no such trait, so an error with no words is silent: the app should give words |
| Announcements | The base announces an error's words politely when they appear or change, not twice for the same words (base `field.js:155`). Here: a low-priority announcement (it waits its turn) on nil to words, and on new words. An error already there when the view appears is not announced (base `field.js:162`) |
| Custom actions | None needed |
## Dynamic Type
Label, description and error wrap and never truncate. `rows` counts lines of the current size, so the box gets taller with the text. Proposed: at accessibility sizes a fixed box may outgrow the space above the keyboard, so the screen must scroll.
## Reduced motion
| Movement | Reduced form |
|---|---|
| Edge color fade on hover and other state changes (`textarea.css:71`) | Instant |
| Growing with the text: no animation on the web | Proposed: instant if the native part animates it |
## Touch size
At least `theme.hitTarget` high even at one row (`textarea.css:12`). Bare drops the padding, not that floor. The whole box takes the press, padding included.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Fill, edge | `--field`, `--field-border`, `--line-width` | `colors.field`, `colors.fieldBorder`, `border.lineWidth` |
| Corner, padding | `--radius-control`, `--space-12` | `radius.control`, `spacing.space12` |
| Value; placeholder | `--text`, size 14, 16 on touch; `--text-muted` | `colors.text`, `typography.bodySm` or `typography.body`; `colors.textMuted` |
| Label, description, error text | size 13; `--text`, `--text-muted`, `--text` (**128:** error `--negative`) | `typography.caption`; `colors.text`, `colors.textMuted`, `colors.negative` |
| Gap between the parts | `--space-8` | `spacing.space8` |
| Hover edge | `--text` | `colors.text` |
| Invalid edge | `--line-strong`, drawn twice as thick (**128:** `--negative`, one line) | `colors.lineStrong` or `colors.negative` |
| Read-only, disabled | `--layer-1`, `--line`; disabled text `--text-muted` | `colors.layer1`, `colors.line`, `colors.textMuted` |
| Ring | `--accent`, `--ring-width` | `colors.accent`, `border.ringWidth` |

**No token yet:** `--kit-weight-label` (label and error weight; differs by brand). `--orr-dur` and `--orr-ease` (the hover fade).
## Different from the web
| Web | Here | Why |
|---|---|---|
| Resize handle | Proposed: offer `grows` instead | iPhone and the Mac's text fields have no such handle |
| 16px text on touch so the browser does not zoom (`textarea.css:24`) | Not a reason here | Native fields do not zoom |
| Field built from loose parts | One view with label, description and error | No `for` and `id` wiring to do |
## Open for the design owner
1. On the Mac, grow with the text by default, now that the handle is gone?
2. Value size on the Mac: `bodySm` as the web, or `body` as `orreryField()` uses today?
3. Should `orreryField()` get the same label, description and error wrapper, so one part serves both?
