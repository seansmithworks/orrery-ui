"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { placeValues, type Point } from "./geometry";

/** A size as laid out, whatever the chart is scaled by, such as in a dialog on its way in. */
const sizeOf = (el: Element) => {
  const { width, height } = getComputedStyle(el);
  return { width: parseFloat(width), height: parseFloat(height) };
};

/**
 * What else is drawn on the plot: a line to reach or stay under and its label, and a line up the plot. Words that run in
 * a line of text have no size as laid out, only a box on the screen.
 */
function marksOn(plot: Element, limit?: number, now?: number) {
  const target = plot.querySelector(".orr-chart__limit");
  const upright = plot.querySelector(".orr-chart__now");
  const words = document.createRange();
  if (target) words.selectNodeContents(target);
  const { width, height } = words.getBoundingClientRect();
  const scale = plot.getBoundingClientRect().width / sizeOf(plot).width;
  return {
    limit:
      target && limit !== undefined
        ? {
            y: limit,
            thick: parseFloat(getComputedStyle(target).borderTopWidth),
            label:
              width > 0
                ? { width: width / scale, height: height / scale }
                : undefined,
          }
        : undefined,
    now:
      upright && now !== undefined
        ? {
            x: now,
            thick: parseFloat(getComputedStyle(upright).borderLeftWidth),
          }
        : undefined,
  };
}

/**
 * The values on a LineChart. Where each one goes, and which have no clean place, is placeValues' to say, from the size
 * of the words and the plot and the curve the brand draws, again whenever one of them changes. Before that, on the
 * server, only what is sure to be clear is drawn: the highest value over its point and the lowest under it, as the line
 * goes nowhere past either. CSS can say both (chart.css).
 */
export function LineWords({
  points,
  words,
  highlight,
  first,
  over,
  under,
  limit,
  now,
}: {
  points: readonly Point[];
  /** What is written at each point. Undefined where nothing is. */
  words: readonly (string | undefined)[];
  highlight?: number;
  /** Indexes of the values that are always written, the most important first. */
  first: readonly number[];
  /** The line's highest and lowest points, by index, where they have words. */
  over?: number;
  under?: number;
  /** Where the line to reach or stay under is, 0..100 down the plot. */
  limit?: number;
  /** Where the line up the plot is, 0..100 across it. */
  now?: number;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<string>();
  // Data that changes is measured before it is painted.
  const key = JSON.stringify([points, words, highlight, first, limit, now]);
  useLayoutEffect(() => {
    const el = layer.current!;
    const plot = el.parentElement!;
    const figure = plot.parentElement!;
    const curve = el.querySelector(".orr-chart__drawn")!;
    const texts = [...el.querySelectorAll<HTMLElement>("[data-index]")];
    const measure = () => {
      const { width, height } = sizeOf(el);
      // Not laid out, such as in a closed panel: it is measured once it is.
      if (!(width > 0)) return;
      const sizes: ReturnType<typeof sizeOf>[] = [];
      for (const text of texts)
        sizes[Number(text.dataset.index)] = sizeOf(text);
      const drawn = sizeOf(curve);
      // The plot gave this much way at its sides when it was last measured.
      const { width: own, marginLeft, marginRight } = getComputedStyle(plot);
      const room =
        parseFloat(own) + parseFloat(marginLeft) + parseFloat(marginRight);
      const { places, start, end } = placeValues(
        points,
        Math.round(drawn.width),
        sizes,
        first,
        {
          width: room,
          height,
          stroke: drawn.height,
          dot: highlight,
          ...marksOn(plot, limit, now),
        },
      );
      figure.style.setProperty("--orr-start", `${start}px`);
      figure.style.setProperty("--orr-end", `${end}px`);
      // In shares of the plot, so they keep to it whatever it is scaled by.
      setPlaced(
        JSON.stringify(
          places.map(
            (at) =>
              at && [
                (at[0] / (room - start - end)) * 100,
                (at[1] / height) * 100,
              ],
          ),
        ),
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(measure);
    for (const each of [el, curve, ...texts]) resize.observe(each);
    return () => resize.disconnect();
  }, [key]); // key is all of them, by what they say.

  const places: (Point | null)[] | undefined = placed && JSON.parse(placed);
  return (
    <div ref={layer} className="orr-chart__values">
      <span className="orr-chart__drawn" />
      {words.map((text, i) => {
        if (text === undefined) return null;
        const at = places?.[i];
        const [x, y] = at ?? points[i];
        return (
          <div
            key={i}
            className="orr-chart__value-place"
            data-placed={places ? "" : undefined}
            data-side={i === under ? "under" : undefined}
            data-end={x > 50 ? "" : undefined}
            style={{ "--orr-x": `${x}%`, "--orr-y": `${y}%` } as CSSProperties}
          >
            <span
              className="orr-chart__value"
              data-index={i}
              data-highlight={i === highlight ? "" : undefined}
              data-hidden={
                (places ? at : i === over || i === under) ? undefined : ""
              }
            >
              {text}
            </span>
          </div>
        );
      })}
    </div>
  );
}
