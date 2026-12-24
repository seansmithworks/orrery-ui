# Card
**Web source:** `kit/card/Card.tsx`, `kit/card/card.css`, `kit/card/card.catalog.json`. Draft 128 adds a picture slot and changes the footer's order; both marked below.
**Native base:** a plain container view with slots. `GroupBox` is the nearest system control, but it has no footer or picture slot, so a style alone cannot cover this part.
**iPhone / Mac:** no difference in behavior.

## What it does
An in-flow surface that groups related content: header, body, footer. It has no role, no focus stop and no state of its own (`Card.tsx:84`).

## Inputs
| Web prop or part | Swift (proposed) | Must do |
|---|---|---|
| `Root` children | `OrreryCard(...) { body } header: { } footer: { }` | Only the surface is required (`card.catalog.json:68`); an absent slot leaves no gap |
| `Root` `render` | not needed | It swaps the HTML element. A `List` or `Section` around the card does this natively |
| `aria-labelledby` (`Card.example.tsx:10`) | `name: String? = nil` | Names the card as one group in VoiceOver. Proposed: a blank name counts as none |
| `Header` | `header:` | A heading and an optional line under it; the heading takes the card title type (`card.css:49-55`) |
| `Body` | content | Any content, stacked |
| `Footer` | `footer:` | A row of actions that wraps when it runs out of room (`card.css:60-67`) |
| `Media` (draft 128 only) | `media:` | A picture. First in the card: out to the card's edges, cut to its top corners. Not first: in place, inside the padding, its top corners still rounded |
| `className`, other div props | not needed | Ordinary view modifiers |

## Footer order
| | Main | Draft 128 (build this) |
|---|---|---|
| Row starts at | The end (`card.css:45`) | The start, main action first |
| Destructive action | Placed like any other | Goes to the far end of its line |

Draft 128's rule: a destructive action that is not the primary one moves to the far end only if something visible comes before it and nothing visible but other destructive actions comes after it. Otherwise it keeps its place. The order never changes, only the free space, so reading order and focus order still match what is seen. A destructive action that wraps to a new line starts at the start. Natively a container cannot read the role of a button inside it. Proposed: each action passes it up (a container value set beside `role: .destructive`), and the footer decides from those.

## States
None. The card is not interactive (`card.css:2`). Content inside it keeps its own states.

## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| The card takes no focus and no press | No tap gesture, no hover effect, no `.focusable` | Yes |
| Controls inside tab in reading order | Same | Yes |
| A whole surface that is one link is not a card (`card.catalog.json:80`) | Use a `Button` or `NavigationLink`, not this part | n/a |

## VoiceOver
| Item | Rule |
|---|---|
| Card | No role. With `name`: `.accessibilityElement(children: .contain)` and that label. Without: no extra stop |
| Never | `.combine` or a button trait on the card: controls inside must stay reachable |
| Heading | A real heading at the level that fits the page (`card.catalog.json:86`): `.isHeader`, with the level set by the caller through `.accessibilityHeading` |
| Order | Picture, header, body, footer |
| Picture | The caller labels it or marks it decorative; the card adds nothing |
| Custom actions | None: nothing is swiped or dragged |

## Dynamic Type
All text wraps, a long unbroken word too (`overflow-wrap: anywhere`, `card.css:21`); nothing truncates. The footer wraps to more lines. Proposed: at accessibility sizes stack the footer's actions, in the same order, with no far-end space.

## Reduced motion
Nothing moves in `card.css`.

## Touch size
The card is not a target. Buttons inside follow `theme.hitTarget`, including when the footer wraps: two lines of small buttons must not have hit areas that overlap.

## Tokens
| Role | Web | Theme path |
|---|---|---|
| Fill | `--elevation-1-fill` = `--layer-1` | `colors.layer1` |
| Edge | `--elevation-1-border` = `--line-width` `--line`; `--line-strong` in riot | `border.lineWidth`, `colors.line` or `colors.lineStrong` |
| Shadow | `--elevation-1-shadow` = none in the brands read | none |
| Behind a picture (draft 128) | `--layer-2` | `colors.layer2` |
| Corner | `--radius-panel` | `radius.panel` |
| Text | `--text`, `--type-size-14` | `colors.text`, `typography.bodySm` |
| Title | `--type-size-17` | `typography.subhead` |
| Spaces between | `--space-16`, `--space-8` | `spacing.space16`, `.space8` |

**No token yet:** `--elevation-1-border` (which line role a brand uses), `--kit-card-padding` (differs by brand: 16, 20, 24 or 32), `--kit-weight-title`, `--kit-font-display` (`typography.subhead` has its own weight and face, which may not match).

## Different from the web
- Do not clip the whole card to its corners: a focus ring on something inside would be cut (`card.css:2-3`). Clip only the picture.
- On the web a button placed straight in the card stretches to full width (`card.catalog.json:72`). That is a side effect of the web's layout, not a feature.
- Draft 128 wraps bare words in the footer so its CSS can place them. SwiftUI has no bare words; skip it.
- Draft 128's rule as written also moves a footer of only destructive actions, when there are two or more, to the far end, but not when there is one. It looks accidental; proposed: leave them at the start.

## Open for the design owner
1. In a `List` or `Form` on iPhone, should the card step aside for the system's own grouped rows?
2. Far-end destructive action on a narrow iPhone: keep it, or stack as at accessibility sizes?
