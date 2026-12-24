# Callout
**Web source:** `kit/callout/Callout.tsx`, `kit/callout/callout.css`, `kit/callout/callout.catalog.json`.
**Native base:** `GroupBox` with an Orrery `GroupBoxStyle`: the system's titled container, with a label slot and a content slot. If its label brings unwanted traits, fall back to a plain stack.
**iPhone / Mac:** no difference in behavior.

## What it does
A boxed note set apart from the text around it, toned by a status role: a title line, then a body. It is not interactive and has no state of its own (`callout.css:1`).

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `tone` | `tone: OrreryCalloutTone = .neutral` (`neutral`, `positive`, `caution`, `negative`) | Picks the status role. neutral = no judgment, positive = done or safe, caution = needs a look, negative = failed or risky (`Callout.tsx:5`) |
| `title` | `title: String? = nil` | One short line above the body. No title, no line and no gap for it (`Callout.tsx`) |
| `children` | `@ViewBuilder content` | Any content: words, or words and a button (`Callout.example.tsx:8-12`) |
| `role="alert"` (passed through) | `announcesOnAppear: Bool = false`, `spokenBody: String? = nil` | `spokenBody` is the body in words, for the announcement. Only for a note that appears in response to an action; a static note stays silent (`callout.catalog.json:51`) |
| `className`, other div props | not needed | Ordinary view modifiers |

There is no dismiss, no expand and no action prop on the web. Do not add them.

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Shown | The parent draws it | The parent removes it | No timer and no self-dismissal |
| Announced | It appears with `announcesOnAppear` | Straight away | Said once per appearance, not on every redraw (proposed) |
| Tone changes | The parent changes `tone` | n/a | Same box, new role. Only the words tell VoiceOver, so the parent changes them too |

## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| The box takes no focus and no press | Same: no tap gesture, no hover, no `.focusable` | Yes |
| Controls inside the body tab in order | Same | Yes |

## VoiceOver
| Item | Rule |
|---|---|
| Order | Title, then body, then any control in the body |
| Grouping | Proposed: `.accessibilityElement(children: .contain)`. Never `.combine`: it would swallow a button in the body |
| Title | Plain text on the web (a `<p>`, `Callout.tsx`), not a heading. Do not add the header trait |
| Tone | Never spoken on the web. The title or body must say what kind of note it is (`callout.catalog.json:50`) |
| Sign | Decoration. Hide it from VoiceOver |
| Announcement | Only with `announcesOnAppear`: title, then the body's words. High priority, the nearest match to the web's alert role (proposed). The body can be any view, so the caller passes its words as `spokenBody`; without them only the title is said |
| Custom actions | None: nothing is swiped or dragged |

## Dynamic Type
Title and body both wrap; nothing in `callout.css` truncates or sets a line limit. The box grows in height only. At accessibility sizes the same holds: no line limit, no fixed height. Proposed: the sign scales with the title and stays level with the title's first line.

## Reduced motion
Nothing moves in `callout.css`. If the parent animates a callout in or out, Reduce Motion should make that a fade or nothing.

## Touch size
The box is not a target. Buttons inside follow `theme.hitTarget` themselves.

## Sign and box
| Tone | Sign | Sign color |
|---|---|---|
| neutral | info | `colors.textMuted` |
| positive | check | `colors.positive` |
| caution | warning triangle | `colors.caution` |
| negative | alert | `colors.negative` |

The sign stands before the text, centered on its first line (`callout.css`). The whole box is tinted with the tone, never a bar on one edge; neutral takes no status color. A hairline edge is drawn only when the brand outlines its fills or draws no tint; at a tint of 0 every box looks neutral and the sign still keeps its tone.

## Tokens
| Role | Web | Theme path |
|---|---|---|
| Base fill; edge when drawn | `--layer-1`, `--line`, `--line-width` | `colors.layer1`, `colors.line`, `border.lineWidth` |
| Status role | `--positive`, `--caution`, `--negative` | `colors.positive`, `colors.caution`, `colors.negative` |
| Text, every tone | `--text` | `colors.text` |
| Corner | `--radius-panel` | `radius.panel` |
| Type | `--type-size-14` | `typography.bodySm` |
| Padding; sign to text | `--space-16`; `--space-12` | `spacing.space16`; `.space12` |
| Title to body; between body blocks | `--space-4`; `--space-8` | `spacing.space4`; `.space8` |
| Sign | `--space-20` | `spacing.space20` |

**No token yet:** `--kit-callout-tint` (how much of the status role the box holds), `--kit-fill-edge`, `--kit-weight-title`, `--kit-font-display`, and the wash's lightness and color limits, which are fixed numbers in the CSS.

## Different from the web
- An empty title string still draws an empty line on the web (`Callout.tsx` checks only for undefined). Proposed: treat empty as no title.
- The web can set the alert role after the note is already shown. Natively it is one flag read when the note appears.
- With "Differentiate Without Color" on, the sign is what tells the tones apart. Never leave it out.

## Open for the design owner
1. Sign: system symbols, or the kit's own drawings?
2. Tint: add a Swift token for it, or one fixed share for every brand?
