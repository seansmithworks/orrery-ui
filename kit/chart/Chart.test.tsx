// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BarChart, LineChart } from "./Chart";
import { xPositions, yExtent } from "./geometry";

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
    expect(at(".orr-chart__bar-value", "y")).toEqual([100, 100]);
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
