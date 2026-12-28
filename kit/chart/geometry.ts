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

/** How steep a monotone cubic is at each point (Fritsch-Carlson, as d3's curveMonotoneX). Three points or more. */
function tangents(pts: readonly Point[]): number[] {
  const n = pts.length;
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
  return t;
}

/** A monotone cubic through the points: it never overshoots a value. */
export function monotonePath(pts: readonly Point[]): string {
  const n = pts.length;
  if (n < 3) return linearPath(pts);
  const t = tangents(pts);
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

/** Straight pieces a monotone stretch between two points is cut into: under a pixel off the curve in a chart. */
const PIECES = 24;

/** The drawn curve, by its index in CURVES, as the corners of a line of straight pieces. */
export function curvePoints(pts: readonly Point[], curve: number): Point[] {
  const n = pts.length;
  if (curve === 1)
    return pts.flatMap((p, i) => {
      if (i === 0) return [p];
      const mid = (pts[i - 1][0] + p[0]) / 2;
      return [[mid, pts[i - 1][1]], [mid, p[1]], p] as Point[];
    });
  if (curve !== 2 || n < 3) return [...pts];
  const t = tangents(pts);
  return pts.flatMap((p, i) => {
    if (i === 0) return [p];
    const [x0, y0] = pts[i - 1];
    const dx = p[0] - x0;
    return Array.from({ length: PIECES }, (_, k): Point => {
      const u = (k + 1) / PIECES;
      const v = 1 - u;
      return [
        x0 + dx * u,
        v * v * v * y0 +
          3 * v * v * u * (y0 + (dx / 3) * t[i - 1]) +
          3 * v * u * u * (p[1] - (dx / 3) * t[i]) +
          u * u * u * p[1],
      ];
    });
  });
}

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

/** The farthest a value stands from its point, box to point: about a line of its own text. */
const NEAR = 24;
/** Where a value is tried along the plot, this far apart. */
const STEP = 8;
/** What the other side of the line costs a value: the side the line leaves free is worth this many pixels. */
const SIDE = 8;

/** A place for the words of value i, and how far it is from the best one there could be. */
type Spot = Box & { i: number; cost: number };

/**
 * Which of a line's values are written: `known`, all but a first at zero, and the `first` of them, the most important
 * first: the highest, the lowest, the two at the ends and the marked one. Of equals, the marked one speaks for them, then
 * one at an end. `over` and `under` are the highest and the lowest where the line goes nowhere past them.
 */
export function valuesToWrite(values: readonly number[], marked?: number) {
  const last = values.length - 1;
  const known = [...values.keys()].filter((i) => i > 0 || values[i] !== 0);
  const extreme = (of: (...values: number[]) => number) => {
    const value = of(...known.map((i) => values[i]));
    const i = [marked ?? last, last, 0, ...known].find(
      (i) => known.includes(i) && values[i] === value,
    );
    return { i, past: of(...values) === value ? i : undefined };
  };
  const highest = extreme(Math.max);
  const lowest = extreme(Math.min);
  // On a flat line one value is both: it goes over it.
  const under = lowest.i === highest.i ? undefined : lowest.past;
  const first = [highest.i, lowest.i, known[0], last, marked].filter(
    (i, k, all): i is number =>
      i !== undefined && known.includes(i) && all.indexOf(i) === k,
  );
  return { known, first, over: highest.past, under };
}

/** What is drawn on a line's plot besides the line, in pixels but for the percentages. */
export type LineScene = {
  /** The room the plot has across, side room included, and its height. */
  width: number;
  height: number;
  /** The line's thickness. */
  stroke: number;
  /** The marked point, by its index. */
  dot?: number;
  /** The line to reach or stay under: where it is, 0..100 down the plot, its thickness, and its label's size, if any. */
  limit?: { y: number; thick: number; label?: Size };
  /** The line up the plot, 0..100 across it, and its thickness. */
  now?: { x: number; thick: number };
};

/** Where the values go, by the top left of their words from the plot's own, and the room the plot leaves at its sides. */
export type LineValues = {
  places: (Point | undefined)[];
  start: number;
  end: number;
};

/** The highest and the lowest the line gets between two places across the plot. Nothing where it is not drawn. */
function reach(line: readonly Point[], left: number, right: number) {
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < line.length; i++) {
    const [x0, y0] = line[Math.max(0, i - 1)];
    const [x1, y1] = line[i];
    if (x1 <= left || x0 >= right) continue;
    const at = (x: number) =>
      x1 === x0 ? undefined : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    const from = at(Math.max(left, x0)) ?? y0;
    const to = at(Math.min(right, x1)) ?? y1;
    top = Math.min(top, from, to);
    bottom = Math.max(bottom, from, to);
  }
  return top <= bottom ? { top, bottom } : undefined;
}

