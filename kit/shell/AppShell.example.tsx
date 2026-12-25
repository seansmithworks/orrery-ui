// Golden example: a whole app screen. The sidebar holds the navigation, the header the search, main a Page with
// its PageHeader and two Sections split in the brand's ratio. Under 768px the sidebar moves into a drawer behind
// the header's menu button. Nothing is sized or spaced by hand: width, gutters, ratio, ground and rules are the
// brand's.
import { useState } from "react";
import {
  AppShell,
  Button,
  NavList,
  Page,
  PageHeader,
  SearchField,
  Section,
  Sidebar,
  Split,
} from "../index";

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

const PAGES = [
  { href: "#overview", label: "Overview", d: "M2.5 7 8 2.5 13.5 7v6.5h-11z" },
  { href: "#signals", label: "Signals", d: "M1.5 8h2.5l1.5-4 4 8 1.5-4h3.5", count: 3 },
  { href: "#orbits", label: "Orbits", d: "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z", count: 12 },
];

export default function OrbitDesk() {
  const [page, setPage] = useState("#overview");
  const sidebar = (
    <Sidebar header="Orbit desk" footer={<span>Ada Lovelace</span>}>
      <NavList.Root aria-label="Main">
        <NavList.Section title="Workspace">
          {PAGES.map((p) => (
            <NavList.Item
              key={p.href}
              href={p.href}
              current={page === p.href}
              icon={<Glyph d={p.d} />}
              count={p.count}
              onClick={(event) => {
                event.preventDefault();
                setPage(p.href);
              }}
            >
              {p.label}
            </NavList.Item>
          ))}
        </NavList.Section>
      </NavList.Root>
    </Sidebar>
  );
  return (
    <AppShell
      sidebar={sidebar}
      header={
        <SearchField
          label="Search orbits"
          hideLabel
          placeholder="Search orbits"
          style={{ maxWidth: "var(--layout-rail)" }}
        />
      }
    >
      <Page>
        <PageHeader
          title="Overview"
          description="Everything in orbit this week."
          actions={<Button variant="primary">New orbit</Button>}
        />
        <Split
          side={
            <Section title="Upcoming passes">
              <p style={{ margin: 0 }}>Luna on Thursday, Europa next week.</p>
            </Section>
          }
        >
          <Section title="Recent signals" description="The last 24 hours.">
            <p style={{ margin: 0 }}>Phobos brightened by 12% overnight.</p>
          </Section>
        </Split>
      </Page>
    </AppShell>
  );
}
