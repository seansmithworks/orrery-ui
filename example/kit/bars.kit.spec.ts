import { test, expect } from "@playwright/test";
import type { Case, Reading } from "../fixtures/kit-bars";

/**
 * bars.kit.spec.ts: which values a BarChart writes, through the real component, in every kind of parent. Everything is
 * read from the boxes the browser drew, a value it left out included: it is laid out, unseen.
 *
 *  - a value is left out only where its box would come within --space-4 of a written one, or of another bar;
 *  - a chart always says a number: a value, or with yDomain an axis;
 *  - no two written values touch, and each stands on its bar's middle or against the plot's edge;
 *  - nothing reaches outside the chart's own box, and neither its parent nor the page scrolls sideways;
 *  - the chart has a picture's width in a parent that shrinks to fit, and never outgrows its parent;
 *  - the server's markup keeps to the same, and React takes it over with no value moved or taken away.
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

/** What is wrong with a chart, in words. */
function faults(c: Case, r: Result) {
  const out: string[] = [...r.errors];
  const shrinks = c.parent !== "block" && c.parent !== "grid";
  const least = shrinks ? Math.min(c.width, 280) : c.width;
  const top = c.highlight ?? c.data.indexOf(Math.max(...c.data));
  for (const [when, now] of [
    ["server", r.server],
    ["live", r.live],
  ] as const) {
    const say = (what: string) => out.push(`${when}: ${what}`);
    const wide = now.chart.right - now.chart.left;
    if (wide < least - 1 || wide > c.width + 1)
      say(`${Math.round(wide)}px wide`);
    if (now.scroll > 0) say(`scrolls ${now.scroll}px sideways`);
    if (now.outside.length) say(`${now.outside} outside the chart`);
    const seen = now.values.filter((v) => v.seen);
    if (!seen.length && !now.axis.length) say("no numbers");
    seen.forEach((v, k) => {
      const bar = now.bars[v.i];
      const off = (v.left + v.right - bar.left - bar.right) / 2;
      const atEdge =
        Math.abs(v.left - now.plot.left) < 0.5 ||
        Math.abs(v.right - now.plot.right) < 0.5;
      if (Math.abs(off) > 0.5 && !atEdge) say(`value ${v.i} is off its bar`);
      for (const w of seen.slice(k + 1))
        if (touch(v, w, -0.5)) say(`values ${v.i} and ${w.i} touch`);
      if (
        v.i !== top &&
        now.bars.some((b, j) => j !== v.i && touch(v, b, -0.5))
      )
        say(`value ${v.i} is on a bar`);
    });
  }
  const { values, bars, axis } = r.live;
  const seen = values.filter((v) => v.seen);
  const fits = values.filter(
    (v) =>
      !v.seen &&
      !seen.some((w) => touch(v, w, 0.5)) &&
      !bars.some((b, j) => j !== v.i && touch(v, b, 0.5)),
  );
  if (fits.length) out.push(`${fits.map((v) => v.i)} would fit`);
  // Which bars may have a value, and what the axis says.
  const carry = !c.yDomain && c.data.length <= 12;
  if (carry && values.length !== c.data.length)
    out.push(`only ${values.length} bars may carry a value`);
  if (c.yDomain && seen.length !== (c.highlight === undefined ? 0 : 1))
    out.push(`${seen.length} values beside an axis`);
  if ((carry || c.highlight !== undefined) && !seen.some((v) => v.i === top))
    out.push(`the first value, ${top}, is not written`);
  if (c.yDomain && c.yLabels && axis.join() !== [...c.yLabels].reverse().join())
    out.push(`the axis says ${axis}`);
  if (carry && axis.length) out.push("the range is said again");
  for (const v of r.server.values.filter((v) => v.seen)) {
    const later = seen.find((w) => w.i === v.i);
    if (!later) out.push(`value ${v.i} went away`);
    else if (Math.abs(later.left - v.left) + Math.abs(later.top - v.top) > 0.5)
      out.push(`value ${v.i} moved`);
  }
  if (Math.abs(r.server.chart.right - r.live.chart.right) > 0.5)
    out.push("the chart jumped");
  return out;
}

const name = (c: Case) =>
  `${c.parent} ${c.width}px, ${c.data.length} bars${c.names ? ", names" : ""}${c.yLabels ? ", yLabels" : ""}${c.yDomain ? ", yDomain" : ""}${c.highlight === undefined ? "" : ", highlight"}`;

test.use({ viewport: { width: 1000, height: 600 } });
test.beforeEach(async ({ page }) => {
  await page.goto("/fixtures/kit-bars.html");
  await expect(page.getByText("ready")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
});
const run = (page: import("@playwright/test").Page, cases: Case[]) =>
  page.evaluate(
    (list) =>
      (window as unknown as { run: (c: Case[]) => Promise<Result[]> }).run(
        list,
      ),
    cases,
  );

for (const [kind, { data, money = false }] of Object.entries(KINDS))
  test(`BarChart, ${kind} values: every one that fits is written, inside the chart, and there is always a number`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    // Each count at each width, twice; the parent, the axis, the names and the highlight take turns, so that every pair
    // of them meets across the widths and counts.
    let turn = 0;
    const cases = (widths: number[], only?: Case["parent"]): Case[] =>
      widths.flatMap((width) =>
        COUNTS.flatMap((n) =>
          [0, 1].map((half) => {
            const k = turn++;
            const mine = data.slice(0, n);
            const axis = (k + half) % 3;
            const top = Math.max(...mine);
            return {
              data: mine,
              money,
              width,
              parent: only ?? PARENTS[(k >> 1) % 5],
              names: k % 4 < 2,
              yLabels: axis ? ["low", "top of range"] : undefined,
              yDomain: axis === 2 ? [Math.min(0, ...mine), top * 1.25] : undefined,
              highlight: half ? (k % 7) % n : undefined,
            };
          }),
        ),
      );
    const check = async (list: Case[]) =>
      (await run(page, list)).flatMap((r, i) => {
        const f = faults(list[i], r);
        return f.length ? [`${name(list[i])}: ${f.join("; ")}`] : [];
      });
    const bad = await check(cases([160, 343, 600, 900]));
    // Flush to both sides of a small phone's page.
    await page.setViewportSize({ width: 320, height: 600 });
    bad.push(...(await check(cases([320], "block"))));
    expect(bad.slice(0, 20), `${bad.length} of ${turn} charts`).toEqual([]);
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
      names: true,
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
      names: false,
    },
  ]);
  expect(r.live.values.map((v) => v.seen)).toEqual([true, true, true]);
});