const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Two values come within GAP of each other, sideways and up and down: closer, they read as one label of two lines. */
const crowd = (a: Box, b: Box) =>
  overlap(
    {
      left: a.left - GAP,
      right: a.right + GAP,
      top: a.top - GAP,
      bottom: a.bottom + GAP,
    },
    b,
  );

/** From a box to a point. */
const away = (box: Box, [x, y]: Point) =>
  Math.hypot(
    Math.max(box.left - x, 0, x - box.right),
    Math.max(box.top - y, 0, y - box.bottom),
  );

/** A set of places that costs the least: the `first` together, then the rest wherever there is still room. */
function settle(spots: readonly (readonly Spot[])[], first: readonly number[]) {
  const clear = (spot: Spot, others: readonly Spot[]) =>
    !others.some((other) => crowd(spot, other));
  // Leaving one of the first out costs more than any place does, and more the earlier it is.
  const must = first.map((i, k) => ({
    places: spots[i] ?? [],
    without: 1e4 * 2 ** (first.length - k),
  }));
  /** The least that the ones from k on can cost. */
  const rest = [...must, undefined].map((_, k) =>
    must
      .slice(k)
      .reduce((sum, m) => sum + (m.places[0]?.cost ?? m.without), 0),
  );
  let cost = Infinity;
  let placed: Spot[] = [];
  const search = (k: number, sum: number, so: Spot[]) => {
    if (sum + rest[k] >= cost) return;
    if (k === must.length) {
      cost = sum;
      placed = so;
      return;
    }
    const { places, without } = must[k];
    for (const spot of places) {
      if (sum + spot.cost + rest[k + 1] >= cost) break;
      if (clear(spot, so)) search(k + 1, sum + spot.cost, [...so, spot]);
    }
    search(k + 1, sum + without, so);
  };
  search(0, 0, []);
  spots.forEach((places, i) => {
    if (first.includes(i)) return;
    const spot = places.find((s) => clear(s, placed));
    if (spot) placed = [...placed, spot];
  });
  return { placed, cost };
}

/**
 * Where a line's values are written, given the size of each one's words (undefined where a value has none): over a
 * peak, under a dip, on the free side of a slope, and inside the plot at both ends. `curve` is the drawn one, by its
 * index in CURVES. The line has one height at each x, so words clear of it are wholly over it or wholly under it: all
 * along the plot a value is stood against the line on either side, and the best place by its point is taken. One with no
 * clean place is left out.
 *
 * The `first` are placed before the rest, together, the most important first. Where the first or the last value has no
 * room inside, the plot gives way at that side and the value stands beside its point, as nothing is drawn there.
 */
