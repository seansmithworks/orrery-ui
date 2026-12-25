# Chart
**Web source:** `kit/chart/Chart.tsx` (LineChart, BarChart, Sparkline), `geometry.ts`, `chart.css`. **Native base:** Swift Charts (`Chart` with `LineMark`, `AreaMark`, `BarMark`, `PointMark`): the system's own chart, with audio graphs. The path math in `geometry.ts` is not ported; its domain rules are. **iPhone / Mac:** same chart; no difference on the web.

## What it does
Draws one series as a line, as bars from zero, or as a word-sized trend. It is a picture with a written finding, not a control: the web has no hover, selection or tooltip (`chart.css:1`).

## Inputs
| Web prop | Swift (proposed) | Must do |
|---|---|---|
| `data`, `x`, `y` | `data`, `x: (T) -> OrreryChartX`, `y: (T) -> Double` | Data comes in x order; the web does not sort it. Line: numbers and dates sit by value, strings by position, no `x` means even spacing (`geometry.ts:8-18`, `Chart.tsx:207`). Bars: always one even band per item, `x` never moves them (`Chart.tsx:248`, `264`). |
| `summary` | `summary: String`, required | The accessible name: the finding with its numbers. |
| `highlight` | `highlight: Int?` | Marks one item by index. Out of range marks nothing and must not crash (`Chart.tsx:259`, `263`). |
| `area` (line only) | `area: Bool` | Fills from the line to the bottom of the plot, not to zero (`geometry.ts:97-100`): give `AreaMark` the range's lower end as its start. A brand at opacity 0 draws none. |
| `yDomain` | `yDomain: ClosedRange<Double>?` | Used as given, even for bars (`geometry.ts:30`); a value outside it draws past the plot, not cut off (`chart.css:56`). Else the data's extent, plus zero for bars (`Chart.tsx:209`, `246`). |
| `xLabels`, `yLabels` | `(String, String)?` each | Two ends only: x under the plot, y at its trailing edge, top is max. With `yDomain` and no `yLabels`, y reads the range's two ends in `formatY` (`Chart.tsx:351-353`). Bars drop both when they are named; see Bars. |
| `table` | `axisTitles: (x: String, y: String)?` | Column names for the data; feeds the audio graph (see VoiceOver). |
| `formatX`, `formatY` | closures, optional | Text for each value as read aloud. No `x`: the item's 1-based position (`Chart.tsx:202`). |
| `className`, `div` props | not needed: view modifiers | |
| Sparkline `data`, `summary`, `highlight` | same | Even spacing, data's extent, no gridlines, no labels (`Chart.tsx:474-496`). |

## States
| State | Enters when | Leaves when | Must be true |
|---|---|---|---|
| Normal | data has items | data is empty | Every item is drawn in order. |
| Empty | no items | items arrive | Y range is `yDomain`, else 0 to 1; no marks (`geometry.ts:30-31`). No built-in "no data" words. |
| Flat | every value is equal, no `yDomain` | values differ | Line: range widened by 1 each way, so it sits mid-height. Bars: all zero use 0 to 1 (`geometry.ts:38`). |
| One x (line) | one item, or all x equal | x values differ | Placed mid-width (`geometry.ts:20`). A one-point line draws no stroke; only `highlight` shows it. |
| Losses | bar value under 0 | | The bar hangs below zero (`Chart.tsx:425-426`). |
| Zero out of range | `yDomain` leaves 0 out | | Bars start at the end of the range nearest zero (`Chart.tsx:341`). |

Line also takes `mark` with `markLabel` (a limit; the default range includes it), `xDomain`, `xMark` (such as today), `xTicks` (replaces `xLabels`) and `values` (writes each value, leaving out a first value of zero). Charts run left to right in every script.

## Bars
| Case | Draw |
|---|---|
| 12 bars or fewer, no `yDomain` | Each bar carries its value where it stands clear; with `x`, each is named under the plot. No y labels, no gridlines: one line at zero (`Chart.tsx:373-376`). `yLabels` is ignored. |
| Over 12, no `yDomain` | Gridlines. `xLabels` names the ends and `yLabels` the range, with the highlighted value on its bar; if that value equals the top label, drop the label (and the whole axis if the bottom is 0). No `yLabels`: write the highlighted value, else the highest, plus the highest and lowest where clear. |
| `yDomain` given, any count | Axis and gridlines always; only the highlighted value is written. |

