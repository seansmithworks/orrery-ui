// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BarChart, LineChart } from "./Chart";
import { namesThatFit, valuesThatFit, xPositions, yExtent } from "./geometry";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (ui: ReactNode) => act(() => root.render(ui));
/** Where an element a chart places by percentage sits, as numbers. */
const at = (selector: string, axis: "x" | "y") =>
  [...host.querySelectorAll<HTMLElement>(selector)].map((el) =>
    parseFloat(el.style.getPropertyValue(`--orr-${axis}`)),
  );

describe("LineChart", () => {
  it("keeps the mark on the plot when the data never reaches it", () => {
    draw(
      <LineChart data={[10, 40, 60]} y={(d) => d} mark={85} summary="Rising" />,
    );
    expect(at(".orr-chart__limit", "y")).toEqual([0]);
  });

  it("puts ticks and an x mark on a scale of words, dates or nothing at all", () => {
    const ticks = [
      [0, "Sown"],
      [2, "Up"],
    ] as const;
    draw(
      <LineChart
        data={["Mon", "Tue", "Wed"]}
        x={(d) => d}
        y={(d) => d.length}
        xTicks={ticks}
        xMark={1}
        summary="Flat"
      />,
    );
    expect(at(".orr-chart__ticks > span", "x")).toEqual([0, 100]);
    expect(at(".orr-chart__now", "x")).toEqual([50]);

    const day = (n: number) => new Date(Date.UTC(2026, 11, n));
    draw(
      <LineChart
        data={[1, 3, 5]}
        x={day}
        y={(d) => d}
        xMark={day(3)}
        summary="Rising"
      />,
    );
    // x reads the datum: the days are 1, 3 and 5.
    expect(at(".orr-chart__now", "x")).toEqual([50]);

    draw(
      <LineChart
        data={[] as number[]}
        y={(d) => d}
        xTicks={ticks}
        xMark={1}
        summary="Nothing yet"
      />,
    );
    for (const x of [
      ...at(".orr-chart__ticks > span", "x"),
      ...at(".orr-chart__now", "x"),
    ])
      expect(x).not.toBeNaN();
  });

  it("says every number in the table, and adds nothing to a chart that writes no values", () => {
    const chart = (values?: boolean) => {
      draw(
        <LineChart
          data={[96, 112, 88]}
          y={(d) => d}
          values={values}
          table={{ x: "Week", y: "Spent" }}
          summary="Up, then down"
        />,
      );
      return host.innerHTML;
    };
    const plain = chart();
    expect(plain).not.toContain("orr-chart__value");
    expect(plain).not.toContain("style=");
    const written = chart(true);
    expect(written).toContain("orr-chart__values");
    expect(
      [...host.querySelectorAll("td")].map((cell) => cell.textContent),
    ).toEqual(["96", "112", "88"]);
  });

  it("before it is measured, shows only the highest over its point and the lowest under it", () => {
    draw(
      <LineChart data={[96, 112, 88, 91]} y={(d) => d} values summary="Down" />,
    );
    const shown = [
      ...host.querySelectorAll(".orr-chart__value-place:not([data-out]) > *"),
    ];
    expect(shown.map((v) => v.textContent)).toEqual(["112", "88"]);
    expect(
      shown.map((v) => v.parentElement!.dataset.side ?? "over"),
    ).toEqual(["over", "under"]);
  });

  it("draws ticks in place of the two end labels", () => {
    draw(
      <LineChart
        data={[1, 2]}
        y={(d) => d}
        xLabels={["first", "last"]}
        xTicks={[[0, "Sown"]]}
        summary="Up"
      />,
    );
    expect(host.querySelector(".orr-chart__x")).toBeNull();
    expect(host.textContent).toContain("Sown");
  });
});

