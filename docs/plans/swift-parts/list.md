# List (DataList and RowList)
**Web source:** `kit/datalist/DataList.tsx`, `datalist.css`, `datalist.catalog.json`. No base component is wrapped. Open draft 128 changes behavior; its rules are marked **[128]** and cite that branch.
**Native base:** `LabeledContent` for a pair (it already ties a label to its value); `NavigationLink`, `Link` or `Button` with a row label for a row, so press, focus and traits are the system's.
**iPhone / Mac:** same content. iPhone pushes a screen; Mac may show the opened row beside the list, which is when `current` is used. Hover is for a pointer only.

## What it does
DataList shows facts about one thing as label and value pairs. RowList shows records, each with a title, an optional second line, and a value at the end; a row is one link, one button, or plain text.

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `Item.label`, `Item.value` | `OrreryDataItem(label:value:)` | Both required; the label is the value's only name (catalog) |
| `Item.total` **[128]** | `isTotal: Bool = false` | Last pair; marked off from those above; the only ruled pair (128 `datalist.css:25,53-60`) |
| `Root` children | `OrreryDataList { }`, `OrreryRowList { }` | Pairs only, rows only; the caller names the list |
| `Root.size` m, l **[128]** | `size: .m / .l` | Larger type, gap and row padding; no change in behavior (128 `datalist.css:68-70,181-193`) |
| `Row.title` | `title:` | Required; wraps, never truncates (catalog; `datalist.css:132-135`) |
| `Row.secondary`, `Row.meta` | optional | Left out means no empty line (`DataList.tsx:101-112`) |
| `Row.leading` | optional view | Proposed: hidden from VoiceOver unless the caller labels it. Web is the reverse: read unless the caller hides it (`DataList.tsx:92`) |
| `Row.trailing` | optional | Tabular digits (`datalist.css:155`) |
| `Row.tone` **[128]** | `tone:` | Tints leading and trailing only; the words must still say the state |
| `Row.href` | a navigation value or URL | Whole row is one link. Wins over an action (`DataList.tsx:187`) |
| `Row.onClick` | `action:` | Whole row is one button |
| `Row.current` | `current: Bool?` | true marks the open row. Does nothing on a text row (`DataList.tsx:208-209`) |
| `Row.opens` **[128]** | `opens: Bool?` | Chevron. nil: on for a link, off for a button, off if the list uses `current`. Never on a text row (128 `DataList.tsx:142-143`) |
| `className`, DOM attributes | not needed | View modifiers do it |

Swift cannot tell "not passed" from "passed as undefined", which 128 relies on. Proposed: `current: nil` means the list never marks a row; pass `false`, not nil, on its other rows.

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Text row | No link, no action | n/a | No press, hover, focus stop or minimum height |
| Rest | Link or button row | n/a | At least `theme.hitTarget` high on iPhone and iPad |
| Hover | Pointer over it, not current | Pointer leaves | Never on touch (`datalist.css:133-137`) |
| Pressed | Press down, not current | Release or cancel | Wins over hover (`datalist.css:326-338`) |
| Focused | Keyboard focus | Focus moves | One visible ring (`datalist.css:341-344`) |
| Current | `current` is true | Caller changes it | No hover or press change; secondary and meta take the row's own ink (`datalist.css:280-287`). Still pressable |

No loading, empty, disabled, reorder, swipe or multiple selection exists on web. Do not add them here.

## Keyboard and pointer
Tab stops at each link or button row; Return follows a link, Space or Return presses a button. The system controls bring these (Return on Mac not checked). Web has no arrow keys; a `List(selection:)` adds them on Mac, see Open.
The whole row is the target, gaps included. Put no other control inside a link or button row (catalog a11y).

## VoiceOver
| Item | Label | Value | Traits |
|---|---|---|---|
| Pair | label | value | none; one stop (proposed; `LabeledContent` should do this, not checked) |
| Link or button row | title, secondary, trailing, meta, in that order (`DataList.tsx:137-178`) | none | link or button; `.isSelected` when current. A `NavigationLink` is expected to read as a button, not a link (not checked) |
| Text row | same text, one stop (proposed) | none | none |

Leading comes first only when the caller labels it. The chevron is hidden. No hint, no announcement: nothing changes by itself. No swipe or drag, so no custom actions. The list's name comes from the heading before it. `.isSelected` is the closest trait to `aria-current`, not the same thing.

## Dynamic Type
| Part | Rule |
|---|---|
| Pair | Side by side while label, gap and value fit on one line; otherwise the value goes under, from the start edge (`datalist.css:30-36`). A long word breaks (`:48`) |
| Title, secondary | Wrap without limit |
| Trailing, meta | Main: never wrap (`:111,121`), so they squeeze the title. **[128]**: beside the title while they fit and leave it a floor, else under it, and wrap there (128 `datalist.css:115-160`). Build the 128 rule |
| Accessibility sizes | Same rules; nothing truncates. Rows grow, never a fixed height |

## Reduced motion
The row fill's fade is the only movement (`datalist.css:346-350`). Reduced: change at once.

## Touch size
Link and button rows are at least `theme.hitTarget` high (`datalist.css:98`); proposed: on Mac, the system row height. Text rows and pairs are not. Web reaches 8 past the list each side so hover has room and text stays aligned with text rows (`:97-100`).

## Tokens
| Role | Path |
|---|---|
| Text; label, secondary, meta | `theme.colors.text`; `theme.colors.textMuted` |
| Rule | `theme.colors.line`, `theme.border.lineWidth` |
| Current fill, ink | `theme.colors.selected`, `theme.colors.onSelected` |
| Tone **[128]** | `theme.colors.textMuted`, `.positive`, `.caution`, `.negative` |
| Type | `theme.typography.bodySm`; second lines `.caption`; size l **[128]** `.heading`, second lines `.bodySm` |
| Pair gap, row gap, side reach | `theme.spacing.space16`, `.space12`, `.space8` |
| Corner, focus ring | `theme.radius.control`; `theme.border.ringWidth` in `theme.colors.accent` |

**No token yet:** `--kit-row-rule` (0 in launch, so no rule there), `--kit-row-pad` (varies by brand), `--kit-weight-label`, `--kit-weight-title`, `--kit-font-display`, hover and press strength (`kit.css:65-67`), the 150 ms fade (`kit.css:61`), the tinted current fill **[128]** (`--kit-chosen-fill`).

## Different from the web
- **Drawn focus ring:** use the system's focus effect first; draw one only if a custom row loses it.
- **Page scroll:** web lists do not scroll by themselves. A SwiftUI `List` does, so the rows must also work in a plain stack.
- **Rules between pairs:** main draws one between every pair (`datalist.css:24-27`); 128 keeps only the one above a total. Follow 128. 128 also drops the rules touching a current or hovered row.

## Open for the design owner
1. Does RowList own a system `List` (scroll, inset groups, arrow keys on Mac) or stay a plain stack of rows?
2. Current row: the system's selection fill, or the brand's `selected`?
3. In a `NavigationLink`, keep the system chevron, or draw ours so `opens` controls it everywhere?
