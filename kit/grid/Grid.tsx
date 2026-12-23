import type { ComponentPropsWithRef, CSSProperties } from "react";
import { cx } from "../cx";
import type { SpaceStep } from "../layout/Layout";

/** How many columns a Grid holds on a wide screen. */
export type GridColumns = 1 | 2 | 3 | 4 | 6;
/** The narrowest column of a Grid with no column count: s the brand's label width, m its grid column floor, l its rail width. */
export type GridMin = "s" | "m" | "l";

export type GridProps = Omit<
  ComponentPropsWithRef<"div">,
  "className"
> & {
  /** Columns on a wide screen; fewer fit as the grid narrows, down to one. Unset: as many as fit at min. */
  columns?: GridColumns;
  /** With no columns, the narrowest a column gets before the grid drops one. */
  min?: GridMin;
  /** The gap between cells, a step of the space scale. Default: the base grid's gutter (--grid-gutter), which keeps a Grid across the page on the page's columns. */
  gap?: SpaceStep;
  className?: string;
};

/**
 * Grid: children in equal columns. A fixed count keeps its column width as the grid narrows until a column would
 * fall under the brand's floor (--kit-grid-column-min), then drops a column, down to one on a phone. With no count it
 * fits as many columns as the min width allows and stretches them to fill the row. Styles: kit.css (.orr-grid).
 *
 * ```tsx
 * <Grid columns={3}><Card>...</Card><Card>...</Card><Card>...</Card></Grid>
 * ```
 */
export function Grid({
  columns,
  min = "m",
  gap,
  className,
  style,
  ...props
}: GridProps) {
  return (
    <div
      {...props}
      data-columns={columns ?? "auto"}
      data-min={columns === undefined ? min : undefined}
      style={
        {
          ...style,
          ...(columns === undefined ? {} : { "--orr-grid-columns": columns }),
          ...(gap === undefined
            ? {}
            : { "--orr-grid-gap": `var(--space-${gap})` }),
        } as CSSProperties
      }
      className={cx("orr-grid", className)}
    />
  );
}
