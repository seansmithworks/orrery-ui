# Avatar

> The web part is still a draft (draft 129). Lines below cite "draft 129, file:line" and can move until it merges.

**Web source:** draft 129 `kit/avatar/Avatar.tsx`, `initials.ts`, `avatar.css`, both test files. **Native base:** none, SwiftUI has no avatar; `AsyncImage` over a fixed frame with `Text` initials behind it (it reports loading and failure, which is all this needs). **iPhone / Mac:** the same.

## What it does
Shows one person or team as a picture, or as initials while it loads, when it fails and when there is none. A stack shows a few people as one named list, ending in a count.

## Inputs
| Web | Swift (proposed) | Must do |
|---|---|---|
| `Root` `name` | `OrreryAvatar(_ name: String, …)` | Trimmed; what VoiceOver reads and where initials come from (`Avatar.tsx:50-52`) |
| `src` | `url: URL?` | nil, loading and failed all draw the initials (`Avatar.tsx:30,66-69`) |
| `size` s m l | `size: Size? = nil` | Own size, else the stack's, else m (`Avatar.tsx:48-49`) |
| `decorative` | `decorative: Bool = false` | Hidden from VoiceOver when the name is written beside it (`Avatar.tsx:55-58`) |
| `Stack` `label` | `OrreryAvatarStack(_ label: String, …)` | Names the list |
| `max` | `max: Int? = nil` | Most avatars drawn; below zero counts as zero; nil draws all (`Avatar.tsx:102`) |
| `Stack` `size` | `size: Size = .m` | Size of every avatar and of the count |
| `moreLabel` | `moreLabel: (Int) -> String` | Spoken count; default "3 more" (`Avatar.tsx:122`) |
| `children` | proposed: an array of people (name, url), most important first | A plain array makes the count simple |
| `className`, `ref`, other attributes | not needed: SwiftUI modifiers do it | |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Initials | no picture, loading, or failed | picture loads | Box is already its final size, nothing around it moves (`avatar.css:4-6`) |
| Picture | loaded | a new url, or an error | Fills the box, cropped not stretched (`avatar.css:56-66`); initials are gone (`avatar.test.tsx:37-39`) |
| No letters in the name | empty, only signs or emoji | name changes | Person icon in place of initials (`Avatar.tsx:67`) |
| Count | more people than `max` | they fit | "+N" exact, as tall as an avatar, wider when the number is (`avatar.css:68-74`) |

**Initials** (`initials.ts:30-49`, cases in `initials.test.ts:5-37`):
- Two letters, first and last word, only when both words are Latin, Greek, Cyrillic, Armenian or Hebrew. One letter in every other script, and always at size s.
- Words in round or square brackets are left out; signs and emoji before a word are skipped.
- A letter is a whole grapheme (Swift `Character`), so accents and vowel signs stay on it. Thai and Lao vowels written first are passed over.
- Capital only in cased scripts, and only if the capital is still one letter (ß stays ß).

## Keyboard and pointer
None: it is not interactive and not a tab stop (`avatar.test.tsx:54`). To make one a link or button, put a decorative one inside a control that has a name (`avatar.catalog.json:87`).

## VoiceOver
- One element (`.accessibilityElement(children: .ignore)`): label is the full name, trait `.isImage`, the same in every state (`avatar.test.tsx:27-43`). Never read initials.
- Hidden when decorative, or when the name is empty (`Avatar.tsx:55-57`).
- Stack: a container labeled `label` (`.accessibilityElement(children: .contain)`), then each person in order, then the count in words, not "+3". It does not say who is left out: link to the full list when that matters (`avatar.catalog.json:88`).
- No announcements when a picture loads or fails. No custom actions.

## Dynamic Type
- Web: a fixed box with fixed type, on one line (`avatar.css:31-35`). The stack wraps to a new row and never overlaps (`avatar.css:76-85`).
- Proposed: scale box and initials together with `@ScaledMetric`, so initials never outgrow the box. Whether to cap growth is open (below).

## Reduced motion
No movement in the web code. If a fade is added when the picture arrives, it stays a fade.

## Touch size
None of its own. A control around a small avatar gets `theme.hitTarget` from the control.

## Tokens
| Role | Path |
|---|---|
| Ground, ink | `theme.colors.layer2`, `theme.colors.text` |
| Box s, m, l | `theme.spacing.space24`, `space32`, `space48` |
| Shape | `theme.radius.round`; square-cornered brands get a square, so never hard-code a circle (`avatar.css:6`) |
| Edge | `theme.colors.line` at `theme.border.lineWidth`, only in a brand that outlines its fills |
| Between avatars, inside the count | `theme.spacing.space4` |
| Initials s, m, l | `theme.typography.label` (11), `caption` (13), `subhead` (17) |

**No token yet:** whether a brand outlines its fills (`--kit-fill-edge`, `avatar.css:19-26`), label weight (`--kit-weight-label`).

## Different from the web
- The explicit list role is a Safari fix (`Avatar.tsx:106`); not needed.
- `AsyncImage` from a scrolling list may cancel and reload. From general knowledge, not checked on a device: keep initials on a cancelled load, and do not treat it as a failure that sticks.
- One neutral ground for everyone: do not add a color per person (`avatar.css:4`).

## Open for the design owner
1. How far avatars grow with Dynamic Type, above all in a list row.
2. Should a caller be able to hand in an `Image` it already has (contacts, cache), as well as a URL?
