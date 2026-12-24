import { test, expect, type Page } from "@playwright/test";
import type { Case, Reading } from "../fixtures/kit-bars";

/**
 * bars.kit.spec.ts: which values and names a BarChart writes, through the real component, in every kind of parent.
 * Everything is read from the boxes the browser drew, words it left out included: they are laid out, unseen.
 *
 *  - a value or a name is left out only where its box would come within --space-4 of a written one, or a value's of
 *    another bar; every name is still said to a screen reader;
 *  - words wider than the plot are left out, and none is cut off;
 *  - a chart always says a number: a value, or with yDomain an axis;
 *  - no two written words touch, and each stands on its bar's middle or against the plot's edge;
 *  - nothing reaches outside the chart's own box, and neither its parent nor the page scrolls;
 *  - a line marks the zero the bars stand on;
 *  - the chart has a picture's width in a parent that shrinks to fit, and never outgrows its parent,
 *    unless its only number does;
 *  - the server's markup keeps to the same, and React takes it over with no word moved or taken away.
 */

const GAP = 4;
const PARENTS = ["block", "flex", "column", "inline-block", "grid"] as const;
const COUNTS = [1, 2, 3, 5, 7, 8, 12, 13, 20, 30];
// Thirty different amounts from 5 to 35, up and down.
const LIFE = Array.from({ length: 30 }, (_, i) => ((i * 7) % 31) + 5);
const KINDS: Record<string, { data: number[]; money?: boolean }> = {
  short: { data: LIFE },
  thousands: { data: LIFE.map((v) => v * 1010) },
  long: { data: LIFE.map((v) => v * 101_000), money: true },
  losses: { data: LIFE.map((v, i) => (i % 3 === 1 ? -v : v)) },
  uneven: { data: LIFE.map((v, i) => (i % 4 === 2 ? v * 101_000 : v)) },
};
type Result = { server: Reading; live: Reading; errors: string[] };
type Box = Reading["chart"];

/** Two boxes come within the gap sideways while they share some height. Half a pixel is rounding, on `by`'s side. */
const touch = (a: Box, b: Box, by: number) =>
  a.left < b.right + GAP + by &&
  b.left < a.right + GAP + by &&
  a.top < b.bottom + by &&
  b.top < a.bottom + by;

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const FACTORS = {
  // 320 is drawn flush to both sides of a page as wide.
  width: [160, 320, 343, 600, 900],
  count: [1, 2, 3, 5, 7, 8, 12, 13, 20, 30],
  parent: PARENTS,
  names: ["none", "months", "weeks"],
  axis: ["none", "yLabels", "yDomain", "both", "below zero"],
  highlight: ["none", "second", "last"],
} as const;
type Factors = typeof FACTORS;
type Pick = { [K in keyof Factors]: Factors[K][number] };

/** A small set of picks in which every two values of two different factors meet at least once. */
function covering(): Pick[] {
  const keys = Object.keys(FACTORS) as (keyof Factors)[];
  const id = (a: string, v: unknown, b: string, w: unknown) =>
    a < b ? `${a}=${v}&${b}=${w}` : `${b}=${w}&${a}=${v}`;
  const left = new Map<string, Partial<Pick>>();
  for (const a of keys)
    for (const b of keys)
      if (a < b)
        for (const v of FACTORS[a])
          for (const w of FACTORS[b])
            left.set(id(a, v, b, w), { [a]: v, [b]: w });
  const picks: Pick[] = [];
  while (left.size) {
    const pick: Record<string, unknown> = { ...left.values().next().value };
    // Each other factor takes the value that meets the most pairs still to be met.
    for (const key of keys)
      if (!(key in pick)) {
        const meets = (v: unknown) =>
          Object.entries(pick).filter(([k, w]) => left.has(id(key, v, k, w)))
            .length;
        pick[key] = [...FACTORS[key]].sort((v, w) => meets(w) - meets(v))[0];
      }
    for (const a of keys)
      for (const b of keys) if (a < b) left.delete(id(a, pick[a], b, pick[b]));
    picks.push(pick as Pick);
  }
  return picks;
}

function toCase(p: Pick, kind: { data: number[]; money?: boolean }): Case {
  const data = kind.data.slice(0, p.count);
  const low = Math.min(0, ...data);
  const top = Math.max(...data);
  return {
    data,
    money: !!kind.money,
    parent: p.parent,
    width: p.width,
    names:
      p.names === "none"
        ? undefined
        : data.map((_, i) =>
            p.names === "months" && i < 12 ? MONTHS[i] : `Week ${i + 1}`,
          ),
    yLabels:
      p.axis === "yLabels" || p.axis === "both"
        ? ["low", "top of range"]
        : undefined,
    yDomain:
      p.axis === "below zero"
        ? [Math.min(low, -top / 3), top]
        : p.axis === "yDomain" || p.axis === "both"
          ? [low, top * 1.25]
          : undefined,
    highlight:
      p.highlight === "none"
        ? undefined
        : p.highlight === "last"
          ? data.length - 1
          : Math.min(1, data.length - 1),
  };
}

