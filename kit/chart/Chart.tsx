import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { cx } from "../cx";
import {
  CURVES,
  areaPath,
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
  /** The bottom and top of the y range, drawn at the end of the chart: [min, max]. Pair with yDomain. */
  yLabels?: readonly [ReactNode, ReactNode];
  /** The y range drawn, [min, max]. Defaults to the data's extent (and zero, for bars). */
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
  xMark?: number;
  /** Labels under the plot at their own x, [x, label], in place of xLabels. */
  xTicks?: readonly (readonly [number | Date, ReactNode])[];
  /** Writes each value over its point, in formatY, for a handful of points. The first at zero is left out. */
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

function Gridlines() {
  return (
    <svg className="orr-chart__grid" aria-hidden="true">
      {["0%", "50%", "100%"].map((y) => (
        <line
          key={y}
          className="orr-chart__gridline"
          x1="0"
          x2="100%"
          y1={y}
          y2={y}
        />
      ))}
    </svg>
  );
}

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
  ...rest
}: Omit<ChartProps<T>, "highlight" | "yDomain"> & {
  kind: string;
  plot: ReactNode;
  axis?: ReactNode;
}) {
  return (
    <div {...rest} data-kind={kind} className={cx("orr-chart", className)}>
      <div className="orr-chart__figure" role="img" aria-label={summary}>
        <div className="orr-chart__plot">{plot}</div>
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
  // Where any other x falls on the same scale.
  const put = (v: number | Date) =>
    xPositions(
      [v],
      xDomain ??
        ([range[0], range[range.length - 1]] as unknown as readonly [
          number,
          number,
        ]),
    )[0];
  const values = data.map((d, i) => y(d, i));
  const extent = yExtent(values, yDomain, false);
  const pts = values.map((v, i) => [xs[i], yPosition(v, extent)] as const);
  const mark = highlight !== undefined ? pts[highlight] : undefined;
  return (
    <Frame
      {...props}
      kind="line"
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
              {markLabel}
            </span>
          )}
          {mark && <span className="orr-chart__point" style={at(mark)} />}
          {written &&
            pts.map(
              (p, i) =>
                (i > 0 || values[i] !== 0) && (
                  <span
                    key={i}
                    className="orr-chart__value"
                    data-highlight={i === highlight ? "" : undefined}
                    style={at(p)}
                  >
                    {formatY(values[i])}
                  </span>
                ),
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

/** The share of each band left empty between bars. */
const BAR_GAP = 0.3;
/** The most bars that are each named; past it the names would touch, so xLabels marks the two ends. */
const NAMED = 12;

/**
 * BarChart: one value per x, as bars from zero, hand-drawn SVG. Styles: kit.css (.orr-chart).
 * Bars read the scale-2 role; the highlighted bar reads selected and carries its value. Every bar is named under its
 * middle by x, up to twelve; past that, xLabels names the two ends. Gridlines are the brand's (--kit-chart-*).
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
  const band = data.length ? 100 / data.length : 0;
  const marked = highlight !== undefined ? values[highlight] : undefined;
  const { yLabels } = props;
  // The highlighted bar says the top of the range when it reaches it. What is left would be a lone 0 beside the
  // line the bars stand on, so the axis goes too.
  const said = marked !== undefined && yLabels?.[1] === formatY(marked);
  const fromZero = extent[0] === 0 && yLabels?.[0] === formatY(0);
  return (
    <Frame
      {...props}
      yLabels={said ? (fromZero ? undefined : [yLabels[0], null]) : yLabels}
      kind="bar"
      axis={
        x && data.length <= NAMED ? (
          <div className="orr-chart__names">
            {data.map((d, i) => (
              <span key={i} data-highlight={i === highlight ? "" : undefined}>
                {formatX(x(d, i))}
              </span>
            ))}
          </div>
        ) : undefined
      }
      plot={
        <>
          <Gridlines />
          <svg className="orr-chart__bars" aria-hidden="true">
            {values.map((v, i) => {
              const top = yPosition(v, extent);
              return (
                <rect
                  key={i}
                  className="orr-chart__bar"
                  data-highlight={i === highlight ? "" : undefined}
                  x={`${i * band + (band * BAR_GAP) / 2}%`}
                  width={`${band * (1 - BAR_GAP)}%`}
                  y={`${Math.min(top, zero)}%`}
                  height={`${Math.abs(zero - top)}%`}
                />
              );
            })}
          </svg>
          {marked !== undefined && (
            <span
              className="orr-chart__bar-value"
              style={at([
                (highlight! + 0.5) * band,
                Math.min(yPosition(marked, extent), zero),
              ])}
            >
              {formatY(marked)}
            </span>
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
