# Motion
**Web source:** `packages/motion/src/` (`roles.ts`, `press.ts`, `glide.ts`, `MoveRoot.tsx`, `PageChange.tsx`, `useCount.ts`, `Count.tsx`, `MoveShared.tsx`), `packages/motion/generated/springs.css`. **Native base:** `withAnimation` and `Transaction`, reading `accessibilityReduceMotion`: SwiftUI already runs springs, so this part only decides which one, or none. **iPhone / Mac:** same jobs and springs; the "changed with the keyboard" rule matters on Mac and iPad with a keyboard.
## What it does
Gives the five generated springs their jobs, and holds the one switch that decides between spring, short fade and no motion. Page changes and counting numbers use the same switch. Nothing in `OrreryUI` uses the generated springs today.
## The jobs
All pairings are marked "un-dialed", a first guess, on the web (`roles.ts:29`). Keep them equal, do not re-pick them here.

| Job | When | Spring (`OrreryTokens.Orrery.Springs`) | Reduced |
|---|---|---|---|
| enter | something arrives | `irisSharedOpen` | fade |
| exit | something leaves | `irisSnap` | fade |
| shift | neighbors move over | `irisSnap` | instant |
| release | a finger lets go | `irisSnap` | instant |
| count | a number changes | `irisSnap` | instant |
| shareOpen | one object goes to its other place | `irisSharedOpen` | fade |
| shareClose | and comes back | `irisSnap` | fade |

Source `roles.ts:32-46`. No job uses `irisOpen`, `irisClose` or `irisSharedClose`.
## Inputs
| Web | Swift (proposed) | Must do |
|---|---|---|
| `MoveRoot reducedMotion`: user, always, never (`MoveRoot.tsx:28`) | `OrreryMotion.Setting` in the environment | user follows the system live; the other two are for tools and tests |
| `MoveRoot roles` | not proposed: Swift pairs come from one table | another spring for a job (`MoveRoot.tsx:26`); add when a tuning tool needs it |
| `byKey()` (`press.ts:17`) | `cause:` passed with each change (`.pointer`, `.key`, `.assistive`) | key and assistive go straight to the end state. The web's flag is "what was used last", so it also covers a change that lands a moment after the press (`press.ts:5-6`): carry the cause through async work. A change nobody asked for (live data) uses the last cause; pointer before any press |
| `changePage(update)` (`PageChange.tsx:28`) | an animated change of the page's id | dissolve; instant from the keyboard |
| `PageChange id` / `className` | `id` / not needed: use modifiers | a new id is a new page |
| `useCount(total, format, { fits })` | `OrreryCountPath` (plain value) | see States |
| `Count value, format` | `OrreryCount(_:format:)` | number inside a sentence |
| `MoveShared id, home` | `matchedGeometryEffect`, or the system zoom transition (iPhone and iPad only; own knowledge); `home` picks shareClose | one copy shown at a time (`MoveShared.tsx:15`); a different size is scaled by height, never squashed (`:25-26`) |
| `MoveShared className`, `children` | not needed: a modifier on the view | |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Spring | change not caused by a key, motion allowed | it lands, or is sent elsewhere | an interrupted move goes on from what is on screen at the speed it has (`glide.ts`, `velocity` and `go`) |
| Fade | reduced motion, job's form is fade | 200 ms, linear (`roles.ts:49`, `glide.ts`) | opacity only, no travel |
| Instant | key or assistive press; or reduced and the form is instant | at once | end state in the same update; this outranks fade (`springs.css`, `data-orr-still` block) |
| Page dissolve | new page id | 200 ms on (0.23, 1, 0.32, 1) (`roles.ts:59-60`) | in place, nothing slides (`page.css:8-12`); presses reach the new page at once (`page.css:25`); reduced motion keeps the same 200 ms |
| Second page change mid-dissolve | another id | | web waits, then dissolves again (`PageChange.tsx:41`); a key press skips the running one (`:31`) |
| Counting | total changes, not by a key, motion allowed | rounded number equals the total | never on first load; never past the total; ends on it exactly (`useCount.ts:41`, `:94`) |
| Not counted | first load, reduced, key, not finite, or both ends round the same (`useCount.ts:75-84`) | | the total is drawn at once |

