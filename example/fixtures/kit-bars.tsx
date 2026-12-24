// Fixture for example/kit/bars.kit.spec.ts: the real BarChart, drawn on demand in a parent of a given kind and width.
// Each chart is read twice: as the server's markup with no script run on it, and after React has taken it over.
import { flushSync } from "react-dom";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server.browser";
import "../../kit/kit.css";
import { BarChart } from "../../kit/chart/Chart";
import css from "../../tokens/generated/css/orrery.css?raw";
import systemCss from "../../tokens/generated/css/orrery.system.css?raw";

const style = document.createElement("style");
style.textContent = css + systemCss + "\nbody { margin: 0; }";
document.head.prepend(style);
document.documentElement.dataset.theme = "light";

export type Case = {
  data: number[];
  /** How a value is written: 1,204 or $1,250,000. */
  money: boolean;
  /** The parent's kind and width. */
  parent: "block" | "flex" | "column" | "inline-block" | "grid";
  width: number;
  names: boolean;
  range: boolean;
  highlight?: number;
};
export type Reading = {
  /** The chart's own width, and its plot's two sides. */
  chart: number;
  plot: [number, number];
  /** Every bar's two sides and its value's own width. */
  bars: { left: number; right: number; words: number }[];
  /** The values a person can see: the bar's index and where the words are. */
  seen: { i: number; left: number; right: number; top: number }[];
};

const usd = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const count = (v: number) => v.toLocaleString("en-US");

const ruler = document.createElement("span");
ruler.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";

const FONT = [
  "font-family",
  "font-size",
  "font-weight",
  "font-variant-numeric",
  "letter-spacing",
];

/** Where an element is on screen once every box that cuts it off has: none when nothing of it is left. */
function visible(el: Element) {
  let { left, right, top, bottom } = el.getBoundingClientRect();
  if (!el.checkVisibility({ visibilityProperty: true })) return null;
  for (let up: Element | null = el; up; up = up.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(up);
    const r = up.getBoundingClientRect();
    if (overflowX !== "visible") {
      left = Math.max(left, r.left);
      right = Math.min(right, r.right);
    }
    if (overflowY !== "visible") {
      top = Math.max(top, r.top);
      bottom = Math.min(bottom, r.bottom);
    }
  }
  return right - left > 1 && bottom - top > 1 ? { left, right, top } : null;
}

function read(host: Element, c: Case): Reading {
  const write = c.money ? usd : count;
  const box = (s: string) => host.querySelector(s)!.getBoundingClientRect();
  const plot = box(".orr-chart__plot");
  const values = [...host.querySelectorAll(".orr-chart__bar-value")];
  const bars = [...host.querySelectorAll(".orr-chart__bar")].map((bar, i) => {
    const r = bar.getBoundingClientRect();
    const own = values.find((v) => v.textContent === write(c.data[i]));
    const s = getComputedStyle(own ?? values[0] ?? host);
    // One by one: the font shorthand reads as nothing once figures are tabular.
    for (const p of FONT) ruler.style.setProperty(p, s.getPropertyValue(p));
    ruler.textContent = write(c.data[i]);
    return {
      left: r.left,
      right: r.right,
      words: ruler.getBoundingClientRect().width,
    };
  });
  const seen = values.flatMap((el) => {
    const at = visible(el);
    const i = c.data.findIndex((v) => write(v) === el.textContent);
    return at ? [{ i, ...at }] : [];
  });
  return {
    chart: box(".orr-chart").width,
    plot: [plot.left, plot.right],
    bars,
    seen: seen.sort((a, b) => a.i - b.i),
  };
}

function check(c: Case) {
  const chart = (
    <BarChart
      data={c.data}
      y={(v) => v}
      x={c.names ? (_, i) => `W${i + 1}` : undefined}
      formatY={c.money ? usd : count}
      highlight={c.highlight}
      yLabels={c.range ? ["low", "high"] : undefined}
      summary="Sales by week"
    />
  );
  const parent = document.createElement("div");
  parent.style.cssText = {
    block: "display:block",
    flex: "display:flex",
    column: "display:flex;flex-direction:column;align-items:flex-start",
    "inline-block": "display:block",
    grid: "display:grid",
  }[c.parent];
  parent.style.width = `${c.width}px`;
  const host = document.createElement("div");
  // The chart itself is the flex or grid item, so its own host is out of the way.
  host.style.display = c.parent === "inline-block" ? "inline-block" : "contents";
  parent.append(host);
  document.body.replaceChildren(ruler, parent);
  host.innerHTML = renderToString(chart);
  const server = read(host, c);
  const errors: string[] = [];
  const said = console.error;
  console.error = (...a) => errors.push(a.map(String).join(" "));
  let live: Reading;
  const root = flushSync(() =>
    hydrateRoot(host, chart, {
      onRecoverableError: (e) => errors.push(String(e)),
    }),
  );
  return new Promise<{ server: Reading; live: Reading; errors: string[] }>(
    (done) =>
      setTimeout(() => {
        live = read(host, c);
        root.unmount();
        console.error = said;
        done({ server, live, errors });
      }),
  );
}

async function run(cases: Case[]) {
  const out = [];
  for (const c of cases) out.push(await check(c));
  return out;
}
Object.assign(window, { run });
document.getElementById("root")!.textContent = "ready";
