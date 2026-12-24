import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "../cx";

/** The type step of the title: m for a working screen, l for a screen that opens with its subject. */
export type PageHeaderSize = "m" | "l";

export type PageHeaderProps = Omit<
  ComponentPropsWithRef<"div">,
  "className" | "title" | "children"
> & {
  /** The page title, the screen's one h1: a word or two, such as Overview. */
  title: ReactNode;
  /** The type step of the title: m for a working screen, l for a screen that opens with its subject. */
  size?: PageHeaderSize;
  /** One line under the title, in the muted text color. */
  description?: ReactNode;
  /** Where the page sits: an <ol> of links, the last one the current page. Wrapped in a nav named breadcrumbLabel. */
  breadcrumb?: ReactNode;
  /** The breadcrumb landmark's name. */
  breadcrumbLabel?: string;
  /** The page's actions at the end of the title row: one primary Button and a quiet one or two. */
  actions?: ReactNode;
  /** A row under the title, such as a Tabs list that switches the page's views. */
  tabs?: ReactNode;
  className?: string;
};

/**
 * PageHeader: the top of a page's content: an optional breadcrumb, the title (h1) with a line under it, the page's
 * actions at the end of the title row, and an optional row of tabs below. The title takes the brand's display face
 * and title weight; a ruled brand draws its rule under the header. Styles: kit.css (.orr-pageheader).
 *
 * ```tsx
 * <PageHeader
 *   title="Overview"
 *   description="Everything in orbit this week."
 *   actions={<Button variant="primary">New orbit</Button>}
 * />
 * ```
 */
export function PageHeader({
  title,
  size = "m",
  description,
  breadcrumb,
  breadcrumbLabel = "Breadcrumb",
  actions,
  tabs,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <div
      {...props}
      data-size={size}
      className={cx("orr-pageheader", className)}
    >
      {breadcrumb !== undefined && (
        <nav
          aria-label={breadcrumbLabel}
          className="orr-pageheader__breadcrumb"
        >
          {breadcrumb}
        </nav>
      )}
      <div className="orr-pageheader__row">
        <div className="orr-pageheader__titles">
          <h1 className="orr-pageheader__title">{title}</h1>
          {description !== undefined && (
            <p className="orr-pageheader__description">{description}</p>
          )}
        </div>
        {actions !== undefined && (
          <div className="orr-pageheader__actions">{actions}</div>
        )}
      </div>
      {tabs !== undefined && <div className="orr-pageheader__tabs">{tabs}</div>}
    </div>
  );
}
