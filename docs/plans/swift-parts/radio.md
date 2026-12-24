# Radio
**Web source:** `kit/radio/Radio.tsx`, `radio.css`, `radio.catalog.json`, `example/kit/radio.kit.spec.ts` (its browser tests). Base: `@ui-sdk/react` 0.1.0-beta.7, read from its docs.
**Native base:** `Picker` with the existing `.orreryPicker()`. Mac: `.pickerStyle(.radioGroup)`, the system's radio buttons. iPhone and iPad: `.pickerStyle(.inline)` inside a `List` or `Form`, the system's list of choices with a checkmark; there is no system radio there. Outside a `List` or `Form` the inline style can turn into a wheel (from memory, not checked): then draw rows of `Button`s instead.
**iPhone / Mac:** the Mac shows rings with a dot; iPhone shows rows with a checkmark. Same value, same rules.
## What it does
Picks exactly one of two to five options, all visible at once, taking effect when the form is sent (`radio.catalog.json`, useWhen). Longer lists use the menu picker.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Group `value`, `onValueChange` | `selection: Binding<Value?>` | nil means none chosen; the web uses "" (`Radio.tsx:17`) |
| Group `defaultValue` | not needed: the caller's `@State` starts it | Unset means none chosen, never the first option (`radio.catalog.json`) |
| Group `disabled` | `.disabled(_:)` on the picker | Blocks every option, leaves the focus order |
| Group `required` | `isRequired` on `OrreryRadioState` | A submit with nothing chosen is blocked and shows the error (`radio.kit.spec.ts:384`). Proposed: a disabled group never blocks |
| Group `orientation` | `.horizontalRadioGroupLayout()` on the Mac; not on iPhone | One row that wraps on the web (`radio.css:21`). The Mac layout is not known to wrap (not checked): use it only for a few short options |
| Group `loop` (base, passed through) | not needed: arrows always wrap here | |
| Group `readOnly` (base, passed through) | Proposed: leave out until a screen needs it | Base: arrows move focus, nothing changes |
| Group `name`, `form` | not needed: no form post on Apple | |
| Item `value` | `.tag(Optional(value))` | Tag type must match the optional selection, or nothing shows as chosen |
| Item `children` | the option's `Text` | A press on the text chooses it (`Radio.tsx:67`) |
| Item `disabled` | `.selectionDisabled()` on the option | Cannot be chosen, arrows skip it, text muted (`radio.css:142`). Whether a `Picker` option honors it was not checked |
| `className`, `render` | not needed | |
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| None chosen | start with nil | a choice | No option marked. No press returns to it; only the caller does |
| Chosen | press, Space or arrow | another option is chosen | Exactly one; pressing it again keeps it (`radio.kit.spec.ts:128`) |
| Focus | keyboard enters the group | Tab leaves | One stop for the group: the chosen option, else the first (`radio.kit.spec.ts:51`). Skipping a disabled first option is from the base, not tested on the web |
| Hover | pointer over an enabled ring | leaves | Web only where a pointer can hover (`radio.css:112`) |
| Invalid | submit with none chosen, or the caller sets it on the field | a choice, or the caller clears it | Belongs to the group, not one option (`radio.css:120`); error in words shows |
| Disabled group or option | caller | caller | A chosen one still shows as chosen (`radio.css:137`) |
## Keyboard and pointer
| Web (`radio.kit.spec.ts:71`, base docs) | Native | Free from the system? |
|---|---|---|
| Tab: one stop per group | Tab | Mac: expected. Needs the system's Keyboard navigation setting. Not checked |
| Down, Right: next enabled option and choose it; wraps | same | Mac: arrows expected; wrap and skipping disabled options not checked |
| Up, Left: previous, same rules | same | same. The web tests cover only Up and Down in right-to-left |
| Space: chooses the focused option | Space | Expected; matters most when none is chosen |
| Enter: never chooses | Return stays the default button's key | Check on the Mac |

If the system group does not wrap, keep the system's way: see the open list.
## VoiceOver
| Item | Rule |
|---|---|
| Group label | The picker's label, from the field label (`radio.catalog.json`, a11y). Pass it even when it is hidden on screen |
| Description, error | The web ties both to the group. A hint on a group may never be read, and hints can be turned off: proposed, keep each as its own text element. Draft 128 (`Field.tsx`, `field.css`): on screen the error takes the description's place; VoiceOver still gets both. |
| Option label, trait | Its text; `.isSelected` when chosen. The system says position ("2 of 3") on the Mac; not checked on iPhone |
| Required | Web sets `aria-required` on the group. Proposed: say "required" in the group's label |
| Order | Label, description, options, error: as in `Radio.example.tsx:28` |
| Announcements | None on a choice. On a blocked submit, move VoiceOver focus to the error text (proposed: on iPhone a group is not itself an element that can take it). No separate announcement |
| Custom actions | None: no swipe or drag |
## Dynamic Type
Option text wraps to any number of lines, long words break, and nothing truncates (`radio.css:44`; `radio.kit.spec.ts:346`). The ring stays level with the first line. Proposed: at accessibility sizes a horizontal group becomes vertical.
## Reduced motion
| Movement | Reduced form |
|---|---|
| Fill and edge fade, 150ms (`radio.css:148`) | Instant. The system styles handle their own |
## Touch size
Web draws the ring at 16, reaches 44 (`radio.css:89`) and spaces options so reaches never overlap (`radio.css:21`). iPhone: each row at least `theme.hitTarget` high, the whole row responds. Mac: system size.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Chosen fill, dot | `--selected`, `--on-selected` | `colors.selected` (tint), `colors.onSelected` (no native hook) |
| Option text; muted when disabled | `--text`, `--text-muted` | `colors.text`, `colors.textMuted` |
| Label, description, error | 13 | `typography.caption` |
| Option text | 14 | `typography.bodySm` |

Only if a ring is drawn by hand: `colors.field`, `colors.fieldBorder`, `colors.layer1`, `colors.line`, `colors.accent`, `border.lineWidth`, `border.ringWidth`, `spacing.space16` (ring), `spacing.space4` (dot inset), `spacing.space8` (gap to text), `spacing.space12` (the least between options; rings also sit at least `hitTarget` apart, `radio.css:21`), `spacing.space24` (between columns). Invalid edge: `colors.lineStrong` now, `colors.negative` in open draft 128.
No token yet: `--orr-dur`, `--orr-ease`, `--kit-weight-label`.
## Different from the web
- No ring on iPhone: a checkmark row is what the system uses for one choice of a few.
- "" for none: use nil.
- Name, form post and hidden inputs: nothing posts a form.
- Draft 128 changes looks only for this part (invalid edge color, alignment, gap to text 12). No behavior change.
## Open for the design owner
1. iPhone: system checkmark rows, or a drawn ring to match the web?
2. Mac: if the system group stops at its ends, accept that, or add wrapping?
3. None chosen: SwiftUI may log a warning for a nil selection with no nil tag (from memory, not checked). Accept it, or always start with a choice?
