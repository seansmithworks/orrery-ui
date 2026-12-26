# Dialog
**Web source:** `kit/dialog/Dialog.tsx`, `dialog.css`, `dialog.catalog.json`, `Dialog.example.tsx`; the base is `@ui-sdk/react/dialog` 0.1.0-beta.7 (its docs were read).
**Native base:** three system controls, picked by what is inside: `.confirmationDialog`, `.alert`, and the existing `.orrerySheet` for anything with its own content. The system owns the modal rules, focus and VoiceOver in all three.
**iPhone / Mac:** iPhone closes a sheet by swipe or an outside tap; a Mac sheet has neither, so it always needs a visible close button and Escape.

(Apple) = in Apple's SwiftUI documentation. (system) = general knowledge, not checked on a device.
## What it does
Stops the person for one decision or one short task, and goes away when they answer or dismiss it (`dialog.catalog.json`, `useWhen`). Not for long content, or for a message that needs no answer (`avoidWhen`).
## Which one to use (Proposed)
| Case | Use | Why |
|---|---|---|
| A question: a title, a sentence, buttons (`Dialog.example.tsx:58-78`) | `.confirmationDialog`, attached to the control that opened it | on iPhone and iPad it opens over that control with no cancel button; an outside tap closes it (Apple, iOS 26). The Mac adds a cancel button (Apple) |
| The same, but an outside press must not close it (`disablePointerDismissal`, `Dialog.tsx:41`) | `.alert` | an alert waits for a button (system). It adds no cancel by itself: always pass a button with `role: .cancel` (Apple) |
| It appears with no press, such as a failure that needs an answer | `.alert` | there is no control to attach to |
| Fields, a list, custom views, or the button must show it is working | `.orrerySheet` | a confirmation takes only text-labelled buttons, and every button closes it (Apple) |
### What `Sheet.swift` lacks for this job
| Missing | Web has it at |
|---|---|
| A title that names it, and a description | `Dialog.tsx:137-156` |
| A close control | `Dialog.tsx:196-209` |
| A way to refuse outside dismissal | `Dialog.tsx:41-48` |
| A close callback (`onDismiss`), so focus can be placed after a delete | `Dialog.tsx:89-90` |
| First focus | `Dialog.tsx:87-88` |
| A Mac form: detents and the drag indicator (`Sheet.swift:33-34`) do nothing on a Mac (system) | |

It already gives the content its theme again (`Sheet.swift:32`). A system alert or confirmation cannot take most of the theme (system).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `open`, `onOpenChange` | `isPresented: Binding<Bool>` | set to false on every way out, once |
| Root `disablePointerDismissal` | `allowsOutsideDismissal: Bool = true` | false blocks the outside press only; Escape still closes (`dialog.catalog.json`, that prop) |
| Popup `initialFocus` | a `FocusState` in the content | default: first control (`Dialog.tsx:87`); opened by touch, the dialog itself, so no on-screen keyboard appears (base docs) |
| Root `dismissible`, `onDismissAttempt` (base props the kit passes on, `Dialog.tsx:37-46`) | Proposed: leave out until a form needs it | false refuses Escape and an outside press, for unsaved work; close buttons still work (base docs) |
| Popup `finalFocus` | `onDismiss: () -> Void` | only for a close that removes the opener (`Dialog.example.tsx:52-56`) |
| Title | `title` (required) | names the dialog |
| Description | `message` (optional) | read after the title |
| Close `variant`, `size`, `render` | the button's role, and `.orrery(...)` in a sheet | |
| Close `loading` | `isLoading` on the button, sheet only | a busy button does not close; the dialog's other exits still work |
| `defaultOpen`; Trigger `variant`, `size`, `render`; Popup `container`, `scrim`; Header; Actions | not needed: system does it | any button may set the binding; no public hook for the `light` scrim (system) |
| CloseIcon `label` | `closeLabel: String = "Close"` | the spoken name |

