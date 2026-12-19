// Fixture for example/kit/shell.kit.spec.ts: one app screen built only from the kit's shell and layout pieces with
// no props that set a look, so every difference between brands comes from tokens. ?brand= and ?theme= pick the
// brand's generated token CSS (on :root, its prefers-color-scheme block dropped so data-theme alone picks the mode).
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AppShell,
  Button,
  Chip,
  IconButton,
  Input,
  NavList,
  Page,
  PageHeader,
  Section,
  Sidebar,
  Split,
  Stack,
  TabBar,
  Tabs,
} from "../../kit";
import "../../kit/kit.css";

const CSS = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});

declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string,
      options: { eager: true; query?: string; import?: string },
    ): Record<string, T>;
  }
}

const q = new URLSearchParams(location.search);
const brand = q.get("brand") ?? "orrery";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const style = document.createElement("style");
style.textContent = [`${brand}.css`, `${brand}.system.css`]
  .map((f) => CSS[`../../tokens/generated/css/${f}`] ?? "")
  .map((c) =>
    c.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""),
  )
  .join("\n");
document.head.prepend(style);
document.documentElement.dataset.brand = brand;
document.documentElement.dataset.theme = theme;

function Glyph({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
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

const NAV = [
  { href: "#overview", label: "Overview", d: "M2.5 7 8 2.5 13.5 7v6.5h-11z" },
  { href: "#signals", label: "Signals", d: "M1.5 8h2.5l1.5-4 4 8 1.5-4h3.5", count: 3 },
  { href: "#orbits", label: "Orbits", d: "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z", count: 12 },
];
const SIGNALS = [
  ["Phobos", "Brightness up 12% overnight", "2h ago"],
  ["Luna", "Close pass moved to Thursday", "5h ago"],
  ["Io", "New chart from the night crew", "9h ago"],
  ["Titan", "Haze index steady", "1d ago"],
];

function Screen() {
  const [page, setPage] = useState("#overview");
  const go = (href: string) => ({
    href,
    current: page === href,
    onClick: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      setPage(href);
    },
  });
  const sidebar = (
    <Sidebar header="Orbit desk" footer={<span>Ada Lovelace</span>}>
      <NavList.Root aria-label="Main">
        <NavList.Section title="Workspace">
          {NAV.map((n) => (
            <NavList.Item key={n.href} {...go(n.href)} icon={<Glyph d={n.d} />} count={n.count}>
              {n.label}
            </NavList.Item>
          ))}
          <NavList.Group label="Reports" icon={<Glyph d="M2.5 13.5h11M4.5 11V7M8 11V3.5M11.5 11V6" />}>
            <NavList.Item {...go("#weekly")}>Weekly</NavList.Item>
            <NavList.Item {...go("#monthly")}>Monthly</NavList.Item>
          </NavList.Group>
        </NavList.Section>
        <NavList.Section title="Account">
          <NavList.Item {...go("#settings")} icon={<Glyph d="M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" />}>
            Settings
          </NavList.Item>
        </NavList.Section>
      </NavList.Root>
    </Sidebar>
  );
  return (
    <AppShell
      sidebar={sidebar}
      header={
        <>
          <Input type="search" aria-label="Search orbits" placeholder="Search orbits" style={{ maxWidth: "var(--layout-rail)" }} />
          <IconButton variant="quiet" aria-label="Notifications" style={{ marginInlineStart: "auto" }}>
            <Glyph size={20} d="M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 17.5h3" />
          </IconButton>
        </>
      }
      aside={q.get("aside") ? <Section title="Details"><p style={{ margin: 0 }}>Luna, period 27.3 days.</p></Section> : undefined}
      tabBar={
        q.get("tabbar") ? (
          <TabBar.Root aria-label="Main tabs">
            {NAV.map((n) => (
              <TabBar.Item key={n.href} {...go(n.href)} icon={<Glyph size={20} d={n.d} />}>
                {n.label}
              </TabBar.Item>
            ))}
          </TabBar.Root>
        ) : undefined
      }
    >
      <Tabs.Root defaultValue="week">
        <Page>
          <PageHeader
            breadcrumb={
              <ol>
                <li><a href="#desk">Desk</a></li>
                <li><a href="#overview" aria-current="page">Overview</a></li>
              </ol>
            }
            title="Overview"
            description="Everything in orbit this week."
            actions={
              <>
                <Button>Share</Button>
                <Button variant="primary">New orbit</Button>
              </>
            }
            tabs={
              <Tabs.List aria-label="Overview range">
                <Tabs.Tab value="week">This week</Tabs.Tab>
                <Tabs.Tab value="month">This month</Tabs.Tab>
              </Tabs.List>
            }
          />
          <Tabs.Panel value="week">
            <Split
              side={
                <>
                  <Section title="Upcoming passes" description="Next seven days.">
                    <Stack render={<ul />} style={{ margin: 0, padding: 0, listStyle: "none" }}>
                      <li>Luna, Thursday</li>
                      <li>Europa, Saturday</li>
                      <li>Ganymede, next Monday</li>
                    </Stack>
                  </Section>
                  <Section title="Filters">
                    <Stack direction="row" gap={12}>
                      <Chip defaultSelected>Has moons</Chip>
                      <Chip>Ringed</Chip>
                    </Stack>
                  </Section>
                </>
              }
            >
              <Section title="Recent signals" description="The last 24 hours." actions={<Button size="s">Export</Button>}>
                <Stack render={<ul />} style={{ margin: 0, padding: 0, listStyle: "none" }}>
                  {SIGNALS.map(([name, note, when]) => (
                    <li key={name}>
                      <strong>{name}</strong>. {note}. <time>{when}</time>
                    </li>
                  ))}
                </Stack>
              </Section>
              <Section title="Notes">
                <p style={{ margin: 0 }}>Three people charted Io this week; the night crew owns the next pass.</p>
              </Section>
            </Split>
          </Tabs.Panel>
          <Tabs.Panel value="month">
            <Section title="This month">
              <p style={{ margin: 0 }}>Twelve orbits charted, two retired.</p>
            </Section>
          </Tabs.Panel>
        </Page>
      </Tabs.Root>
    </AppShell>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Screen />
  </StrictMode>,
);
