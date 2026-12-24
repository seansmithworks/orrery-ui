import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { cx } from "../cx";

/** How tall the area is: auto follows the picture's own shape, fill takes the rest of the window on a wide screen. */
export type BleedHeight = "auto" | "fill";

/** How tall the panel is: content as tall as what it holds, fill the window's height, scrolling inside. */
export type BleedPanelHeight = "content" | "fill";

/** How the panel lies: card, a surface over the picture; column, the page itself beside a picture that stops at it. */
export type BleedPanelShape = "card" | "column";

/** What the title stands on: page, the page's own color; selected, the brand's selected fill, with its words in the mark color. */
export type BleedGround = "page" | "selected";

/** Whether React draws anything for it: `cond && <X />` and null draw nothing, so no empty box goes around them. */
const drawn = (node: ReactNode) => node != null && typeof node !== "boolean";

export type BleedProps = Omit<ComponentPropsWithRef<"div">, "className"> & {
  /** The picture: an svg, an img or a canvas. It reaches every edge, so let it crop (preserveAspectRatio, object-fit). */
  picture: ReactNode;
  /** What to do with the picture: a surface over its end on a wide screen, under it on a narrow one. */
  panel?: ReactNode;
  /** How tall the area is. */
  height?: BleedHeight;
  /** How tall the panel is: content as tall as what it holds, fill the window's height, scrolling inside. */
  panelHeight?: BleedPanelHeight;
  /** How the panel lies: card, a surface over the picture; column, the page itself beside a picture that stops at it. */
  panelShape?: BleedPanelShape;
  /** How many of the page's twelve columns the panel takes on a wide screen. */
  panelColumns?: 5 | 6 | 7;
  /** What the title stands on: page, the page's own color; selected, the brand's selected fill, with its words in the mark color. */
  ground?: BleedGround;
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
  panelShape = "card",
  panelColumns = 5,
  ground = "page",
  className,
  style,
  children,
  ...props
}: BleedProps) {
  return (
    <div
      {...props}
      data-height={height}
      data-panel={drawn(panel) ? panelHeight : undefined}
      data-shape={drawn(panel) ? panelShape : undefined}
      data-ground={ground}
      className={cx("orr-bleed", className)}
      style={{ "--orr-bleed-span": panelColumns, ...style } as CSSProperties}
    >
      <div className="orr-bleed__frame">
        {drawn(children) && <div className="orr-bleed__over">{children}</div>}
        <div className="orr-bleed__picture">{picture}</div>
        {drawn(panel) && <div className="orr-bleed__panel">{panel}</div>}
      </div>
    </div>
  );
}
