# Toolbar
**Web source:** `kit/toolbar/Toolbar.tsx`, `toolbar.css`, `toolbar.catalog.json`, `example/kit/toolbar.kit.spec.ts`; base library `@ui-sdk/react/toolbar` (read in another checkout with the same version line).
**Native base:** `HStack` or `VStack` of native `Button`s in `.buttonStyle(.orrery(...))`, and a `Toggle` in button style for each on/off item, so the system says its state. SwiftUI's `.toolbar {}` puts items in the window or navigation bar, so it is a different thing; `ControlGroup` draws one joined row with no column (own knowledge, not checked).
**iPhone / Mac:** iPhone is touch and VoiceOver only. Mac and iPad need the one-stop keyboard movement below, which no stack gives for free.
## What it does
Holds three to about seven related buttons in a row or column, and costs the keyboard one stop, not one each (catalog, useWhen).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `aria-label` / `aria-labelledby` (one required) | `OrreryToolbar(_ name:)`, required | Names the group (`Toolbar.tsx:13`) |
| Root `orientation` | `axis: Axis = .horizontal` | Sets layout and which arrow keys work |
| Root `loop` | `loops: Bool = true` | Arrows wrap at both ends unless false |
| Root `disabled` | the system's `.disabled(_:)` | Disables every item |
| Item `variant`, `size`, `loading` | the button's own | Unset: secondary, m, but Swift's `.orrery()` defaults to primary, so set it. The web has size `l`; the Swift button has `m` and `s` |
| Item as a toggle (`aria-pressed`) | `Toggle(isOn:)` with `.toggleStyle(.button)` and the item's look | On/off items only. The app owns the value |
| Item `focusableWhenDisabled` | per item, default false | False: the arrows skip a disabled item (`Toolbar.tsx:46`) |
| Item `render` | not needed: any button in the content | |
| `Separator` | `Divider()` | Runs across the bar's direction (`toolbar.css:111`) |
| `className` | not needed | |
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Holds the stop | first enabled item at start, else the first reachable one (base library); then whichever item last had focus | another item gets focus, or it becomes unreachable: then chosen as at the start | Exactly one item; focus returns to it (`toolbar.kit.spec.ts:196`) |
| Item disabled | app says so | app says so | No press; skipped by arrows, Home, End and Tab (`toolbar.kit.spec.ts:128`) |
| Item loading | work starts | work ends | No press, but keeps focus and its name (`Toolbar.tsx:59`, `Button.tsx:58`) |
| All disabled | root disabled | root enabled | No item can be pressed |

## Looks
The bar is one hairline outline with no fill; items draw no outline of their own, whatever their variant (`toolbar.css:1-20`).

| Item | Draw |
|---|---|
| Off | Bare glyph or words, no fill, whatever the variant (`toolbar.css:50`) |
| Hovered, not on | A fill |
| On | A soft `selected` fill, an edge of `selected` and a heavier glyph; a brand with a solid chosen fill has no edge (`:57-66`) |
| On, hovered | Deeper fill, firmer edge (`:82`) |
| Disabled | Muted, no fill (`:69`) |
| On and disabled | A trace of the fill, muted, no edge (`:75`) |
## Keyboard and pointer
| Web key | Native | Free? |
|---|---|---|
| Tab enters once, Tab leaves from any item | same | No. Proposed: one focus section, `@FocusState` for the item |
| Left, Right in a row; Up, Down in a column | same | No |
| The other pair of arrows | do nothing (`toolbar.kit.spec.ts:220`) | Let the event pass on |
| Home, End | first, last reachable item | No |
| Arrow, Home or End with Command, Control, Option or Shift | ignored (base library) | No |
| Return, Space | press the item | Yes for `Button`, once focused (Mac needs keyboard navigation on; not checked) |

Right to left: Left moves forward and Right moves back in a row (base library reads the direction).
## VoiceOver
| Item | Rule |
|---|---|
| Group | A container with the toolbar's name; items stay separate elements (`.accessibilityElement(children: .contain)`) |
| Label | A button's text. An icon-only button needs a label, and its tooltip says the same words (catalog, a11y) |
| Value | Proposed: "Loading" while loading; web sets busy (`Button.tsx:59`) |
| Traits | Button; a toggle also says on or off (system); dimmed when disabled. Swiping still reaches a disabled item; only the arrows skip it |
| Separator | Hidden (web gives it the separator role; Proposed here, as VoiceOver has no such stop) |
| Announcements, custom actions | None from the toolbar. The screen announces results: the web example has its own status line (`Toolbar.example.tsx:80`) |
## Dynamic Type
Items that do not fit wrap onto a new line (`toolbar.css:17`); nothing truncates. Plain `HStack` does not wrap, so it needs a wrapping layout. At accessibility sizes: wrap, never shrink or clip. Arrow order stays item order across lines.
## Reduced motion
The toolbar itself moves nothing. Buttons follow the button's own rule.
## Touch size
Every item's box is at least `theme.hitTarget` both ways, size s included. The fill is drawn inside the box, in by the larger of 4 and twice the ring width (more for size s), and the boxes sit one line width apart, so areas never overlap (`toolbar.css:13-43`).
## Tokens
| Role | Web | Theme |
|---|---|---|
| Gap between items | `--line-width` | `border.lineWidth` |
| Bar outline, separator | `--line`, `--line-width` | `colors.line`, `border.lineWidth` |
| Bar and item corner | `--radius-control` plus the inset | `radius.control` + `spacing.space4` (or twice `border.ringWidth`) |
| Item side padding; separator margins | `--space-12`; `--space-12`, `--space-4` | `spacing.space12`, `spacing.space4` |
| Glyph | `--space-16` | `spacing.space16` |
| On: fill, edge | `--selected` | `colors.selected`, `border.lineWidth` |
| Text on; on with a solid fill; disabled | `--text`, `--on-selected`, `--text-muted` | `colors.text`, `colors.onSelected`, `colors.textMuted` |

**No token yet:** `--kit-chosen-fill` (on fill strength, 1 is solid; a toggle takes 1.8 times it, at most 1), `--kit-icon-stroke` (glyph weight). Generate them; do not hard-code. Web edge strengths: 45%, hovered 75%; on and disabled fill 10%.
## Different from the web
| Web | Here | Why |
|---|---|---|
| Tooltip opens when the arrows reach an item | `.help(_:)` on Mac; no tooltip on iPhone | System shows help on hover, not on focus (own knowledge) |
| Catalog says items of a disabled toolbar stay focusable (`toolbar.catalog.json:36`) | Follow the code: they do not | The kit sets `focusableWhenDisabled` to false on every item, so the text and the code disagree |

## Open for the design owner
- Should a disabled toolbar still be reachable, so people can learn why?
