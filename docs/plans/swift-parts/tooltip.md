# Tooltip
**Web source:** `kit/tooltip/Tooltip.tsx`, `tooltip.css`, `tooltip.catalog.json`, `Tooltip.example.tsx`; the base is `@ui-sdk/react/tooltip` 0.1.0-beta.7 (its docs were read; cited as "base docs").
**Native base:** `.help(_:)`. On a Mac it shows the system help tag; everywhere it sets the accessibility hint (Apple).
**iPhone / Mac:** the Mac shows the tag. iPhone and iPad show nothing: Apple documents the tag for macOS and visionOS only. So no custom bubble; see the next table.
(Apple) = in Apple's SwiftUI documentation. (system) = general knowledge, not checked on a device.
## What it does
Names a control that shows only an icon, or adds one line about a control that has a name (`tooltip.catalog.json`, `useWhen`). It is plain text and never holds a link or a button.
### What iPhone does instead (Proposed)
| On the web the tooltip | On iPhone and iPad |
|---|---|
| names an icon button | the text is its VoiceOver name (`Label` with `.labelStyle(.iconOnly)`, or `.accessibilityLabel`) |
| names an icon in a bar that cannot grow | also the system's large content viewer (`.accessibilityShowsLargeContentViewer`), shown by press and hold at accessibility text sizes (system) |
| adds a hint | the text is the VoiceOver hint; people who don't use VoiceOver never see it |
| says something everyone needs | put it in the page as text; the web rule is the same (`avoidWhen`, touch screens) |
| explains why a button is off | text beside the button |
| has a link, a button or more than a sentence | an info button that opens a Popover |

A long press shows no tip: people expect a menu there, and nothing on screen tells them to try it.
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Popup `children` (`string`, `Tooltip.tsx:58-59`) | the text: `String` or `LocalizedStringResource`, never a view | blank text sets nothing |
| Root `type` | `kind: .label` or `.description`, required on the modifier | label names the control. description adds a hint. Web, unset: names a control that has no name, describes any other. A SwiftUI modifier cannot read the name of its control (system), so it cannot guess: the guess lives only in `OrreryHelp`, where the name is passed in |
| Root `disabled` | `isEnabled: Bool = true` | hides the visible tag; the control keeps working. Proposed: a name given by `.label` stays |
| Trigger, its `variant`, `size`, `render` | not needed: a modifier on any control | |
| `delay` (600 ms), `closeDelay` (0) | not needed: the system's timing, no public setting (system) | |
| `open`, `onOpenChange`; `side`, `align`, `sideOffset`, `collisionPadding`, `container` | not needed: system does it | |

**Changed in draft 128:** button size `l`; the rest is look (the web label turns to ink). The system tag has its own look, so neither applies.
## States (web; on a Mac the system owns them)
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Closed | start | | the name or hint is already there for VoiceOver (`Tooltip.tsx:62-65`) |
| Open | the pointer rests on it, or keyboard focus arrives (`Tooltip.tsx:101-102`) | the pointer leaves, focus leaves, Escape | it never takes focus |
| Pressed | the control is pressed | the pointer leaves and returns | tag closed, action runs once (base docs) |
| Off | `isEnabled` is false | | no tag |
## Keyboard and pointer
| Web | Native |
|---|---|
| Resting the pointer opens it | free on a Mac |
| Keyboard focus opens it at once | not on a Mac (system). So an icon's meaning must also be in a menu command or a visible label |
| Escape closes only the tag, not a dialog around it (base docs) | check on a Mac |
| Moving along a toolbar opens the next at once (base docs) | the system's own rule; check |
| A tip on a disabled control may not show (base docs) | check that the Mac tag shows on `.disabled(true)` |
## VoiceOver
| Topic | Rule |
|---|---|
| `.label` | the text is the label. Visible text on the control must be part of the spoken name |
| `.description` | the text is the hint, read after label, value and trait, and only if hints are on (system) |
| Same words twice | `.help` sets a hint, so a label tip would be heard as both name and hint. Proposed: when both match, clear the hint; for `.description` the caller passes `controlName`, as the modifier cannot see it. Check the order: which wins, `.help` or a later `.accessibilityHint` |
| Announcements | none on hover or focus |
| Icon | hidden; the name is on the control (`Tooltip.example.tsx:16`) |
## Dynamic Type
On the web the text wraps at its widest size and never truncates (`tooltip.css:29-41`). The Mac tag does not follow our type and wraps by itself (system). On iPhone, the large content viewer covers icons that cannot grow.
## Reduced motion
| Movement | Reduced |
|---|---|
| Fade plus growth from 0.96 (`tooltip.css:51-66`) | fade only. Nothing to do natively: the system draws the tag |
## Touch size
The tooltip has none. On iPhone and iPad the control it sits on keeps `theme.hitTarget`.
## Tokens
None apply: the help tag takes no theme (system). For reference, the web uses `theme.typography.caption`, `theme.colors.text` on `theme.colors.floating`, `theme.colors.lineStrong`, `theme.radius.control`, `theme.spacing.space4` and `space8`.

**No token yet:** 600 ms delay (base default), 150 ms fade, scale 0.96 (`kit.css:72-81`), widest size of three 72 px steps (`tooltip.css:14`). None is needed here.
## Different from the web
- Do not draw a brand tooltip on a Mac: the system tag already knows timing, placement and screen edges.
- Do not copy opening on keyboard focus with a custom popover: it would take focus or cover content.
- Do not show a tip on a tap: on the web too, a tap only presses the control (`tooltip.catalog.json`, `a11y`).
## Open for the design owner
1. The Mac tag will look the same in every brand. Is that fine?
2. Icon-only buttons on iPhone: allowed anywhere, or only for well-known icons, with text for the rest?
