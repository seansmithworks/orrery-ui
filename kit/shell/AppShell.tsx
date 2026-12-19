"use client";
import { useState, type ComponentProps, type ReactNode } from "react";
import { IconButton } from "../button/Button";
import { Dialog } from "../dialog/Dialog";
import { cx } from "../cx";

export type AppShellProps = Omit<
  ComponentProps<"div">,
  "className" | "children"
> & {
  /** The left column on a wide screen: a Sidebar. On a narrow screen it opens in a drawer from the header's menu button, unless tabBar is set. */
  sidebar?: ReactNode;
  /** The top bar across the content: search, the workspace switcher, global actions. */
  header?: ReactNode;
  /** The page itself: usually a Page holding a PageHeader and Sections. Rendered in <main>. */
  children: ReactNode;
  /** A right column beside the main content on a wide screen (details, an activity feed); it drops below main on a narrow one. */
  aside?: ReactNode;
  /** The aside landmark's name. */
  asideLabel?: string;
  /** A TabBar for narrow screens. When set, a narrow screen shows it at the bottom in place of the drawer and menu button. */
  tabBar?: ReactNode;
  /** The menu button's name and the drawer's name. */
  menuLabel?: string;
  className?: string;
};

function MenuGlyph() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
    </svg>
  );
}

/**
 * AppShell: the frame of an app screen. A wide screen shows the sidebar on the left, the header across the top of
 * the content, main below it and an optional aside on the right. A narrow screen (under 768px wide, measured on the
 * shell itself) hides the sidebar: the header gets a menu button that opens the sidebar in a drawer (a kit Dialog),
 * or, with tabBar set, a TabBar sits at the bottom instead. Sidebar width, the panes' ground and the rules between
 * regions are the brand's (--kit-sidebar-width, --kit-layout-step, --kit-layout-rule). Styles: kit.css (.orr-shell).
 *
 * ```tsx
 * <AppShell sidebar={<Sidebar>...</Sidebar>} header={<SearchField />}>
 *   <Page>
 *     <PageHeader title="Overview" />
 *     <Section title="Signals">...</Section>
 *   </Page>
 * </AppShell>
 * ```
 */
export function AppShell({
  sidebar,
  header,
  children,
  aside,
  asideLabel = "Details",
  tabBar,
  menuLabel = "Menu",
  className,
  ...props
}: AppShellProps) {
  const [open, setOpen] = useState(false);
  const drawer = sidebar !== undefined && tabBar === undefined;
  return (
    <div
      {...props}
      data-aside={aside !== undefined ? "" : undefined}
      data-header={header !== undefined ? "" : undefined}
      data-drawer={drawer ? "" : undefined}
      className={cx("orr-shell", className)}
    >
      <div className="orr-shell__frame">
        {sidebar !== undefined && (
          <div className="orr-shell__sidebar">{sidebar}</div>
        )}
        {(header !== undefined || drawer) && (
          <header className="orr-shell__header">
            {drawer && (
              <Dialog.Root open={open} onOpenChange={setOpen}>
                <Dialog.Trigger
                  render={
                    <IconButton
                      variant="quiet"
                      aria-label={menuLabel}
                      className="orr-shell__menu"
                    >
                      <MenuGlyph />
                    </IconButton>
                  }
                />
                <Dialog.Popup
                  aria-label={menuLabel}
                  className="orr-shell__drawer"
                  // A press on a link in the drawer opens a page: close the drawer with it.
                  onClick={(event) => {
                    if ((event.target as Element).closest("a[href]"))
                      setOpen(false);
                  }}
                >
                  {sidebar}
                </Dialog.Popup>
              </Dialog.Root>
            )}
            {header !== undefined && (
              <div className="orr-shell__header-content">{header}</div>
            )}
          </header>
        )}
        <main className="orr-shell__main">{children}</main>
        {aside !== undefined && (
          <aside aria-label={asideLabel} className="orr-shell__aside">
            {aside}
          </aside>
        )}
        {tabBar !== undefined && (
          <div className="orr-shell__tabbar">{tabBar}</div>
        )}
      </div>
    </div>
  );
}
