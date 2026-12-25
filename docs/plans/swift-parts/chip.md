# Chip
**Web source:** `kit/chip/Chip.tsx`, `chip.css`, `chip.catalog.json`, `kit/control.css` (selected colors), `example/kit/chip.kit.spec.ts` (its browser tests).
**Native base:** three kinds, three bases. Filter: `Toggle` with `.toggleStyle(.button)`. Tag: `Text`, as `Badge.swift`. Removable: `Text` plus a `Button`. SwiftUI has no chip control, so only the shape around them is ours.
**iPhone / Mac:** same three kinds. Mac adds hover, Tab and the delete keys (iPad too, with a keyboard); iPhone removes by touch.
## What it does
A compact token: a tag that is plain text, a filter that stays on or off, or an applied value the person can take back (`chip.catalog.json`, useWhen).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `children` | title string | A word or two; names the chip alone, and never wraps |
| `selected`, `onSelectedChange` | `isOn: Binding<Bool>` | Makes it a filter (`Chip.tsx:227`) |
| `defaultSelected` | not needed: the caller's `@State` starts it | |
| `onRemove` | `onRemove: () -> Void` | Adds the remove button; the caller drops the chip and may refuse (`Chip.tsx:181`) |
| both of the above | Proposed: separate initializers, so both cannot be given | Web ignores selection when `onRemove` is set (`Chip.tsx:22`) |
| `removeLabel` | `removeLabel: (String) -> String` | Default "Remove Mars". Proposed as a whole phrase: verb then name is wrong word order in some languages |
| `disabled` | `.disabled(_:)` | Filter: no press. Removable: no removal. Tag: no effect (`Chip.tsx:29`) |
| `className`, other `span` props | not needed | |
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Tag | no action given | never | Not a control: no button trait, no focus stop (`chip.kit.spec.ts:69`) |
| Filter off, on | press toggles | press | The name stays the same in both (`chip.kit.spec.ts:65`) |
| Pressed | press down on an enabled filter or remove button | release | Tint and slight give (`chip.css:140`); a disabled one gives nothing |
| Hover | pointer over an enabled filter or remove button | leaves | Only where a pointer can hover (`chip.css:129`) |
| Focus | keyboard | moves | The one ring, on the filter or on the remove button, never on a removable chip as a whole (`chip.css:151`) |
| Removed | press or key on the remove button | gone | One chip per press. Focus moves as below |
| Disabled | caller | caller | A chip that was on still reads as on (`chip.css:165`) |

**Focus after a removal** (`Chip.tsx:61`): next usable chip in the row, else the previous, nearest first, else the control before the row. Tags and disabled chips are skipped. Pick the target before the removal. Move focus only if the remove button had it, the chip is really gone, and the caller has not moved focus itself (`Chip.tsx:161`).
## Keyboard and pointer
| Web | Native | Free from the system? |
|---|---|---|
| Space and Enter toggle a filter (`chip.kit.spec.ts:92`) | Space | Space expected. Return on the Mac usually goes to the default button, so expect Space alone. Not checked |
| Space, Enter on the remove button | Space | same |
| Backspace, Delete on the remove button | `.onKeyPress` for `.delete` and `.deleteForward` | No: add it |
| A held key removes one chip only (`Chip.tsx:209`) | Listen for `.down`, not `.repeat` | No: add it |
| Tab: one stop per filter or remove button; tags none | Tab | Mac needs the system's Keyboard navigation setting. Not checked |
## VoiceOver
| Item | Rule |
|---|---|
| Filter | Label is its text, `.isToggle`, state spoken as on or off. What `.toggleStyle(.button)` says by itself is not checked |
| Tag | Static text. Pair a number with a noun: "3 of 6 glimmers" (`chip.catalog.json`, a11y) |
| Removable | Web: the text, then a button "Remove Mars". Proposed: one element labelled "Mars" with a custom action "Remove Mars", so a row is one swipe per chip. Disabled: no action. Voice Control and Switch Control must still reach the removal (not checked) |
| Row | The caller names the set, as the web does with a labelled group: `.accessibilityElement(children: .contain)` and a label |
| Announcements | Web: none on removal; focus lands on the next chip. Proposed: move VoiceOver focus the same way; if nothing in the row is left, announce the removal at low priority, which waits its turn |
| Order | Row order; text before its remove button |
## Dynamic Type
Web text stays on one line and the chip has a fixed height (`chip.css:25`, `:42`); no truncation is written, so a long chip overflows its row. Proposed: height grows with the text, the row wraps to more lines, and at accessibility sizes a chip wider than the row wraps its text rather than cutting it.
## Reduced motion
| Movement | Reduced form |
|---|---|
| Press give, scale 0.97 (`chip.css:143`) | None (`chip.css:186`). The web rule covers the chip and, by inheritance, its remove button |
| Color fade, 150ms (`chip.css:175`) | Instant |
| Neighbors closing up after a removal | Web: a jump. Keep a jump, or see the open list |
## Touch size
Web: filter drawn at 32, tag and remove button at 24; filter and remove button reach 44 (`chip.css:64`); chips sit at least 12 apart so each owns its 44 (`chip.css:9`). iPhone: filter and remove button each respond over `theme.hitTarget`, and areas of neighbors, across lines too, must not overlap. In a removable tag the remove area may cover the text: the text does nothing, so that is fine.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Filter off: fill, edge | none; between `--line` and `--line-strong` | clear; `colors.line` |
| Tag, static or removable: fill, edge | `--layer-2`, none | `colors.layer2`, none |
| Text; remove mark, disabled | `--text`; `--text-muted` | `colors.text`; `colors.textMuted` |
| On: fill and edge, text | `--selected`, `--on-selected` | `colors.selected`, `colors.onSelected` |
| Disabled and on: fill and edge, text | `--text-muted`, `--on-selected` | `colors.textMuted`, `colors.onSelected` |
| Disabled, otherwise: fill, edge | `--layer-1`, `--line` | `colors.layer1`, `colors.line` |
| Ring | `--accent`, `--ring-width` | `colors.accent`, `border.ringWidth` |
| Edge width | `--line-width` | `border.lineWidth` |
| Height: filter; tag. Remove button, mark | `--space-32`; `--space-24`. `--space-24`, `--space-16` | `spacing.space32`; `.space24`. `.space24`, `.space16` |
| Side inset: filter; tag. Icon to word | `--space-12`; `--space-8`; `--space-4` | `spacing.space12`; `.space8`; `.space4` |
| Corner: tag; remove button | the smaller of `--kit-radius-chip` and `--radius-control` | `radius.control` until the chip corner has a token |
| Text | 13, weight 500 | `typography.caption`, which is regular weight |

No token yet: `--kit-radius-chip` (defaults to `--radius-round`), weight 500 at size 13, `--orr-hover-mix`, `--orr-press-mix`, `--orr-press-scale`, `--orr-dur`, `--orr-ease`.
## Different from the web
- One component that changes kind by its props: use separate initializers, so a wrong mix does not compile.
- Finding the focus target by searching the page: the row knows its chips, so it decides. A lone chip cannot, so the row must own removal focus.
- A tag must not look like a filter: smaller, no edge, control corner (`chip.css:46-54`). A removable tag has no end padding: the remove button fills its end. The text may hold an icon.
## Open for the design owner
1. A row part that wraps, spaces and owns focus after a removal: build it with the chip? Removal focus needs it.
2. Overlap with `OrreryBadge`: is a tag chip a badge on Apple?
3. Removable on iPhone: visible remove button as the web, or a system token field for search terms?
4. Should neighbors slide when a chip goes? Web does not.
