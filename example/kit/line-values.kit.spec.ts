import { test, expect, type Page } from "@playwright/test";
import type { Case, Look, Reading } from "../fixtures/kit-line-values";

/**
 * line-values.kit.spec.ts: where a LineChart writes its values, through the real component. Everything is read from what
 * the browser drew: the boxes of the words, and the curve the brand picked, sampled along its own path.
 *
 *  - no value is cut off: each is inside the chart's own box;
 *  - no value touches the line, another value, the marked dot, or the picture's other words;
 *  - values keep a clear gap from each other, sideways and up and down;
 *  - one left out takes no room: the page never scrolls sideways;
 *  - each is close to its own point, and no other point is closer;
 *  - the first, the last, the highest, the lowest and the marked value are always written;
 *  - the table says every number;
 *  - what the server drew before any script keeps to the same, and does not move.
 */

const WEEKS = [96, 112, 148, 88, 91, 104, 163];
const TWELVE = [42, 57, 51, 66, 60, 78, 71, 83, 97, 88, 105, 118];
const SHAPES: Record<string, Case> = {
  "seven weeks": { data: WEEKS },
  "steady rise": { data: [10, 20, 30, 40, 50, 60, 70] },
  "steady fall": { data: [70, 60, 50, 40, 30, 20, 10] },
  zigzag: { data: [20, 80, 25, 75, 30, 85, 15, 70] },
  flat: { data: [50, 50, 50, 50, 50, 50] },
  "one spike": { data: [12, 14, 13, 95, 12, 15, 13] },
  "one drop": { data: [88, 90, 89, 12, 91, 87, 90] },
  "two points up": { data: [40, 90] },
  "two points down": { data: [90, 40] },
  "twelve points": { data: TWELVE },
  "twelve points, zigzag": {
    data: [40, 90, 35, 85, 45, 95, 30, 80, 50, 88, 38, 70],
  },
  "large amounts": { data: WEEKS.map((v) => v * 10_350), money: true },
  "large amounts, zigzag": {
    data: [20, 80, 25, 75, 30, 85].map((v) => v * 24_310),
    money: true,
  },
  "large amounts with no room at the ends": {
    data: [50, 90, 10, 80, 20, 85, 15, 50].map((v) => v * 24_310),
    money: true,
    xLabels: ["Nov 9", "Dec 28"],
  },
  // The values left out are the widest things on a phone.
  "amounts too wide to all fit": {
    data: [
      6282411, 484986, 6155186, 4211061, 8301616, 7266681, 1105528, 4617499,
      8308514,
    ],
    money: true,
  },
  "twelve large amounts": { data: TWELVE.map((v) => v * 10_350), money: true },
  "a mark in the middle": { data: WEEKS, highlight: 3 },
  "no mark": { data: WEEKS, highlight: null },
  "words around the plot": {
    data: WEEKS,
    xLabels: ["Nov 9", "Dec 21"],
    yLabels: ["88", "163"],
  },
  "a target line": {
    data: [0, 12, 43, 68],
    at: [0, 4, 7, 10],
    xDomain: [0, 14],
    yDomain: [0, 100],
    mark: 85,
    markLabel: "Pass mark 85",
    xTicks: [
      [0, "Sown"],
      [4, "4"],
      [7, "7"],
      [10, "10"],
    ],
  },
};
const LOOKS: [string, Look][] = [
  ["Orrery", { brand: "orrery" }],
  ["Riot", { brand: "riot" }],
  ["Orrery in Verdana", { brand: "orrery", font: "Verdana, 'DejaVu Sans', sans-serif" }],
  ["Riot in Verdana", { brand: "riot", font: "Verdana, 'DejaVu Sans', sans-serif" }],
];
const WIDTHS = [320, 360, 700, 1280];
/** The farthest a value stands from its point, box to point: about a line of its own text. */
const NEAR = 24;

type Box = Reading["chart"];
type Result = { server: Reading; live: Reading; errors: string[] };

/** Two boxes overlap, or come within `gap` of each other both sideways and up and down. */
const touch = (a: Box, b: Box, gap = 0) =>
  a.left < b.right + gap - 0.5 &&
  b.left < a.right + gap - 0.5 &&
  a.top < b.bottom + gap - 0.5 &&
  b.top < a.bottom + gap - 0.5;

const away = (box: Box, [x, y]: [number, number]) =>
  Math.hypot(
    Math.max(box.left - x, 0, x - box.right),
    Math.max(box.top - y, 0, y - box.bottom),
  );

