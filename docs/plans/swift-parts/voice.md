# Voice
**Web source:** `kit/voice/` (Voice.tsx, session.ts, engine.ts, mic.ts, words.ts, level.ts, useVoice.ts, scripted.ts). Bare `:123` below means `session.ts:123`. **Native base:** the part has no system control. Build it from native ones: `Button` (`.orrery`), `Toggle` (`.orrery`), `Text`, over one plain state value. **iPhone / Mac:** iPhone has an audio session, calls and backgrounding; Mac has keys and focus. Same states and words on both.
## What it does
Lets someone talk to an app, with captions always on and typing one press away. One session at a time, two modes (push to talk is the default), nine states. Replies are shown as text and spoken only after the person switches that on (`useVoice.ts:87-88`).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `useVoice.engine` | `engine: any OrreryVoiceEngine` | Listens and speaks; sends events in the order `engine.ts:16-37` allows. The part holds no speech code |
| `useVoice.mode` | `mode: OrreryVoiceMode = .pushToTalk` | Starting mode only; later the person's switch rules (`useVoice.ts:17`) |
| `useVoice.speakReplies` | `speakReplies: Bool = false` | Off until switched on; captions show either way |
| `useVoice.announceReplies` | `announceReplies: .auto / .always` | auto: a reply spoken aloud is not also read by VoiceOver. always: it is, for braille (`useVoice.ts:21`) |
| `Root.session` | observable session passed to the parts | Announces, moves focus, handles Escape. Also proposed: ends when its view goes away, as `useVoice` does (`:536-541`) |
| `Button.label`; `Bar.aria-label` | `label: String = "Talk"`; `= "Voice"` | Button: its name before a session; during one it is Talk or Mute (`Voice.tsx:225`). Bar: names the group |
| `Button.size`, `variant`; class and div props | the `.orrery` style's own; view modifiers | The web has size `l`, which the Swift style lacks |
| `Text.turn` | `turn: OrreryVoiceTurn` | Whole text; the unheard part marked, then the word "Interrupted" (`Voice.tsx:530-541`) |
## States
The state shown is the first that applies: offline, error, muted (only while listening), then whose turn it is (`:145-150`).
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| idle | No session; or push to talk between turns; or the connection is back | start, press | "Ready". Nothing is heard. If the engine is closed, the caption says to press to start |
| asking | start | opened, a problem, Cancel, offline | "Waiting". Microphone button off, Cancel shown |
| listening | A press; or hands-free at rest | release, a pause, discard, mute | "Listening"; "Hearing you" once words come |
| thinking | release; hands-free, the engine says so or a reply starts; playback ends before the text | reply ends, speaking, stop, press, nothing heard | "Thinking"; "Replying" once text shows. Stop shown |
| speaking | Playback starts and speaking is on | playback ends, stop, press, speaking switched off | Stop shown. Mute works without ending it |
| interrupted | Reply stopped or talked over | new words or a new answer (hands-free), press, mute, change of mode | "Go ahead". Never while muted (`:209`) |
| muted | Mute, hands-free only | unmute, change of mode | Nothing is heard; a reply still shows |
| error | denied, no-device, device-busy, engine | start (Try again), Type instead | Engine closed. Later engine events ignored (`:310`) |
| offline | No connection and the engine needs one | connection returns | Engine closed. A local engine never shows this (`:142`) |
## Every transition (from `session.ts`)
Rest = listening in hands-free, idle in push to talk (`:170`). An action that doesn't fit the state changes nothing and never reaches the engine (`:485`).
| Action or event | Only when | Goes to | Also | Line |
|---|---|---|---|---|
| start | engine closed and not asking | asking (offline if cut off) | Clears problem and note; new run number, so an engine may reuse ids | 226 |
| opened, or engine `listening` | asking | rest | Microphone is open | 238, 340 |
| engine `listening` | hands-free, thinking | rest | Ends the wait for an answer. At any other time after opening it changes nothing | 342 |
| end, or engine `closed` | session running | idle, session over (still offline if cut off) | Cuts the reply, keeps the turns | 240, 447 |
| press | push to talk, open, not already talking | listening | Cuts any answer under way; engine gets interrupt, then press | 242, 553 |
| release / discard | talking | thinking / idle | The question is asked / "Not sent.", and its late words are ignored | 250-256 |
| stop | thinking or speaking | interrupted, or muted if muted | State changes before the engine is asked. An answer not yet begun is refused until the next `thinking` or press; hands-free this needs an engine that sends `thinking` | 184-187, 257, 566 |
| mute on / off | hands-free, open, not thinking or speaking | muted / listening | Muting drops a half-said phrase, which is never answered | 264 |
| mute on / off | hands-free, thinking or speaking | unchanged; muted shows at rest | The microphone itself is muted at once (`:570`) | 267 |
| mode | open | rest in the new mode; unchanged while a reply is under way, which rests there after | Unmutes; drops a held or half-said phrase; a question already asked is still answered. Not open: only the choice changes | 274 |
| speak off | reply under way | thinking, or rest if its text is whole | Voice stops. Not marked as cut off. At other times on and off only store the choice, used from the next reply | 282-295, 399 |
| goes offline | engine needs it | offline, session or not | If a session runs: closes the engine, cuts the reply, unmutes | 146, 301 |
| comes back online | offline | idle (or error, if there was one) | The microphone stays closed until a press | 300 |
| `heard`, partial | hands-free, not muted, no answer begun | listening (thinking stays) | Caption only, never a turn. Push to talk: the same with the state unchanged, and nothing after a cut reply | 349 |
| `heard`, final | words | unchanged; interrupted goes to listening in hands-free | One turn, above its answer even if late | 362-381 |
| `heard`, final and empty | push to talk, thinking, no answer begun | idle | "Nothing was heard." Otherwise it only clears the caption | 366 |
| `heard`, nobody pressed | push to talk | unchanged | Ignored for good | 346 |
| `thinking` | hands-free, no answer begun, phrase not dropped | thinking | In push to talk it changes nothing seen | 385 |
| `reply` | the answer is wanted | thinking (speaking stays); its final one goes to rest if silent or already spoken | Text grows under one id. A final one still being spoken waits for `spoken` | 392-412 |
| `reply` to a cut turn | | unchanged | Its text completes; the turn stays cut | 394 |
| `reply` or `speaking`, not wanted | | unchanged | Refused by id. A stray voice is told to stop if nothing else is under way | 328, 503 |
| `speaking` | wanted, speaking is on | speaking | May come before any text. Repeats move the caption | 415 |
| `spoken` | this answer | rest if its text is whole, else thinking | | 426 |
| `interrupted` | this answer | interrupted, or muted | Marks what was heard. For a turn already cut, only that | 432 |
| `problem` | session running, no problem, not cut off | error | Closes the engine, cuts the reply | 440, 502 |

