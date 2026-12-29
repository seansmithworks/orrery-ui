import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { cx } from "../cx";

/** The type step of the number: s heading, m stat, l title, display the brand's hero step (one per page). */
export type FigureSize = "s" | "m" | "l" | "display";
/** What change means: a fraction drawn as a percent, or an absolute amount in the unit of value. */
export type FigureChangeAs = "percent" | "number";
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
  /** The change. With changeAs "percent" it is a fraction (0.042 reads +4.2%); with "number" an amount (-81 reads -81). Always drawn with its sign. */
  change?: number;
  /** What change is: "percent" a fraction drawn as a percent, "number" an absolute amount in the unit of value, drawn with format and unit. */
  changeAs?: FigureChangeAs;
  /** Intl.NumberFormat options for change; when given they win over changeAs. The sign is always shown. */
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

/** How wide a number is in ems, in a wide, heavy face with tabular numerals: 0.7 a character, half that for a comma or a space. */
const emsOf = (text: string) =>
  [...text].reduce((w, c) => w + (/[\s.,:'|]/.test(c) ? 0.35 : 0.7), 0);

/**
 * Figure: one number that matters, with its unit, what it counts and how it moved. Styles: kit.css (.orr-figure).
 * The number is the sans, or the brand's display face, with tabular numerals. A brand that sets
 * --kit-figure-fraction-mix fades the decimal part ($48,312.07 with .07 lighter); nothing here decides that.
 * The change carries its sign, so its color is never the only signal. change is a fraction by default
 * (0.042 reads +4.2%); changeAs="number" makes it an absolute amount in the unit of value (-81 reads -81, with
 * value's format and unit), the plain way for a JSON screen tree to state one.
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
  changeAs = "percent",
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
  // A number change reads in value's own format; a string value has none, so it gets plain grouping.
  const changeOptions =
    changeFormat ??
    (changeAs === "percent"
      ? PERCENT
      : typeof value === "number"
        ? format
        : undefined);
  const text = number
    ? `${number.whole}${number.fraction ?? ""}${number.after ?? ""}`
    : String(value);
  // A sentence or a date in place of a number: it wraps.
  const words = !number && /\p{Ll}{3}/u.test(text);
  const ems = emsOf(text);
  const unitEms =
    unit === undefined ? 0 : typeof unit === "string" ? emsOf(unit) + 0.2 : 2;
  return (
    <div
      {...rest}
      data-size={size}
      className={cx("orr-figure", className)}
      style={
        {
          "--orr-figure-ems": ems.toFixed(2),
          "--orr-figure-length": text.length,
          "--orr-figure-unit": unitEms.toFixed(2),
          ...rest.style,
        } as CSSProperties
      }
    >
      <div
        className="orr-figure__value"
        data-words={words ? "" : undefined}
        data-long={words || ems <= 4.5 ? undefined : ems <= 6.5 ? "s" : ems <= 8.5 ? "m" : "l"}
      >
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
            {new Intl.NumberFormat(LOCALE, {
              ...changeOptions,
              signDisplay: "exceptZero",
            }).format(change)}
            {changeAs === "number" &&
              !changeFormat &&
              unit !== undefined &&
              ` ${unit}`}
          </span>
          {changeLabel !== undefined && <span>{changeLabel}</span>}
        </div>
      )}
    </div>
  );
}
