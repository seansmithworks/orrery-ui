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
  /** The value's end of the bar, 0..100 down the plot. */
  y: number;
  /** The value in words, for a bar that may have it written. */
  text?: string;
  highlight: boolean;
};

/**
 * The values over a BarChart's bars, each on its bar's middle. Which ones are drawn is valuesThatFit's to say, from the
 * width of the words themselves, again whenever the chart or the font changes. Before that, on the server, CSS says:
 * all of them where the widest fits everywhere, else the first of `first` alone (chart.css). Those are always among the
 * ones that stay, and none of them moves.
 */
export function BarValues({
  bars,
  barWidth,
  first,
}: {
  bars: readonly ValuedBar[];
  /** A bar's width, in percent of the plot. */
  barWidth: number;
  /** Indexes of bars with words, the most important first: these are written where not all of them fit. */
  first: readonly number[];
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<string>();
  // A bar count or a highlight that changes is measured before it is painted.
  const key = JSON.stringify([bars, first]);
  useLayoutEffect(() => {
    const plot = layer.current!;
    const words = [
      ...plot.querySelectorAll<HTMLElement>(".orr-chart__bar-value"),
    ];
    const measure = () => {
      const width = plot.getBoundingClientRect().width;
      // Not laid out, such as in a closed panel: it is measured once it is.
      if (width === 0) return;
      const wide: number[] = [];
      for (const el of words)
        wide[Number(el.dataset.index)] = el.getBoundingClientRect().width;
      setShown(valuesThatFit(bars, barWidth, wide, width, first).join());
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(measure);
    for (const el of [plot, ...words]) resize.observe(el);
    return () => resize.disconnect();
  }, [key]); // key is bars and first, by what they say.

  const drawn = shown?.split(",").map(Number);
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
          data-hidden={drawn && !drawn.includes(i) ? "" : undefined}
        >
          {text}
        </span>
      </div>
    );
  };
  const valued = [...bars.keys()].filter((i) => bars[i].text !== undefined);
  const rest = valued.filter((i) => i !== first[0]);
  const { apart, edge } = roomForAll(valued.map((i) => bars[i].x));
  return (
    <div ref={layer} className="orr-chart__bar-values">
      {draw(first[0])}
      {rest.length > 0 && (
        <div
          className="orr-chart__bar-rest"
          data-measured={drawn ? "" : undefined}
          style={
            { "--orr-apart": `${apart}%`, "--orr-edge": `${edge}%` } as CSSProperties
          }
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
