import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { cx } from "../cx";
import { BarWords } from "./BarWords";
import { LineWords } from "./LineWords";
import {
  CURVES,
  areaPath,
  valuesToWrite,
  xPositions,
  yExtent,
  yPosition,
  type Point,
} from "./geometry";

/** An x value: a number or a date is placed by value, a string by its position in data. */
export type ChartX = number | Date | string;

type ChartProps<T> = Omit<
  ComponentPropsWithRef<"div">,
  "className" | "children"
> & {
  /** The data, in x order. */
  data: readonly T[];
  /** Reads a datum's value. */
  y: (datum: T, index: number) => number;
  /** Reads a datum's x. Without it, data is evenly spaced in order. */
  x?: (datum: T, index: number) => ChartX;
  /** What the chart shows, in a sentence with its key numbers: the accessible name of the picture. */
  summary: string;
  /** The index of one datum to mark, such as the latest or the selected one. */
  highlight?: number;
  /** The start and end of the x range, drawn under the chart: [first, last]. */
  xLabels?: readonly [ReactNode, ReactNode];
  /**
   * The bottom and top of the y range, drawn at the end of the chart: [min, max]. Pair with yDomain. A BarChart of up to
   * twelve bars draws them only with yDomain: without it the bars carry their values.
   */
  yLabels?: readonly [ReactNode, ReactNode];
  /**
   * The y range drawn, [min, max]. Defaults to the data's extent, with zero for bars and the mark for a line.
   * A BarChart given one draws its axis at any count, and writes only the highlighted value on its bar.
   */
  yDomain?: readonly [number, number];
  /** Adds a visually hidden table of the data, with these column headers. */
  table?: { x: string; y: string };
  /** Formats an x value in the hidden table. */
  formatX?: (x: ChartX) => string;
  /** Formats a value in the hidden table. */
  formatY?: (y: number) => string;
  className?: string;
};

export type LineChartProps<T> = ChartProps<T> & {
  /** Fills under the line, at the brand's --kit-chart-area-opacity. */
  area?: boolean;
  /** A value to reach or stay under, drawn as a dashed line across the plot. */
  mark?: number;
  /** What the mark means, written on it at the start: Pass mark 85%. */
  markLabel?: string;
  /** The x range drawn, [first, last], when the data stops short of it, such as a test with days to run. */
  xDomain?: readonly [number | Date, number | Date];
  /** An x to mark with a line up the plot, such as today, when the data stops short of it. Pair it with xDomain. */
  xMark?: number | Date;
  /** Labels under the plot at their own x, [x, label], in place of xLabels. */
  xTicks?: readonly (readonly [number | Date, ReactNode])[];
  /**
   * Writes the values by their points, in formatY, for a handful of points: each over, under or beside its own, clear of
   * the line. One with no clear place is left out, never the first, the last, the highest, the lowest or the marked one.
   * The first at zero is left out.
   */
  values?: boolean;
};

export type BarChartProps<T> = ChartProps<T>;

export type SparklineProps = Omit<
  ComponentPropsWithRef<"span">,
  "className" | "children"
> & {
  /** The values, in order. */
  data: readonly number[];
  /** What the trend shows, in a few words with the key number: the accessible name. */
  summary: string;
  /** The index of one value to mark, such as the last. */
  highlight?: number;
  className?: string;
};

