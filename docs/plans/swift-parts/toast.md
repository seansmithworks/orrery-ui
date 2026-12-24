# Toast

> The web part is still a draft (draft 129). Lines below cite "draft 129, file:line" and can move until it merges.

**Web source:** draft 129 `kit/toast/Toast.tsx`, `toast.css`, `toast.catalog.json`, `toast.test.tsx`; the timer, focus and announcement rules come from the base library's own toast docs (0.1.0-beta.7). **Native base:** none, SwiftUI has no toast; start from an `overlay` at the app's root plus native `Button`s. **iPhone / Mac:** phone runs the width of the screen less a margin (`toast.css:197-208`); a wide window puts it at the bottom trailing corner (`toast.css:30-38`).

## What it does
Says that something happened, then goes. It never takes focus and is read out once.

## Inputs
| Web | Swift (proposed) | Must do |
|---|---|---|
| `Toast.Region` | `.orreryToasts(queue)` on the root view | Placed once; a second one draws nothing and warns in debug builds, then takes over if the first goes (`Toast.tsx:576-589`) |
| `label`, `closeLabel` | same; "Notifications", "Dismiss" | Names of the group and of the close button |
| `busyLabel`, `failedLabel` | same; "Working", "That did not work." | Read when an action takes over a second (`Toast.tsx:231`); the line when it fails (`Toast.tsx:336-348`) |
| `show(message, options)` | `queue.show(_:description:tone:action:id:)` returns the id | Callable from any event handler on the main actor |
| `description`, `tone` | `String?`, `.neutral .positive .caution .negative` | One more line; the sign and its color. Negative also changes time and announcement |
| `action` | label + `async throws` closure | One only; see States |
| `id` | `id: String?` | Same id replaces everything, line and action too (`toast.test.tsx:326`) |
| `.promise` | `queue.run(loading:success:error:id:_:)` | One toast that waits, then says how it went (`Toast.tsx:135-220`) |
| `.success` `.error` `.dismiss(id?)` | same names | Tones positive and negative (`Toast.tsx:125-129`); closes one, or every toast |
| `className` | not needed: the brand comes from the theme | |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Showing | shown | 5 s; 10 s with an action | `Toast.tsx:58-59,94` |
| Failed (negative) | shown, or a promise or action fails | dismissed, replaced by its id, its action works, or a later run under its id succeeds (below) | No time limit, even with an action (`Toast.tsx:94`) |
| Waiting | promise starts | promise settles | Spinner for the sign, no time limit (`Toast.tsx:144-150`) |
| Action busy | action pressed and not finished | it settles | Runs once however often pressed; toast held open (`toast.test.tsx:351`) |
| Action failed | action throws | dismissed | Same message, failed line, same button; if the toast was dismissed meanwhile, a new one says so (`Toast.tsx:336-347`) |
| In line | more than three open | a place frees | Newest three show; time starts when shown; a failure pushed out comes back (`toast.test.tsx:338`) |
| Paused | pointer over the stack, focus inside, or window or app away | every reason is gone | Reasons hold separately: coming back to the window does not restart time while focus is inside (base docs) |

Promises: a success after the person dismissed the waiting toast stays closed; a failure still shows (`toast.test.tsx:301`). Two under one id: the toast is the last one's; an earlier failure gets its own toast, which goes when a later one succeeds, or never shows if that one already has, unless it has an action (`Toast.tsx:131-134,177-213`). A plain `show` under a promise's id takes the toast over: that promise's success then says nothing, and its failure gets its own toast (`Toast.tsx:117-119`). Two failures in the same words under one id are one toast. If the words cannot be made, a failed run still says the waiting message plus the failed line (`Toast.tsx:186-193`).

## Keyboard and pointer
| Web key | Native | From the system? |
|---|---|---|
| F6: to the newest and back (`Toast.tsx:603`) | Proposed: a named command in the Mac menu bar. Key is open (below) | No. Needs `@FocusState` and remembering where focus was |
| Escape: dismiss the focused toast, not the dialog under it | `.onKeyPress(.escape)`, or on Mac only `.onExitCommand`, on the focused toast | No. Focus goes to the next toast, then back |
| Tab: through toasts and buttons | Tab with keyboard navigation on | Yes, once the toast is focusable |
| Space, Return: press | native `Button` | Yes |