**Session rules:** starting one ends any other (`:553`). Cancel while asking: a later yes must let the microphone go at once (`engine.ts:69`). An open that throws is the `engine` problem (`:524`). Mode or speaking changed while asking is passed on once open (`:520`).
**Press rules:** hold and let go sends. Under 250 ms is a tap: talk until the next press, which sends (`Voice.tsx:38, 191-201`). A hold that is lost (cancelled touch, lost focus) is discarded, never sent (`Voice.tsx:209-213`).
**Risky actions:** a spoken yes never approves one. The session has no approval: words only become a turn, whatever they say. That is all the web enforces; the rest is a rule for the app (`voice.catalog.json:131`). Deleting or paying waits for a press on a [dialog](dialog.md), and neither the app nor its assistant may take a turn's text as that press. Proposed: the voice code never presses a dialog button, and while a dialog is open neither Magic Tap nor a key held on Talk reaches it. A press made through VoiceOver or Voice Control is a press.
## Proposed for iPhone (not on the web)
| Moment | Must do |
|---|---|
| Permission | Ask at the first Talk press, never at launch or when the bar appears (web: `engine.ts:77`). The app must declare its microphone reason, and a speech one if its engine uses system speech recognition |
| Blocked | The system remembers a no and asks only once, so Try again can't help. Offer Open Settings, and keep Type instead |
| Permission alert showing | The app may go `inactive`. That is not background: do not suspend |
| Call, alarm, Siri (interruption began) | `suspend`: as going offline, but shows idle and says voice paused. Session kept, engine closed, reply marked cut, held or half-said words not sent. Its end never reopens the microphone, even if the system says it may resume: the person presses |
| Background or lock | `suspend`, and the same on return. Going on in the background is an app's own choice, not the default |
| Input device gone | Another input exists: carry on with it, dropping nothing already said. None: the `no-device` problem. Mac has no audio session: this rule holds, and sleep counts as background |
| Headphones unplugged during a spoken reply | `stop`, so a private reply doesn't move to the loudspeaker. Its text stays |
## Keyboard and pointer
Focus: a control that vanishes hands focus to the microphone, Try again (error) or Type instead (offline). Type instead goes to the text field with its draft kept. Someone whose focus was elsewhere is left there (`Voice.tsx:78-90`).