/** The drawn line, as thick as it is, goes into a box. Its samples are closer together than any box is wide. */
function crossed(box: Box, { line, stroke }: Reading) {
  const by = stroke / 2;
  return line.some((p, k) => {
    const q = line[k + 1] ?? p;
    // Two samples can be a few pixels apart on a steep run: look between them too.
    return [0, 0.25, 0.5, 0.75].some((t) => {
      const x = p[0] + (q[0] - p[0]) * t;
      const y = p[1] + (q[1] - p[1]) * t;
      return (
        x > box.left - by &&
        x < box.right + by &&
        y > box.top - by &&
        y < box.bottom + by
      );
    });
  });
}

/** What is wrong with the values of one drawing, in words. */
function wrong(c: Case, now: Reading): string[] {
  const out: string[] = [];
  now.values.forEach((v, k) => {
    if (
      v.left < now.chart.left - 0.5 ||
      v.right > now.chart.right + 0.5 ||
      v.top < now.chart.top - 0.5 ||
      v.bottom > now.chart.bottom + 0.5
    )
      out.push(`${v.text} is cut off`);
    if (crossed(v, now)) out.push(`the line goes through ${v.text}`);
    if (now.dot && touch(v, now.dot)) out.push(`${v.text} is on the dot`);
    for (const w of now.values.slice(k + 1))
      if (touch(v, w, 4)) out.push(`${v.text} touches ${w.text}`);
    for (const w of now.words)
      if (touch(v, w)) out.push(`${v.text} touches the words ${w.text}`);
    const own = away(v, now.points[v.i]);
    if (own > NEAR) out.push(`${v.text} is ${Math.round(own)}px from its point`);
    const other = now.points.findIndex((p, i) => i !== v.i && away(v, p) < own - 0.5);
    if (other >= 0) out.push(`${v.text} is closer to ${c.data[other]}`);
  });
  if (now.scroll > 0) out.push(`the page scrolls ${now.scroll}px sideways`);
  return out;
}

/** What is wrong with a chart once it is up, and with what the server drew before it. */
function faults(c: Case, r: Result): string[] {
  const out = [
    ...r.errors,
    ...wrong(c, r.live),
    ...wrong(c, r.server).map((f) => `server: ${f}`),
  ];
  const { data } = c;
  const written = r.live.values.map((v) => v.i);
  // The first at zero is left out, as it always was.
  const said = data.flatMap((v, i) => (i > 0 || v !== 0 ? [i] : []));
  const amounts = said.map((i) => data[i]);
  for (const [name, these] of [
    ["first", [said[0]]],
    ["last", [data.length - 1]],
    ["highest", said.filter((i) => data[i] === Math.max(...amounts))],
    ["lowest", said.filter((i) => data[i] === Math.min(...amounts))],
    ["marked", c.highlight === null ? said : [c.highlight ?? data.length - 1]],
  ] as const)
    if (!these.some((i) => written.includes(i))) out.push(`the ${name} is not written`);
  if (r.live.table.length !== data.length) out.push("the table is short");
  // Where an end had to be given room beside the plot, all of the picture moves.
  const kept =
    Math.abs(r.server.plot.left - r.live.plot.left) < 1 &&
    Math.abs(r.server.plot.right - r.live.plot.right) < 1;
  for (const v of kept ? r.server.values : []) {
    const later = r.live.values.find((w) => w.i === v.i);
    if (!later) out.push(`${v.text} went away`);
    else if (Math.abs(later.left - v.left) + Math.abs(later.top - v.top) > 1)
      out.push(`${v.text} moved`);
  }
  return out;
}

type Tools = {
  draw: (c: Case) => Promise<unknown>;
  change: (c: Case) => void;
  read: (c: Case) => Reading;
  look: (l: Look) => Promise<void>;
  run: (c: Case[]) => Promise<Result[]>;
};
const look = (page: Page, l: Look) =>
  page.evaluate((x) => (window as unknown as Tools).look(x), l);
const run = (page: Page, cases: Case[]) =>
  page.evaluate((x) => (window as unknown as Tools).run(x), cases);

const draw = (page: Page, c: Case) =>
  page.evaluate(async (x) => {
    await (window as unknown as Tools).draw(x);
  }, c);
const read = (page: Page, c: Case) =>
  page.evaluate((x) => (window as unknown as Tools).read(x), c);

test.beforeEach(async ({ page }) => {
  await page.goto("/fixtures/kit-line-values.html");
  await expect(page.getByText("ready")).toBeVisible();
});

