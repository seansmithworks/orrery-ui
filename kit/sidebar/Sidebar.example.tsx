// Golden example: an app's side navigation. Sections with sentence-case headings, links with an icon and a count,
// a nested group that opens because it holds the current page, and the account pinned in the footer. Overview's
// weekly report is the page showing, so it alone is current.
import { useState } from "react";
import { NavList, Sidebar } from "../index";

function Glyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const HOME = "M2.5 7 8 2.5 13.5 7v6.5h-11z";
const PULSE = "M1.5 8h2.5l1.5-4 4 8 1.5-4h3.5";
const CHART = "M2.5 13.5h11M4.5 11V7M8 11V3.5M11.5 11V6";
const GEAR = "M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2";

export default function AppSidebar() {
  const [page, setPage] = useState("#weekly");
  const go = (href: string) => ({
    href,
    current: page === href,
    onClick: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      setPage(href);
    },
  });
  return (
    <div style={{ height: "calc(var(--space-72) * 8)" }}>
      <Sidebar
        header="Orbit desk"
        footer={<span>Ada Lovelace</span>}
      >
        <NavList.Root aria-label="Main">
          <NavList.Section title="Workspace">
            <NavList.Item {...go("#home")} icon={<Glyph d={HOME} />}>
              Home
            </NavList.Item>
            <NavList.Item {...go("#signals")} icon={<Glyph d={PULSE} />} count={3}>
              Signals
            </NavList.Item>
            <NavList.Group label="Reports" icon={<Glyph d={CHART} />}>
              <NavList.Item {...go("#weekly")}>Weekly report</NavList.Item>
              <NavList.Item {...go("#monthly")}>Monthly report</NavList.Item>
            </NavList.Group>
          </NavList.Section>
          <NavList.Section title="Account">
            <NavList.Item {...go("#settings")} icon={<Glyph d={GEAR} />}>
              Settings
            </NavList.Item>
          </NavList.Section>
        </NavList.Root>
      </Sidebar>
    </div>
  );
}
