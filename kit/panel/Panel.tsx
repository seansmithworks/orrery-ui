import type { ComponentPropsWithRef } from "react";
import { renderElement, type PartProps } from "@ui-sdk/react/primitive";
import { cx } from "../cx";

export type PanelVariant = "page" | "floating";
export type PanelDensity = "regular" | "compact";

// className and children are plain: UI SDK's state-function forms have no state to read on a panel.
export type PanelProps = Omit<PartProps<"div">, "className" | "children"> &
  Pick<ComponentPropsWithRef<"div">, "children"> & {
    /** page: the page fill, for a strip that sits on the page. floating: the floating fill, for over a scene or content. */
    variant?: PanelVariant;
    /** regular or compact padding, both from the spacing tokens. */
    density?: PanelDensity;
    className?: string;
  };

/**
 * Panel: a thin surface for overlays, HUD strips and status bars. A brand-owned fill, a hairline
 * border, the brand's panel radius and compact padding. No role, no tab stop, no state, no motion.
 * `render` swaps the element (section, aside, header).
 *
 * ```tsx
 * <Panel variant="floating" density="compact" render={<aside />} aria-label="Orbit 7 status">
 *   <p>Altitude 408 km</p>
 * </Panel>
 * ```
 */
export function Panel({
  variant = "page",
  density = "regular",
  className,
  render,
  ...props
}: PanelProps) {
  return renderElement(
    "div",
    {
      ...props,
      "data-variant": variant,
      "data-density": density,
      className: cx("orr-panel", className),
    },
    render,
  );
}
