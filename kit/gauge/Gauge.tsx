import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { cx } from "../cx";

/** The role the filled part reads: neutral no judgment, positive good, caution needs a look, negative bad. */
export type GaugeTone = "neutral" | "positive" | "caution" | "negative";

// A meter needs a name: the drawn label, or an aria one when the words are already beside it.
type Named =
  { label: string } | { "aria-label": string } | { "aria-labelledby": string };

export type GaugeProps = Omit<
  ComponentPropsWithRef<"div">,
  "className" | "children" | "role"
> &
  Named & {
    /** The amount now, between min and max. */
    value: number;
    /** The low end of the scale. */
    min?: number;
    /** The high end of the scale. */
    max?: number;
    /** An amount about to join the value, such as a number being typed, drawn after it. Past max it reads negative. */
    adding?: number;
    /** What is measured, drawn under the start of the scale and read as its name. */
    label?: string;
    /** The amount in words, drawn under the end of the scale: 68% up. */
    valueText?: string;
    /** An amount to reach or stay under, drawn as a line across the scale. Only markLabel says it to a screen reader. */
    mark?: number;
    /** What the mark means, drawn above it: Pass mark 85%. */
    markLabel?: string;
    /** The role the filled part reads. */
    tone?: GaugeTone;
    /** Your drawing of the whole scale, empty, in place of the bar. */
    track?: ReactNode;
    /** Your drawing of the whole scale, full. It shows from the start up to the value. */
    fill?: ReactNode;
    className?: string;
  };

/**
 * Gauge: how far an amount has come along a scale, with a mark to reach or stay under. The bar is the default; a brand's
 * own drawing takes its place as two pictures of the same scale, empty (track) and full (fill), and the full one shows
 * up to the value. It is a meter to a screen reader, which hears valueText and markLabel. Styles: kit.css (.orr-gauge).
 *
 * ```tsx
 * <Gauge label="Seeds up" value={68} valueText="68%" mark={85} markLabel="Pass mark 85%" />
 * ```
 */
export function Gauge({
  value,
  min = 0,
  max = 100,
  adding = 0,
  label,
  valueText,
  mark,
  markLabel,
  tone = "neutral",
  track,
  fill,
  style,
  className,
  ...props
}: GaugeProps) {
  const at = (n: number) =>
    max > min ? Math.min(1, Math.max(0, (n - min) / (max - min))) : 0;
  const sum = value + adding;
  const said = [valueText ?? String(sum), markLabel].filter(Boolean);
  return (
    <div
      aria-label={label}
      aria-valuetext={said.join(", ")}
      {...props}
      role="meter"
      aria-valuenow={Math.min(max, Math.max(min, sum))}
      aria-valuemin={min}
      aria-valuemax={max}
      data-tone={tone}
      className={cx("orr-gauge", className)}
      style={
        {
          "--orr-gauge-at": at(value),
          "--orr-gauge-to": adding > 0 ? at(sum) : undefined,
          "--orr-gauge-mark": mark === undefined ? undefined : at(mark),
          ...style,
        } as CSSProperties
      }
    >
      {mark !== undefined && markLabel !== undefined && (
        <div className="orr-gauge__mark-label">
          <span>{markLabel}</span>
        </div>
      )}
      <div
        className="orr-gauge__scale"
        data-drawn={track !== undefined || fill !== undefined || undefined}
      >
        <div className="orr-gauge__track">{track}</div>
        {adding > 0 && (
          <div
            className="orr-gauge__adding"
            data-over={sum > max ? "" : undefined}
          />
        )}
        <div className="orr-gauge__fill">{fill}</div>
        {mark !== undefined && <div className="orr-gauge__mark" />}
      </div>
      {(label !== undefined || valueText !== undefined) && (
        <div className="orr-gauge__words">
          <span>{label}</span>
          <span className="orr-gauge__value">{valueText}</span>
        </div>
      )}
    </div>
  );
}
