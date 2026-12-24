import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "../cx";

/** How tall the area is: auto follows the picture's own shape, fill takes the rest of the window on a wide screen. */
export type BleedHeight = "auto" | "fill";

/** How tall the panel is: content as tall as what it holds, fill the window's height, scrolling inside. */
export type BleedPanelHeight = "content" | "fill";

export type BleedProps = Omit<ComponentPropsWithRef<"div">, "className"> & {
  /** The picture: an svg, an img or a canvas. It reaches every edge, so let it crop (preserveAspectRatio, object-fit). */
  picture: ReactNode;
  /** What to do with the picture: a surface over its end on a wide screen, under it on a narrow one. */
  panel?: ReactNode;
  /** How tall the area is. */
  height?: BleedHeight;
  /** How tall the panel is: content as tall as what it holds, fill the window's height, scrolling inside. */
  panelHeight?: BleedPanelHeight;
  className?: string;
};

/**
 * Bleed: a picture that runs edge to edge inside a Page, past the margins every other block keeps. The children, a
 * PageHeader or a Figure, sit on the picture at the page's first column; a panel lies over its end on a wide screen and
 * follows it on a narrow one. As the first or last child of a Page it closes the page's own padding, so nothing shows
 * around it. The picture is the caller's drawing: the kit places it and draws nothing on it. Styles: kit.css (.orr-bleed).
 *
 * ```tsx
 * <Page>
 *   <Bleed height="fill" picture={<Chart />} panel={<RowList.Root>...</RowList.Root>}>
 *     <PageHeader size="l" title="Haldness to Sandrøy" />
 *   </Bleed>
 * </Page>
 * ```
 */
export function Bleed({
  picture,
  panel,
  height = "auto",
  panelHeight = "content",
  className,
  children,
  ...props
}: BleedProps) {
  return (
    <div
      {...props}
      data-height={height}
      data-panel={panel === undefined ? undefined : panelHeight}
      className={cx("orr-bleed", className)}
    >
      <div className="orr-bleed__frame">
        {children !== undefined && (
          <div className="orr-bleed__over">{children}</div>
        )}
        <div className="orr-bleed__picture">{picture}</div>
        {panel !== undefined && <div className="orr-bleed__panel">{panel}</div>}
      </div>
    </div>
  );
}
