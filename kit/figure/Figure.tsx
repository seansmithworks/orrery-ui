import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "../cx";

/** The type step of the number: s heading, m stat, l title, display the brand's hero step (one per page). */
export type FigureSize = "s" | "m" | "l" | "display";
/** The status role a change reads: positive good, negative bad, caution needs attention, neutral no judgment. */
export type FigureTone = "positive" | "negative" | "caution" | "neutral";

export type FigureProps = Omit<
  ComponentPropsWithRef<"div">,
  "className" | "children"
> & {
  /** The number. A number is formatted with format; a string is drawn as given. */
  value: number | string;
  /** Intl.NumberFormat options for a number value, such as { style: "currency", currency: "USD" }. */
  format?: Intl.NumberFormatOptions;
  /** A unit after the number, smaller and muted: ms, kg, users. A currency symbol belongs in format instead. */
  unit?: ReactNode;
  /** What the number counts, drawn under it. */
  label?: ReactNode;
  /** The type step of the number. */
  size?: FigureSize;
  /** The change, as a fraction by default (0.042 reads +4.2%). Always drawn with its sign and an arrow. */
  change?: number;
  /** Intl.NumberFormat options for change. The sign is always shown. */
  changeFormat?: Intl.NumberFormatOptions;
  /** The role change reads. By default up is positive, down negative, zero neutral; set it when down is good. */
  changeTone?: FigureTone;
  /** Words after the change, such as "vs last month". */
  changeLabel?: ReactNode;
  className?: string;
};

const LOCALE = "en-US";
const PERCENT: Intl.NumberFormatOptions = {
  style: "percent",
  maximumFractionDigits: 1,
};

/** Splits a formatted number at its decimal point: whole part, decimal part, and what follows it (%, K). */
function split(value: number, format: Intl.NumberFormatOptions | undefined) {
  const parts = new Intl.NumberFormat(LOCALE, format).formatToParts(value);
  const at = parts.findIndex((p) => p.type === "decimal");
  if (at < 0) return { whole: parts.map((p) => p.value).join("") };
  let end = at + 1;
  while (end < parts.length && parts[end].type === "fraction") end++;
  const text = (ps: Intl.NumberFormatPart[]) => ps.map((p) => p.value).join("");
  return {
    whole: text(parts.slice(0, at)),
    fraction: text(parts.slice(at, end)),
    after: text(parts.slice(end)),
  };
}

function Arrow({ direction }: { direction: number }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction > 0 ? (
        <path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" />
      ) : direction < 0 ? (
        <path d="M6 2v8M2.5 6.5L6 10l3.5-3.5" />
      ) : (
        <path d="M2 6h8" />
      )}
    </svg>
  );
}

/**
 * Figure: one number that matters, with its unit, what it counts and how it moved. Styles: kit.css (.orr-figure).
 * The number is the sans, or the brand's display face, with tabular numerals. A brand that sets
 * --kit-figure-fraction-mix fades the decimal part ($48,312.07 with .07 lighter); nothing here decides that.
 * The change carries its sign and an arrow, so its color is never the only signal.
 *
 * ```tsx
 * <Figure value={48312.07} format={{ style: "currency", currency: "USD" }} label="Balance"
 *   change={0.042} changeLabel="vs last month" />
 * ```
 */
export function Figure({
  value,
  format,
  unit,
  label,
  size = "m",
  change,
  changeFormat,
  changeTone,
  changeLabel,
  className,
  ...rest
}: FigureProps) {
  const number = typeof value === "number" ? split(value, format) : null;
  const tone =
    changeTone ??
    (change === undefined || change === 0
      ? "neutral"
      : change > 0
        ? "positive"
        : "negative");
  return (
    <div {...rest} data-size={size} className={cx("orr-figure", className)}>
      <div className="orr-figure__value">
        {number ? (
          <data value={String(value)}>
            {number.whole}
            {number.fraction && (
              <span className="orr-figure__fraction">{number.fraction}</span>
            )}
            {number.after}
          </data>
        ) : (
          <span>{value}</span>
        )}
        {unit !== undefined && <span className="orr-figure__unit">{unit}</span>}
      </div>
      {label !== undefined && <div className="orr-figure__label">{label}</div>}
      {change !== undefined && (
        <div className="orr-figure__change-row">
          <span className="orr-figure__change" data-tone={tone}>
            <Arrow direction={change} />
            {new Intl.NumberFormat(LOCALE, {
              ...(changeFormat ?? PERCENT),
              signDisplay: "exceptZero",
            }).format(change)}
          </span>
          {changeLabel !== undefined && <span>{changeLabel}</span>}
        </div>
      )}
    </div>
  );
}
