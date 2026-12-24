"use client";
import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { cx } from "../cx";

type WithClass<P> = Omit<P, "className"> & { className?: string };

export type SidebarProps = WithClass<
  Omit<ComponentProps<"div">, "children">
> & {
  /** The top of the sidebar: the product or workspace name. */
  header?: ReactNode;
  /** The navigation: one NavList.Root. It scrolls on its own when it is taller than the window. */
  children: ReactNode;
  /** The bottom of the sidebar, pinned below the navigation: the account, a help link. */
  footer?: ReactNode;
};

/**
 * Sidebar: the app's left column: a header, the navigation and a footer pinned to the bottom. Its ground comes from
 * the brand's surface (--kit-layout-step: the page for flat brands, the first layer for layered ones) and a ruled
 * brand draws its rule along the edge that faces the content. Styles: kit.css (.orr-sidebar).
 *
 * ```tsx
 * <Sidebar header={<strong>Orbit desk</strong>} footer={<Account />}>
 *   <NavList.Root aria-label="Main">...</NavList.Root>
 * </Sidebar>
 * ```
 */
export function Sidebar({
  header,
  children,
  footer,
  className,
  ...props
}: SidebarProps) {
  return (
    <div {...props} className={cx("orr-sidebar", className)}>
      {header !== undefined && (
        <div className="orr-sidebar__header">{header}</div>
      )}
      <div className="orr-sidebar__body">{children}</div>
      {footer !== undefined && (
        <div className="orr-sidebar__footer">{footer}</div>
      )}
    </div>
  );
}

// Named by aria-label or aria-labelledby: a page can hold more than one nav landmark.
type Named =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-labelledby": string; "aria-label"?: string };

export type NavListRootProps = WithClass<
  Omit<ComponentProps<"nav">, "aria-label" | "aria-labelledby">
> &
  Named;

// Whether an Item or a Group sits in a list. Straight in the Root it does not, and an <li> outside a list is an error a
// screen reader hears, so there it is a <div>. Typed as an li: the props and the ref are the same.
const InList = createContext(false);
const useEntry = () => (useContext(InList) ? "li" : ("div" as "li"));

/** A list of the caller's own, straight in the Root: what it holds is in a list. */
const inTheirList = (child: ReactNode) =>
  isValidElement(child) && (child.type === "ul" || child.type === "ol") ? (
    <InList value={true}>{child}</InList>
  ) : (
    child
  );

/** The nav landmark. Holds NavList.Section blocks, or Items and Groups directly or in a <ul> of your own. */
function Root({ className, children, ...props }: NavListRootProps) {
  return (
    <nav {...props} className={cx("orr-navlist", className)}>
      {Children.map(children, inTheirList)}
    </nav>
  );
}

export type NavListSectionProps = WithClass<
  Omit<ComponentProps<"div">, "title">
> & {
  /** The section's heading, in sentence case: Workspace, Reports. Names the list for screen readers. */
  title?: ReactNode;
  /** The section's Items and Groups. */
  children: ReactNode;
};

/** A titled block of links. The title is plain sentence-case text that names the list below it. */
function Section({
  title,
  children,
  className,
  ...props
}: NavListSectionProps) {
  const id = useId();
  return (
    <div {...props} className={cx("orr-navlist__section", className)}>
      {title !== undefined && (
        <span id={id} className="orr-navlist__heading">
          {title}
        </span>
      )}
      <ul
        className="orr-navlist__list"
        aria-labelledby={title !== undefined ? id : undefined}
      >
        <InList value={true}>{children}</InList>
      </ul>
    </div>
  );
}

export type NavListItemProps = WithClass<
  Omit<ComponentProps<"a">, "children" | "aria-current">
> & {
  /** Where the link goes. */
  href: string;
  /** The page this link opens is the one showing: aria-current="page" and the brand's current look. */
  current?: boolean;
  /** A glyph of about 16px before the label, drawn in currentColor. Decoration: the label names the link. */
  icon?: ReactNode;
  /** A count after the label, such as unread items. Tabular figures. */
  count?: ReactNode;
  /** The label: a word or two in sentence case. It never wraps. */
  children: ReactNode;
};

/** One destination: a link with an optional icon and count. className goes on the link. */
function Item({
  current = false,
  icon,
  count,
  children,
  className,
  ...props
}: NavListItemProps) {
  const Entry = useEntry();
  return (
    <Entry className="orr-navlist__entry">
      <a
        {...props}
        aria-current={current ? "page" : undefined}
        className={cx("orr-navlist__item", className)}
      >
        {icon !== undefined && (
          <span className="orr-navlist__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className="orr-navlist__label">{children}</span>
        {count !== undefined && (
          <span className="orr-navlist__count">{count}</span>
        )}
      </a>
    </Entry>
  );
}

export type NavListGroupProps = WithClass<
  Omit<ComponentProps<"li">, "children">
> & {
  /** The group's label, on the button that opens and closes it. */
  label: ReactNode;
  /** A glyph of about 16px before the label, drawn in currentColor. */
  icon?: ReactNode;
  /** Whether it starts open. Default: open when one of its Items is current. */
  defaultOpen?: boolean;
  /** The nested Items. */
  children: ReactNode;
};

const holdsCurrent = (children: ReactNode): boolean =>
  Children.toArray(children).some(
    (c) =>
      isValidElement<{ current?: boolean; children?: ReactNode }>(c) &&
      (c.props.current === true || holdsCurrent(c.props.children)),
  );

/** A nested group: a button (aria-expanded) that shows or hides a list of Items indented under it. */
function Group({
  label,
  icon,
  defaultOpen,
  children,
  className,
  ...props
}: NavListGroupProps) {
  const [open, setOpen] = useState(defaultOpen ?? holdsCurrent(children));
  const listId = useId();
  const Entry = useEntry();
  return (
    <Entry {...props} className={cx("orr-navlist__group", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        className="orr-navlist__item orr-navlist__toggle"
        onClick={() => setOpen((o) => !o)}
      >
        {icon !== undefined && (
          <span className="orr-navlist__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className="orr-navlist__label">{label}</span>
        <svg
          className="orr-navlist__chevron"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 4l4 4-4 4" />
        </svg>
      </button>
      <ul id={listId} className="orr-navlist__list" hidden={!open}>
        <InList value={true}>{children}</InList>
      </ul>
    </Entry>
  );
}

/**
 * NavList: an app's side navigation. Sections with sentence-case headings hold links (icon, label, count) and
 * nested Groups; the open page's link carries aria-current="page". The current look is the brand's: the selected
 * fill, a heavier weight, a line under the label, or a mix (--kit-nav-active-fill, -weight, -underline); never a bar
 * on the item's edge. Every row is at least --hit-target-min tall. Styles: kit.css (.orr-navlist).
 *
 * ```tsx
 * <NavList.Root aria-label="Main">
 *   <NavList.Section title="Workspace">
 *     <NavList.Item href="/" current icon={<HomeGlyph />}>Overview</NavList.Item>
 *     <NavList.Item href="/signals" count={3}>Signals</NavList.Item>
 *     <NavList.Group label="Reports">
 *       <NavList.Item href="/reports/weekly">Weekly</NavList.Item>
 *     </NavList.Group>
 *   </NavList.Section>
 * </NavList.Root>
 * ```
 */
export const NavList = { Root, Section, Item, Group };
