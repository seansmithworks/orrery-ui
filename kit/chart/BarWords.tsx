"use client";
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  namesThatFit,
  roomForAll,
  valuesThatFit,
  type Bar,
} from "./geometry";

export type WordedBar = Bar & {
  /** The words, for a bar that may have them written. */
  text?: string;
  highlight: boolean;
};

/**
 * The words on a BarChart's bars, each on its bar's middle: a layer of values over them, or a row of names under them.
 * Which ones are drawn is valuesThatFit's or namesThatFit's to say, from the size of the words themselves, again
 * whenever the chart or the font changes. Before that, on the server, only what is sure to stay is drawn: the first of
 * `first`, and the rest too where every bar has words and the widest fit beside themselves everywhere, which CSS can say
 * (chart.css). Measuring adds words. It never takes any away or moves them.
 */
export function BarWords({
  kind,
  bars,
  barWidth,
  zero,
  first,
}: {
  kind: "value" | "name";
  bars: readonly WordedBar[];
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
    const words = [...plot.querySelectorAll<HTMLElement>("[data-index]")];
    const measure = () => {
      const size = plot.getBoundingClientRect();
      // Not laid out, such as in a closed panel: it is measured once it is.
      if (size.width === 0) return;
      const sizes: DOMRect[] = [];
      for (const el of words)
        sizes[Number(el.dataset.index)] = el.getBoundingClientRect();
      setShown(
        (kind === "name"
          ? namesThatFit(bars, sizes, size, first)
          : valuesThatFit(bars, { barWidth, zero }, sizes, size, first)
        ).join(),
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(measure);
    for (const el of [plot, ...words]) resize.observe(el);
    return () => resize.disconnect();
  }, [key]); // key is bars, zero and first, by what they say.

  const drawn = shown?.split(",").map(Number);
  const worded = [...bars.keys()].filter((i) => bars[i].text !== undefined);
  const rest = worded.filter((i) => i !== first[0]);
  // With words on some bars only, whether they clear the bars beside them is not known until they are measured.
  const sure = drawn ?? (worded.length === bars.length ? worded : [first[0]]);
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
          className={`orr-chart__bar-${kind}`}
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
    <div ref={layer} className={`orr-chart__bar-${kind}s`}>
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
              worded.map((i) => (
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
