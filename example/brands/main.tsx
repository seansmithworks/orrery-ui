// The same screens in every brand, from one markup: what a brand looks like is its token CSS and nothing here.
// ?screen=chat is a chat's answer, data the other parts an answer may draw, settings a settings page, controls every
// part that fills a control, each in its filled state, for the focus ring. ?title= is another page title for settings,
// and ?amount= another amount for chat.
// actions is two buttons side by side in every part that has a row for them, with ?words=long for labels wider than a
// phone; dialog, sheet and formdialog are open on one, and toast shows two. examples is every golden example of the kit.
// amounts is what Intl.NumberFormat writes for money across currencies and locales, in every kind of RowList, and figures
// is long numbers in boxes sized by their content, with ?size=m in the stat size alone.
// neighbors is short buttons and figures with units where something beside them wants the room.
// labels is a button of each length, with and without an icon, in every row the kit draws for buttons. heroes is large
// figures, numbers and words, bare and in a Card.
// ?brand= takes any folder in tokens/brands, ?theme= light or dark. Read by example/brands.spec.ts.
import { StrictMode, useEffect, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  AppShell,
  BarChart,
  Button,
  Callout,
  Card,
  Checkbox,
  Chip,
  Composer,
  DataList,
  Dialog,
  EmptyState,
  Field,
  Figure,
  Form,
  IconButton,
  Icon,
  Input,
  Menu,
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
  TabBar,
  Table,
  Tabs,
  Thread,
  Toast,
  Toolbar,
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
      value={Number(q.get("amount") ?? 642.18)}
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
          title={q.get("title") ?? "Notifications"}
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

const Tick = () => <Icon name="check" />;

const ControlsScreen = () => (
  <main>
    <Page>
      <Tabs.Root defaultValue="two">
        <Tabs.List aria-label="Views">
          <Tabs.Tab value="one">First</Tabs.Tab>
          <Tabs.Tab value="two">Open</Tabs.Tab>
          <Tabs.Tab value="three">Last</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>
      <Stack direction="row" gap={24}>
        <Button variant="primary">Save</Button>
        <Button>Open</Button>
        <Button variant="quiet">Skip</Button>
        <Button variant="primary" tone="negative">
          Delete
        </Button>
        <IconButton aria-label="Pin" pressed>
          <Tick />
        </IconButton>
      </Stack>
      <Toolbar.Root aria-label="Text">
        <Toolbar.Item render={<IconButton aria-label="Bold" variant="quiet" pressed><Tick /></IconButton>} />
        <Toolbar.Item render={<IconButton aria-label="Italic" variant="quiet" pressed={false}><Tick /></IconButton>} />
      </Toolbar.Root>
      <Stack direction="row" gap={24}>
        <Chip defaultSelected>Paid</Chip>
        <Chip defaultSelected={false}>Late</Chip>
        <Checkbox defaultChecked aria-label="Agree" />
        <Switch defaultChecked aria-label="Alerts" />
        <Radio.Group defaultValue="a" aria-label="Size">
          <Radio.Item value="a">Small</Radio.Item>
        </Radio.Group>
      </Stack>
      <Stack direction="row" gap={24}>
        <Input aria-label="Name" defaultValue="Ana" />
        <Select.Root items={DIGESTS} defaultValue="week">
          <Select.Trigger aria-label="Summary" />
          <Select.Popup>
            {Object.entries(DIGESTS).map(([value, label]) => (
              <Select.Item key={value} value={value}>
                {label}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
        <Menu.Root>
          <Menu.Trigger>More</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item value="rename">Rename</Menu.Item>
            <Menu.Item value="copy">Copy</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Stack>
      <NavList.Root aria-label="Pages">
        <NavList.Item href="#one">Account</NavList.Item>
        <NavList.Item href="#two" current>
          Billing
        </NavList.Item>
      </NavList.Root>
      <RowList.Root aria-label="Accounts">
        <RowList.Row href="#a" title="Checking" trailing="$640.50" />
        <RowList.Row href="#b" title="Savings" trailing="$2,315.25" current />
      </RowList.Root>
      <Table.Root aria-label="Invoices">
        <Table.Head>
          <Table.Row>
            <Table.Header sort="ascending" onSort={() => {}}>
              Client
            </Table.Header>
            <Table.Header numeric sort="none" onSort={() => {}}>
              Amount
            </Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          <Table.Row>
            <Table.Cell>Harbor Supply</Table.Cell>
            <Table.Cell numeric>$2,315.25</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
      <Composer compact placeholder="Ask about your money" />
      <TabBar.Root aria-label="App">
        <TabBar.Item href="#home" icon={<Tick />}>
          Home
        </TabBar.Item>
        <TabBar.Item href="#money" icon={<Tick />} current>
          Money
        </TabBar.Item>
      </TabBar.Root>
    </Page>
  </main>
);

const [DISCARD, SAVE] =
  q.get("words") === "long"
    ? ["Discard every change you have not saved", "Save the changes and tell everyone on the team"]
    : ["Discard edits", "Save changes"];
const pair = (
  <>
    <Button>{DISCARD}</Button>
    <Button variant="primary">{SAVE}</Button>
  </>
);

// A Stack is a layout and no row for buttons: one longer than it keeps to a line there, so it has no long case.
const stacked = q.get("words") !== "long" && (
  <Stack direction="row" gap={16}>
    {pair}
  </Stack>
);

const ActionsScreen = () => (
  <main>
    <Page>
      <PageHeader title="Notes" description="Two of them." actions={pair} />
      <PageHeader title="Notes" actions={pair} />
      <Section title="Notes" actions={pair}>
        <Card.Root>
          <Card.Body>
            <p>Not saved yet.</p>
          </Card.Body>
          <Card.Footer>{pair}</Card.Footer>
        </Card.Root>
        {stacked && <Callout tone="caution" title="Not saved yet">{stacked}</Callout>}
        <Callout title="Not saved yet">
          <Button>{SAVE}</Button>
        </Callout>
        <EmptyState kind="first" title="No notes" actions={pair} />
        {stacked}
        <Form.Root>
          <Form.Actions>{pair}</Form.Actions>
        </Form.Root>
      </Section>
    </Page>
  </main>
);

const dialog = (narrow: "sheet" | undefined, form: boolean) => () => (
  <main>
    <p>Not saved yet.</p>
    <Dialog.Root defaultOpen>
      <Dialog.Popup narrow={narrow}>
        <Dialog.Header>
          <Dialog.Title>Leave without saving?</Dialog.Title>
        </Dialog.Header>
        {form ? (
          <Form.Root>
            <Form.Actions>{pair}</Form.Actions>
          </Form.Root>
        ) : (
          <Dialog.Actions>{pair}</Dialog.Actions>
        )}
      </Dialog.Popup>
    </Dialog.Root>
  </main>
);

const ToastScreen = () => {
  useEffect(() => {
    for (const label of [DISCARD, SAVE])
      Toast.show("Two notes are not saved", {
        id: label,
        action: { label, onAction: () => {} },
      });
  }, []);
  return (
    <main>
      <p>Not saved yet.</p>
      <Toast.Region />
    </main>
  );
};

const EXAMPLES = Object.entries(
  import.meta.glob<{ default: ComponentType }>("../../kit/**/*.example.tsx", {
    eager: true,
  }),
);
const ExamplesScreen = () => (
  <main>
    <Page>
      {EXAMPLES.map(([file, { default: Example }]) => (
        <section key={file} data-example={file.replace("../../", "")}>
          <Example />
        </section>
      ))}
    </Page>
  </main>
);

const money = (value: number, currency: string, locale: string, options: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat(locale, { style: "currency", currency, ...options }).format(value);
const AMOUNTS = [
  money(48312.07, "CAD", "en-US"),
  money(248312.07, "CAD", "en-US"),
  money(-248312.07, "CAD", "en-US", { currencySign: "accounting" }),
  money(1280000, "AUD", "en-US"),
  money(-1248312.07, "HKD", "en-US"),
  money(1248312.07, "NZD", "en-US"),
  money(1248312.07, "USD", "en-CA"),
  money(1200, "CHF", "en-US"),
  money(-1248312.07, "CHF", "de-CH"),
  money(1248312.07, "USD", "en-US", { currencyDisplay: "code" }),
  money(1248312.07, "EUR", "de-DE"),
  money(-1248312.07, "EUR", "fr-FR"),
  money(1248312.07, "SEK", "sv-SE"),
  money(1248312.07, "PLN", "pl-PL"),
  money(1248312.07, "BRL", "pt-BR"),
  money(1248312.07, "INR", "hi-IN"),
  money(1248312, "JPY", "ja-JP"),
  money(1248312, "XOF", "fr-FR"),
  money(1248312.07, "AED", "ar-AE"),
  money(1248312.07, "ILS", "he-IL"),
  "CHF 1,200.00",
  "1,248,312.07 USD",
  new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 }).format(-0.482),
];
const amounts = (size: "m" | "l", sign: boolean) => (
  <RowList.Root size={size} aria-label={`Size ${size}${sign ? ", with signs" : ""}`}>
    {AMOUNTS.map((a) => (
      <RowList.Row key={a} href="#a" title="Payment from Kiln and Co." secondary="Email and push" trailing={sign ? <><Icon name="check" />{a}</> : a} />
    ))}
  </RowList.Root>
);
const AmountsScreen = () => (
  <main>
    <Page>
      {(["m", "l"] as const).flatMap((size) =>
        [false, true].map((sign) => (
          <Stack key={`${size} ${sign}`}>
            {amounts(size, sign)}
            <Card.Root>
              <Card.Body>{amounts(size, sign)}</Card.Body>
            </Card.Root>
          </Stack>
        )),
      )}
    </Page>
  </main>
);

const FIGURES = [
  { value: 48312.07, format: { style: "currency", currency: "USD" } },
  { value: 1248312.07, format: { style: "currency", currency: "USD" } },
  { value: 1248312.07, format: { style: "currency", currency: "CAD" } },
  { value: 248312, unit: "km" },
] as const;
const sizes = q.get("size") === "m" ? (["m"] as const) : (["m", "l"] as const);
const FiguresScreen = () => (
  <main>
    <Page>
      {sizes.flatMap((size) =>
        FIGURES.map((f, i) => (
          <div key={`${size}${i}`}>
            <div style={{ width: "fit-content" }}>
              <Figure {...f} size={size} label="Balance" />
            </div>
            <Figure {...f} size={size} label="Balance" />
          </div>
        )),
      )}
    </Page>
  </main>
);

const SENTENCE = "Two of the ten seats are not in use this month, so look at who has one.";
/** Something beside a sentence that wants the whole line. */
const Beside = ({ kind, children }: { kind: string; children: ReactNode }) => (
  <div data-kind={kind} style={{ display: "flex", gap: 16 }}>
    <p>{SENTENCE}</p>
    <div>{children}</div>
  </div>
);
const UNITS = [
  [248312, "requests per second"],
  [1248031, "active users"],
  [12480312, "requests"],
  [12480312, "ms"],
  [312, "requests per second"],
  [312, "ms"],
] as const;
const NeighborsScreen = () => (
  <main>
    <Page>
      <Beside kind="stack">
        <Stack>
          <Button>Cancel</Button>
          <Button variant="primary">Save changes</Button>
        </Stack>
      </Beside>
      <div data-kind="stack itself" style={{ display: "flex", gap: 16 }}>
        <p>{SENTENCE}</p>
        <Stack>
          <Button>Cancel</Button>
          <Button size="s">Edit</Button>
        </Stack>
      </div>
      <Beside kind="row">
        <Stack direction="row" gap={12}>
          <Button>Cancel</Button>
          <Button size="s">Edit</Button>
        </Stack>
      </Beside>
      <Beside kind="card">
        <Card.Root>
          <Card.Footer>
            <Button>Cancel</Button>
            <Button size="s">Save all</Button>
          </Card.Footer>
        </Card.Root>
      </Beside>
      <div data-kind="empty" style={{ width: 160 }}>
        <EmptyState kind="error" title="No notes" actions={<Button size="s">Save all</Button>} />
      </div>
      <Beside kind="callout">
        <Callout title="Not saved">
          <Button>Cancel</Button>
          <Button size="s">Save all</Button>
        </Callout>
      </Beside>
      <Table.Root aria-label="Seats">
        <Table.Head>
          <Table.Row>
            <Table.Header>Customer</Table.Header>
            <Table.Header>Plan</Table.Header>
            <Table.Header>Seat</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          <Table.Row>
            <Table.Cell>Marlow Market and Delicatessen</Table.Cell>
            <Table.Cell>Quarterly, by invoice</Table.Cell>
            <Table.Cell>
              <Stack direction="row">
                <Button size="s">Assign</Button>
              </Stack>
            </Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
      {sizes.flatMap((size) =>
        UNITS.map(([value, unit]) => {
          const figure = <Figure size={size} value={value} unit={unit} label="Label" />;
          return (
            <Stack key={`${size}${value}${unit}`}>
              <div data-figure="bare">{figure}</div>
              <div data-figure="fit" style={{ width: "fit-content" }}>
                {figure}
              </div>
              <Card.Root>
                <Card.Body>
                  <div data-figure="card">{figure}</div>
                </Card.Body>
              </Card.Root>
            </Stack>
          );
        }),
      )}
    </Page>
  </main>
);

const LABELS: [string, ReactNode][] = [
  ["6", "Cancel"],
  ["12", "Save changes"],
  ["16", "Add team members"],
  ["16 more", "Manage workspace"],
  ["17", "Download receipts"],
  ["30", "Send reminders to every client"],
  ["bold", <>Delete <strong>Northwind Traders</strong> invoice</>],
];
const LabelsScreen = () => {
  useEffect(() => {
    for (const [id, label] of LABELS)
      if (typeof label === "string")
        Toast.show("Two notes are not saved", { id, action: { label, onAction: () => {} } });
  }, []);
  return (
    <main>
      <Page>
        {LABELS.flatMap(([id, label]) =>
          [false, true].map((icon) => {
            const words = icon ? <><Icon name="check" />{label}</> : label;
            const one = <Button>{words}</Button>;
            const two = <>{one}<Button variant="primary">{words}</Button></>;
            return (
              <div key={`${id}${icon}`}>
                <PageHeader title="Notes" actions={two} />
                <Section title="Notes" actions={two}>
                  <p>Not saved yet.</p>
                </Section>
                <EmptyState kind="first" title="No notes" actions={two} />
                <Callout title="Not saved yet">{one}</Callout>
                <Dialog.Actions>{two}</Dialog.Actions>
                <Form.Root>
                  <Form.Actions>{two}</Form.Actions>
                </Form.Root>
                <Card.Root>
                  <Card.Body>
                    <Callout title="Not saved yet">{one}</Callout>
                    <EmptyState kind="first" title="No notes" actions={two} />
                  </Card.Body>
                  <Card.Footer>{two}</Card.Footer>
                </Card.Root>
              </div>
            );
          }),
        )}
        <Toast.Region />
      </Page>
    </main>
  );
};

const HEROES: ComponentProps<typeof Figure>[] = [
  { value: 48312.07, format: { style: "currency", currency: "USD" } },
  { value: 1248312.07, format: { style: "currency", currency: "USD" } },
  { value: 1248312.07, format: { style: "currency", currency: "CAD" } },
  { value: 12480312, unit: "requests" },
  { value: 248312, unit: "requests per second" },
  { value: "Waiting for first deploy" },
  { value: "December 28, 2026" },
];
const HeroesScreen = () => {
  const all = (["m", "l"] as const).flatMap((size) =>
    HEROES.map((f) => (
      <div key={size + f.value + f.format?.currency + f.unit} data-hero={size}>
        <Figure {...f} size={size} label="Label" />
      </div>
    )),
  );
  return (
    <main>
      <Page>
        <div>{all}</div>
        <Card.Root>
          <Card.Body>{all}</Card.Body>
        </Card.Root>
      </Page>
    </main>
  );
};

const SCREENS: Record<string, () => ReactNode> = {
  chat: ChatScreen,
  data: DataScreen,
  settings: SettingsScreen,
  controls: ControlsScreen,
  actions: ActionsScreen,
  dialog: dialog(undefined, false),
  sheet: dialog("sheet", false),
  formdialog: dialog(undefined, true),
  toast: ToastScreen,
  examples: ExamplesScreen,
  amounts: AmountsScreen,
  figures: FiguresScreen,
  neighbors: NeighborsScreen,
  labels: LabelsScreen,
  heroes: HeroesScreen,
};
const Screen = SCREENS[q.get("screen") ?? "chat"];
document.title = `${brand}, ${q.get("screen") ?? "chat"}`;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Screen />
  </StrictMode>,
);