- **What goes first.** Values: highlighted, highest, lowest, then from the start. Names: highlighted, first, last, then the rest. One that would touch another is left out, as is one wider than the plot. A value also clears the other bars, and sits below a losing bar's end.
- **Narrowest width.** A chart is never narrower than its one number.
- **Spacing.** The space between bars is 0.6 of a bar's width; a bar is at most 22% of the plot; the first and last bars meet the plot's edges, and a single bar is centered (`Chart.tsx:311-346`).
- **Without sight.** Named bars are read as `name: value` even with no `table`, so `formatX` and `formatY` are drawn and read text.

## Keyboard and pointer
None on the web: the chart takes no focus and has no keys. Keep it out of the Tab order.

## VoiceOver
- **One element.** Label is `summary`, image trait, no value or hint. Range labels are not read: the web hides them inside the picture (`Chart.tsx:174`).
- **Audio graph.** Proposed: always provide `accessibilityChartDescriptor`, with every point, `summary`, axis titles from `axisTitles`, and values worded by `formatX` / `formatY`. It replaces the web's hidden table (`Chart.tsx:190-209`), which appears only with `table`. Line is a continuous series, bars are not. Also implement `updateChartDescriptor`: the system builds the descriptor once per view, so without it new data is read as the old (Apple's docs).
- **Repeated names in the audio graph.** A category axis lists each name once, so two bars named T would share a place. Use a numeric axis of positions whose value description gives the name. From knowledge, not checked.
- `highlight` shows by color alone and is not announced on the web, so `summary` must say what it marks.
- Swift Charts also makes its own element per mark. Collapsing the chart into one element may drop its automatic audio graph, so set the descriptor on that same element. From knowledge, not checked on a device.
- Sparkline: label only on the web. No announcements, no custom actions: nothing swipes or drags.

## Dynamic Type
Range labels stay on one line on the web (`chart.css:202`) and the plot keeps a fixed height (`chart.css:46`). Proposed: labels scale; none truncates; when an accessibility size leaves the plot too narrow, move the y labels off its side. Drawn marks do not scale. The sparkline should scale with its line of text.

## Reduced motion
Nothing moves on the web. If data changes are ever animated, Reduce Motion shows the new data at once (proposed).

## Touch size
No target: not a control. A tappable row around it follows `theme.hitTarget`.

## Tokens
| Role | Web | Swift |
|---|---|---|
| Line, area, highlighted bar and dot | `--selected` | `theme.colors.selected` |
| Other bars / corner | `--scale-2` / `--radius-tick` | `theme.colors.scale2` / `theme.radius.tick` |
| Gridlines (bottom, middle, top, and zero) | `--line` | `theme.colors.line` |
| Dot ring | `--page`, `--ring-width` | `theme.colors.page`, `theme.border.ringWidth` |
| Range labels, values, names | `--text-muted`, 12.5 to 13, tabular digits; highlighted: `--text`, title weight | `theme.colors.textMuted`, `theme.colors.text`, `theme.typography.data` + `.monospacedDigit()` |
| Gaps, plot height, dot | `--space-8`, `--space-40` x 5, `--space-8` | `theme.spacing.space8`, `.space40`, `.space8` |
| Sparkline width, height, side margin | `--space-24` x 4, `--space-24`, `--space-8` | `theme.spacing.space24`, `.space24`, `.space8` |

**No token yet** (set per brand in `tokens/generated/css/<brand>.system.css:89-93`; northwind-kiln has no such file): `--kit-chart-stroke`, `--kit-chart-curve` (0 linear, 1 step at the midpoint, 2 monotone), `--kit-chart-area-opacity`, `--kit-chart-grid` (0 draws none), `--kit-chart-grid-dash`. Without them every brand draws the same chart. Generate them; do not hard-code. Curves map to `.linear`, `.stepCenter`, `.monotone`.

## Different from the web
- **Repeated names.** Swift Charts merges equal category strings into one place (from knowledge). M T W T F S S must stay seven bars, so plot by index and use the name only as text.
- **Locale.** The web fixes en-US and UTC dates (`Chart.tsx:83-94`). Use the person's locale (proposed), but keep UTC as the default time zone, or midnight-UTC days read as the day before in the Americas.
- **Reversed range.** The web accepts `[max, min]` and flips the chart; `ClosedRange` cannot. Leave it out.
- **Page-colored ring** assumes the chart is on the page; on a card it shows the page color (`chart.css:127`).
- **Sparkline in running text.** A SwiftUI `Text` cannot hold a live view; place it beside the text.
- Drawing three curves and hiding two is a web trick (`chart.css:14`): draw one.

## Open for the design owner
1. Add touch or pointer reading of values? The web has none.
2. Axis titles for the audio graph when `axisTitles` is missing: require them, or fall back to generic words?
