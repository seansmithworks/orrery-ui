# Haptics
**Web source:** none. No web part has a haptic, so **every haptic below is a proposal**. The web lines cited are the events they would hang on. **Native base:** `.sensoryFeedback(_:trigger:)`: Apple's named patterns, played by the system. **iPhone / Mac:** a Mac plays only `alignment` (and `levelChange`, not used here), so most lines are iPhone only.
## What it does
Adds a short tap to a few moments the parts already have, using Apple's patterns for what Apple says they mean. Always optional, never the only sign of anything, no custom patterns.
## Inputs
| Web | Swift (proposed) | Must do |
|---|---|---|
| none | `OrreryHaptics(isOn:)` in the environment | off means none anywhere; the app connects it to its own setting |
| none | `.orreryHaptic(_ event:, trigger:, byPointer:)` | parts name the event, never a pattern; `byPointer` is false for a key or the menu |
| none | `orreryMicrophoneOpen` in the environment, set by the voice part | no haptic while the microphone listens. iOS also mutes haptics while an audio session records, unless the app allows them (own knowledge) |

## The haptics (all proposed)
Meanings are Apple's own words (`SensoryFeedback` reference and the guidelines page "Playing haptics", read 24 December 2026).

| Event | Exists in the web at | Pattern | Apple's meaning | Plays on |
|---|---|---|---|---|
| Text was copied | `kit/copy.tsx:94`, after the clipboard took it | `success` | "a task or action has completed" | iPhone |
| Dragged row passes into a new place | `MoveHandle.tsx:136`, where the owner is asked, once per place. A system `List` reports only the drop (see `moving-list.md`), so this needs a drag we build ourselves | `alignment` | "the alignment of a dragged item" | iPhone, Mac |
| A removal was refused | `DragAway.tsx:184`, answer is false | `warning` | "has produced a warning of some kind" | iPhone |
| A removal failed | `DragAway.tsx:185-186`, it threw | `error` | "an error has occurred" | iPhone |
| A field turns invalid | `invalid` on `Field.Root` (documented at `kit/field/Field.tsx:74`) | `error` | same | iPhone |
| Voice hits a problem | `kit/voice/session.ts:440`; the engine is shut (`:502`) | `error` | same | iPhone |

## No haptic, on purpose
| Moment | Why |
|---|---|
| Switch, slider, picker | the system control plays its own on supported iPhones (Apple's page): a second one doubles it |
| Voice starts or ends | `start` and `stop` fit the words but play only on Apple Watch; another pattern would change its meaning |
| Send, Stop on a reply | nothing has completed yet, and `success` would claim it has |
| Copy failed | the web shows nothing either (`kit/copy.tsx:95-97`) |
| A swipe passes the "far enough" point | the web has no event there; a system swipe brings its own behavior |
| Counting, page changes, rows making room | not caused by a touch at that moment |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Off | the app's setting is off | turned on | nothing plays; everything else is unchanged |
| On | setting is on | | one haptic per event, never repeated while a state lasts |
| Held back | microphone is open | it closes | dropped, not saved for later |

A field plays when it turns invalid, not on each key while it stays so. Two fields failing on one submit play one haptic.
## Keyboard and pointer
A row moved by keys or the menu plays nothing: there is no dragged item to align. The other events play however they were caused.
## VoiceOver
No haptic replaces an announcement or a visible change: every event above already has one, except a refused or failed removal, where the row returning is the only sign and nothing is announced: see Kept in `moving-list.md`. No labels, traits or actions.
## Dynamic Type
Nothing to do.
## Reduced motion
Haptics are not motion: the reduced-motion setting does not change them, and is not used to turn them off.
## Touch size
Nothing to press.
## Tokens
None. **No token yet:** none needed; do not make haptic tokens.
## Different from the web
The web has no equivalent and gets none from this.
## Not checked on a device
- Whether a system `List` already plays a haptic while a row is dragged. If it does, drop our `alignment`.
- That the system's own haptics setting on iPhone silences `sensoryFeedback` (expected).
- How `error` feels straight after the voice engine lets go of the microphone.
## Open for the design owner
- On or off when an app says nothing. Apple asks only that people can turn them off.
- Copy: `success` each time, or none, since copying is frequent and Apple warns against overuse.
- Whether a failed toast plays `error` (raised in `toast.md`): same event kind, same switch.