Counting rounds to the decimals the format always shows, or those either end really has, up to the format's maximum; a percent keeps two more (`useCount.ts:13-27`). Money counts in whole units; its full form with cents appears as soon as the whole units are right (`:42, 63-64, 85-86`). Zero is never drawn as minus zero (`:72-73`). In a sentence, a number on the way that would be longer than the final one ends the count (`Count.tsx:20`).
## Keyboard and pointer
No keys of its own. Any change caused by a key has no animation (`press.ts:3-6`). A drag always counts as pointer, whatever key is touched meanwhile (`press.ts:25`). SwiftUI has no global "last used the keyboard" flag that we know of, so pass the cause from the handler (`onKeyPress`, `keyboardShortcut`, a menu command). Proposed.
## VoiceOver
| Piece | Rule |
|---|---|
| Counting number | label or value is always the final number; the moving one is hidden (`Count.tsx:24-26`); never announced while counting (`useCount.ts:44`) |
| Page change | if focus was in the old page it moves to the new one, unless the new page placed it (`PageChange.tsx:80-82`). Proposed: post `AccessibilityNotification.ScreenChanged` only in that case; it moves focus, so never post it when focus was outside the page |
| Any change from VoiceOver, Switch Control or Voice Control | instant: the web treats a press with no pointer as a key (`press.ts:51-56`). Proposed: cause `.assistive` when `accessibilityVoiceOverEnabled` or `accessibilitySwitchControlEnabled` is true. We know of no such flag for Voice Control: its presses would count as pointer (not checked) |

No custom actions.
## Dynamic Type
Count does not wrap (`move.css`, `.orr-count` `white-space: nowrap`) and the final number alone holds the width (`.orr-count__final`). At accessibility sizes let the sentence wrap around it; use monospaced digits (`tabular-nums` on web).
## Reduced motion
| Movement | Reduced |
|---|---|
| arrive, leave, shared object | 200 ms linear fade in place |
| neighbors, release, count | instant |
| arrival travel | none (`springs.css`, `--orr-move-enter-travel: 0px`) |
| page dissolve | unchanged: it is already only a fade |

One switch: views never read `accessibilityReduceMotion` themselves. Turning it on applies from the next move (`MoveRoot.tsx:60-63`). System pushes and sheets reduce themselves (own knowledge, not checked on a device).
## Touch size
Nothing to press.
## Tokens
| Web | Swift |
|---|---|
| `iris-*` springs | `OrreryTokens.Orrery.Springs.*` (the second set, `NorthwindKiln.Springs`, holds the same numbers) |
| `--orr-move-enter-travel: var(--space-8)` | `theme.spacing.space8` |

**No token yet:** 200 ms fade; 200 ms page dissolve and its curve; springs on `OrreryTheme` (they are only on `OrreryTokens.<Brand>`, so a view cannot get them from the environment).
## Different from the web
- `OrrerySpring.animation` fixes `initialVelocity` at 0, so a release would drop the finger's speed. Build the release spring with a start speed. SwiftUI wants it relative to the distance left (own knowledge, not checked), the web gives px per second: divide by the distance; with no distance, use 0.
- Do not port `glide.ts`, `places.ts` or the CSS curves: SwiftUI keeps the value and speed of an interrupted spring (own knowledge; check that a second change mid-move does not jump).
- Do not use the dissolve inside a `NavigationStack`: a system push stays the system's. It is for content swapped in place.
- A shared object does not travel between pages (`PageChange.tsx:50-52`): one `Namespace` per page.
## Open for the design owner
- Counting: step through real numbers as the web does, or the system's `.contentTransition(.numericText(value:))`, which rolls digits and does not pass through the values between.
- Second page change mid-dissolve: wait as the web does, or let SwiftUI turn the fade around.
