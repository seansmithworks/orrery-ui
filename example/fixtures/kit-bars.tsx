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
  /** What each bar is called, in order. */
  names?: string[];
  yLabels?: [string, string];
  yDomain?: [number, number];
  highlight?: number;
};
type Box = { left: number; right: number; top: number; bottom: number };
/** `cut` is seen in part: some of it is cut off at a side. */
type Word = Box & { i: number; seen: boolean; cut: boolean };
export type Reading = {
  chart: Box;
  plot: Box;
  bars: Box[];
  /** The values and the names the chart may write: the bar's index, where the words are, whether a person can see them. */
  values: Word[];
  names: Word[];
  /** Where each line across the plot is, down the page. */
  lines: number[];
  /** What a screen reader is given beside the picture. */
  said: string;
  /** The words of the y axis a person can see, top first. */
  axis: string[];
  /** Words a person can see outside the chart's own box. */
  outside: string[];
  /** How far the parent or the page scrolls sideways, and the parent down. */
  scroll: [number, number];
};

const usd = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const count = (v: number) => v.toLocaleString("en-US");

const boxOf = (el: Element): Box => {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom };
};

/** What of an element, or of its words, is on screen once every box that cuts it off has: null when nothing is. */
function onScreen(el: Element, at = boxOf(el)): Box | null {
  if (!el.checkVisibility({ visibilityProperty: true })) return null;
  for (let up: Element | null = el; up; up = up.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(up);
    const r = boxOf(up);
    if (overflowX !== "visible") {
      at.left = Math.max(at.left, r.left);
      at.right = Math.min(at.right, r.right);
    }
    if (overflowY !== "visible") {
      at.top = Math.max(at.top, r.top);
      at.bottom = Math.min(at.bottom, r.bottom);
    }
  }
  return at.right - at.left > 1 && at.bottom - at.top > 1 ? at : null;
}

/** The line the words stand on, as wide as they are: they can be wider or narrower than the element that holds them. */
function wordsOf(el: Element): Box {
  const range = document.createRange();
  range.selectNodeContents(el);
  const { left, right } = range.getBoundingClientRect();
  return { ...boxOf(el), left, right };
}

function read(host: Element, c: Case): Reading {
  const write = c.money ? usd : count;
  const all = (s: string) => [...host.querySelectorAll(s)];
  /** The elements of the picture that say one of these and nothing else. The axis says its own. */
  const words = (these: string[]): Word[] =>
    all(".orr-chart__figure :not(.orr-chart__y, .orr-chart__y *)").flatMap(
      (el) => {
        const i = el.children.length ? -1 : these.indexOf(el.textContent!);
        const at = wordsOf(el);
        // With no height it is no word to read: it only holds the chart open.
        if (i < 0 || at.top === at.bottom) return [];
        const r = onScreen(el, { ...at });
        const cut =
          !!r && (r.left > at.left + 0.5 || r.right < at.right - 0.5);
        return [{ i, seen: !!r, cut, ...at }];
      },
    );
  const chart = boxOf(host.querySelector(".orr-chart")!);
  const parent = host.parentElement!;
  const page = document.scrollingElement!;
  return {
    chart,
    plot: boxOf(host.querySelector(".orr-chart__plot")!),
    bars: all(".orr-chart__bar").map(boxOf),
    values: words(c.data.map(write)),
    names: words(c.names ?? []),
    lines: all(".orr-chart__gridline").map((el) => boxOf(el).top),
    said: all(".orr-chart__table").map((el) => el.textContent).join(),
    axis: all(".orr-chart__y > span")
      .filter((el) => onScreen(el))
      .map((el) => el.textContent!),
    outside: all(".orr-chart *").flatMap((el) => {
      if (![...el.childNodes].some((n) => n.nodeType === 3)) return [];
      const r = onScreen(el, wordsOf(el));
      if (!r) return [];
      return r.left < chart.left - 0.5 ||
        r.right > chart.right + 0.5 ||
        r.top < chart.top - 0.5 ||
        r.bottom > chart.bottom + 0.5
        ? [el.textContent!]
        : [];
    }),
    scroll: [
      Math.max(
        parent.scrollWidth - parent.clientWidth,
        page.scrollWidth - page.clientWidth,
      ),
      parent.scrollHeight - parent.clientHeight,
    ],
  };
}

function check(c: Case) {
  const chart = (
    <BarChart
      data={c.data}
      y={(v) => v}
      x={c.names && ((_, i) => c.names![i])}
      formatY={c.money ? usd : count}
      highlight={c.highlight}
      yLabels={c.yLabels}
      yDomain={c.yDomain}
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
  document.body.replaceChildren(parent);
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
