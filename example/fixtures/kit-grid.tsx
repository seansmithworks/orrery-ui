// Fixture for example/kit-grid.spec.ts: one screen that stacks every kind of row the kit lays out (two, three, four and
// six cards across, and a Split), so a row that misses the base grid shows against the rows above and below it. No prop
// or style here sets a width or a gap. ?brand= and ?theme= pick the brand's generated token CSS, as kit-shell.tsx does.
// ?opens= and ?ends= change what the page starts and stops with, for the layout tests in kit/shell.kit.spec.ts:
// opens=large is a size l header, opens=bleed a Bleed before the header, opens=header-bleed one after it, ends=bleed a
// Bleed at the foot.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  Bleed,
  Button,
  Card,
  DataList,
  Figure,
  Grid,
  Heading,
  LineChart,
  Page,
  PageHeader,
  Section,
  Split,
  Table,
  Text,
} from "../../kit";
import "../../kit/kit.css";

const CSS = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});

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

const FIGURES = [
  { label: "Revenue", value: 48312, change: 0.042 },
  { label: "Orders", value: 1284, change: 0.018 },
  { label: "Visitors", value: 16880, change: 0.063 },
  { label: "Refunds", value: 12, change: -0.2 },
];
const VISITORS = [1204, 1290, 1250, 1380, 1342, 1460, 1520, 1488, 1570, 1610, 1595, 1688];
const ORDERS = [
  ["Northwind Traders", "Paid", "$1,280"],
  ["Kiln & Co.", "Paid", "$640"],
  ["Harbor Supply", "Sent", "$2,315"],
];
const PLANS = [
  ["Starter", "Up to three seats and one workspace."],
  ["Team", "Unlimited seats with shared billing."],
  ["Scale", "Audit log, single sign-on and uptime terms."],
];
const SHELVES = ["Lamps", "Chairs", "Desks", "Shelving", "Rugs", "Storage"];

const opens = q.get("opens");
const picture = (
  <Bleed
    picture={
      <svg viewBox="0 0 400 120" aria-hidden="true">
        <path d="M0 120V80Q100 40 200 80T400 60V120z" fill="var(--layer-2)" />
      </svg>
    }
  />
);

function Screen() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--page)",
        color: "var(--text)",
        fontFamily: "var(--font-sans)",
      }}
    >
      <Page>
        {opens === "bleed" && picture}
        <PageHeader
          size={opens === "large" ? "l" : "m"}
          title="Storefront"
          description="How the shop did this week."
          actions={<Button variant="primary">New order</Button>}
        />
        {opens === "header-bleed" && picture}
        <Grid columns={4}>
          {FIGURES.map((f) => (
            <Card.Root key={f.label}>
              <Card.Body>
                <Figure size="m" value={f.value} label={f.label} change={f.change} />
              </Card.Body>
            </Card.Root>
          ))}
        </Grid>
        <Split
          side={
            <Card.Root>
              <Card.Body>
                <Heading level={3}>This week</Heading>
                <DataList.Root>
                  <DataList.Item label="Best day" value="Tuesday" />
                  <DataList.Item label="Top item" value="Desk lamp" />
                  <DataList.Item label="Stock" value="Low on two" />
                </DataList.Root>
              </Card.Body>
            </Card.Root>
          }
        >
          <Card.Root>
            <Card.Body>
              <Heading level={3}>Daily visitors</Heading>
              <LineChart
                data={VISITORS.map((visitors, day) => ({ day, visitors }))}
                x={(d) => d.day}
                y={(d) => d.visitors}
                yDomain={[1000, 1800]}
                area
                summary="Daily visitors rose from 1,204 to 1,688 over twelve days."
                xLabels={["Dec 1", "Dec 12"]}
                yLabels={["1,000", "1,800"]}
              />
            </Card.Body>
          </Card.Root>
        </Split>
        <Section title="Plans">
          <Grid columns={3}>
            {PLANS.map(([name, note]) => (
              <Card.Root key={name}>
                <Card.Body>
                  <Heading level={3}>{name}</Heading>
                  <Text tone="muted">{note}</Text>
                </Card.Body>
              </Card.Root>
            ))}
          </Grid>
        </Section>
        <Section title="Orders and shelves">
          <Grid columns={2}>
            {["Latest orders", "Oldest open orders"].map((title) => (
              <Card.Root key={title}>
                <Card.Body>
                  <Heading level={3}>{title}</Heading>
                  <Table.Root aria-label={title}>
                    <Table.Body>
                      {ORDERS.map(([client, state, amount]) => (
                        <Table.Row key={client}>
                          <Table.Cell>{client}</Table.Cell>
                          <Table.Cell>{state}</Table.Cell>
                          <Table.Cell numeric>{amount}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Root>
                </Card.Body>
              </Card.Root>
            ))}
          </Grid>
          <Grid columns={6}>
            {SHELVES.map((name) => (
              <Card.Root key={name}>
                <Card.Body>
                  <Text>{name}</Text>
                </Card.Body>
              </Card.Root>
            ))}
          </Grid>
        </Section>
        {q.get("ends") === "bleed" && picture}
      </Page>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Screen />
  </StrictMode>,
);