export function placeValues(
  points: readonly Point[],
  curve: number,
  words: readonly (Size | undefined)[],
  first: readonly number[],
  { width, height, stroke, dot, limit, now }: LineScene,
): LineValues {
  const last = points.length - 1;
  const gap = GAP + stroke / 2;
  /** From a point to its words, over it, under it or beside it. A dot is 2 GAP wide (chart.css). */
  const off = (i: number) => (i === dot ? Math.max(gap, 2 * GAP) : gap);
  const drawn = curvePoints(points, curve);

  const attempt = (start: number, end: number, marked: boolean) => {
    const plot = width - start - end;
    const px = ([x, y]: Point): Point => [
      (x / 100) * plot,
      (y / 100) * height,
    ];
    const at = points.map(px);
    const line = drawn.map(px);
    const peak = Math.min(...at.map(([, y]) => y));
    const dip = Math.max(...at.map(([, y]) => y));
    const blocks: Box[] = [];
    if (dot !== undefined && at[dot]) {
      const [x, y] = at[dot];
      const r = off(dot);
      blocks.push({ left: x - r, right: x + r, top: y - r, bottom: y + r });
    }
    if (limit && marked) {
      const y = (limit.y / 100) * height;
      const top = y - limit.thick;
      blocks.push({ left: 0, right: plot, top, bottom: y });
      if (limit.label)
        blocks.push({
          left: -start - GAP,
          right: limit.label.width - start + GAP,
          top,
          bottom: y + GAP + limit.label.height,
        });
    }
    if (now && marked) {
      const x = (now.x / 100) * plot;
      blocks.push({ left: x, right: x + now.thick, top: 0, bottom: height });
    }
    const spots = at.map(([x, y], i): Spot[] => {
      const size = words[i];
      // At a dip the line leaves both ways up, or one way where it ends, and the free side is under it.
      const beside = [at[i - 1], at[i + 1]].filter((p) => p !== undefined);
      const dips =
        beside.every((p) => p[1] <= y) && beside.some((p) => p[1] < y);
      const least = -start;
      const most = plot + end - (size?.width ?? 0);
      // Half a pixel is rounding.
      if (!size || most < least - 0.5) return [];
      const inside = (left: number) => Math.max(least, Math.min(left, most));
      const middle = inside(x - size.width / 2);
      const before = x - off(i) - size.width;
      const after = x + off(i);
      // Over the plot and under it there is just the room its highest and its lowest point need (chart.css).
      const lane = size.height + 2 * GAP;
      const roof = Math.min(0, peak - lane);
      const floor = Math.max(height, dip + lane);
      const lefts = new Set([middle, inside(before), inside(after)]);
      for (let left = middle; left > before; left -= STEP)
        lefts.add(inside(left));
      for (let left = middle; left < after; left += STEP)
        lefts.add(inside(left));
      const out: Spot[] = [];
      // Where the plot has given way at a side, that end's value takes the room.
      const outer =
        i === 0 && start > 0 ? least : i === last && end > 0 ? most : undefined;
      if (outer !== undefined) lefts.add(outer);
      for (const left of lefts) {
        const right = left + size.width;
        const near = reach(line, left - gap, right + gap);
        for (const over of [true, false]) {
          let top = near
            ? over
              ? near.top - gap - size.height
              : near.bottom + gap
            : y - size.height / 2;
          // Past whatever else is drawn there, on the same side.
          for (let k = 0; k < blocks.length; k++)
            for (const block of blocks)
              if (
                overlap(
                  { left, right, top, bottom: top + size.height },
                  block,
                )
              )
                top = over ? block.top - size.height : block.bottom;
          const box = { left, right, top, bottom: top + size.height };
          if (box.top < roof - 0.5 || box.bottom > floor + 0.5) continue;
          const far = away(box, [x, y]);
          if (far > NEAR || at.some((p, j) => j !== i && away(box, p) < far))
            continue;
          out.push({
            i,
            ...box,
            cost:
              left === outer
                ? 0
                : far + Math.abs(left - middle) / 2 + (over === dips ? SIDE : 0),
          });
        }
      }
      return out.sort((a, b) => a.cost - b.cost);
    });
    const { placed, cost } = settle(spots, first);
    const places = points.map((_, i): Point | undefined => {
      const spot = placed.find((s) => s.i === i);
      return spot && [spot.left, spot.top];
    });
    return { places, start, end, cost };
  };

  const aside = (i: number) => (words[i] ? words[i].width + off(i) + 1 : 0);
  const [start, end] = [aside(0), aside(last)];
  const whole = ({ places }: LineValues) =>
    first.every((i) => places[i] || !words[i]);
  let best = attempt(0, 0, true);
  if (!whole(best) && last > 0)
    for (const marked of limit || now ? [true, false] : [true])
      for (const [s, e] of [
        [start, 0],
        [0, end],
        [start, end],
      ]) {
        if (whole(best) || s + e > width - 1) continue;
        const next = attempt(s, e, marked);
        if (next.cost < best.cost) best = next;
      }
  return { places: best.places, start: best.start, end: best.end };
}
