"use client";
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { roomForAll, valuesThatFit, type Bar } from "./geometry";

export type ValuedBar = Bar & {
  /** The value in words, for a bar that may have it written. */
  text?: string;
  highlight: boolean;
};

/**
 * The values over a BarChart's bars, each on its bar's middle. Which ones are drawn is valuesThatFit's to say, from the
 * size of the words themselves, again whenever the chart or the font changes. Before that, on the server, only what is
 * sure to stay is drawn: the first of `first`, and the rest too where every bar has a value and the widest fits beside
 * itself everywhere, which CSS can say (chart.css). Measuring adds values. It never takes one away or moves one.
 */
export function BarValues({
  bars,
  barWidth,
  zero,
  first,
}: {
  bars: readonly ValuedBar[];
  /** A bar's width, in percent of the plot. */
  barWidth: number;
  /** Where the bars stand, 0..100 down the plot. */
  zero: number;
  /** Indexes of bars with words, the most important first: these are written where not all of them fit. */
  first: readonly number[];
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<string>();
  // A bar count or a highlight that changes is measured before it is painted.
  const key = JSON.stringify([bars, zero, first]);
  useLayoutEffect(() => {
    const plot = layer.current!;
    const words = [
      ...plot.querySelectorAll<HTMLElement>(".orr-chart__bar-value"),
    ];
    const measure = () => {
      const size = plot.getBoundingClientRect();
      // Not laid out, such as in a closed panel: it is measured once it is.
      if (size.width === 0) return;
      const sizes: DOMRect[] = [];
      for (const el of words)
        sizes[Number(el.dataset.index)] = el.getBoundingClientRect();
      setShown(
        valuesThatFit(bars, { barWidth, zero }, sizes, size, first).join(),
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(measure);
    for (const el of [plot, ...words]) resize.observe(el);
    return () => resize.disconnect();
  }, [key]); // key is bars, zero and first, by what they say.

  const drawn = shown?.split(",").map(Number);
  const valued = [...bars.keys()].filter((i) => bars[i].text !== undefined);
  const rest = valued.filter((i) => i !== first[0]);
  // With values on some bars only, whether one clears the bars beside it is not known until it is measured.
  const sure = drawn ?? (valued.length === bars.length ? valued : [first[0]]);
  const draw = (i: number): ReactNode => {
    const { text, x, y, value, highlight } = bars[i];
    return (
      <div
        key={i}
        className="orr-chart__bar-label"
        data-below={value < 0 ? "" : undefined}
        data-end={x > 50 ? "" : undefined}
        style={{ "--orr-x": `${x}%`, "--orr-y": `${y}%` } as CSSProperties}
      >
        <span
          className="orr-chart__bar-value"
          data-index={i}
          data-highlight={highlight ? "" : undefined}
          data-hidden={sure.includes(i) ? undefined : ""}
        >
          {text}
        </span>
      </div>
    );
  };
  const room = roomForAll(bars.map((b) => b.x));
  return (
    <div ref={layer} className="orr-chart__bar-values">
      {draw(first[0])}
      {rest.length > 0 && (
        <div
          className="orr-chart__bar-rest"
          data-measured={drawn ? "" : undefined}
          style={{ "--orr-room": `${room}%` } as CSSProperties}
        >
          <div className="orr-chart__bar-try">
            <div className="orr-chart__bar-plot">{rest.map(draw)}</div>
            {!drawn &&
              valued.map((i) => (
                <span
                  key={i}
                  className="orr-chart__bar-need"
                  data-highlight={bars[i].highlight ? "" : undefined}
                >
                  {bars[i].text}
                </span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
