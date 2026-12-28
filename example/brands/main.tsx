// The same screens in every brand, from one markup: what a brand looks like is its token CSS and nothing here.
// ?screen=chat is a chat's answer, data the other parts an answer may draw, settings a settings page.
// ?brand= takes any folder in tokens/brands, ?theme= light or dark. Read by example/brands.spec.ts.
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  AppShell,
  BarChart,
  Button,
  Callout,
  Card,
  Composer,
  DataList,
  Field,
  Figure,
  Form,
  Input,
  Message,
  NavList,
  Page,
  PageHeader,
  Radio,
  RowList,
  Section,
  Select,
  Sidebar,
  Stack,
  Steps,
  Switch,
  Table,
  Tabs,
  Thread,
} from "../../kit";
import "../../kit/kit.css";
import "./brands.css";

const CSS = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});

const q = new URLSearchParams(location.search);
const brand = q.get("brand") ?? "orrery";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const files = [`${brand}.css`, `${brand}.system.css`].map(
  (f) => CSS[`../../tokens/generated/css/${f}`],
);
if (files.includes(undefined as never))
  throw new Error(`no brand called ${brand}`);
const style = document.createElement("style");
// The block that follows the system's mode is dropped, so ?theme= alone picks it.
style.textContent = files
  .join("\n")
  .replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, "");
document.head.prepend(style);
document.documentElement.dataset.theme = theme;

function Chat({ question, children }: { question: string; children: ReactNode }) {
  return (
    <main className="b-chat">
      <Thread.Root>
        <Message role="user">{question}</Message>
        <Message role="assistant" author="Tally" copyText="Copied">
          <Stack gap={20}>{children}</Stack>
        </Message>
      </Thread.Root>
      <Composer compact placeholder="Ask about your money" />
    </main>
  );
}

const ChatScreen = () => (
  <Chat question="How much did I spend on groceries in November?">
    <p>
      You spent $642.18 on groceries, $73 less than in October. Most of it went
      to three shops.
    </p>
    <Figure
      value={642.18}
      format={{ style: "currency", currency: "USD" }}
      label="Groceries in November"
      change={-0.102}
      changeTone="positive"
      changeLabel="vs October"
    />
    <RowList.Root aria-label="Where it went">
      <RowList.Row title="Marlow Market" secondary="9 visits" trailing="$311.40" />
      <RowList.Row title="Corner Greens" secondary="6 visits" trailing="$186.02" />
      <RowList.Row title="Day & Sons Bakery" secondary="11 visits" trailing="$144.76" />
    </RowList.Root>
    <Stack direction="row" gap={12}>
      <Button variant="primary">Set a budget</Button>
      <Button>Show October</Button>
    </Stack>
  </Chat>
);

const DataScreen = () => (
  <Chat question="Which invoices are late?">
    <h2>Two invoices are late</h2>
    <Table.Root aria-label="Late invoices">
      <Table.Head>
        <Table.Row>
          <Table.Header>Client</Table.Header>
          <Table.Header>Due</Table.Header>
          <Table.Header numeric>Amount</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        <Table.Row>
          <Table.Cell>Kiln & Co.</Table.Cell>
          <Table.Cell>Dec 12</Table.Cell>
          <Table.Cell numeric>$640.50</Table.Cell>
        </Table.Row>
        <Table.Row>
          <Table.Cell>Harbor Supply</Table.Cell>
          <Table.Cell>Dec 20</Table.Cell>
          <Table.Cell numeric>$2,315.25</Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table.Root>
    <BarChart
      data={[
        { month: "Oct", late: 1 },
        { month: "Nov", late: 4 },
        { month: "Dec", late: 2 },
      ]}
      x={(d) => d.month}
      y={(d) => d.late}
      highlight={2}
      summary="Late invoices by month: one in October, four in November, two in December."
    />
    <Card.Root>
      <Card.Header>
        <h3>Harbor Supply</h3>
      </Card.Header>
      <Card.Body>
        <DataList.Root>
          <DataList.Item label="Invoice" value="1040" />
          <DataList.Item label="Late by" value="8 days" />
          <DataList.Item label="Owed" value="$2,315.25" total />
        </DataList.Root>
      </Card.Body>
      <Card.Footer>
        <Button variant="primary">Send a reminder</Button>
        <Button>Open</Button>
      </Card.Footer>
    </Card.Root>
    <Steps.Root aria-label="What happens next">
      <Steps.Step status="done">Reminder written</Steps.Step>
      <Steps.Step status="current" detail="They get a copy of the invoice">
        Send it to Harbor Supply
      </Steps.Step>
      <Steps.Step status="todo">Check again on Friday</Steps.Step>
    </Steps.Root>
    <Callout tone="caution" title="One address bounced">
      <p>Kiln & Co. has no working email on file.</p>
    </Callout>
  </Chat>
);

