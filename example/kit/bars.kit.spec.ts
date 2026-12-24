import { test, expect } from "@playwright/test";
import type { Case, Reading } from "../fixtures/kit-bars";

/**
 * bars.kit.spec.ts: which values a BarChart writes, through the real component, in every kind of parent.
 *
 *  - a value is left out only where it would come within --space-4 of one that is written, or of a longer bar beside it;
 *  - the highlighted one is always written, else the highest: a chart never says no number;
 *  - no two written values touch, and none hangs further than --space-8 past the plot;
 *  - the chart has a picture's width in a parent that shrinks to fit, and never outgrows its parent;
 *  - the server's markup is readable before any script, and React takes it over with nothing moved or taken away.
 *
 * What fits is worked out here from the bars and the words' own widths, not from the kit's arithmetic.
 */

const GAP = 4;
const OVERHANG = 8;
const PARENTS = ["block", "flex", "column", "inline-block", "grid"] as const;
const WIDTHS = [160, 240, 343, 600, 900];
const COUNTS = [2, 3, 5, 7, 8, 12];
const LIFE = [12, 9, 15, 7, 11, 18, 14, 10, 16, 8, 13, 17];
const KINDS: Record<string, { data: number[]; money: boolean }> = {
  short: { data: LIFE, money: false },
  thousands: { data: LIFE.map((v) => v * 1010), money: false },
  long: { data: LIFE.map((v) => v * 101_000), money: true },
  losses: { data: LIFE.map((v, i) => (i % 3 === 1 ? -v : v)), money: false },
  uneven: {
    data: LIFE.map((v, i) => (i % 4 === 2 ? v * 101_000 : v)),
    money: false,
  },
};

/** Where each value's words go: on the bar's middle, moved in where it would hang past the plot. */
const places = ({ bars, plot: [from, to] }: Reading) =>
  bars.map((bar) => {
    const { words } = bar;
    const middle = (bar.left + bar.right) / 2;
    const left = Math.max(
      from - OVERHANG,
      Math.min(middle - words / 2, to + OVERHANG - words),
    );
    return { left, right: left + words };
  });

/** What is wrong with a chart, in words. Half a pixel either way is rounding. */
function faults(c: Case, r: { server: Reading; live: Reading; errors: string[] }) {
  const out: string[] = [...r.errors];
  const shrinks = c.parent !== "block" && c.parent !== "grid";
  const least = shrinks ? Math.min(c.width, 280) : c.width;
  for (const [when, now] of [
    ["server", r.server],
    ["live", r.live],
  ] as const) {
    if (now.chart < least - 1 || now.chart > c.width + 1)
      out.push(`${when}: ${Math.round(now.chart)}px wide`);
    if (!now.seen.length) out.push(`${when}: no numbers`);
    now.seen.forEach((v, k) => {
      if (k && v.left - now.seen[k - 1].right < GAP - 0.5)
        out.push(`${when}: value ${v.i} touches ${now.seen[k - 1].i}`);
      if (
        v.left < now.plot[0] - OVERHANG - 0.5 ||
        v.right > now.plot[1] + OVERHANG + 0.5
      )
        out.push(`${when}: value ${v.i} leaves the plot`);
      if (v.right - v.left < now.bars[v.i].words - 0.5)
        out.push(`${when}: value ${v.i} is cut`);
    });
  }
  const at = places(r.live);
  /** How far value i stands from the nearest longer bar that goes its way from zero. */
  const room = (i: number) =>
    Math.min(
      ...r.live.bars.flatMap((bar, j) =>
        c.data[i] < 0 === c.data[j] < 0 &&
        Math.abs(c.data[j]) > Math.abs(c.data[i])
          ? Math.max(bar.left - at[i].right, at[i].left - bar.right)
          : [],
      ),
    );
  const seen = new Set(r.live.seen.map((v) => v.i));
  const missing = at.flatMap((v, i) =>
    !seen.has(i) &&
    room(i) >= GAP + 0.5 &&
    [...seen].every(
      (j) =>
        at[j].left - v.right >= GAP + 0.5 || v.left - at[j].right >= GAP + 0.5,
    )
      ? [i]
      : [],
  );
  if (missing.length) out.push(`live: ${missing} would fit`);
  const top = c.highlight ?? c.data.indexOf(Math.max(...c.data));
  for (const i of seen)
    if (i !== top && room(i) < GAP - 0.5) out.push(`live: value ${i} is on a bar`);
  if (!seen.has(top)) out.push(`live: the first value, ${top}, is not written`);
  for (const v of r.server.seen) {
    const later = r.live.seen.find((l) => l.i === v.i);
    if (!later) out.push(`value ${v.i} went away`);
    else if (Math.abs(later.left - v.left) + Math.abs(later.top - v.top) > 0.5)
      out.push(`value ${v.i} moved`);
  }
  if (Math.abs(r.server.chart - r.live.chart) > 0.5) out.push("the chart jumped");
  return out;
}

type Run = (cases: Case[]) => Promise<
  { server: Reading; live: Reading; errors: string[] }[]
>;
const name = (c: Case) =>
  `${c.parent} ${c.width}px, ${c.data.length} bars${c.names ? ", names" : ""}${c.range ? ", yLabels" : ""}${c.highlight === undefined ? "" : ", highlight"}`;

test.beforeEach(async ({ page }) => {
  await page.goto("/fixtures/kit-bars.html");
  await expect(page.getByText("ready")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
});

for (const [kind, { data, money }] of Object.entries(KINDS))
  test(`BarChart, ${kind} values: every one that fits is written, and no chart is without a number`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const cases: Case[] = PARENTS.flatMap((parent) =>
      WIDTHS.flatMap((width) =>
        COUNTS.flatMap((n) =>
          [0, 1, 2, 3, 4, 5, 6, 7].map((bits) => ({
            data: data.slice(0, n),
            money,
            parent,
            width,
            names: !!(bits & 1),
            range: !!(bits & 2),
            highlight: bits & 4 ? n - 1 : undefined,
          })),
        ),
      ),
    );
    const got = await page.evaluate(
      (list) => (window as unknown as { run: Run }).run(list),
      cases,
    );
    const bad = got.flatMap((r, i) => {
      const f = faults(cases[i], r);
      return f.length ? [`${name(cases[i])}: ${f.join("; ")}`] : [];
    });
    expect(bad.slice(0, 20), `${bad.length} of ${cases.length}`).toEqual([]);
  });

test("BarChart: seven five-digit values stand clear at 343px, on the server too", async ({
  page,
}) => {
  const chart: Case = {
    data: [12400, 9800, 11050, 13200, 14100, 11800, 14750],
    money: false,
    parent: "block",
    width: 343,
    names: true,
    range: true,
    highlight: 6,
  };
  const [r] = await page.evaluate(
    (list) => (window as unknown as { run: Run }).run(list),
    [chart],
  );
  expect(r.live.seen).toHaveLength(7);
  expect(r.server.seen).toHaveLength(7);
});