/** What is wrong with a chart, in words. */
function faults(c: Case, r: Result) {
  const out: string[] = [...r.errors];
  const shrinks = c.parent !== "block" && c.parent !== "grid";
  const least = shrinks ? Math.min(c.width, 280) : c.width;
  const n = c.data.length;
  const top = c.highlight ?? c.data.indexOf(Math.max(...c.data));
  const read = n <= 12;
  // Which bars may have a value: all of them, or with an axis the highlighted one.
  const carry = read && !c.yDomain;
  const named = read && !!c.names;
  for (const [when, now] of [
    ["server", r.server],
    ["live", r.live],
  ] as const) {
    const say = (what: string) => out.push(`${when}: ${what}`);
    const wide = now.chart.right - now.chart.left;
    // A chart whose only number is wider than its parent is as wide as the number, and no wider.
    const number = now.axis.length
      ? undefined
      : now.values.find((v) => v.i === top);
    const most = Math.max(c.width, number ? number.right - number.left : 0);
    if (wide < least - 1 || wide > most + 1)
      say(`${Math.round(wide)}px wide`);
    if (now.scroll[0] > Math.ceil(most - c.width)) say(`scrolls ${now.scroll[0]}px sideways`);
    if (now.scroll[1] > 0) say(`scrolls ${now.scroll[1]}px down`);
    if (now.outside.length) say(`${now.outside} outside the chart`);
    if (!now.values.some((v) => v.seen) && !now.axis.length) say("no numbers");
    if (c.names && named)
      for (const name of c.names)
        if (!now.said.includes(`${name}: `)) say(`${name} is not said`);
    const foot = now.bars[c.data.findIndex((v) => v > 0)].bottom;
    const zero = Math.min(foot, now.plot.bottom);
    if (!now.lines.some((y) => Math.abs(y - zero) < 1.5)) say("no zero line");
    for (const kind of ["values", "names"] as const) {
      const seen = now[kind].filter((v) => v.seen);
      seen.forEach((v, k) => {
        if (v.cut) say(`${kind} ${v.i} is cut off`);
        const bar = now.bars[v.i];
        const off = (v.left + v.right - bar.left - bar.right) / 2;
        const atEdge =
          Math.abs(v.left - now.plot.left) < 0.5 ||
          Math.abs(v.right - now.plot.right) < 0.5;
        if (Math.abs(off) > 0.5 && !atEdge)
          say(`${kind} ${v.i} is off its bar`);
        for (const w of seen.slice(k + 1))
          if (touch(v, w, -0.5)) say(`${kind} ${v.i} and ${w.i} touch`);
        if (
          kind === "values" &&
          v.i !== top &&
          now.bars.some((b, j) => j !== v.i && touch(v, b, -0.5))
        )
          say(`value ${v.i} is on a bar`);
      });
    }
  }
  const { axis, bars, plot } = r.live;
  const fitsPlot = (v: Box) => v.right - v.left <= plot.right - plot.left;
  for (const [kind, all, must] of [
    ["values", carry, carry || c.highlight !== undefined ? top : undefined],
    ["names", named, named ? (c.highlight ?? 0) : undefined],
  ] as const) {
    const words = r.live[kind];
    const seen = words.filter((v) => v.seen);
    const fits = words.filter(
      (v) =>
        !v.seen &&
        fitsPlot(v) &&
        !seen.some((w) => touch(v, w, 0.5)) &&
        (kind === "names" ||
          !bars.some((b, j) => j !== v.i && touch(v, b, 0.5))),
    );
    if (fits.length) out.push(`${kind} ${fits.map((v) => v.i)} would fit`);
    if (all && words.length !== n)
      out.push(`${words.length} of ${n} bars may have ${kind}`);
    // Beside an axis, or in the names' row, words wider than the plot are left out. The chart's one number never is.
    const spare = kind === "names" || axis.length > 0;
    if (
      must !== undefined &&
      !seen.some((v) => v.i === must) &&
      !(spare && words.some((v) => v.i === must && !fitsPlot(v)))
    )
      out.push(`${kind} ${must} is not written`);
    for (const v of r.server[kind].filter((v) => v.seen)) {
      const later = seen.find((w) => w.i === v.i);
      if (!later) out.push(`${kind} ${v.i} went away`);
      else if (
        Math.abs(later.left - v.left) + Math.abs(later.top - v.top) >
        0.5
      )
        out.push(`${kind} ${v.i} moved`);
    }
  }
  const beside = r.live.values.filter((v) => v.seen).length;
  if (c.yDomain && beside > (c.highlight === undefined ? 0 : 1))
    out.push(`${beside} values beside an axis`);
  if (c.yDomain && c.yLabels && axis.join() !== [...c.yLabels].reverse().join())
    out.push(`the axis says ${axis}`);
  if (carry && axis.length) out.push("the range is said again");
  if (Math.abs(r.server.chart.right - r.live.chart.right) > 0.5)
    out.push("the chart jumped");
  return out;
}

