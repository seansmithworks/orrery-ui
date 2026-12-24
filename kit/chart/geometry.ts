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

/** The least space between two bars' values, --space-4, and how far one may hang past the plot's edge, --space-8. */
const VALUE_GAP = 4;
const VALUE_OVERHANG = 8;

/** A bar: its middle, 0..100 across the plot, and its value. */
export type Bar = { x: number; value: number };

/**
 * Which values are written over the bars, given how wide each one's words are (undefined where a bar has none to
 * write). A value is left out only where it would touch one that is written or run into a longer bar beside it, and
 * `first` (the highlighted, the highest, the lowest) are written first, in that order. So they all are where they all
 * fit, and the first always is: a chart never says no number. Bars run left to right, each `barWidth` percent of the
 * plot; words and the plot are in pixels. A value sits on its bar's middle, moved in where it would hang too far past
 * the plot.
 */
export function valuesThatFit(
  bars: readonly Bar[],
  barWidth: number,
  words: readonly (number | undefined)[],
  plot: number,
  first: readonly number[],
): number[] {
  const px = (percent: number) => (percent / 100) * plot;
  const place = (i: number) => {
    const width = words[i]!;
    const left = Math.max(
      -VALUE_OVERHANG,
      Math.min(px(bars[i].x) - width / 2, plot + VALUE_OVERHANG - width),
    );
    return [left, left + width];
  };
  const clear = ([a, b]: number[], [c, d]: number[]) =>
    b + VALUE_GAP <= c || d + VALUE_GAP <= a;
  /** Beside the end of bar i, bar j goes on: the same way from zero, and further. */
  const longer = (i: number, j: number) =>
    bars[i].value < 0 === bars[j].value < 0 &&
    Math.abs(bars[j].value) > Math.abs(bars[i].value);
  const written: number[] = [];
  for (const i of [...first, ...bars.keys()]) {
    if (words[i] === undefined || written.includes(i)) continue;
    const at = place(i);
    const free =
      written.every((j) => clear(at, place(j))) &&
      bars.every(
        ({ x }, j) =>
          !longer(i, j) ||
          clear(at, [px(x - barWidth / 2), px(x + barWidth / 2)]),
      );
    if (!written.length || free) written.push(i);
  }
  return written.sort((a, b) => a - b);
}

/**
 * The shares of the plot the widest value and its gap may take for every value to fit: what the server can say before
 * anything is measured. Two values clear each other by the distance between their bars (`apart`), or by less where one
 * was moved in from the plot's edge (`edge`, to which chart.css adds what the overhang gives back). Never more than
 * valuesThatFit allows.
 */
export function roomForAll(middles: readonly number[]) {
  const next = middles.slice(1);
  return {
    apart: Math.min(...next.map((m, i) => m - middles[i])),
    edge: Math.min(
      50,
      ...next.flatMap((m, i) => [m / 1.5, (100 - middles[i]) / 1.5]),
    ),
  };
}
