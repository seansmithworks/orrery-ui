# What Orrery has, what it needs, and in what order

**Answer.** The web kit covers the standard set well: 46 parts on `main`, 50 with the open drafts. Everything around it is thin. Swift has 7 styled controls. Motion has 5 springs for one component and no shared roles. 3D is one demo with nothing reusable. Voice has nothing. The next two pieces are layout defaults and motion roles, because most of the rest sits on them.

This is an inventory and a reading list, not a design. It sets no values and draws nothing.

## What exists

| Area | Web | Swift (iOS and macOS 26) |
|---|---|---|
| **Standard UI** | Buttons, fields, pickers, menus, dialog, tables, lists, charts, tabs, navigation, layout. Drafts add NumberInput, Bleed, Steps, Gauge | Button, Toggle, field, Picker, Menu, Sheet, Badge |
| **Chat and agent** | Composer, Message, Thread, CodeBlock. `gen/` checks and draws a screen written as data | None |
| **Tokens** | Color roles, type, spacing, radius, elevation, grid, breakpoints, six brands in light and dark (Solar is dark only) | Generated from the same source |
| **Motion** | Five springs, used by Iris only. The kit uses one untuned 150ms. 19 kit stylesheets handle reduced motion, each on its own | The same five springs, used by nothing. Reduce Motion is not read |
| **3D** | `example/world`, a three.js demo | None |
| **Voice** | None. The icon set has no microphone | None |

## What's missing

**Standard UI.** UI SDK already ships behavior for all of these, so the kit owes the look, the docs and the tests.

| Group | Missing on web | Missing in Swift |
|---|---|---|
| Feedback | Toast, progress, loading placeholder | Toast, progress |
| Choosing | Combobox, slider, segmented control, date and time | Slider, date |
| Showing more | Collapsible, accordion, drawer, pagination, tree | List, navigation, tab bar |
| Files and people | File input, avatar | Avatar |
| Chat | Forms that submit, carousel, streaming text | Composer, message, thread, charts |
| Foundations | Layer order (one fixed `z-index` today), an 18 to 20px reading size, a 34px large title | Haptics, Reduce Motion |

