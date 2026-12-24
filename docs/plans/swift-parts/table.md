# Table
**Web source:** `kit/table/Table.tsx`, `table.css`; sorting by the caller in `Table.example.tsx`. **Native base:** SwiftUI `Table` with `sortOrder` on Mac and regular-width iPad: real columns, headers and keyboard selection from the system. **iPhone / Mac:** on most iPhones and in any compact width the system hides the headers and every column after the first (Apple's `Table` docs). Apple's own answer, proposed here: the same `Table`, with the first column showing every field when compact. Test the size class, not the device: some iPhones have a regular-width display. The web has no narrow layout at all.

## What it does
Shows records with the same fields so they can be compared down columns. Some headers sort; the table reports the press, and the caller orders the rows.

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `aria-label` | `label: String`, required | Names the table (`Table.example.tsx:41`). |
| Header `children` | column `title` | Same words on Mac, on the phone row and in VoiceOver. |
| Header and Cell `numeric` | column `isNumeric` | Trailing edge, tabular digits, one line (`table.css:194-199`); natively `.alignment(.numeric)`. Set once per column, so header and cells cannot disagree. |
| Header `sort` | derived from `sort` binding | One column is ascending or descending, every other is none (`Table.example.tsx:39`). |
| Header `onSort` | column `isSortable` + `sort` binding | Only these headers are buttons (`Table.tsx:104-116`). The kit never reorders rows (`Table.tsx:20`). |
| Root `stickyHeader` | not needed on Mac: header stays put (from knowledge) | When compact there is no header row; the sort control must stay reachable after scrolling (proposed). |
| `Head`, `Body`, `Row`, `Cell` parts | not needed: columns and rows are data | |
| `className`, element props | not needed: view modifiers | |

## Selected rows and tones
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| Row `selected` | row `isSelected` | A fill only, never solid (`table.css`). It is not announced on the web, so say it natively: system selection, or the selected trait. |
| Cell `tone` | row `tones: [columnID: OrreryTableTone]`: `neutral` (default), `positive`, `caution`, `negative` | The word takes its status color at label weight. The word still carries the meaning, so VoiceOver reads it unchanged (`Table.tsx`, `TableCellProps`). |

Every body row also takes a hover fill where there is a pointer; the hairlines beside a filled row give way to it.

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Unsorted | no sort set | a sortable header is chosen | Every sortable header shows the neutral both-ways mark (`Table.tsx:82`, `99`). |
| Ascending | a new column is chosen, or a descending one again | chosen again, or another column is chosen | Rows go smallest first; this header alone reads as sorted. |
| Descending | the ascending column is chosen again | same | Rows reversed. A press never returns to unsorted (`Table.example.tsx:29-33`). |
| Header hover, pressed, focused | pointer or key | ends | Sort buttons only; plain headers do not respond. |
| Empty | no rows | rows arrive | Headers stay. The web has no built-in empty words. |

Sorting keeps each row's identity, so selection and scroll follow the record, not the position (proposed).

## Keyboard and pointer
| Web | Native |
|---|---|
| Tab to each sort button, Enter or Space presses it (browser button) | Mac: click a header. Whether the keyboard can reach a system header is not checked; if it cannot, sorting needs another keyboard way, such as a menu command (proposed). |
| No row focus or selection | Leave `Table(selection:)` off unless the app needs it. If on, arrows come free, and Shift-select when the selection is a `Set`. |
| Hover firms the header text (`table.css:240-244`) | Comes from the system header. |

## VoiceOver
- **Mac and iPad:** the system table reads row, column and header. Confirm the sorted header says its direction, as `aria-sort` does (`Table.tsx:100`); add a value if it does not.
- **iPhone row (proposed):** one element. The first column leads alone, then each `title, value` in column order: "Harbor Supply, Due Jan 4, Amount $2,315.25". Skip empty values with their title. If a cell holds a control, keep it as a custom action.
- **iPhone sort control (proposed):** a menu button labeled "Sort", value "Due, ascending".
- **Announcement (proposed):** after a sort on iPhone, "Sorted by Amount, descending", low priority. Focus returning to the Sort button may already read its new value; check on a device and drop the announcement if it says it twice. The web makes none.
- The sort mark is decorative (`Table.tsx:75`).

## Dynamic Type
Web cells wrap, even inside a long word; headers and numeric cells stay on one line (`table.css:56`, `60`, `70`). Proposed: at accessibility sizes use the stacked row at any width on iPhone and iPad (at regular width the system does not hide columns, so give the table one column), with each value under its title when they no longer fit side by side. A number is never cut short: it moves to its own line.

## Reduced motion
Web: header color fade and press scale; Reduce Motion removes both (`table.css`, last two blocks). Rows reorder with no movement on the web. If native rows animate to a new order, Reduce Motion swaps them at once (proposed).

## Touch size
The web header is text-high, with its hit area stretched to 44 (`table.css:219-223`). On iPhone and iPad every sort control meets `theme.hitTarget`. Mac headers keep the system size.

## Tokens
| Role | Web | Swift |
|---|---|---|
| Cell text | `--text`, 14 step, tabular digits | `theme.colors.text`, `theme.typography.bodySm` + `.monospacedDigit()` |
| Header text; sorted | `--text-muted`, 13 step; `--text` | `theme.colors.textMuted`, `theme.typography.caption`; `theme.colors.text` |
| Rules under header and between rows | `--line`, `--line-width` | `theme.colors.line`, `theme.border.lineWidth` |
| Pinned header fill; inside a card | `--page`; `--elevation-1-fill` | `theme.colors.page`; `theme.colors.layer1` |
| Cell side padding; first and last column flush | `--space-12`; 0 | `theme.spacing.space12` |
| Focus ring | `--accent`, `--ring-width` | system ring, else `theme.colors.accent`, `theme.border.ringWidth` |
| Tone; selected or hovered row fill | status roles, label weight; a light tint of `--selected` or `--text`, never solid | `theme.colors.positive`, `.caution`, `.negative`; `theme.colors.selected`, `.text` |

**No token yet:** the unsorted mark's 0.6 opacity (`table.css:228`); `--kit-table-cell-pad` (row density: 4 to 16 by brand) and `--kit-row-rule` (row lines; one brand draws none), both in `tokens/generated/css/<brand>.system.css:86-88`; `--kit-weight-label` (header weight, `:64`); `--orr-press-scale` (0.97, `kit.css:75`).

## Different from the web
- One column list replaces hand-built cells (`TableColumnForEach`): it drives the Mac table, the phone row and VoiceOver.
- **Sort state.** `Table(sortOrder:)` flips the order itself and reports it as sort comparators (Apple's docs), so on Mac map that to the one `sort` binding. `press` is for the phone's control.
- **Scrolling.** The web table is as tall as its rows and scrolls with the page; the system `Table` scrolls on its own (from knowledge). Do not nest it in another vertical scroll view.
- `aria-sort` can be set on a header with no button (`Table.tsx:100`). Leave out: a sorted column is always one the person can sort.
- Native Mac headers may not take a custom font, color or mark. Use the system's rather than rebuild the table.
- The web's selected row is silent. Natively, selection must be announced: system selection, or the selected trait.

## Open for the design owner
1. How a phone row arranges three or more fields, and which may be left out of view.
2. Where the phone sort control lives: toolbar, or above the list.
3. Whether system Mac headers are close enough to the brand, or only cells carry it.
