import type { ComponentPropsWithRef } from "react";
import { renderElement, type PartProps } from "@ui-sdk/react/primitive";
import { cx } from "../cx";

// className and children are plain: UI SDK's state-function forms have no state to read on a ground.
export type GroundProps = Omit<PartProps<"div">, "className" | "children"> &
  Pick<ComponentPropsWithRef<"div">, "children"> & { className?: string };

/**
 * Ground: a solid block of the brand's accent for the one thing a screen asks for, with controls on it. Every part
 * inside keeps its own props and reads colors worked out for the block; a menu, dialog or toast opened from it has its
 * normal colors. No role, no state. `render` swaps the element (section, footer, form). An element of your own takes
 * the same colors from data-ground="accent", with its own padding and corners. Styles: kit.css (.orr-ground).
 *
 * ```tsx
 * <Ground render={<section />} aria-labelledby="dock">
 *   <Heading level={2} id="dock">Dock at 6:40</Heading>
 *   <Button variant="primary">Start docking</Button>
 * </Ground>
 * ```
 */
export function Ground({ className, render, ...props }: GroundProps) {
  return renderElement(
    "div",
    {
      ...props,
      "data-ground": "accent",
      className: cx("orr-ground", className),
    },
    render,
  );
}
