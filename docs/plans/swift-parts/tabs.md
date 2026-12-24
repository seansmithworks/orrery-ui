# Tabs
**Web source:** `kit/tabs/Tabs.tsx`, `tabs.css`, `tabs.catalog.json`, `example/kit/tabs.kit.spec.ts`; base library `@ui-sdk/react/tabs` (read in another checkout with the same version line).
**Native base:** the system segmented `Picker` (`.pickerStyle(.segmented)`, `.orreryPicker()`) over the panel. `TabView` is the wrong base: on iPhone it is the app's bottom bar.
**iPhone / Mac:** same control.
## What it does
Shows one of two to six views of the same thing at a time. The views do not have their own address (catalog, useWhen).
## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Root `value` + `onValueChange` | `selection: Binding<String>` | The app owns the choice |
| Root `defaultValue` | the binding's first value | Unset on web: the first enabled tab |
| List `aria-label` / `aria-labelledby` | the picker's title, required | Names the row (catalog, a11y) |
| List `activateOnFocus` | not needed: the system decides | |
| Tab `value`, label | `id`, `title` | Short plain text, no buttons inside |
| Tab `disabled` | `isDisabled` | Never selected: the part rejects the press |
| Tab `count` | `count: Int?` | Part of the tab's name; 0 is still a count |
| Panel `value` | `@ViewBuilder panel: (String) -> Panel` | Every tab has a panel |
| Panel `keepMounted` | `keepsPanels: Bool = false` | On: hidden panels keep their state |
| `className` | not needed | |

Horizontal only: the web leaves the vertical option out on purpose (`Tabs.tsx:24`).
## States
| State | Enters when | Leaves when | What must be true |
|---|---|---|---|
| Selected | chosen | another is chosen | Exactly one panel shows, named by its tab (`tabs.kit.spec.ts:156`) |
| Disabled | app says so | app says so | Choosing it changes nothing (`tabs.kit.spec.ts:218`). A selected tab that becomes disabled stays selected (base library) |
| Selected tab removed | tab list changes | at once | The first enabled tab is selected, through the binding (base library) |

Hover, focus and press are the system's.
## Keyboard and pointer
The system picker keeps its own keys. The web differs: one Tab stop on the selected tab, arrows move focus and wrap without selecting unless `activateOnFocus`, Home and End jump, Return or Space selects (`tabs.kit.spec.ts:182`). Swift keeps the system's way; add no key handling.
## VoiceOver
The system segmented control speaks its own name, position and selected state: add no traits. Each segment reads its title, then the count if it has one ("Moons 3"). Only the shown panel is reachable, kept or not.
## Dynamic Type
The web never truncates a label and scrolls a row that does not fit (`tabs.css:34`, `:69`). Swift keeps the system picker's sizing, so keep titles to a word and tabs few. Panel text wraps.
## Reduced motion
The system picker handles its own.
## Touch size
The web draws each tab `--hit-target-min` high (`tabs.css:58`). The system segmented control is shorter by default (own knowledge, not checked): give it `theme.hitTarget` of hit area if it can take one.
## Tokens
| Role | Web | Theme |
|---|---|---|
| Picker tint | `--selected` | `colors.selected`, set by `.orreryPicker()` |
| Picker type | `--type-size-14` | `typography.body`, set by `.orreryPicker()` |
| Picker to panel | `--space-16` | `spacing.space16` |
| Panel text | `--text`, `--type-size-14` | `colors.text`, `typography.bodySm` |
## Different from the web
- No underline bar, label colors or scrolling row: the system draws the control.
- A panel with nothing focusable in it takes focus on the web; not copied.
- A hidden panel leaves the page on the web. A `switch` drops its state too; `keepsPanels` must keep it.
## Open for the design owner
1. A segment probably cannot be drawn dimmed (`.selectionDisabled()` on one not checked). If so, show a disabled tab that ignores presses, or leave it out?
