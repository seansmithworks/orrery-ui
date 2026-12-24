# Popover
**Web source:** `kit/popover/Popover.tsx`, `popover.css`, `popover.catalog.json`, `Popover.example.tsx`, `kit/popup-mount.tsx`; the base is `@ui-sdk/react/popover` 0.1.0-beta.7 (its docs were read; cited as "base docs").
**Native base:** `.popover(isPresented:attachmentAnchor:arrowEdge:content:)`. It places itself and closes on an outside press.
**iPhone / Mac:** Mac and iPad show a panel beside the opener. iPhone turns it into a sheet, and into a full-screen cover in landscape (Apple).
(Apple) = in Apple's SwiftUI documentation. (system) = general knowledge, not checked on a device.
## What it does
Holds one small task or a few details beside the control that opened it, with the page behind still usable (`popover.catalog.json`, `useWhen`). An answer that must come first is a Dialog, a hint is a Tooltip, a list to choose from is a Select (`avoidWhen`).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `open`, `onOpenChange` | `isPresented: Binding<Bool>` | false on every way out, once |
| Root `modal` | not needed: use a Dialog when the page must stop | web default is false |
| `dismissible`, `onDismissAttempt` (base props, `Popover.tsx:20`) | `allowsDismissal: Bool = true` | false refuses Escape, an outside press and focus leaving; the opener and close buttons still work (base docs) |
| Popup `side` (web default bottom) | `side: OrreryPopoverSide? = nil` | becomes `arrowEdge`. A set edge is kept (iOS 18.1 and later, and Mac, Apple), while the web flips when there is no room: when `side` is not set, use the version with no `arrowEdge` so the system picks. `left` and `right` stay physical in right-to-left, `start` and `end` turn |
| Popup `align` | not needed: the arrow points at the opener | |
| Popup `initialFocus` (base) | a `FocusState` in the content | see States |
| Title | `title` (required) | names the panel |
| Description | `message` (optional) | read after the title |
| Close `variant`, `size`, `render` | a button in the content with `.orrery(...)` | sets the binding to false |
| Root `defaultOpen`; Trigger `variant`, `size`; Popup `sideOffset`, `collisionPadding`, `container` | not needed: system does it | |

**Changed in draft 128:** button size `l`, and the opener stays marked while its panel is open (`button.css`, `aria-expanded`). The rest is look.
## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Closed | start | the opener is pressed | |
| Open | pressed; a second press closes it (base docs) | close button, Escape, outside press, focus leaves | one panel per opener; its content scrolls if too tall (`popover.css:26-27`) |
| Held open | `allowsDismissal` is false, as with unsaved text | the opener or a close button | Escape and an outside press report the refusal, so the panel can ask; focus leaving is refused quietly (base docs). SwiftUI reports no refused dismissal (system), so say in the panel why it stays open |
| First focus, keyboard or pointer | open | | first control in the panel |
| First focus, touch | open | | the panel, so no on-screen keyboard appears (base docs) |
| Focus after close | close button, opener or Escape | | the opener. Focus that left by itself stays where it went |
## Keyboard and pointer
| Web | Native |
|---|---|
| Enter or Space on the opener toggles it | the button must toggle the binding. Check that a press on the opener while open does not close and reopen it |
| Escape closes and returns focus | free on Mac (system); check iPad with a keyboard |
| Tab past the last control leaves and closes it | Mac: Tab may stay inside the panel (system). Proposed: accept the system's way |
| An outside press closes it and also reaches what it hits (base docs) | closes it. Whether the press also lands varies by platform; check. Do not rely on it |
| none | iPhone: swipe down closes the sheet |

Refusing dismissal: `.interactiveDismissDisabled(!allowsDismissal)`; on a Mac this also makes the popover nontransient (Apple).
## VoiceOver
| Topic | Rule |
|---|---|
| Opener | needs its own name; the panel does not name it (`popover.catalog.json`, `a11y`). The web also says expanded or collapsed; Proposed: an accessibility value for it |
| Panel | the title is a header and comes first, then message, content, close button |
| Opening | focus moves in (system). No extra announcement |
| Escape gesture | the two-finger scrub closes it (system); not when dismissal is refused |
| Way out | always a visible close button (`a11y`). The iPhone landscape cover has no outside to tap |
| Closing | focus returns to the opener (system); check |
## Dynamic Type
All text wraps and nothing truncates. The panel has a fixed width and a height limited to the room available, then scrolls (`popover.css:25-27`). Proposed: put the content in a `ScrollView`, and let it grow wider at accessibility sizes. On iPhone the sheet gives it the full width.
## Reduced motion
| Movement | Reduced |
|---|---|
| Fade plus growth from 0.96 toward the opener (`popover.css:61-76`) | fade only |
| Native present and dismiss | the system handles it; add no custom animation |
## Touch size
On iPhone and iPad the opener and every control inside are at least `theme.hitTarget`; `.orrery(...)` does not set that itself (`Button.swift:58-63`). Keep `theme.spacing.space12` between small buttons, as `button.css:6-8` asks.
## Tokens
| Role | Path |
|---|---|
| Title: 17 | `theme.typography.subhead`, `theme.colors.text` |
| Description and text: 14 | `theme.typography.bodySm`; description in `theme.colors.textMuted` |
| Padding, gap | `theme.spacing.space16`, `space8` (draft 128: `space16` between items, `space8` from title to description) |
| Surface | the choice in `OrreryFloatingSurface` (Decision 2); web: `theme.colors.floating`, `lineStrong`, `theme.radius.panel` (`floating.css:17-19`) |
| Focus ring | system ring; web: `theme.colors.accent`, `theme.border.ringWidth` |

**No token yet:** 150 ms and its curve, scale 0.96 (`kit.css:61-68`); panel width, four 72 px steps (`popover.css:12`).
## Different from the web
- Re-apply the theme: like a sheet (`Sheet.swift:30-32`), the content needs `.orreryTheme(theme)` again.
- The system draws an arrow; the web has none. There is no public way to hide it (system).
- On iPhone the page behind is not usable while it is open. If it must be, show the content in the page instead.
- No offsets or edge gaps to set: the system places the panel.
## Open for the design owner
1. iPhone: the system's sheet (default), or keep the small panel with `.presentationCompactAdaptation(.popover)`?
2. When it is a sheet, which detents?
