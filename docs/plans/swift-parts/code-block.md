# Code block
**Web source:** `kit/codeblock/CodeBlock.tsx`, `kit/codeblock/codeblock.css`, and the copy button in `kit/copy.tsx`. Draft 128 changes three behaviors, marked "draft 128".
**Native base:** `Text` in a horizontal `ScrollView`, plus a system `Button` in `.orrery(.quiet, size: .s)`. SwiftUI has no code view; scrolling, selection and the button stay native.
**iPhone / Mac:** Mac has pointer and keyboard focus, so both can end "Copied" and the code can take focus to scroll. iPhone has neither; see Open.

## What it does
Shows code exactly as given, under a short label, with one button that copies it. Long lines scroll sideways and never wrap (`CodeBlock.tsx:10`).

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `children` | `_ code: String` | Plain text, copied exactly as given (`CodeBlock.tsx:90`). No trimming, no added newline |
| `language` | `language: String? = nil` | Any letter case. Known ids map to a name; an unknown id is lowercased, then gets a capital; none gives "Code" (`CodeBlock.tsx:20-50`) |
| `label` | `label: String? = nil` | Replaces the language's name, such as a file name (`CodeBlock.tsx:68`) |
| `className`, `...rest` | not needed | Ordinary view modifiers |
| `language-<id>` class | not needed | It is a hook for an outside highlighter (`CodeBlock.tsx:100`); the web part colors nothing itself |
| CopyButton `text` | `() -> String` | A function is read at the moment of the press, not before (`copy.tsx:77`) |
| CopyButton `label`, `copiedLabel` | `label`, `copiedLabel = "Copied"` | Label swaps while copied (`copy.tsx:88`) |

Names: bash, sh, shell, zsh = Shell; js, javascript = JavaScript; jsx = JSX; ts, typescript = TypeScript; tsx = TSX; json = JSON; css = CSS; html = HTML; py, python = Python; sql = SQL; md, markdown = Markdown; yaml, yml = YAML; swift = Swift; diff = Diff; text = Plain text.

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Fits | Widest line is no wider than the block | Code or width changes | Code is not a keyboard stop (`CodeBlock.tsx:77,94`) |
| Scrolls | Widest line is wider than the block (strictly) | Code or width changes | Code is a keyboard stop; re-measured on resize |
| Copy ready | At first, and after leaving | A copy succeeds | Copy glyph, copy label |
| Copied | The clipboard write succeeded (`copy.tsx:91-94`) | Focus or pointer leaves the button (`copy.tsx:99-100`) | Check glyph, "Copied". No timer (`copy.tsx:70`) |
| Copy failed | The write failed | At once | Button is unchanged; never claims a copy that did not happen (`copy.tsx:96`) |

## Keyboard and pointer
| Web | Native | From the system? |
|---|---|---|
| Tab to the copy button | Same | Yes |
| Enter or Space copies | Space on Mac, Space with Full Keyboard Access on iPad | Yes, not checked on a device |
| Tab to the code, only when it scrolls | `.focusable(scrolls)` | No. Proposed; check that arrow keys then move the `ScrollView` |
| Arrow keys scroll focused code | Left and Right arrows | Check. If the system does not, handle the move command |
| Select text by drag | `.textSelection(.enabled)` | Yes. Add it: the web gets selection for free |

## VoiceOver
| Item | Rule |
|---|---|
| Order | Label, copy button, code (`CodeBlock.tsx:90-103`) |
| Copy button | "Copy TSX code". Draft 128: with neither language nor label, "Copy code"; before it, "Copy Code code". Use draft 128's |
| Code | Value is the code. Draft 128 names the scrolling code "TSX code" or "code", as a group and not a landmark. Proposed: `.accessibilityTextContentType(.sourceCode)` so punctuation is read well |
| Announcement | "Copied" once after a successful copy, polite (`copy.tsx:104`): low priority, which waits its turn; default and high both cut off speech. A second press while still copied says nothing new, because the status text does not change |
| Double speech | The label also changes to "Copied". Check on a device that VoiceOver does not say it twice; if it does, keep the announcement and drop the label's re-read |
| Custom action | Proposed: "Copy" on the code itself, doing the same as the button |

## Dynamic Type
The label stays on one line (`codeblock.css:30`) and the web gives it no truncation. Proposed: truncate a long file name in the middle so the button is never pushed out, with the full name in VoiceOver. Code grows with text size and scrolls sooner; it never wraps, also at accessibility sizes. The scroll check must rerun when the size changes.

## Reduced motion
Nothing moves: no transition in `codeblock.css` or `copy.css`. The glyph swaps at once. If a symbol effect is added natively, drop it under Reduce Motion.

## Touch size
Copy button draws small but takes at least `theme.hitTarget` each way (`button.css:44-48`; 32 drawn on the web). The code area is never shorter than `theme.hitTarget`, one line or many (`codeblock.css:33-37`).

## Tokens
| Role | Web | Theme path |
|---|---|---|
| Fill, edge | `--layer-1`, `--line`, `--line-width` | `colors.layer1`, `colors.line`, `border.lineWidth` |
| Corner | `--radius-panel` | `radius.panel` |
| Code, label | `--text`, `--text-muted` | `colors.text`, `colors.textMuted` |
| Size of label and code | `--type-size-13` | `typography.caption` |
| Spaces | `--space-4`, `-12`, `-16` | `spacing.space4`, `.space12`, `.space16` |
| Focus ring | `--accent`, `--ring-width` | `colors.accent`, `border.ringWidth`, drawn inside the box (`codeblock.css:51-55`) |

**No token yet:** `--font-mono` (five of the seven brands name their own mono face in CSS; `typography.data` is the sans, so it is not a stand-in); `--kit-weight-label`.

## Different from the web
- The web keeps "Copied" if the code changes under the button. Proposed: go back to ready when the code changes, since what is shown is no longer what was copied.
- A tab moves to the next multiple of two characters (`codeblock.css:42`). SwiftUI `Text` has no tab width that we know of. If tabs are drawn as spaces, pad to that stop, not two each; the button still copies the original tabs, but text selected by hand would copy spaces.
- Draft 128 keeps code left to right in every script. Set the layout direction on the code only, not on the label bar.
- `UIPasteboard` reports no failure and `NSPasteboard.setString` returns a Bool. Keep the failure path for Mac.

## Open for the design owner
1. What ends "Copied" on iPhone (here and in Message), with no pointer or focus to leave? Options: the next touch anywhere, the block leaving the screen, or a timer (the web rules a timer out).
2. Mono face: add a token, or use the system mono for every brand?
