# Checkbox
**Web source:** `kit/checkbox/Checkbox.tsx`, `checkbox.css`, `checkbox.catalog.json`, `kit/control.css` (the row with its text), `example/kit/checkbox.kit.spec.ts` (its browser tests). Base: `@ui-sdk/react` 0.1.0-beta.7, read from its docs.
**Native base:** `Toggle`. On the Mac, the system `.checkbox` style already in `Toggle.swift`. On iPhone and iPad the system has no checkbox style, so a custom `ToggleStyle` on the same `Toggle`.
**iPhone / Mac:** the Mac keeps the system box. iPhone draws its own, and the whole row is the target. `OrreryToggleStyle.Kind.checkbox` is Mac only today (`Toggle.swift:9`).
## What it does
One yes or no choice that takes effect when the form is sent, or a tick required before an action (`checkbox.catalog.json`, useWhen). It can also show "mixed", for a box that sums up a partly ticked group.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `checked`, `onCheckedChange` | `isOn: Binding<Bool>` | Only ever true or false; mixed is never written back (`Checkbox.tsx:14`, `:63`) |
| `defaultChecked` | not needed: the caller's `@State` starts it | |
| `indeterminate` | `Toggle(sources:isOn:)`, read as `configuration.isMixed` | Shows the dash, says mixed, wins over checked (`Checkbox.tsx:26`, `:62`) |
| `disabled` | `.disabled(_:)` | Blocks press and label press, leaves the focus order (`checkbox.kit.spec.ts:91`) |
| `required` | `isRequired` on `OrreryCheckboxState` | A submit without the tick is blocked and shows the error; mixed does not count as ticked. Proposed: a disabled box never blocks |
| `readOnly` (base, passed through) | Proposed: leave out until a screen needs it | Base: can take focus, cannot change |
| `name`, `value`, `form`, `className`, `render` | not needed: no form post or CSS on Apple | |
| `Field.Label` children | the `Toggle` label | A press anywhere on the text toggles, once (`checkbox.kit.spec.ts:58`) |
| `Field.Description`, `Field.Error` | the field part, or text under the row | Tied to the box for VoiceOver. Draft 128 (`Field.tsx`, `field.css`): on screen the error takes the description's place; VoiceOver still gets both. |
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Off | start, or a press while on | press | No mark |
| On | a press while off or mixed | press | Tick only |
| Mixed | only the caller sets it | caller changes it; a press asks for on | Dash, never the tick (`checkbox.css:53`) |
| Hover | pointer over an enabled box | pointer leaves | Only where a pointer can hover (`checkbox.css:64`) |
| Focus | keyboard focus | focus moves | The one ring (`checkbox.css:71`) |
| Invalid | submit without a required tick, or the caller sets it on the field | ticked, or the caller clears it | Error in words shows; submit goes no further; focus moves to the box (`checkbox.kit.spec.ts:256`) |
| Disabled | caller | caller | Keeps its on, off or mixed mark; label muted (`checkbox.css:82`, `field.css:114`) |

A press on a mixed box always gives on, whatever the stored value is (base docs: "A press checks it").
## Keyboard and pointer
| Web | Native | Free from the system? |
|---|---|---|
| Space toggles | Space | Mac `.checkbox`: expected. Custom iOS style: only if the body stays a `Button` or `Toggle`. Not checked on a device |
| Enter does nothing (`checkbox.kit.spec.ts:47`) | Return must not toggle; it stays the default button's key | Check on the Mac and on iPad |
| Tab, one stop each | Tab | Mac: buttons and boxes take Tab only with the system's Keyboard navigation setting on. Not checked |
## VoiceOver
| Item | Rule |
|---|---|
| Label | The row's text; box and text are one element |
| Value | On, off or mixed. A custom iOS style must supply mixed itself. Proposed: "Mixed" as `accessibilityValue`, localized |
| Traits | `.isToggle`; disabled adds the system's dimmed |
| Hint | The description (web puts it and the error in the box's description, `checkbox.kit.spec.ts:124`). People can turn hints off, so the error must not live only there: proposed, keep its text as its own element right after the row |
| Required | Web sets `aria-required`. Proposed: say "required" in the label or value, since hints can be off; no native trait exists |
| Announcements | None on toggle: the system speaks the new value. On a blocked submit, move VoiceOver focus to the first missing box. Proposed: that box's value includes the error while invalid, so it is heard with hints off; then no separate announcement, or it is said twice |
| Custom actions | None: no swipe or drag |
## Dynamic Type
Text wraps to as many lines as it needs and never truncates; the box stays level with the first line (`control.css:55`). Description and error line up with the text, past the box (`control.css:43`). Proposed: the iOS box grows with the text (`@ScaledMetric`); the web box is fixed.
## Reduced motion
| Movement | Reduced form |
|---|---|
| Fill and edge fade, 150ms (`checkbox.css:100`) | Instant |
## Touch size
Web draws the box at 16 and reaches 44 with an invisible area (`checkbox.css:35`). iPhone: the row is at least `theme.hitTarget` high and all of it responds. Mac: system size.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Fill, edge | `--field`, `--field-border` | `colors.field`, `colors.fieldBorder` |
| Selected fill and edge, mark | `--selected`, `--on-selected` | `colors.selected`, `colors.onSelected` |
| Hover edge | `--text` | `colors.text` |
| Disabled fill, edge | `--layer-1`, `--line` | `colors.layer1`, `colors.line` |
| Disabled and selected | `--text-muted` | `colors.textMuted` |
| Invalid edge | `--line-strong` now; `--negative` in open draft 128 | `colors.lineStrong` or `colors.negative` |
| Focus ring | `--accent`, `--ring-width` | `colors.accent`, `border.ringWidth` |
| Edge width, corner, box | `--line-width`, `--radius-tick`, `--space-16` | `border.lineWidth`, `radius.tick`, `spacing.space16` |
| Gap to text | `--space-8` | `spacing.space8` |
| Text; description and error | 14 and 13 | `typography.bodySm`, `typography.caption` |

No token yet: mark stroke 2 (`checkbox.css:14`), `--orr-dur` 150ms and `--orr-ease` (`kit.css`), `--kit-weight-label`.
## Different from the web
- The invisible reach around a small box: use the whole row on iPhone.
- Form name and value, and the hidden input: nothing posts a form.
- On the Mac the mark color and an invalid edge have no hook on the system box, so an error there is carried by its words.
- Draft 128 changes looks only for the box (invalid edge color, disabled and selected fill, no hover on invalid, gap to text 12). The field around it changes: see `Field.Error` above.
## Open for the design owner
1. iPhone: is a drawn checkbox wanted at all, or a switch for settings and a checkbox only for "I agree" and mixed?
2. Mac: accept the system box in an error state, or draw one?
3. Row text: `bodySm` as the web, or `body` as `Toggle.swift` does now?