| Web | Native | Free? |
|---|---|---|
| Space or Enter held on Talk (`Voice.tsx:263-274`) | Same on Mac and iPad, down and up phases, repeats ignored | No: a system button fires once |
| Escape: drops a held turn, else ends (`Voice.tsx:134-145`) | `.cancelAction` or an exit command, only while a session runs | No |
| Pointer slides off while held: still held (`Voice.tsx:247`) | Same for touch and click | No |
| Tab order, focus ring, toggles | System | Yes |
## VoiceOver
| Item | Rule |
|---|---|
| Order | Caption, microphone, state in words, Stop, End or Cancel, Hands-free, Speak replies, in a "Voice" group. The level is hidden |
| Microphone | Button, "Talk" or "Mute". Value on/off: talking, or muted. Activating it is a tap: once to talk, again to send (`Voice.tsx:236-241`). Hint, proposed: "Double tap to talk, again to send" |
| Caption | Readable, never announced by itself; a finished turn is read once, by the conversation list (`Voice.tsx:383-388`) |
| Announce | Changes of state only, never partial words, thinking or speaking (`words.ts:147`). When a reply ends, hands-free says "Listening." and push to talk is silent (`words.ts:165-177`). Every announcement is low priority, errors and offline included: the web's are polite (`Voice.tsx:148`, `role="status"`) |
| Actions, proposed | Escape gesture does what Escape does. Magic Tap: talk, send or stop |
## Dynamic Type
Caption: always at least two lines tall so controls don't move; speech keeps its newest two lines, hints and problems are never cut (`voice.css:94, 107-112`). The row wraps; the state word never breaks (`voice.css:63-75`). Proposed at accessibility sizes: controls stack, everything scrolls, nothing is clipped. A two-line limit that cuts the *start* is not a stock `Text` option as far as known; not checked.
## Reduced motion
Five level bars follow the voice, then settle (`level.ts:19-35`). Reduced: they hold still and their opacity takes one of three steps, at most twice a second (`Voice.tsx:39-40`). The level's color fade goes too. Read the level once a frame in the drawing only; it must not redraw the rest of the bar.
## Touch size
Every control is at least `theme.hitTarget` both ways, the switches' whole rows included. The web draws small buttons smaller and extends the hit area (`button.css:44-48`). A hold must not scroll or open a menu (`voice.css:28-31`).
## Tokens
**No token yet:** label weight, 3 px bar width, the three opacities, the 150 ms fade and its curve.

| Role | Token |
|---|---|
| Box | `colors.field`, `colors.fieldBorder`, `border.lineWidth`, `radius.panel`, `spacing.space12` |
| Speech and titles / hints, resting level, unheard text / problem icon | `colors.text` / `colors.textMuted` / `colors.caution` |
| Caption / state word / "Interrupted" | `typography.body` / `bodySm` / `caption` |
| Gaps, greatest width, level bar corners | `spacing.space4, space8, space12, space24`, `spacing.layoutRead`, `radius.tick` |
## Different from the web
- Browser wording ("site settings", "secure page"): rewrite for Settings; drop the `insecure` problem. One session per app, not per page. Safari focus repairs are not needed.
- Counts of characters heard are UTF-16 units and never split an emoji (`words.ts:76`). Swift's `count` differs.
- Web gaps: muting during a reply isn't announced until the reply ends; the button's value must say it. Hands-free, an engine that never sends `thinking` leaves "Listening" up, and the question out of the caption, until the answer begins (`:362-381`). Proposed: such an engine sends it.
## Open for the design owner
1. Paused by a call: idle with a note (proposed), or a tenth state?
2. After a call ends: only the caption, or also a one-press Resume?
3. Hands-free with VoiceOver on the loudspeaker: the microphone may hear VoiceOver. Warn, or suggest headphones?
