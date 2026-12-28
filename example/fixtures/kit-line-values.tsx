// Fixture for example/kit/line-values.kit.spec.ts: the real LineChart with its values written, drawn on demand in a
// brand, a mode and a font, across the page less a phone's margins. read() says where the browser drew everything.
// Each chart is read twice: as the server's markup with no script run on it, and after React has taken it over.
import { flushSync } from "react-dom";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server.browser";
import "../../kit/kit.css";
import { LineChart } from "../../kit/chart/Chart";
import orrery from "../../tokens/generated/css/orrery.css?raw";
import orrerySystem from "../../tokens/generated/css/orrery.system.css?raw";
import riot from "../../tokens/generated/css/riot.css?raw";
import riotSystem from "../../tokens/generated/css/riot.system.css?raw";

export type Look = {
  brand: "orrery" | "riot";
  theme?: "light" | "dark";
  /** A font to draw in, in place of the brand's own. */
  font?: string;
};
export type Case = {
  data: number[];
  /** Where each point is, when they are not evenly spaced. */
  at?: number[];
  xDomain?: [number, number];
  yDomain?: [number, number];
  /** How a value is written: 1,204 or $1,250,000. */
  money?: boolean;
  /** The last point is marked unless this says which, or null for none. */
  highlight?: number | null;
  mark?: number;
  markLabel?: string;
  xLabels?: [string, string];
  yLabels?: [string, string];
  xTicks?: [number, string][];
};
type Box = { left: number; right: number; top: number; bottom: number };
export type Reading = {
  chart: Box;
  plot: Box;
  /** The values a person can see: which point's each is, and its box. */
  values: (Box & { i: number; text: string })[];
  /** The drawn curve as points along it, in page pixels, and how thick it is. */
  line: [number, number][];
  stroke: number;
  /** Each datum's own place on the line. */
  points: [number, number][];
  dot?: Box;
  /** The other words of the picture. */
  words: (Box & { text: string })[];
  /** Every number the table behind the picture says. */
  table: string[];
  /** How far the page scrolls sideways. */
  scroll: number;
};

const style = document.createElement("style");
document.head.prepend(style);
const CSS = {
  orrery: orrery + orrerySystem,
  riot: riot + riotSystem,
};

async function look({ brand, theme = "light", font }: Look) {
  // Riot's sheet names its web font in an import: nothing in it counts until that is in, or has failed.
  const ready = new Promise((done) => {
    style.onload = style.onerror = done;
  });
  style.textContent = `${CSS[brand]}
    body { margin: 0; padding: 48px 16px; background: var(--page); }
    ${font ? `:root { --font-sans: ${font}; }` : ""}`;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.brand = brand;
  await ready;
  const fontNow = () =>
    getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim();
  // WebKit can say a sheet that follows another is ready before it counts.
  while (!fontNow()) await new Promise(requestAnimationFrame);
  const family = fontNow();
  await Promise.all([400, 500, 700].map((w) => document.fonts.load(`${w} 13px ${family}`)));
}

const usd = (v: number) =>
  v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = (v: number) => v.toLocaleString("en-US");
const boxOf = (el: Element | Range): Box => {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom };
};
const seen = (el: Element) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });

function read(c: Case): Reading {
  const all = (s: string) => [...document.querySelectorAll(s)];
  const curve = all(".orr-chart__line").find(
    (el) => getComputedStyle(el).opacity === "1",
  ) as SVGPathElement;
  const toPage = curve.getScreenCTM()!;
  const place = (p: DOMPoint): [number, number] => {
    const q = p.matrixTransform(toPage);
    return [q.x, q.y];
  };
  const length = curve.getTotalLength();
  const steps = 1500;
  const line = Array.from({ length: steps + 1 }, (_, k) =>
    place(curve.getPointAtLength((k / steps) * length)),
  );
  const plot = boxOf(document.querySelector(".orr-chart__plot")!);
  const xs = c.at ?? c.data.map((_, i) => i);
  const [x0, x1] = c.xDomain ?? [Math.min(...xs), Math.max(...xs)];
  const width = plot.right - plot.left;
  // Where the curve is at each datum's x: it goes through every point.
  const points = xs.map((x): [number, number] => {
    const at = plot.left + ((x - x0) / (x1 - x0)) * width;
    return line.reduce((a, b) => (Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a));
  });
  const dot = document.querySelector(".orr-chart__point");
  const range = document.createRange();
  return {
    chart: boxOf(document.querySelector(".orr-chart")!),
    plot,
    // In the data's order. The first at zero is never written, so it is not in the page at all.
    values: all(".orr-chart__value").flatMap((el, k, { length }) =>
      seen(el)
        ? [{ i: k + c.data.length - length, text: el.textContent!, ...boxOf(el) }]
        : [],
    ),
    line,
    stroke: parseFloat(getComputedStyle(curve).strokeWidth),
    points,
    dot: dot ? boxOf(dot) : undefined,
    words: all(".orr-chart__x > span, .orr-chart__y > span, .orr-chart__ticks > span, .orr-chart__limit")
      .filter((el) => el.textContent)
      .map((el) => {
        range.selectNodeContents(el);
        return { text: el.textContent!, ...boxOf(range) };
      }),
    table: all(".orr-chart__table td").map((el) => el.textContent!),
    scroll:
      document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
  };
}

let root: Root | undefined;
const chartOf = (c: Case) => (
  <LineChart
    data={c.data}
    y={(v) => v}
    x={c.at && ((_, i) => c.at![i])}
    xDomain={c.xDomain}
    yDomain={c.yDomain}
    formatY={c.money ? usd : count}
    highlight={c.highlight === null ? undefined : (c.highlight ?? c.data.length - 1)}
    mark={c.mark}
    markLabel={c.markLabel}
    xLabels={c.xLabels}
    yLabels={c.yLabels}
    xTicks={c.xTicks}
    values
    table={{ x: "Week", y: "Spent" }}
    summary="Spending by week"
  />
);

/** Draws a chart and leaves it up. Says what the server's markup showed first, and anything React complained of. */
async function draw(c: Case) {
  root?.unmount();
  const chart = chartOf(c);
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  host.innerHTML = renderToString(chart);
  const server = read(c);
  const errors: string[] = [];
  const said = console.error;
  console.error = (...a) => errors.push(a.map(String).join(" "));
  root = flushSync(() =>
    hydrateRoot(host, chart, { onRecoverableError: (e) => errors.push(String(e)) }),
  );
  // Two frames: anything the chart does about its own size is done.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  console.error = said;
  return { server, errors };
}

/** Gives the chart that is up other props. */
const change = (c: Case) => flushSync(() => root!.render(chartOf(c)));

async function run(cases: Case[]) {
  const out = [];
  for (const c of cases) {
    const drawn = await draw(c);
    out.push({ ...drawn, live: read(c) });
  }
  return out;
}
Object.assign(window, { look, draw, change, read, run });
document.getElementById("root")!.textContent = "ready";