Trigger and Close take `tone`, `negative` for a delete (here: `role: .destructive`); buttons have a size `l`; and `narrow="sheet"` sits the dialog on the bottom edge of a small screen with the main button lowest.
A delete repeated on every row of a list opens its dialog from a quiet button: a muted trash icon named for its row, or an item in the row's menu. The red word is for a delete that stands alone; solid red stays on the confirming button.
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Closed | start | the opener is pressed | |
| Open | binding is true | a close button, Escape, or an outside press if allowed | the rest of the app takes no input |
| Working (sheet) | a close button is loading | the work ends | that button ignores presses |
| Nested | a dialog opens over another | it closes | Escape closes the top one only; closing the parent closes both (base docs) |
| Closed after delete | the opener is gone | | focus goes to a stable element, such as the list heading |
## Keyboard and pointer
| Web | Native |
|---|---|
| Escape closes the top one | `.keyboardShortcut(.cancelAction)` on the close or cancel button. Alert and confirmation have it (system). Check a Mac sheet with no cancel button |
| Tab stays inside | free from the system |
| Enter presses the focused button; no default button | Proposed: Return runs the confirming button (`.defaultAction`), never a destructive one |
| Outside press | iPhone and iPad: free. Mac: none (system) |
| none | iPhone: swipe down on a sheet. `.interactiveDismissDisabled` when outside dismissal is off; it never blocks a close button (Apple). It may block a keyboard Escape too (system), so the close button needs `.cancelAction` |
## VoiceOver
| Topic | Rule |
|---|---|
| Name | the title; required (`dialog.catalog.json`, `a11y`). In a sheet: header trait |
| Order | title, corner close if there is one, message, content, buttons (`Dialog.example.tsx:58-78`) |
| Buttons | the label says what happens ("Delete orbit", "Keep orbit"), not "OK" (`Dialog.example.tsx:67-77`) |
| Opening | focus moves in (system). No extra announcement |
| Escape gesture | the two-finger scrub closes it, even when outside dismissal is off. In a sheet, add `.accessibilityAction(.escape)` if the system does not |
| Closing | focus returns to the opener (system). If it was removed, set `AccessibilityFocusState` from `onDismiss` |
| Working | say the button is busy; it stays reachable |
## Dynamic Type
Nothing truncates on the web: text wraps, a button's label stays on one line (`button.css:37`), the buttons wrap to a new row (`dialog.css:95`), and the whole box scrolls (`dialog.css:55-56`), title and buttons included. In a sheet, put the content in a `ScrollView` and stack the buttons at accessibility sizes, with labels that wrap. System alerts scroll themselves (system).
## Reduced motion
| Movement | Reduced |
|---|---|
| Fade plus growth from 0.96 (`dialog.css:134-150`) | fade only |
| Native present and dismiss | the system handles it; add no custom animation |
## Touch size
On iPhone and iPad every button and the close control is at least `theme.hitTarget`; `.orrery(...)` does not set that itself (`Button.swift:58-63`). On the web the close glyph button is drawn at size s (`Dialog.tsx:201`) but keeps a 44 px hit area (`button.css:6-8`).
## Tokens (sheet content only)
| Role | Path |
|---|---|
| Title: 17 | `theme.typography.subhead`, `theme.colors.text` |
| Description: 14 | `theme.typography.bodySm`, `theme.colors.textMuted` |
| Focus ring | system ring; web: `theme.colors.accent`, `theme.border.ringWidth` |
| Padding, gaps | `theme.spacing.space24`, `space16`, `space8` |
| Surface | `OrreryFloatingSurface` (Decision 2), not a new choice here; web: `theme.colors.floating`, `lineStrong`, `theme.radius.panel` (`floating.css:17-19`) |
**No token yet:** 150 ms and its curve, scale 0.96, width 440. The web's scrim values changed (`kit/kit.css`), but the system scrim is used here anyway.
## Different from the web
- No centered custom box: the system places an alert, confirmation or sheet, and people know them.
- No portals, z-index or hand-made focus trap: the system does all three.
- No "Delete" as the default button: the web's is its primary button with `tone="negative"` (`Dialog.example.tsx:69-70`).
- No corner close in an alert or confirmation: the way out is the cancel button or, for a confirmation on iPhone and iPad, a tap outside.
## Open for the design owner
1. A question on a Mac: a system alert, or an Orrery sheet so the brand shows?
2. In a sheet, the close control: corner button, or a labelled button only?
