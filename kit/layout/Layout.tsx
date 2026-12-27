import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { renderElement, type PartProps } from "@ui-sdk/react/primitive";
import { cx } from "../cx";

/** A step of the space scale: the N of --space-N. */
export type SpaceStep = 4 | 8 | 12 | 16 | 20 | 24 | 32 | 40 | 48 | 72;

type Plain<T extends "div"> = Omit<
  PartProps<T>,
  "className" | "children"
> &
  Pick<ComponentPropsWithRef<T>, "children"> & { className?: string };

export type StackProps = Plain<"div"> & {
  /** The gap between children, a step of the space scale. Default: the brand's layout gap (--kit-layout-gap). */
  gap?: SpaceStep;
  /** column stacks children top to bottom; row lays them side by side and wraps. */
  direction?: "column" | "row";
};

/**
 * Stack: children in a column (or a wrapping row) with one gap between them. With no gap set, the gap is the brand's
 * layout gap, so a dense brand packs tighter than an airy one. Styles: kit.css (.orr-stack).
 *
 * ```tsx
 * <Stack><Field.Root>...</Field.Root><Button>Save</Button></Stack>
 * ```
 */
export function Stack({
  gap,
  direction = "column",
  className,
  style,
  render,
  ...props
}: StackProps) {
  return renderElement(
    "div",
    {
      ...props,
      "data-direction": direction === "row" ? "row" : undefined,
      style:
        gap === undefined
          ? style
          : ({
              ...style,
              "--orr-stack-gap": `var(--space-${gap})`,
            } as CSSProperties),
      className: cx("orr-stack", className),
    },
    render,
  );
}

export type SplitProps = Plain<"div"> & {
  /** The side pane: a rail of summaries, filters or details beside the main pane. */
  side: ReactNode;
};

/**
 * Split: a main pane and a side pane. The brand sets how much wider the main pane is (--kit-layout-split: 1 is an
 * even pair, 3 a lead pane with a narrow rail). When the two no longer fit side by side the side pane drops below
 * the main pane. Styles: kit.css (.orr-split).
 *
 * ```tsx
 * <Split side={<Section title="Upcoming">...</Section>}>
 *   <Section title="Signals">...</Section>
 * </Split>
 * ```
 */
export function Split({
  side,
  children,
  className,
  render,
  ...props
}: SplitProps) {
  return renderElement(
    "div",
    {
      ...props,
      className: cx("orr-split", className),
      children: (
        <>
          <div className="orr-split__main">{children}</div>
          <div className="orr-split__side">{side}</div>
        </>
      ),
    },
    render,
  );
}

export type PageProps = Plain<"div">;

/**
 * Page: the content column of a screen. Its width, side gutters and where the column sits (centered, or anchored to
 * the start) come from the brand's layout tokens, so the same markup is full-bleed in one brand, an inset column in
 * another and asymmetric in a third. Children stack with the brand's section gap. Styles: kit.css (.orr-page).
 * It is a div: it can't see a <main> in the app's own layout, so it adds none. Where there is none, render={<main />}.
 *
 * ```tsx
 * <Page>
 *   <PageHeader title="Overview" />
 *   <Section title="Signals">...</Section>
 * </Page>
 * ```
 */
export function Page({ className, render, ...props }: PageProps) {
  return renderElement(
    "div",
    { ...props, className: cx("orr-page", className) },
    render,
  );
}