const LOCALE = "en-US";
const defaultX = (x: ChartX) =>
  x instanceof Date
    ? x.toLocaleDateString(LOCALE, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : typeof x === "number"
      ? x.toLocaleString(LOCALE)
      : x;
const defaultY = (y: number) => y.toLocaleString(LOCALE);

// Custom properties only: the source rules never read a key starting with --.
const at = ([x, y]: Point) =>
  ({ "--orr-x": `${x}%`, "--orr-y": `${y}%` }) as CSSProperties;

function Gridlines({ at = [0, 50, 100] }: { at?: readonly number[] }) {
  return (
    <svg className="orr-chart__grid" aria-hidden="true">
      {at.map((y) => (
        <line
          key={y}
          className="orr-chart__gridline"
          x1="0"
          x2="100%"
          y1={`${y}%`}
          y2={`${y}%`}
        />
      ))}
    </svg>
  );
}

const NONE = { known: [], first: [], over: undefined, under: undefined };

/** The three curves, drawn together; the brand's --kit-chart-curve shows one (chart.css). */
function Curves({ pts, area }: { pts: readonly Point[]; area: boolean }) {
  const lines = CURVES.map((curve) => curve(pts));
  return (
    <svg
      className="orr-chart__marks"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {area &&
        lines.map((d, k) => (
          <path
            key={`area-${k}`}
            className="orr-chart__area orr-chart__curve"
            data-curve={k}
            d={areaPath(d, pts)}
          />
        ))}
      {lines.map((d, k) => (
        <path
          key={`line-${k}`}
          className="orr-chart__line orr-chart__curve"
          data-curve={k}
          d={d}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

function Frame<T>({
  kind,
  data,
  x,
  y,
  summary,
  xLabels,
  yLabels,
  table,
  formatX = defaultX,
  formatY = defaultY,
  className,
  plot,
  axis,
  named,
  room,
  ...rest
}: Omit<ChartProps<T>, "highlight" | "yDomain"> & {
  kind: string;
  plot: ReactNode;
  axis?: ReactNode;
  /** The names under the plot are the data's, one each: said in full beside the picture, with their values. */
  named?: boolean;
  /** The highest and the lowest point with a value to write past it, 0..100 down the plot. */
  room?: { over?: number; under?: number };
}) {
  return (
    <div {...rest} data-kind={kind} className={cx("orr-chart", className)}>
      <div
        className="orr-chart__figure"
        role="img"
        aria-label={summary}
        style={
          room &&
          ({
            "--orr-peak": room.over,
            "--orr-dip": room.under,
          } as CSSProperties)
        }
      >
        <div className="orr-chart__plot">{plot}</div>
        {room && <div className="orr-chart__room" />}
        {yLabels && (
          <div className="orr-chart__y">
            <span>{yLabels[1]}</span>
            <span>{yLabels[0]}</span>
          </div>
        )}
        {axis}
        {!axis && xLabels && (
          <div className="orr-chart__x">
            <span>{xLabels[0]}</span>
            <span>{xLabels[1]}</span>
          </div>
        )}
      </div>
      {table && (
        <div className="orr-chart__table">
          <table>
            <thead>
              <tr>
                <th scope="col">{table.x}</th>
                <th scope="col">{table.y}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d, i) => (
                <tr key={i}>
                  <th scope="row">{formatX(x ? x(d, i) : i + 1)}</th>
                  <td>{formatY(y(d, i))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!table && named && x && (
        <ul className="orr-chart__table">
          {data.map((d, i) => (
            <li key={i}>
              {formatX(x(d, i))}: {formatY(y(d, i))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * LineChart: one series over x, hand-drawn SVG. Styles: kit.css (.orr-chart).
 * Stroke width, curve (linear, step or monotone), the fill under the line and the gridlines are the brand's
 * (--kit-chart-*). It fills its container's width. role="img" named by summary; table adds the data as a
 * visually hidden table.
 *
 * ```tsx
 * <LineChart data={days} x={(d) => d.date} y={(d) => d.users} area highlight={days.length - 1}
 *   summary="Active users rose from 1,204 to 1,688 over 30 days" xLabels={["Nov 1", "Nov 30"]} />
 * ```
 */
export function LineChart<T>({
  area,
  highlight,
  yDomain,
  xDomain,
  mark: limit,
  markLabel,
  values: written,
  xMark,
  xTicks,
  ...props
}: LineChartProps<T>) {
  const { data, x, y, formatY = defaultY } = props;
  const range = data.map((d, i) => (x ? x(d, i) : i));
  const xs = xPositions(range, xDomain);
  // Where any other x falls on the same scale: strings sit by position, so the scale is their order.
  const scale = xDomain ?? range.map((v, i) => (typeof v === "string" ? i : v));
  const put = (v: number | Date) => xPositions([v], scale)[0];
  const values = data.map((d, i) => y(d, i));
  const extent = yExtent(
    limit === undefined ? values : [...values, limit],
    yDomain,
    false,
  );
  const pts = values.map((v, i) => [xs[i], yPosition(v, extent)] as const);
  const mark = highlight !== undefined ? pts[highlight] : undefined;
  const { known, first, over, under } = written
    ? valuesToWrite(values, highlight)
    : NONE;
  // A range narrower than the data sends the line past the plot, and the chart makes no more room for that.
  const height = (i?: number) =>
    i === undefined ? undefined : Math.max(0, Math.min(pts[i][1], 100));
  return (
    <Frame
      {...props}
      xLabels={xTicks ? undefined : props.xLabels}
      kind="line"
      room={
        written ? { over: height(over), under: height(under) } : undefined
      }
      plot={
        <>
          <Gridlines />
          <Curves pts={pts} area={!!area} />
          {xMark !== undefined && (
            <span className="orr-chart__now" style={at([put(xMark), 0])} />
          )}
          {limit !== undefined && (
            <span
              className="orr-chart__limit"
              style={at([0, yPosition(limit, extent)])}
            >
              {known.length > 0 && markLabel ? (
                <span className="orr-chart__limit-label">{markLabel}</span>
              ) : (
                markLabel
              )}
            </span>
          )}
          {mark && <span className="orr-chart__point" style={at(mark)} />}
          {known.length > 0 && (
            <LineWords
              points={pts}
              words={values.map((v, i) =>
                known.includes(i) ? formatY(v) : undefined,
              )}
              highlight={highlight}
              first={first}
              over={over}
              under={under}
              limit={limit === undefined ? undefined : yPosition(limit, extent)}
              labeled={!!markLabel}
              now={xMark === undefined ? undefined : put(xMark)}
            />
          )}
          {xTicks && (
            <span className="orr-chart__ticks">
              {xTicks.map(([v, words], i) => (
                <span key={i} style={at([put(v), 0])}>
                  {words}
                </span>
              ))}
            </span>
          )}
        </>
      }
    />
  );
}

/** The space between two bars, as a share of a bar's width. */
const BAR_GAP = 0.6;
/** The widest a bar is drawn, in percent of the plot, so one or two bars stay bars. */
const BAR_MAX = 22;
/** The most bars that are each read: named and valued. Past it they are a shape, and xLabels and yLabels say its ends. */
const READ = 12;

/**
 * BarChart: one value per x, as bars from zero, hand-drawn SVG. Styles: kit.css (.orr-chart).
 * Bars read the scale-2 role; the highlighted bar reads selected. Up to twelve bars are each named by x and carry their
 * value wherever it stands clear of its neighbors, and yLabels is left out, as it would say them again. Where values do
 * not all fit, the highlighted one goes first, then the highest and the lowest; names, the highlighted, the first and
 * the last. None is wider than the plot: with no axis to read, the chart is never narrower than its one number. A screen reader is given every named bar with its value, or the table. Past twelve, xLabels names the two ends
 * and yLabels the range, with the highlighted value on its bar. With no yLabels one value is written, the highlighted
 * or else the highest, and any other of the highlighted, the highest and the lowest that stands clear.
 * With yDomain the chart reads against that range: at any count its axis is drawn, labeled by yLabels or by the range's
 * own two ends, and only the highlighted value is written. Gridlines are the brand's (--kit-chart-*).
 *
 * ```tsx
 * <BarChart data={weeks} x={(w) => w.label} y={(w) => w.orders} highlight={weeks.length - 1}
 *   summary="Orders per week, highest this week at 412" />
 * ```
 */
export function BarChart<T>({
  highlight,
  yDomain,
  ...props
}: BarChartProps<T>) {
  const { data, x, y, formatX = defaultX, formatY = defaultY } = props;
  const values = data.map((d, i) => y(d, i));
  const extent = yExtent(values, yDomain, true);
  const zero = yPosition(Math.min(Math.max(0, extent[0]), extent[1]), extent);
  // The first bar starts at the plot's edge and the last ends at the other, so the bars line up with the title.
  const n = data.length;
  const width = Math.min(BAR_MAX, 100 / (n + (n - 1) * BAR_GAP));
  const left = (i: number) =>
    n > 1 ? (i * (100 - width)) / (n - 1) : (100 - width) / 2;
  const marked = highlight !== undefined ? values[highlight] : undefined;
  const read = n <= READ;
  // The caller's own range is an axis to read against, so it is drawn as passed.
  const axis = yDomain !== undefined;
  const yLabels =
    props.yLabels ??
    (yDomain && ([formatY(yDomain[0]), formatY(yDomain[1])] as const));
  // Past twelve, the highlighted bar says the top of the range when it reaches it. What is left would be a lone 0 beside
  // the line the bars stand on, so the axis goes too.
  const said = marked !== undefined && yLabels?.[1] === formatY(marked);
  const fromZero = extent[0] === 0 && yLabels?.[0] === formatY(0);
  const bars = values.map((value, i) => ({
    value,
    x: left(i) + width / 2,
    y: yPosition(value, extent),
    highlight: i === highlight,
  }));
  // The bars whose values are written first.
  const known = values.filter((v) => !Number.isNaN(v));
  const ends = [Math.max(...known), Math.min(...known)]
    .map((v) => values.indexOf(v))
    .filter((i) => i >= 0);
  const first = [
    ...new Set([
      ...(marked === undefined ? [] : [highlight!]),
      ...(axis || (!read && yLabels) ? [] : ends),
    ]),
  ];
  // Where the plot's own three lines do not mark the zero the bars stand on, it has one of its own.
  const lines = axis || !read ? [...new Set([0, 50, 100, zero])] : [zero];
  const names = x && read && n > 0;
  const written = axis
    ? yLabels
    : read || (said && fromZero)
      ? undefined
      : said
        ? ([yLabels[0], null] as const)
        : yLabels;
  return (
    <Frame
      {...props}
      named={!!names}
      yLabels={written}
      kind="bar"
      axis={
        names ? (
          <BarWords
            kind="name"
            bars={bars.map((bar, i) => ({ ...bar, text: formatX(x(data[i], i)) }))}
            barWidth={width}
            zero={zero}
            first={[
              ...new Set([
                ...(marked === undefined ? [] : [highlight!]),
                0,
                n - 1,
              ]),
            ]}
          />
        ) : undefined
      }
      plot={
        <>
          <Gridlines at={lines} />
          <svg
            className="orr-chart__bars"
            data-foot={zero === 100 ? "" : undefined}
            aria-hidden="true"
          >
            {values.map((v, i) => {
              const top = yPosition(v, extent);
              return (
                <rect
                  key={i}
                  className="orr-chart__bar"
                  data-highlight={i === highlight ? "" : undefined}
                  x={`${left(i)}%`}
                  width={`${width}%`}
                  y={`${Math.min(top, zero)}%`}
                  height={`${Math.abs(zero - top)}%`}
                  style={
                    {
                      "--orr-bar": `${Math.abs(zero - top)}%`,
                    } as CSSProperties
                  }
                />
              );
            })}
          </svg>
          {first.length > 0 && written?.[1] == null && (
            <span
              className="orr-chart__least"
              data-highlight={first[0] === highlight ? "" : undefined}
              aria-hidden="true"
            >
              {formatY(values[first[0]])}
            </span>
          )}
          {first.length > 0 && (
            <BarWords
              kind="value"
              bars={bars.map((bar, i) => ({
                ...bar,
                text:
                  (read && !axis) || first.includes(i)
                    ? formatY(bar.value)
                    : undefined,
              }))}
              barWidth={width}
              zero={zero}
              first={first}
            />
          )}
        </>
      }
    />
  );
}

/**
 * Sparkline: a word-sized trend line that sits in text, a row or a table cell. Styles: kit.css (.orr-sparkline).
 * Stroke and curve are the brand's, as LineChart's. role="img" named by summary.
 *
 * ```tsx
 * <Sparkline data={[4, 6, 5, 9, 12]} summary="Up from 4 to 12 this week" highlight={4} />
 * ```
 */
export function Sparkline({
  data,
  summary,
  highlight,
  className,
  ...rest
}: SparklineProps) {
  const xs = xPositions(data.map((_, i) => i));
  const extent = yExtent(data, undefined, false);
  const pts = data.map((v, i) => [xs[i], yPosition(v, extent)] as const);
  const mark = highlight !== undefined ? pts[highlight] : undefined;
  return (
    <span
      {...rest}
      role="img"
      aria-label={summary}
      className={cx("orr-sparkline", className)}
    >
      <Curves pts={pts} area={false} />
      {mark && <span className="orr-chart__point" style={at(mark)} />}
    </span>
  );
}
