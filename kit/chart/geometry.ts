// Chart geometry: points in a 0..100 box (y grows downward) and the three curves a brand can pick
// (--kit-chart-curve: 0 linear, 1 step, 2 monotone). No chart library; d3's monotoneX and step curves,
// rewritten small.

export type Point = readonly [x: number, y: number];

/** Where each datum's x sits on 0..100: numbers and dates by value, strings by position. A domain stretches the range. */
export function xPositions(
  xs: readonly (number | Date | string)[],
  domain?: readonly (number | Date)[],
): number[] {
  const n = xs.length;
  if (n === 0) return [];
  const values = xs.map((x, i) =>
    typeof x === "string" ? i : x instanceof Date ? x.getTime() : x,
  );
  const ends = domain?.length ? domain.map(Number) : values;
  const min = Math.min(...ends);
  const max = Math.max(...ends);
  if (max === min) return values.map(() => 50);
  return values.map((v) => ((v - min) / (max - min)) * 100);
}

/** The y domain: the one given, else the data's extent. Flat, it is widened by 1 each way, or upward from zero. */
export function yExtent(
  ys: readonly number[],
  domain: readonly [number, number] | undefined,
  includeZero: boolean,
): [number, number] {
  if (domain) return [domain[0], domain[1]];
  if (ys.length === 0) return [0, 1];
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (includeZero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) return includeZero ? [0, 1] : [min - 1, max + 1];
  return [min, max];
}

/** A y value on 0..100, top down. A domain with no span (min equals max) puts every value mid-height. */
export const yPosition = (y: number, [min, max]: [number, number]) =>
  max === min ? 50 : 100 - ((y - min) / (max - min)) * 100;

const f = (n: number) => Number(n.toFixed(3));

export function linearPath(pts: readonly Point[]): string {
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("");
}

/** Steps that change halfway between points, so each point sits on its own flat run. */
export function stepPath(pts: readonly Point[]): string {
  if (pts.length === 0) return "";
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const mid = (pts[i - 1][0] + pts[i][0]) / 2;
    d += `H${f(mid)}V${f(pts[i][1])}H${f(pts[i][0])}`;
  }
  return d;
}

const sign = (n: number) => (n < 0 ? -1 : 1);

/** A monotone cubic through the points (Fritsch-Carlson, as d3's curveMonotoneX): it never overshoots a value. */
export function monotonePath(pts: readonly Point[]): string {
  const n = pts.length;
  if (n < 3) return linearPath(pts);
  const slope = (i: number) =>
    (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1);
  const t: number[] = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const h0 = pts[i][0] - pts[i - 1][0];
    const h1 = pts[i + 1][0] - pts[i][0];
    const s0 = slope(i - 1);
    const s1 = slope(i);
    const p = (s0 * h1 + s1 * h0) / (h0 + h1 || 1);
    t[i] =
      (sign(s0) + sign(s1)) *
        Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
  }
  t[0] = (3 * slope(0) - t[1]) / 2;
  t[n - 1] = (3 * slope(n - 2) - t[n - 2]) / 2;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < n; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const dx = (x1 - x0) / 3;
    d += `C${f(x0 + dx)} ${f(y0 + dx * t[i - 1])} ${f(x1 - dx)} ${f(y1 - dx * t[i])} ${f(x1)} ${f(y1)}`;
  }
  return d;
}

export const CURVES = [linearPath, stepPath, monotonePath] as const;

/** A line path closed down to the bottom of the box, for the fill under it. */
export function areaPath(line: string, pts: readonly Point[]): string {
  if (pts.length === 0) return "";
  return `${line}V100H${f(pts[0][0])}Z`;
}

/** The least space beside a bar's words, --space-4, and between a value and its bar. */
const GAP = 4;

/** A bar: its middle, 0..100 across the plot, its value, and the value's end of it, 0..100 down the plot. */
export type Bar = { x: number; y: number; value: number };
type Size = { width: number; height: number };
type Box = { left: number; right: number; top: number; bottom: number };

/** Two boxes share some height and come within GAP of each other sideways. */
const touch = (a: Box, b: Box) =>
  a.left < b.right + GAP &&
  b.left < a.right + GAP &&
  a.top < b.bottom &&
  b.top < a.bottom;

/** Words on a bar's middle, moved in where they would leave the plot. Undefined where they are wider than all of it. */
function onMiddle(
  { x }: Bar,
  { width, height }: Size,
  top: number,
  plot: Size,
): Box | undefined {
  // Half a pixel is rounding: CSS has already drawn words that just fit (BarWords.tsx).
  if (width > plot.width + 0.5) return undefined;
  const middle = (x / 100) * plot.width;
  const left = Math.max(0, Math.min(middle - width / 2, plot.width - width));
  return { left, right: left + width, top, bottom: top + height };
}

/**
 * Which words are written on the bars, given where each one's would stand (undefined where a bar has none that fit the plot). They are
 * left out only where they would touch written ones, or one of the `blocks`, which are each bar's own by index. `first`
 * are written first, in that order, then the rest from the start; the first of all wherever it fits the plot.
 */
function wordsThatFit(
  words: readonly (Box | undefined)[],
  blocks: readonly Box[],
  first: readonly number[],
): number[] {
  const written: number[] = [];
  for (const i of [...first, ...words.keys()]) {
    const box = words[i];
    if (!box || written.includes(i)) continue;
    if (
      i === first[0] ||
      (!written.some((j) => touch(box, words[j]!)) &&
        !blocks.some((block, j) => j !== i && touch(box, block)))
    )
      written.push(i);
  }
  return written.sort((a, b) => a - b);
}

/**
 * Which values are written, given the size of each one's words: each past its bar's end, clear of the other values and
 * the other bars. Each bar is `barWidth` percent of the plot and stands on `zero`, 0..100 down it; words and the plot
 * are in pixels.
 */
export function valuesThatFit(
  bars: readonly Bar[],
  { barWidth, zero }: { barWidth: number; zero: number },
  words: readonly (Size | undefined)[],
  plot: Size,
  first: readonly number[],
): number[] {
  const x = (percent: number) => (percent / 100) * plot.width;
  const y = (percent: number) => (percent / 100) * plot.height;
  return wordsThatFit(
    bars.map((bar, i) => {
      const size = words[i];
      if (!size) return undefined;
      const top =
        bar.value < 0 ? y(bar.y) + GAP : y(bar.y) - GAP - size.height;
      return onMiddle(bar, size, top, plot);
    }),
    bars.map((bar) => ({
      left: x(bar.x - barWidth / 2),
      right: x(bar.x + barWidth / 2),
      top: y(Math.min(bar.y, zero)),
      bottom: y(Math.max(bar.y, zero)),
    })),
    first,
  );
}

/** Which names are written in the row under the bars, given the size of each one's words. */
export const namesThatFit = (
  bars: readonly Bar[],
  words: readonly (Size | undefined)[],
  row: Size,
  first: readonly number[],
) =>
  wordsThatFit(
    bars.map((bar, i) => words[i] && onMiddle(bar, words[i], 0, row)),
    [],
    first,
  );

/**
 * The share of the plot the widest words and their gap may take for every bar's to stand clear side by side: what the
 * server can say before anything is measured. They clear each other by the distance between their bars, or by less
 * where one was moved in from the plot's edge. Never more than wordsThatFit allows.
 */
export const roomForAll = (middles: readonly number[]) =>
  Math.min(
    50,
    ...middles
      .slice(1)
      .flatMap((m, i) => [
        m - middles[i],
        m / 1.5,
        (100 - middles[i]) / 1.5,
      ]),
  );