Swipe down, or toward the trailing edge, dismisses (the close button is the other way); past 40 pt, or a short flick (over 8 pt and faster than 0.11 pt a ms) (`Toast.tsx:238-245,268-278`). At the top, swipe up in place of down. In a stack that scrolls, up and down scrolls and only sideways dismisses (`toast.css:210-221`). A key's result shows at once, with no motion (`Toast.tsx:291-302`).

## VoiceOver
- **Announce once:** "message. description". Positive, caution and neutral wait their turn; negative interrupts (`toast.test.tsx:132-140`). Proposed: `AccessibilityNotification.Announcement` with an attributed string, `.high` for negative, `.low` otherwise: `.default` interrupts what is being read (Apple's docs). Not checked on a device.
- **Order:** stack is one container named `label`, newest first; in a toast: words, action, close. The sign is hidden (`Toast.tsx:372`), so the words must carry the outcome.
- **Custom actions:** Dismiss, and the action by its label, on the words, since swipe is a gesture VoiceOver takes over. The escape gesture (`accessibilityAction(.escape)`) dismisses.
- Never the only place for an action: it leaves after 10 s, so Undo also needs a home on the screen (`toast.catalog.json:71`).
- Proposed: VoiceOver focus inside the stack pauses time, as keyboard focus does on web.

## Dynamic Type
- Message and description wrap, never truncate; long words break (`toast.css:177-182`). The action sits beside the words while both fit, else under them (`toast.css:168-176`).
- The stack is never taller than the room over it: it scrolls, newest always on screen (`toast.css:40-44,210-218`). Proposed: at accessibility sizes the action always goes under.

## Reduced motion
| Movement | Reduced |
|---|---|
| Rises by its own height from behind those already there, leaves the same way; at the top it comes over the edge (`toast.css:223-268`) | Fades in place |
| Newest on top, so an arrival moves none of the others; when a lower one goes, those over it come down (`toast.css:5-8,223-226`) | Placed at once (`toast.css:227-230`); the one leaving fades where it stood (`:301-304`) |
| Follows the finger, then flies on past its size (`toast.css:276-290`) | Still follows; fades where let go (`toast.css:296-300`) |
| Spinner turns | Web stops it (`toast.css:272`). Proposed: system `ProgressView`, which decides for itself |

## Touch size
Action and close are small buttons on web. Here each hit area is at least `theme.hitTarget` both ways, and the two must not overlap. The words are not a button.

## Tokens
| Role | Path |
|---|---|
| Surface, edge, corner | `theme.colors.floating`, `theme.colors.lineStrong` at `theme.border.lineWidth`, `theme.radius.panel` (`kit/floating.css`) |
| Message, description | `theme.colors.text`, `theme.colors.textMuted` |
| Sign | `theme.colors.` `textMuted`, `positive`, `caution`, `negative` |
| Focus ring | `theme.colors.accent`, `theme.border.ringWidth` |
| Between toasts; inside; to the screen's edge | `theme.spacing.` `space8`; `space12`, `space16`, `space8`; `space24` (phone `space16`) |
| Type (14, 13) | `theme.typography.bodySm`, `theme.typography.caption` |

**No token yet:** width (five 72 steps, "un-dialed", `toast.css:13`), label weight (`--kit-weight-label`), 150 ms and its curve (`kit.css:81-82`), the 5 s and 10 s times, how much of the edge and lift a brand shows (`--kit-floating-edge`, `--kit-floating-lift`).

## Different from the web
- **Room for the dialog.** Web moves the stack to the top while a dialog is open and shrinks the dialog (`toast.css:105-138`). A sheet covers a root overlay on iPhone, so the stack must be drawn over the sheet some other way (its own pass-through window, or the same region inside the sheet). Do not resize system sheets.
- **Tab bar lift.** Web computes it (`toast.css:53-69`); here use the safe area, and stay above the keyboard.
- **Focus bookkeeping** (`Toast.tsx:413-436,513-525`) works around browser events; not needed.

## Open for the design owner
1. iPhone: top or bottom? Bottom matches web but competes with the tab bar and keyboard.
2. Over a sheet: separate window or a region per sheet.
3. Mac key for "go to the newest": F6 may be taken by the system or need the Fn key.
4. Haptic on failure: web has none.
