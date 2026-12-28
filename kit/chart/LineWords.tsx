"use client";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { placeValues, type Point } from "./geometry";

type Drawn = { places: (Point | null)[]; start: number; end: number };

/** A size as laid out, whatever the chart is scaled by, such as in a dialog on its way in. */
const sizeOf = (el: Element) => {
  const { width, height } = getComputedStyle(el);
  return { width: parseFloat(width), height: parseFloat(height) };
};

/** What else is drawn on the plot: a line to reach or stay under and its label, and a line up the plot. */
function marksOn(plot: Element, limit?: number, now?: number) {
  const target = plot.querySelector(".orr-chart__limit");
  const label = plot.querySelector(".orr-chart__limit-label");
  const upright = plot.querySelector(".orr-chart__now");
  return {
    limit:
      target && limit !== undefined
        ? {
            y: limit,
            thick: parseFloat(getComputedStyle(target).borderTopWidth),
            label: label ? sizeOf(label) : undefined,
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
  labeled,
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
  /** That line has a label. What it says is measured. */
  labeled: boolean;
  /** Where the line up the plot is, 0..100 across it. */
  now?: number;
}) {
  const layer = useRef<HTMLDivElement>(null);
  // The places in shares of the plot, so they keep to it whatever it is scaled by, and the room it leaves beside it.
  const [placed, setPlaced] = useState<string>();
  // Data that changes is measured before it is painted.
  const key = JSON.stringify([
    points,
    words,
    highlight,
    first,
    limit,
    labeled,
    now,
  ]);
  useLayoutEffect(() => {
    const el = layer.current!;
    const plot = el.parentElement!;
    // The room the plot has: placing the values changes the plot, never this, so it is what is watched.
    const room = plot.parentElement!.querySelector(".orr-chart__room")!;
    const label = plot.querySelector(".orr-chart__limit-label");
    const curve = el.querySelector(".orr-chart__drawn")!;
    const texts = [...el.querySelectorAll<HTMLElement>("[data-index]")];
    const measure = () => {
      const { width } = sizeOf(room);
      const { height } = sizeOf(el);
      // Not laid out, such as in a closed panel: it is measured once it is.
      if (!(width > 0)) return;
      const sizes: ReturnType<typeof sizeOf>[] = [];
      for (const text of texts)
        sizes[Number(text.dataset.index)] = sizeOf(text);
      const drawn = sizeOf(curve);
      const { places, start, end } = placeValues(
        points,
        Math.round(drawn.width),
        sizes,
        first,
        {
          width,
          height,
          stroke: drawn.height,
          dot: highlight,
          ...marksOn(plot, limit, now),
        },
      );
      setPlaced(
        JSON.stringify({
          places: places.map(
            (at) =>
              at && [
                (at[0] / (width - start - end)) * 100,
                (at[1] / height) * 100,
              ],
          ),
          start,
          end,
        }),
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(measure);
    for (const each of [room, curve, label, ...texts])
      if (each) resize.observe(each);
    return () => resize.disconnect();
  }, [key]); // key is all of them, by what they say.

  const drawn: Drawn | undefined = placed && JSON.parse(placed);
  const places = drawn?.places;
  // The plot and the values move together.
  useLayoutEffect(() => {
    if (!drawn) return;
    const { style } = layer.current!.parentElement!.parentElement!;
    style.setProperty("--orr-start", `${drawn.start}px`);
    style.setProperty("--orr-end", `${drawn.end}px`);
  }, [placed]); // drawn is placed, read.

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
            data-out={
              (places ? at : i === over || i === under) ? undefined : ""
            }
            data-side={i === under ? "under" : undefined}
            data-end={x > 50 ? "" : undefined}
            style={{ "--orr-x": `${x}%`, "--orr-y": `${y}%` } as CSSProperties}
          >
            <span
              className="orr-chart__value"
              data-index={i}
              data-highlight={i === highlight ? "" : undefined}
            >
              {text}
            </span>
          </div>
        );
      })}
    </div>
  );
}