const name = (c: Case) =>
  `${c.parent} ${c.width}px, ${c.data.length} bars${c.names ? `, ${c.names[0]}` : ""}${c.yLabels ? ", yLabels" : ""}${c.yDomain ? `, yDomain ${c.yDomain.map(Math.round)}` : ""}${c.highlight === undefined ? "" : `, highlight ${c.highlight}`}`;

test.use({ viewport: { width: 1000, height: 600 } });
test.beforeEach(async ({ page }) => {
  await page.goto("/fixtures/kit-bars.html");
  await expect(page.getByText("ready")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
});
const run = (page: Page, cases: Case[]) =>
  page.evaluate(
    (list) =>
      (window as unknown as { run: (c: Case[]) => Promise<Result[]> }).run(
        list,
      ),
    cases,
  );

for (const [kind, what] of Object.entries(KINDS))
  test(`BarChart, ${kind} values: every word that fits is written, inside the chart, and there is always a number`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const cases = covering().map((p) => toCase(p, what));
    const check = async (list: Case[]) =>
      (await run(page, list)).flatMap((r, i) => {
        const f = faults(list[i], r);
        return f.length ? [`${name(list[i])}: ${f.join("; ")}`] : [];
      });
    const bad = await check(cases.filter((c) => c.width !== 320));
    await page.setViewportSize({ width: 320, height: 600 });
    bad.push(...(await check(cases.filter((c) => c.width === 320))));
    expect(bad.slice(0, 20), `${bad.length} of ${cases.length}`).toEqual([]);
  });

test("BarChart: twelve months at 320px keep their gaps, and all twelve are said", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 600 });
  const chart = {
    data: LIFE.slice(0, 12),
    money: false,
    parent: "block" as const,
    width: 320,
    names: MONTHS,
  };
  const [r] = await run(page, [chart]);
  expect(faults(chart, r)).toEqual([]);
  const seen = r.live.names.filter((v) => v.seen).map((v) => MONTHS[v.i]);
  expect(seen).toContain("Jan");
  expect(seen).toContain("Dec");
  expect(seen.length).toBeGreaterThan(5);
});

test("BarChart: words wider than the plot are left out beside an axis, and the chart is as wide as its only number", async ({
  page,
}) => {
  const cases: Case[] = PARENTS.flatMap((parent) =>
    [3, 12, 13].flatMap((n) =>
      [48, 72, 100, 130].flatMap((width) =>
        (width < 100 ? [false] : [false, true]).map((axis) => ({
          data: KINDS.long.data.slice(0, n),
          money: true,
          parent,
          width,
          names: Array.from({ length: n }, (_, i) => `September ${i + 1}`),
          yLabels: axis ? (["low", "top of range"] as const) : undefined,
          yDomain: axis ? ([0, 4_000_000] as const) : undefined,
          highlight: n - 1,
        })),
      ),
    ),
  ) as Case[];
  const results = await run(page, cases);
  const bad = results.flatMap((r, i) => {
    const f = faults(cases[i], r);
    return f.length ? [`${name(cases[i])}: ${f.join("; ")}`] : [];
  });
  expect(bad.slice(0, 20), `${bad.length} of ${cases.length}`).toEqual([]);
  // The cases are narrow enough to say so, whatever the font.
  const last = (r: Result, c: Case) =>
    r.server.values.find((v) => v.i === c.data.length - 1)!;
  results.forEach((r, i) =>
    expect(last(r, cases[i]).seen, name(cases[i])).toBe(!cases[i].yDomain),
  );
});

test("BarChart: seven five-digit values all stand at 343px", async ({
  page,
}) => {
  const [r] = await run(page, [
    {
      data: [12400, 9800, 11050, 13200, 14100, 11800, 14750],
      money: false,
      parent: "block",
      width: 343,
      names: MONTHS.slice(0, 7),
      highlight: 6,
    },
  ]);
  expect(r.live.values.filter((v) => v.seen)).toHaveLength(7);
});

test("BarChart: two values that share a side but not a height are both written", async ({
  page,
}) => {
  const [r] = await run(page, [
    {
      data: [1_475_000, 90_000, 1_400_000],
      money: true,
      parent: "block",
      width: 160,
    },
  ]);
  expect(r.live.values.map((v) => v.seen)).toEqual([true, true, true]);
});
