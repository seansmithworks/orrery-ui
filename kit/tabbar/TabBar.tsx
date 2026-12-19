"use client";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "../cx";

type WithClass<P> = Omit<P, "className"> & { className?: string };

// Named by aria-label or aria-labelledby: a page can hold more than one nav landmark.
type Named =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-labelledby": string; "aria-label"?: string };

export type TabBarRootProps = WithClass<
  Omit<ComponentProps<"nav">, "aria-label" | "aria-labelledby">
> &
  Named;

/**
 * The bar: a nav landmark holding a list of links. It sticks to the bottom of the page and pads itself clear of the
 * device's safe area (the home indicator), so place it last in the page.
 */
function Root({ className, children, ...props }: TabBarRootProps) {
  return (
    // Component class first: the kit baseline keys each element by its first orr- class.
    <nav {...props} className={cx("orr-tabbar", "orr-control", className)}>
      <ul className="orr-tabbar__list">{children}</ul>
    </nav>
  );
}

export type TabBarItemProps = WithClass<
  Omit<ComponentProps<"a">, "children" | "aria-current">
> & {
  /** Where the link goes. */
  href: string;
  /** The page this link opens is the one showing: aria-current="page" and the selected look. */
  current?: boolean;
  /** The glyph over the label, about 20px, drawn in currentColor. It is decoration: the label names the link. */
  icon: ReactNode;
  /** The label under the icon: one short word, Home or Activity. */
  children: ReactNode;
};

/** One destination: a link with an icon over its label. className goes on the link. */
function Item({
  current = false,
  icon,
  children,
  className,
  ...props
}: TabBarItemProps) {
  return (
    <li className="orr-tabbar__entry">
      <a
        {...props}
        aria-current={current ? "page" : undefined}
        className={cx("orr-tabbar__item", className)}
      >
        <span className="orr-tabbar__icon" aria-hidden="true">
          {icon}
        </span>
        <span className="orr-tabbar__label">{children}</span>
      </a>
    </li>
  );
}

/**
 * TabBar: a phone app's bottom navigation, three to five links to the app's top-level pages. It is navigation, not
 * Tabs: each item is a link that opens a page, the current one marked aria-current="page", and the Tab key moves
 * through them (no arrow keys). Styles: kit.css (.orr-tabbar). The current item's icon sits on the selected fill.
 *
 * ```tsx
 * <TabBar.Root aria-label="Main">
 *   <TabBar.Item href="/" current icon={<HomeGlyph />}>Home</TabBar.Item>
 *   <TabBar.Item href="/activity" icon={<PulseGlyph />}>Activity</TabBar.Item>
 * </TabBar.Root>
 * ```
 */
export const TabBar = { Root, Item };