describe("BarChart", () => {
  it("stands bars that are all zero on the plot's foot", () => {
    draw(
      <BarChart data={[0, 0]} x={String} y={(d) => d} summary="None sold" />,
    );
    expect(host.querySelector(".orr-chart__bars[data-foot]")).not.toBeNull();
    expect(at(".orr-chart__bar-values .orr-chart__bar-label", "y")).toEqual([100, 100]);
  });

  it("writes a loss under its bar and a gain over it", () => {
    draw(<BarChart data={[10, -10]} y={(d) => d} summary="Up, then down" />);
    const values = [...host.querySelectorAll(".orr-chart__bar-label")];
    expect(values.map((v) => v.hasAttribute("data-below"))).toEqual([
      false,
      true,
    ]);
    expect(at(".orr-chart__bar-values .orr-chart__bar-label", "y")).toEqual([0, 100]);
  });

  /** The values a chart may write, by what they say, in the order they are written in. */
  const chart = (n: number, more: object = {}) => {
    draw(
      <BarChart
        data={Array.from({ length: n }, (_, i) => i + 1)}
        y={(d) => d}
        summary="Up"
        {...more}
      />,
    );
    return [...host.querySelectorAll(".orr-chart__bar-value")].map(
      (v) => v.textContent,
    );
  };
  const range = () =>
    [...host.querySelectorAll(".orr-chart__y > span")].map(
      (v) => v.textContent,
    );

  it("up to twelve bars, any value may be written, so the range is not said again", () => {
    expect(chart(12, { yLabels: ["0", "12"] })).toHaveLength(12);
    expect(range()).toEqual([]);
    expect(host.querySelectorAll(".orr-chart__gridline")).toHaveLength(1);
  });

  it("past twelve, the range is on the axis, or on the highest and the lowest bar where there is none", () => {
    expect(chart(13, { yLabels: ["0", "15"], highlight: 4 })).toEqual(["5"]);
    expect(range()).toEqual(["15", "0"]);
    expect(host.querySelectorAll(".orr-chart__gridline")).toHaveLength(3);
    expect(chart(13)).toEqual(["13", "1"]);
    expect(chart(13, { highlight: 4 })).toEqual(["5", "1", "13"]);
  });

  it("with yDomain, the axis is drawn as passed at any count, and only the highlighted value is written", () => {
    for (const n of [3, 12, 13]) {
      const more = {
        yDomain: [0, 100],
        yLabels: ["0%", "100% of target"],
      };
      expect(chart(n, { ...more, highlight: 1 })).toEqual(["2"]);
      expect(range()).toEqual(["100% of target", "0%"]);
      expect(host.querySelectorAll(".orr-chart__gridline")).toHaveLength(3);
      expect(chart(n, more)).toEqual([]);
      chart(n, { yDomain: [0, 1000] });
      expect(range()).toEqual(["1,000", "0"]);
    }
  });

  it("draws a line at zero wherever it falls in the range", () => {
    const lines = () =>
      [...host.querySelectorAll(".orr-chart__gridline")].map((l) =>
        l.getAttribute("y1"),
      );
    chart(3, { yDomain: [-10, 30] });
    expect(lines()).toEqual(["0%", "50%", "100%", "75%"]);
    chart(3, { yDomain: [0, 30] });
    expect(lines()).toEqual(["0%", "50%", "100%"]);
  });

  it("draws bars with no known value, and none at all", () => {
    expect(chart(3, { y: () => NaN })).toHaveLength(0);
    expect(chart(0)).toEqual([]);
  });
});

describe("valuesThatFit", () => {
  // Bars of 20px from -10 to 10, standing mid-plot in 100px by 200px; words are 10px tall.
  const fit = (
    values: number[],
    widths: (number | undefined)[],
    first: number[],
  ) =>
    valuesThatFit(
      values.map((value, i) => ({
        value,
        x: 10 + i * 40,
        y: 50 - value * 5,
      })),
      { barWidth: 20, zero: 50 },
      widths.map((width) =>
        width === undefined ? undefined : { width, height: 10 },
      ),
      { width: 100, height: 200 },
      first,
    );
  it("writes all of them where each stands clear", () => {
    expect(fit([3, 3, 3], [30, 30, 30], [0])).toEqual([0, 1, 2]);
  });
  it("writes the first ones, then whatever still stands clear", () => {
    expect(fit([1, 1, 1], [48, 50, 48], [1])).toEqual([1]);
    expect(fit([1, 1, 1], [48, 50, 48], [2])).toEqual([0, 2]);
  });
  it("lets values at different heights pass each other", () => {
    expect(fit([9, 1, 9], [60, 30, 30], [0])).toEqual([0, 1, 2]);
  });
  it("keeps a value off a longer bar beside it, unless it is the first", () => {
    expect(fit([1, 9, 1], [60, undefined, 20], [2])).toEqual([2]);
    expect(fit([1, 9, 1], [60, undefined, 20], [0])).toEqual([0, 2]);
    // A loss goes the other way from zero.
    expect(fit([1, -9, 1], [44, undefined, 20], [2])).toEqual([0, 2]);
  });
  it("leaves out words wider than the plot, the first ones too", () => {
    expect(fit([1, 2, 3], [300, 300, 300], [2])).toEqual([]);
    expect(fit([1, 2, 3], [10, 10, 300], [2])).toEqual([0, 1]);
  });
});

describe("namesThatFit", () => {
  it("writes the first ones, then the rest from the start where they stand clear", () => {
    const names = (width: number, first: number[]) =>
      namesThatFit(
        [10, 30, 50, 70, 90].map((x) => ({ x, y: 0, value: 1 })),
        Array(5).fill({ width, height: 10 }),
        { width: 100, height: 10 },
        first,
      );
    expect(names(16, [0, 4])).toEqual([0, 1, 2, 3, 4]);
    expect(names(17, [0, 4])).toEqual([0, 2, 4]);
    expect(names(17, [1, 0, 4])).toEqual([1, 4]);
    // Wider than the row.
    expect(names(101, [0, 4])).toEqual([]);
  });
});

describe("the scales", () => {
  it("widen a flat range upward from zero for bars, both ways for a line", () => {
    expect(yExtent([0, 0], undefined, true)).toEqual([0, 1]);
    expect(yExtent([5, 5], undefined, false)).toEqual([4, 6]);
  });
  it("read an empty domain as none", () => {
    expect(xPositions([1, 3], [])).toEqual([0, 100]);
  });
});
