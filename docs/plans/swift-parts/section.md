# Section
**Web source:** `kit/section/Section.tsx`, `section.css`, `section.catalog.json`. No base component is wrapped.
**Native base:** a plain stack with a heading, named `OrrerySection`. SwiftUI's own `Section` is the base only inside a `List` or `Form`: its header look comes from that container, and it has no place for a description or actions.
**iPhone / Mac:** same parts and order. On a narrow iPhone the actions usually land under the title, by the same fit rule as web, not by device.

## What it does
A titled group of content on a page: a heading, an optional line under it, optional controls at the end of the title row, then the content. It is not interactive and never collapses.

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `title` | `title:` | Required. The heading, and the group's name (`Section.tsx:43,49`) |
| `description` | `description: String?` | One muted text under the title; nil leaves no empty line (`Section.tsx:53-55`) |
| `actions` | `@ViewBuilder actions:` | Controls at the end of the title row; none leaves no gap (`Section.tsx:57-59`) |
| `level` 2 (default), 3 | `level: .two / .three` | Heading level only. The look is the same: no css reads the level |
| `children` | `@ViewBuilder content:` | None leaves no body and no gap (`Section.tsx:61-63`) |
| `aria-label` | `name: String?` | Replaces the title as the group's name; an empty one is ignored (`Section.tsx`, `aria-labelledby`) |
| `className`, DOM attributes | not needed | View modifiers do it |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Only one | none | none | Not a control: no hover, press or focus of its own (`section.css:1`) |
| Follows another section | The view just before it is also a section | Order changes | In a ruled brand, a rule above it, with the layout gap between rule and title. In a brand with no rule, neither (`section.css:16-19`) |

The first section never draws a rule, and neither does one that follows anything else. A section in another section's body follows the same test. A SwiftUI view cannot see its neighbor. Proposed: a small container, `OrrerySectionStack`, that knows the order, rather than a flag on each call.

The page around them sets the space between two sections (`kit/layout/layout.css`): `--kit-layout-section-gap`, at most `spacing.space40` under 480 wide. Inside a section the gap is `--kit-layout-gap`, at most `spacing.space16` there. The full list is in [page header](page-header.md#page-spacing).

## Keyboard and pointer
None of its own. Focus goes to the actions, then the content, as in the source order (`Section.tsx:48-63`). When actions drop under the title, the order stays the same.

## VoiceOver
| Item | Label | Traits | Order |
|---|---|---|---|
| Group | `name`, else title | container (`.accessibilityElement(children: .contain)`) | Contains all below |
| Title | title | `.isHeader`, with `.accessibilityHeading(.h2)` or `.h3` | 1 |
| Description | its text | static text; its own stop | 2 |
| Actions | each control's own | each control's own | 3 |
| Content | its own | its own | 4 |

- **Landmark:** iOS and macOS have no match for web's section landmark. The heading in the rotor does that job.
- **Name said twice:** a labeled container may read the title on entry and again on the heading. Not checked on a device; if it does, drop the container label unless `name` is set.
- No hint, no announcement, no custom actions.

## Dynamic Type
| Part | Rule |
|---|---|
| Title, description | Wrap without limit; nothing truncates |
| Title row | Actions stay beside the title only while the wider of title and description, at its one-line width, fits with the gap and the actions. Otherwise they go under, at the start edge (`section.css:21-27`) |
| Actions | Wrap among themselves (`section.css:47-52`) |
| Accessibility sizes | Same fit rule; no separate case needed. No fixed heights |

So on web a long description sends the actions under a short title. See Open.

## Reduced motion
Nothing moves. Add no movement.

## Touch size
The section has no target. Its actions keep their own `theme.hitTarget` area, small buttons included. Web's example uses size `s` buttons; the gap between two actions must not let their areas overlap.

## Tokens
| Role | Path |
|---|---|
| Title | `theme.typography.subhead` (17), `theme.colors.text` |
| Description | `theme.typography.bodySm` (14), `theme.colors.textMuted` |
| Body text | `theme.typography.bodySm`, `theme.colors.text` |
| Rule | `theme.colors.lineStrong`, `theme.border.lineWidth` |
| Title to description | `theme.spacing.space4` |
| Title to actions | `theme.spacing.space16` beside, `theme.spacing.space12` when under |
| Between actions | `theme.spacing.space12` |

**No token yet:** `--kit-layout-gap` (title to body, between body items, rule to title; varies by brand), `--kit-layout-section-gap` (between sections), `--kit-layout-rule` (on in ledger and riot; off in orrery, console, launch and solar), `--kit-font-display` and `--kit-weight-title` (the title's brand face and weight; `subhead` may not match them).

## Different from the web
- **The name:** a second `Section` would clash with SwiftUI's in every file that imports both. Keep `OrrerySection`.
- **`min(rule * 999, gap)`:** a css trick for "gap only if there is a rule". Write it as a plain condition.
- **Heading ids and `aria-labelledby`:** not needed; the system has no ids to link.
- **Collapsing:** SwiftUI's `Section` can collapse in a sidebar. Web's cannot. Do not add it.

## Open for the design owner
1. Inside a `Form` or `List`, offer a matching header for SwiftUI's `Section`, or say to use the plain system one?
2. Should a long description push the actions down as on web, or wrap beside them first?