**Screens written as data.** `gen/` allows three actions: `send`, `copy`, `retry`. It can't collect a form's values and can't stream.
- [ChatKit widgets](https://developers.openai.com/api/docs/guides/chatkit-widgets) include Form, DatePicker, Transition and streaming Markdown. Orrery has a match for most of the others.
- [ChatGPT app guidelines](https://developers.openai.com/plugins/concepts/ui-guidelines.md) are a useful limit: two actions at most on an inline card, no tabs or nested scrolling inside it, 3 to 8 items in a carousel.

**Agent layer.** `BACKLOG.md` already lists the parts (dock, caption line, action trail, approval gate) and the rules. Whether to adopt it is still open there.

## Voice

| Reference | What it teaches |
|---|---|
| [Claude voice](https://support.claude.com/en/articles/11101966-use-voice-mode) and [voice or dictation](https://academy.claude.com/tutorials/how-to-choose-between-voice-mode-and-dictation) | Dictation and conversation are two features. Dictated words stay editable before sending |
| [Gemini Live](https://support.google.com/gemini/answer/15274899?hl=en&co=GENIE.Platform%3DiOS) | Mute and Hold differ: Mute stops the mic, Hold pauses both sides. Ending leaves a transcript |
| [ChatGPT Voice](https://openai.com/index/introducing-gpt-live/) | A pause isn't the end of a turn |
| [Wispr Flow, hands-free](https://docs.wisprflow.ai/articles/6391241694-use-flow-hands-free) and [errors](https://docs.wisprflow.ai/articles/4984532368-fix-taking-longer-than-usual-and-transcription-errors) | Say "listening" only once audio records. Keep failed audio and offer Retry |
| [Granola](https://docs.granola.ai/help-center/taking-notes/transcription.md) | Moving bars beside Stop prove the mic is live |
| [Apple privacy](https://developer.apple.com/design/human-interface-guidelines/privacy.md) | Ask for the mic at first use, not at launch |
| [Apple SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber.md) | On device from OS 26. Not on every device, so fall back to DictationTranscriber |
| [Browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) | Not in every major browser, and some send audio to a server. Don't build on it alone |
| [Interrupting speech](https://developers.openai.com/api/docs/guides/realtime-conversations.md) | On interrupt, stop playback and drop the words nobody heard |

**Parts, smallest first:** mic button, voice status, level meter, permission notice, live caption, dictation in Composer, spoken reply control, voice bar. Dictation needs only the first six, and no live connection.

**States:** idle, asking, blocked, preparing, listening, hearing you, thinking, speaking, interrupted, muted, held, ending soon, offline, failed with audio saved, ended.

## Motion

| Reference | What it teaches |
|---|---|
| [Material 3](https://raw.githubusercontent.com/material-components/material-components-android/master/docs/theming/Motion.md) | Separate springs for movement and for fades. Fades never overshoot |
| [Carbon](https://carbondesignsystem.com/elements/motion/choreography/) | Name enter, exit and move. Cap the total stagger |
| [Atlassian](https://atlassian.design/foundations/motion/applying-motion) | Exits run shorter than enters. Focus never waits for motion |
| [Apple, fluid interfaces](https://developer.apple.com/wwdc18/803) | Bounce only when a gesture carried momentum |
| [Vaul drawer](https://emilkowal.ski/ui/building-a-drawer-component) | While dragging, write `transform` directly. An inherited CSS variable lagged |
| [Family](https://benji.org/family-values) | Keep frequent actions quiet and save delight for rare ones |
| [Apple haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics.md) | Keep each pattern's documented meaning. Always optional |
| [React ViewTransition](https://react.dev/blog/2026/09/09/react-19-3) | Page and shared-element changes are stable in 19.3. The repo runs it, but the package still allows 19.0, so using it raises that floor. It doesn't handle reduced motion |
| [View transitions across pages](https://web-platform-dx.github.io/web-features-explorer/features/cross-document-view-transitions) | In all major browsers since 8 December 2026 |
| [SwiftUI zoom](https://developer.apple.com/documentation/swiftui/zoomnavigationtransition.md) | iOS 18 and later. Native macOS isn't listed, so plan a fade there |

**Roles to name (values come from the Tuner):** press, enter, exit, move, settle, fade, stagger. Each declares its reduced form. The five Iris springs stay with Iris unless tuning shows a match.

**Then:** haptic roles, list add and reorder, page and shared element, drag and settle, sound roles.

## 3D

| Reference | What it teaches |
|---|---|
| [GitHub globe](https://blog.github.com/engineering/engineering-principles/how-we-built-the-github-globe/) | Show a still first, then crossfade. Drop a quality level when frames fall |
| [Stripe globe](https://stripe.com/blog/globe) | Stop drawing offscreen, and pause other animation while scrolling |
| [Shopify Spring '26](https://tympanus.net/codrops/2026/06/26/engineering-the-web-experience-behind-shopifys-spring-26-edition-everywhere/) | One quality setting drives everything. The lowest level is a still |
| [Vercel badge](https://vercel.com/blog/building-an-interactive-3d-event-badge-with-react-three-fiber) | Light and one good material carry the look |
| [React Three Fiber performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance) | Draw only on change |
| [three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer.html) | Still experimental. Stay on WebGLRenderer |
| [Khronos texture guide](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md) | A 13 MB file took 96 MB of graphics memory. Budget memory, not download size |
| [SceneKit to RealityKit](https://developer.apple.com/documentation/realitykit/bringing-your-scenekit-projects-to-realitykit.md) | SceneKit is soft-deprecated. Use [RealityView](https://developer.apple.com/documentation/realitykit/realityview.md) |
| [Safari `<model>`](https://webkit.org/blog/17974/web-technology-sessions-at-wwdc26/) | Built into Safari 27, with an image as fallback. An extra, not the base |

**Parts, smallest first:** 3D tokens (material, light, camera, turn speed), poster, view state and quality level, stage, light rig, turn controls, model view.

**Gap in the references:** none shows one object lit for both light and dark, or a full reduced-motion form. Orrery would have to work these out.

## Rules every new piece meets

| | Rule |
|---|---|
| **Access** | Nothing by color, sound or motion alone. [Status is announced](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) without moving focus; captions announce final lines only. [Dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) always has a button and a key. 44px targets |
| **Voice and risk** | A spoken "yes" never approves a risky action. The button stays on screen |
| **Reduced motion** | One switch for the whole system. [Replace meaningful motion](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria/) with a fade, don't just remove it. [Motion's own default](https://motion.dev/docs/react-motion-config) ignores the setting, so set it. Anything moving by itself [over five seconds](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide) needs a pause |
| **Performance** | Animate `transform` and `opacity`. Mic levels stay out of React state. 3D loads separately, draws on change, frees memory when it leaves |
| **Fallback** | No motion: instant change. No mic or speech: typing. No 3D: the poster. None of these may leave an empty box |

## Build order

```mermaid
flowchart LR
  D[Open drafts 111 to 116] --> L[1 Layout defaults]
  D --> F[2 Layer order, icons, reading sizes]
  M[3 Motion roles] --> S[4 Everyday parts]
  F --> S
  L --> G[5 Forms and streaming in gen]
  S --> G
  S --> V[6 Voice, dictation]
  F --> V
  M --> W[7 Swift screens]
  L --> W
  V --> VB[8 Voice bar and agent layer]
  G --> VB
  W --> SV[9 Swift voice]
  V --> SV
  M --> T[10 3D tokens, poster, stage]
  T --> C[11 Turn controls, model view]
```

| # | Piece | Needs | Why here |
|---|---|---|---|
| 1 | Layout defaults: space under the page header, gutters, phone form actions | Open drafts | Every screen inherits them |
| 2 | Layer order tokens, microphone and the voice icons, 18 to 20px and 34px sizes | Open drafts | Small, and toast, voice and Swift all wait on it |
| 3 | Motion roles and one reduced-motion switch, web and Swift | Tuner values | Every moving part after this uses them |
| 4 | Toast, progress, loading, collapsible, segmented control, slider, combobox, date, file, avatar, drawer | 2, 3 | Behavior exists already |
| 5 | Submit action, streaming text, carousel in `gen/` | 1, 4 | Closes the gap to chat widgets |
| 6 | Mic button, status, permission notice, live caption, dictation in Composer; then level meter | 2, 4 | Useful without a live connection |
| 7 | Swift list, navigation, tab bar, message, composer; haptic roles | 1, 3 | A whole iPhone screen becomes possible |
| 8 | Spoken reply, voice bar, agent layer | 5, 6 | Live sessions have the most states |
| 9 | Swift dictation and caption | 6, 7 | Same states, Apple's on-device speech |
| 10 | 3D tokens, poster, view state, stage, light rig | 3 | Can run beside 4 to 9 |
| 11 | Turn controls, model view, RealityView version | 10 | Needs a real object to judge against |

Page transitions, list motion and drag come with the first part that needs them, not before.

## For the design owner

1. **Motion values:** tune the seven roles in `/tune`. Piece 3 can't finish without them.
2. **Agent layer:** adopt it or not. Piece 8 depends on it.
3. **First 3D object:** pick one real object, so the stage has something to be judged on.
4. **Sound:** in or out. Nothing above depends on it.

## Checked and not checked

- **Checked:** the parts, tokens and Swift files on `main` at `d89e95d` and in the drafts up to #116; UI SDK `0.1.0-beta.7`, which marks some behaviors as experimental.
- **References** were read on 24 December 2026, some from stored copies. Recheck a browser or OS version before relying on it.
- **Not read:** ChatGPT's voice help page, `<model-viewer>` attribute docs, Polaris motion tokens. The pages gave no usable text.
- **Not run:** the Swift test on #116. GitHub had no free Mac either time.