for (const width of [360, 1280])
  test(`LineChart, seven weeks at ${width}: no value is cut off and the line goes through none`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 600 });
    await look(page, { brand: "orrery" });
    const [r] = await run(page, [SHAPES["seven weeks"]]);
    expect(wrong(SHAPES["seven weeks"], r.live)).toEqual([]);
    // There is room for all seven.
    expect(r.live.values.map((v) => v.text)).toEqual(WEEKS.map(String));
  });

for (const [name, as] of LOOKS)
  test(`LineChart, ${name}: every shape's values stand clear, near their points, at every width`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await look(page, as);
    const bad: string[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 600 });
      const results = await run(page, Object.values(SHAPES));
      Object.entries(SHAPES).forEach(([shape, c], k) => {
        const f = faults(c, results[k]);
        // On a wide screen up to eight short numbers all fit, whatever the shape.
        const n = results[k].live.values.length;
        if (width >= 700 && c.data.length <= 8 && n < c.data.filter((v) => v).length)
          f.push(`only ${n} of ${c.data.length} are written`);
        if (f.length) bad.push(`${shape} at ${width}: ${f.join("; ")}`);
      });
    }
    expect(bad).toEqual([]);
  });

test("LineChart: a chart that changes size or brand while it is up places its values again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await look(page, { brand: "orrery" });
  const c = SHAPES["seven weeks"];
  await draw(page, c);
  for (const [width, as] of [
    [320, { brand: "orrery" }],
    [320, { brand: "riot" }],
    // The same font as the last, so only the curve is new.
    [320, { brand: "orrery", font: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif' }],
    [700, { brand: "riot" }],
  ] as [number, Look][]) {
    await page.setViewportSize({ width, height: 600 });
    await look(page, as);
    await expect
      .poll(async () => wrong(c, await read(page, c)), { message: `${as.brand} at ${width}` })
      .toEqual([]);
  }
});

test("LineChart: a value left out takes no room, so the page never scrolls sideways", async ({
  page,
}) => {
  await look(page, { brand: "orrery" });
  const c = SHAPES["amounts too wide to all fit"];
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 600 });
    const [r] = await run(page, [c]);
    expect(r.live.values.length).toBeLessThan(c.data.length);
    expect([r.server.scroll, r.live.scroll], `at ${width}`).toEqual([0, 0]);
  }
});

test("LineChart: placing the values never sets off a resize loop", async ({
  page,
}) => {
  await page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    window.addEventListener("error", (e) => said.push(e.message));
  });
  const said = () =>
    page.evaluate(() => (window as unknown as { said: string[] }).said);
  /** Time for the observers to have run, and the page to have complained. */
  const settled = () => page.waitForTimeout(200);
  const c = SHAPES["large amounts with no room at the ends"];
  const plot = async () => {
    const now = await read(page, c);
    return [now.plot.left, now.plot.right];
  };
  await page.setViewportSize({ width: 700, height: 600 });
  await look(page, { brand: "orrery" });
  await draw(page, c);
  await settled();
  const roomy = await plot();
  expect(roomy).toEqual([16, 684]);
  await page.setViewportSize({ width: 320, height: 600 });
  await settled();
  // The plot did give way, so there was something to loop on.
  const [left, right] = await plot();
  expect(left).toBeGreaterThan(17);
  expect(right).toBeLessThan(303);
  expect(await said()).toEqual([]);

  await page.setViewportSize({ width: 360, height: 600 });
  await settled();
  for (const brand of ["riot", "orrery"] as const) {
    await look(page, { brand });
    await settled();
    expect(await said(), brand).toEqual([]);
    expect(wrong(c, await read(page, c)), brand).toEqual([]);
  }
});

test("LineChart: a label that changes on the line to reach moves the values off it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await look(page, { brand: "orrery" });
  const c: Case = { data: [20, 60, 45, 90, 70], mark: 40 };
  // From a short one, and from none at all.
  for (const markLabel of ["A", undefined]) {
    await draw(page, { ...c, markLabel });
    expect(wrong(c, await read(page, c))).toEqual([]);
    await page.evaluate((x) => (window as unknown as Tools).change(x), {
      ...c,
      markLabel: "Monthly budget limit for all the groceries",
    });
    await expect.poll(async () => wrong(c, await read(page, c))).toEqual([]);
  }
});

test("LineChart: data past its range makes the chart no taller than data that fills it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await look(page, { brand: "orrery" });
  const [past, full] = await run(page, [
    { data: [10, 150, 40, -30, 80], yDomain: [0, 100] },
    { data: [10, 100, 40, 0, 80], yDomain: [0, 100] },
  ]);
  const tall = ({ live }: Result) => live.chart.bottom - live.chart.top;
  expect(tall(past)).toBeCloseTo(tall(full), 1);
});