const DIGESTS: Record<string, string> = {
  day: "Every morning",
  week: "Every Monday",
  never: "Never",
};

const SettingsScreen = () => (
  <AppShell
    sidebar={
      <Sidebar header="Tally">
        <NavList.Root aria-label="Main">
          <NavList.Item href="#account">Account</NavList.Item>
          <NavList.Item href="#notifications" current>
            Notifications
          </NavList.Item>
          <NavList.Item href="#billing">Billing</NavList.Item>
          <NavList.Item href="#people">People</NavList.Item>
        </NavList.Root>
      </Sidebar>
    }
  >
    <Page>
      <Tabs.Root defaultValue="you">
        <PageHeader
          size="l"
          title="Notifications"
          description="Choose what reaches you, and where."
          actions={
            <>
              <Button>Send a test</Button>
              <Button variant="primary">Save changes</Button>
            </>
          }
          tabs={
            <Tabs.List aria-label="Whose notifications">
              <Tabs.Tab value="you">For you</Tabs.Tab>
              <Tabs.Tab value="team">For the team</Tabs.Tab>
              <Tabs.Tab value="log">Sent</Tabs.Tab>
            </Tabs.List>
          }
        />
        <Tabs.Panel value="you">
          <Stack gap={32}>
            <Section title="Delivery" description="Where they go.">
              <Form.Row>
                <Field.Root>
                  <Field.Label>Email address</Field.Label>
                  <Input type="email" defaultValue="ana@tally.example" />
                </Field.Root>
                <Field.Root>
                  <Field.Label>Summary</Field.Label>
                  <Select.Root items={DIGESTS} defaultValue="week">
                    <Select.Trigger />
                    <Select.Popup>
                      {Object.entries(DIGESTS).map(([value, label]) => (
                        <Select.Item key={value} value={value}>
                          {label}
                        </Select.Item>
                      ))}
                    </Select.Popup>
                  </Select.Root>
                </Field.Root>
              </Form.Row>
              <Field.Root>
                <Field.Label>Send by</Field.Label>
                <Radio.Group defaultValue="both" orientation="horizontal">
                  <Radio.Item value="email">Email</Radio.Item>
                  <Radio.Item value="push">Push</Radio.Item>
                  <Radio.Item value="both">Both</Radio.Item>
                </Radio.Group>
              </Field.Root>
            </Section>
            <Section title="What reaches you" description="Security alerts always do.">
              <Card.Root>
                <Card.Header>
                  <h3>Money moving</h3>
                </Card.Header>
                <Card.Body>
                  <Field.Root>
                    <Field.Label>
                      <Switch defaultChecked />
                      Payments received
                    </Field.Label>
                    <Field.Description>As soon as one clears.</Field.Description>
                  </Field.Root>
                  <Field.Root>
                    <Field.Label>
                      <Switch />
                      Large purchases
                    </Field.Label>
                    <Field.Description>Anything over $500.</Field.Description>
                  </Field.Root>
                </Card.Body>
              </Card.Root>
            </Section>
            <Section title="Recent" description="The last three we sent.">
              <RowList.Root aria-label="Sent">
                <RowList.Row href="#1" title="Payment from Kiln & Co." secondary="Email and push" trailing="$640.50" meta="Today" />
                <RowList.Row href="#2" title="Weekly summary" secondary="Email" meta="Monday" />
                <RowList.Row href="#3" title="New sign-in" secondary="Push" meta="Dec 12" />
              </RowList.Root>
            </Section>
          </Stack>
        </Tabs.Panel>
      </Tabs.Root>
    </Page>
  </AppShell>
);

const SCREENS: Record<string, () => ReactNode> = {
  chat: ChatScreen,
  data: DataScreen,
  settings: SettingsScreen,
};
const Screen = SCREENS[q.get("screen") ?? "chat"];
document.title = `${brand}, ${q.get("screen") ?? "chat"}`;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Screen />
  </StrictMode>,
);
