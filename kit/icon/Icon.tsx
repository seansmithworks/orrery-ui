import type { ComponentProps } from "react";
import { cx } from "../cx";
import { ICONS, type IconName, type IconShape } from "./icons";

export type { IconName } from "./icons";

/** A step of the space scale: --space-16, --space-20 or --space-24. */
export type IconSize = 16 | 20 | 24;

export type IconProps = Omit<
  ComponentProps<"svg">,
  "className" | "children" | "viewBox"
> & {
  /** Which drawing, from the kit's own set. */
  name: IconName;
  /** The drawn size, a step of the space scale. Inside a Button or IconButton the button sets it. */
  size?: IconSize;
  /** What the icon means, when nothing else says it. Without it the icon is decoration, hidden from screen readers. */
  label?: string;
  className?: string;
};

function Shape({ shape, className }: { shape: IconShape; className?: string }) {
  if ("d" in shape)
    return (
      <path className={className} d={shape.d} transform={shape.transform} />
    );
  if ("circle" in shape) {
    const [cx, cy, r] = shape.circle;
    return <circle className={className} cx={cx} cy={cy} r={r} />;
  }
  const [x, y, width, height] = shape.rect;
  // rx is the fallback for a browser without the CSS rx property; icon.css sets it from --kit-icon-corner.
  return (
    <rect
      className={className}
      x={x}
      y={y}
      width={width}
      height={height}
      rx={2}
    />
  );
}

/**
 * Icon: one drawing from the kit's own stroke set, on a 24 grid. Styles: kit.css (.orr-icon).
 * Stroke width, line ends, corner joins, rectangle corners and the duotone fill come from the brand's kit tokens,
 * so every brand draws the same icon its own way with no props. It takes the text color (currentColor).
 *
 * ```tsx
 * <Icon name="bell" />                         // decoration beside a text label
 * <Icon name="lock" label="Private" />         // the icon alone carries meaning
 * <IconButton icon="close" aria-label="Close" />
 * ```
 */
export function Icon({
  name,
  size = 20,
  label,
  className,
  ...rest
}: IconProps) {
  const shapes: IconShape[] = ICONS[name];
  const filled = shapes.filter((s) => s.fill);
  return (
    <svg
      {...rest}
      viewBox="0 0 24 24"
      data-size={size}
      data-name={name}
      className={cx("orr-icon", className)}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true, focusable: false })}
    >
      {filled.length > 0 && (
        <g className="orr-icon__fill">
          {filled.map((s, i) => (
            <Shape key={i} shape={s} />
          ))}
        </g>
      )}
      {shapes.map((s, i) => (
        <Shape
          key={i}
          shape={s}
          className={"solid" in s ? "orr-icon__dot" : undefined}
        />
      ))}
    </svg>
  );
}
