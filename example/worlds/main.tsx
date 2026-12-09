import { StrictMode, useId, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Button,
  Card,
  Checkbox,
  Dialog,
  Field,
  IconButton,
  Input,
  Menu,
  Popover,
  Radio,
  Select,
  Switch,
  Tabs,
  Tooltip,
} from "../../kit";
import "../../kit/kit.css";
import { HeldOpenFrame } from "../kit/held-open-frame";
import "../kit/specimen.css";
import "./worlds.css";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import launchCss from "../../tokens/generated/css/launch.css?raw";
import launchSystemCss from "../../tokens/generated/css/launch.system.css?raw";
import ledgerCss from "../../tokens/generated/css/ledger.css?raw";
import ledgerSystemCss from "../../tokens/generated/css/ledger.system.css?raw";
import consoleCss from "../../tokens/generated/css/console.css?raw";
import consoleSystemCss from "../../tokens/generated/css/console.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";

// Four worlds, each its own product screen. A screen renders from one markup whichever brand's
// token CSS is loaded: ?screen=<world>&brand=orrery is the BEFORE, &brand=<world> the AFTER. Nothing
// here styles a kit part, so any difference between the two comes from tokens. A look a brand cannot
// reach through its tokens is a finding in docs/plans/mold-break-audit.md, not an override.
const BRANDS: Record<string, readonly string[]> = {
  orrery: [orreryCss, orrerySystemCss],
  launch: [launchCss, launchSystemCss],
  ledger: [ledgerCss, ledgerSystemCss],
  console: [consoleCss, consoleSystemCss],
  riot: [riotCss, riotSystemCss],
};
const WORLDS = [
  { id: "launch", what: "marketing site: landing hero and pricing" },
  { id: "ledger", what: "fintech tool: accounts and transactions" },
  { id: "console", what: "dev tool: project settings and build log" },
  { id: "riot", what: "loud brutalist: a ticket drop" },
] as const;
type WorldId = (typeof WORLDS)[number]["id"];
const THEMES = ["light", "dark"] as const;

// The generated CSS sets every role on :root and follows the OS through a prefers-color-scheme block.
// The block is dropped so the page's data-theme alone picks the mode (as example/kit/scope.ts does).
function installTokens(files: readonly string[]) {
  const style = document.createElement("style");
  style.textContent = files
    .map((f) =>
      f.replace(
        /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
        "",
      ),
    )
    .join("\n");
  document.head.prepend(style);
}

function Glyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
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
const INFO = "M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14M10 9v5M10 6.5v.01";
const COPY = "M7 7h9v9H7zM4 13V4h9";

/** One open state, in its own document so its top-layer popup stays inside the frame. */
function Held({
  label,
  size,
  children,
}: {
  label: string;
  size: "xs" | "m" | "l" | "xl";
  children: (body: HTMLElement) => ReactNode;
}) {
  return (
    <figure className="w-held">
      <figcaption className="w-caption">{label}</figcaption>
      <HeldOpenFrame
        className={`w-frame w-frame--${size}`}
        bodyClassName="w-frame__body"
        title={`${label}, held open`}
        inert
      >
        {children}
      </HeldOpenFrame>
    </figure>
  );
}

function Shell({ children, open }: { children: ReactNode; open: ReactNode }) {
  return (
    <main className="w-world">
      <div className="w-screen">{children}</div>
      <aside className="w-open" aria-label="Open states">
        {open}
      </aside>
    </main>
  );
}

// ---- 1. Marketing site
const PLANS = [
  {
    id: "starter",
    name: "Starter",
    price: "$0",
    per: "for up to 3 people",
    points: ["Unlimited roadmaps", "Two integrations", "Community support"],
    cta: "Start free",
    primary: false,
  },
  {
    id: "team",
    name: "Team",
    price: "$12",
    per: "per seat, per month",
    points: [
      "Everything in Starter",
      "Planning cycles and goals",
      "Priority support",
    ],
    cta: "Try Team for 14 days",
    primary: true,
  },
  {
    id: "scale",
    name: "Scale",
    price: "$24",
    per: "per seat, per month",
    points: [
      "Everything in Team",
      "SSO and audit log",
      "A named success manager",
    ],
    cta: "Talk to sales",
    primary: false,
  },
];

function Launch() {
  return (
    <Shell
      open={
        <>
          <Held label="Tooltip" size="xs">
            {(body) => (
              <Tooltip.Root open>
                <Tooltip.Trigger
                  render={
                    <IconButton aria-label="About seats" variant="quiet">
                      <Glyph d={INFO} />
                    </IconButton>
                  }
                />
                <Tooltip.Popup container={body} side="right">
                  A seat is anyone who can edit.
                </Tooltip.Popup>
              </Tooltip.Root>
            )}
          </Held>
          <Held label="Popover" size="m">
            {(body) => (
              <Popover.Root open modal={false}>
                <Popover.Trigger variant="secondary">
                  Talk to sales
                </Popover.Trigger>
                <Popover.Popup container={body}>
                  <Popover.Title>Book a call</Popover.Title>
                  <Popover.Description>
                    Thirty minutes with someone who has rolled Northstar out to
                    400 people.
                  </Popover.Description>
                  <Popover.Close variant="primary">Pick a time</Popover.Close>
                </Popover.Popup>
              </Popover.Root>
            )}
          </Held>
        </>
      }
    >
      <nav className="w-nav" aria-label="Site">
        <span className="w-wordmark">Northstar</span>
        <Button variant="quiet">Product</Button>
        <Button variant="quiet">Pricing</Button>
        <Button variant="quiet">Customers</Button>
        <span className="w-grow" />
        <Button variant="quiet">Sign in</Button>
        <Button variant="primary">Start free</Button>
      </nav>
      <section className="w-hero">
        <h1 className="w-title">Ship the roadmap, not the status meeting.</h1>
        <p className="w-lead">
          Northstar turns every plan into a live page your whole company can
          read. Updates write themselves from the work.
        </p>
        <div className="w-signup">
          <Field.Root name="email">
            <Field.Label>Work email</Field.Label>
            <Input type="email" placeholder="you@company.com" />
          </Field.Root>
          <Button variant="primary">Start free</Button>
        </div>
        <p className="w-muted">Free for teams under 4. No card needed.</p>
      </section>
      <section className="w-pricing" aria-labelledby="pricing">
        <div className="w-pricing__head">
          <h2 id="pricing" className="w-heading">
            Pricing
          </h2>
          <Tabs.Root defaultValue="yearly">
            <Tabs.List aria-label="Billing period">
              <Tabs.Tab value="monthly">Monthly</Tabs.Tab>
              <Tabs.Tab value="yearly">Yearly, 2 months free</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        </div>
        <div className="w-plans">
          {PLANS.map((p) => (
            <Card.Root
              key={p.id}
              render={<article />}
              aria-labelledby={`plan-${p.id}`}
            >
              <Card.Header>
                <h3 id={`plan-${p.id}`}>{p.name}</h3>
                <span className="w-price">{p.price}</span>
                <span className="w-muted">{p.per}</span>
              </Card.Header>
              <Card.Body>
                <ul className="w-list">
                  {p.points.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Card.Body>
              <Card.Footer>
                <Button variant={p.primary ? "primary" : "secondary"}>
                  {p.cta}
                </Button>
              </Card.Footer>
            </Card.Root>
          ))}
        </div>
      </section>
    </Shell>
  );
}

// ---- 2. Fintech tool
const ACCOUNTS: Record<string, string> = {
  op: "Operating, 4821",
  pay: "Payroll, 1190",
  res: "Reserve, 7730",
};
const TXNS = [
  { d: "08 Dec", who: "Figma", cat: "Software", amt: "-1,440.00" },
  {
    d: "08 Dec",
    who: "Acme Retail Ltd",
    cat: "Invoice 2093",
    amt: "+18,250.00",
  },
  {
    d: "07 Dec",
    who: "Amazon Web Services",
    cat: "Infrastructure",
    amt: "-6,302.18",
  },
  { d: "06 Dec", who: "Gusto", cat: "Payroll", amt: "-31,900.00" },
  { d: "05 Dec", who: "Brightline Co", cat: "Invoice 2091", amt: "+4,800.00" },
  { d: "04 Dec", who: "WeWork", cat: "Rent", amt: "-1,660.00" },
];

function Ledger() {
  return (
    <Shell
      open={
        <>
          <Held label="Menu" size="l">
            {(body) => (
              <Menu.Root open modal={false}>
                <Menu.Trigger>Export</Menu.Trigger>
                <Menu.Popup container={body}>
                  <Menu.Item value="csv">Transactions as CSV</Menu.Item>
                  <Menu.Item value="pdf" shortcut="mod+p">
                    Statement as PDF
                  </Menu.Item>
                  <Menu.Separator />
                  <Menu.CheckboxItem value="sync" checked>
                    Sync to QuickBooks
                  </Menu.CheckboxItem>
                  <Menu.Item value="xero" disabled>
                    Sync to Xero
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Root>
            )}
          </Held>
          <Held label="Dialog" size="l">
            {(body) => (
              <Dialog.Root open modal={false}>
                <Dialog.Popup container={body}>
                  <Dialog.Header>
                    <Dialog.Title>Send $6,302.18?</Dialog.Title>
                    <Dialog.CloseIcon />
                  </Dialog.Header>
                  <Dialog.Description>
                    To Amazon Web Services from Operating, 4821. It arrives on
                    10 December.
                  </Dialog.Description>
                  <Dialog.Actions>
                    <Dialog.Close variant="secondary">Cancel</Dialog.Close>
                    <Dialog.Close variant="primary">Send payment</Dialog.Close>
                  </Dialog.Actions>
                </Dialog.Popup>
              </Dialog.Root>
            )}
          </Held>
        </>
      }
    >
      <header className="w-head">
        <div className="w-head__text">
          <h1 className="w-title">Accounts</h1>
          <p className="w-muted">Updated 2 minutes ago.</p>
        </div>
        <span className="w-grow" />
        <Field.Root name="account" className="w-inline">
          <Field.Label>Account</Field.Label>
          <Select.Root items={ACCOUNTS} defaultValue="op">
            <Select.Trigger />
            <Select.Popup>
              {Object.entries(ACCOUNTS).map(([v, l]) => (
                <Select.Item key={v} value={v}>
                  {l}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </Field.Root>
        <Menu.Root>
          <Menu.Trigger>Export</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item value="csv">Transactions as CSV</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Button variant="primary">Send payment</Button>
      </header>
      <div className="w-stats">
        {[
          ["Available", "284,120.45", "After pending payments"],
          ["Pending", "12,800.00", "3 payments clear by Friday"],
          ["Spent in December", "41,302.18", "18% under November"],
        ].map(([k, v, n]) => (
          <Card.Root key={k}>
            <Card.Header>
              <h2>{k}</h2>
            </Card.Header>
            <Card.Body>
              <data className="w-figure" value={v.replace(/,/g, "")}>
                ${v}
              </data>
              <span className="w-muted">{n}</span>
            </Card.Body>
          </Card.Root>
        ))}
      </div>
      <Tabs.Root defaultValue="all">
        <Tabs.List aria-label="Transactions">
          <Tabs.Tab value="all">All</Tabs.Tab>
          <Tabs.Tab value="in">Money in</Tabs.Tab>
          <Tabs.Tab value="out">Money out</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="all">
          <table className="w-table">
            <thead>
              <tr>
                <th aria-label="Select" />
                <th>Date</th>
                <th>Counterparty</th>
                <th>Category</th>
                <th className="w-num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {TXNS.map((t, i) => (
                <tr key={t.who}>
                  <td>
                    <Checkbox
                      aria-label={`Select ${t.who}`}
                      defaultChecked={i === 2}
                    />
                  </td>
                  <td>{t.d}</td>
                  <td>{t.who}</td>
                  <td className="w-muted">{t.cat}</td>
                  <td className="w-num">{t.amt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tabs.Panel>
        <Tabs.Panel value="in" />
        <Tabs.Panel value="out" />
      </Tabs.Root>
    </Shell>
  );
}

// ---- 3. Dev tool
const REGIONS: Record<string, string> = {
  fra1: "fra1, Frankfurt",
  iad1: "iad1, Washington",
  sfo1: "sfo1, San Francisco",
  hnd1: "hnd1, Tokyo",
  syd1: "syd1, Sydney",
};
const LOG = [
  ["12:04:01", "Cloning github.com/orbit/orbit-api (main, 3f9c2e1)"],
  ["12:04:03", "Restored build cache from 4 hours ago"],
  ["12:04:03", "Running pnpm install --frozen-lockfile"],
  ["12:04:11", "Packages: +412, done in 7.9s"],
  ["12:04:11", "Running pnpm build"],
  ["12:04:19", "tsc: 0 errors in 184 files"],
  ["12:04:24", "Bundled 3 functions, 1.2 MB"],
  ["12:04:26", "Deployed to fra1 in 25s"],
];

function Console() {
  return (
    <Shell
      open={
        <>
          <Held label="Select" size="l">
            {(body) => (
              <Select.Root
                items={REGIONS}
                defaultValue="fra1"
                open
                modal={false}
              >
                <Select.Trigger aria-label="Region" />
                <Select.Popup container={body}>
                  {Object.entries(REGIONS).map(([v, l]) => (
                    <Select.Item key={v} value={v}>
                      {l}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
            )}
          </Held>
          <Held label="Tooltip" size="xs">
            {(body) => (
              <Tooltip.Root open>
                <Tooltip.Trigger
                  render={
                    <IconButton aria-label="Copy log" variant="quiet">
                      <Glyph d={COPY} />
                    </IconButton>
                  }
                />
                <Tooltip.Popup container={body} side="right">
                  Copy log
                </Tooltip.Popup>
              </Tooltip.Root>
            )}
          </Held>
        </>
      }
    >
      <div className="w-app">
        <nav className="w-side" aria-label="Project">
          <Button variant="quiet">Overview</Button>
          <Button variant="quiet">Deployments</Button>
          <Button variant="quiet">Logs</Button>
          <Button variant="secondary">Settings</Button>
        </nav>
        <div className="w-screen">
          <header className="w-head__text">
            <h1 className="w-title">orbit-api</h1>
            <p className="w-muted">
              Project settings. Changes apply to the next deployment.
            </p>
          </header>
          <Tabs.Root defaultValue="build">
            <Tabs.List aria-label="Settings">
              <Tabs.Tab value="general">General</Tabs.Tab>
              <Tabs.Tab value="build">Build</Tabs.Tab>
              <Tabs.Tab value="env">Environment</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="build">
              <div className="w-split">
                <Card.Root render={<section />} aria-labelledby="build-title">
                  <Card.Header>
                    <h2 id="build-title">Build</h2>
                  </Card.Header>
                  <Card.Body>
                    <div className="w-pair">
                      <Field.Root name="cmd">
                        <Field.Label>Build command</Field.Label>
                        <Input defaultValue="pnpm build" />
                      </Field.Root>
                      <Field.Root name="out">
                        <Field.Label>Output directory</Field.Label>
                        <Input defaultValue="dist" />
                      </Field.Root>
                    </div>
                    <Field.Root>
                      <Field.Label>Node.js</Field.Label>
                      <Radio.Group name="node" defaultValue="22">
                        <Radio.Item value="20">20.x, maintenance</Radio.Item>
                        <Radio.Item value="22">22.x, active</Radio.Item>
                      </Radio.Group>
                    </Field.Root>
                    <Field.Root name="region">
                      <Field.Label>Function region</Field.Label>
                      <Select.Root items={REGIONS} defaultValue="fra1">
                        <Select.Trigger />
                        <Select.Popup>
                          {Object.entries(REGIONS).map(([v, l]) => (
                            <Select.Item key={v} value={v}>
                              {l}
                            </Select.Item>
                          ))}
                        </Select.Popup>
                      </Select.Root>
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>
                        <Switch name="preview" defaultChecked />
                        Deploy every branch as a preview
                      </Field.Label>
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>
                        <Switch name="cancel" />
                        Cancel builds a newer commit replaces
                      </Field.Label>
                    </Field.Root>
                  </Card.Body>
                  <Card.Footer>
                    <Button variant="quiet">Reset</Button>
                    <Button variant="primary">Save</Button>
                  </Card.Footer>
                </Card.Root>
                <Card.Root render={<section />} aria-labelledby="log-title">
                  <Card.Header>
                    <div className="w-row">
                      <h2 id="log-title">Last build</h2>
                      <span className="w-grow" />
                      <Tooltip.Root>
                        <Tooltip.Trigger
                          render={
                            <IconButton
                              aria-label="Copy log"
                              variant="quiet"
                              size="s"
                            >
                              <Glyph d={COPY} />
                            </IconButton>
                          }
                        />
                        <Tooltip.Popup>Copy log</Tooltip.Popup>
                      </Tooltip.Root>
                    </div>
                  </Card.Header>
                  <Card.Body>
                    <pre className="w-log">
                      {LOG.map(([t, l]) => (
                        <span key={t + l}>
                          <time>{t}</time> {l}
                          {"\n"}
                        </span>
                      ))}
                    </pre>
                  </Card.Body>
                </Card.Root>
              </div>
            </Tabs.Panel>
            <Tabs.Panel value="general" />
            <Tabs.Panel value="env" />
          </Tabs.Root>
        </div>
      </div>
    </Shell>
  );
}

// ---- 4. Loud brutalist
function Riot() {
  const titleId = useId();
  return (
    <Shell
      open={
        <>
          <Held label="Popover" size="m">
            {(body) => (
              <Popover.Root open modal={false}>
                <Popover.Trigger variant="secondary">
                  Share the drop
                </Popover.Trigger>
                <Popover.Popup container={body}>
                  <Popover.Title>Bring the crew</Popover.Title>
                  <Popover.Description>
                    Anyone with the link can claim one of the 40 tickets left.
                  </Popover.Description>
                  <Popover.Close variant="primary">Copy link</Popover.Close>
                </Popover.Popup>
              </Popover.Root>
            )}
          </Held>
          <Held label="Dialog" size="l">
            {(body) => (
              <Dialog.Root open modal={false}>
                <Dialog.Popup container={body}>
                  <Dialog.Header>
                    <Dialog.Title>You are in.</Dialog.Title>
                    <Dialog.CloseIcon />
                  </Dialog.Header>
                  <Dialog.Description>
                    Ticket 0417 is yours. The address arrives by text at 21:00
                    on Friday.
                  </Dialog.Description>
                  <Dialog.Actions>
                    <Dialog.Close variant="secondary">
                      Add to calendar
                    </Dialog.Close>
                    <Dialog.Close variant="primary">Done</Dialog.Close>
                  </Dialog.Actions>
                </Dialog.Popup>
              </Dialog.Root>
            )}
          </Held>
        </>
      }
    >
      <header className="w-head__text">
        <p className="w-muted">Friday 13 December, somewhere in Hackney</p>
        <h1 className="w-title">Drop 07: Night Market</h1>
        <p className="w-lead">
          Forty traders, one warehouse, no phones on the floor. 200 tickets,
          gone when they are gone.
        </p>
      </header>
      <div className="w-split">
        <Card.Root render={<section />} aria-labelledby={titleId}>
          <Card.Header>
            <h2 id={titleId}>Claim a ticket</h2>
            <span className="w-muted">40 of 200 left</span>
          </Card.Header>
          <Card.Body>
            <Field.Root>
              <Field.Label>Ticket</Field.Label>
              <Radio.Group name="tier" defaultValue="early">
                <Radio.Item value="general">General, £15</Radio.Item>
                <Radio.Item value="early">Early entry, £25</Radio.Item>
                <Radio.Item value="crew" disabled>
                  Crew, sold out
                </Radio.Item>
              </Radio.Group>
            </Field.Root>
            <Field.Root name="phone">
              <Field.Label>Mobile number</Field.Label>
              <Input defaultValue="07700 900417" />
              <Field.Description>
                The address comes by text. Nothing else does.
              </Field.Description>
            </Field.Root>
            <Field.Root>
              <Field.Label>
                <Checkbox name="rules" defaultChecked />I will keep my phone in
                my pocket
              </Field.Label>
            </Field.Root>
            <Field.Root>
              <Field.Label>
                <Switch name="plus" defaultChecked />
                Bring a plus one
              </Field.Label>
            </Field.Root>
          </Card.Body>
          <Card.Footer>
            <Popover.Root>
              <Popover.Trigger variant="secondary">
                Share the drop
              </Popover.Trigger>
              <Popover.Popup>
                <Popover.Title>Bring the crew</Popover.Title>
              </Popover.Popup>
            </Popover.Root>
            <Button variant="primary">Claim ticket</Button>
          </Card.Footer>
        </Card.Root>
        <Card.Root render={<section />} aria-labelledby="lineup">
          <Card.Header>
            <h2 id="lineup">Lineup</h2>
          </Card.Header>
          <Card.Body>
            <Tabs.Root defaultValue="early">
              <Tabs.List aria-label="Lineup">
                <Tabs.Tab value="early">20:00 to 23:00</Tabs.Tab>
                <Tabs.Tab value="late">23:00 to late</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="early">
                <ul className="w-list">
                  <li>Dumpling Union</li>
                  <li>Ferment Club</li>
                  <li>Second Hand Records</li>
                  <li>Neon Signs Repaired</li>
                </ul>
              </Tabs.Panel>
              <Tabs.Panel value="late" />
            </Tabs.Root>
          </Card.Body>
        </Card.Root>
      </div>
    </Shell>
  );
}

const SCREENS: Record<WorldId, () => ReactNode> = {
  launch: Launch,
  ledger: Ledger,
  console: Console,
  riot: Riot,
};

function Gallery({ sheet }: { sheet: boolean }) {
  return (
    <main className={sheet ? "g-page g-page--sheet" : "g-page"}>
      <header className="g-head">
        <h1 className="g-title">Worlds</h1>
        <p className="g-sub">
          Four screens on one kit. Each pair is the same markup: before in brand
          orrery, after in the world's own brand. Only the token CSS differs.
        </p>
      </header>
      {WORLDS.map((w) => (
        <section key={w.id} className="g-row" aria-label={w.id}>
          <h2 className="g-label">
            {w.id} <span className="g-breaks">{w.what}</span>
          </h2>
          <div className="g-frames">
            {THEMES.flatMap((t) =>
              (["orrery", w.id] as const).map((b) => (
                <figure key={t + b} className="g-cell">
                  <figcaption className="g-cap">
                    {b === "orrery" ? "before" : "after"}, {t}
                  </figcaption>
                  <div className="g-clip">
                    <iframe
                      className="g-frame"
                      title={`${w.id} in ${b}, ${t}`}
                      src={`?screen=${w.id}&brand=${b}&theme=${t}`}
                    />
                  </div>
                </figure>
              )),
            )}
          </div>
        </section>
      ))}
    </main>
  );
}

const params = new URLSearchParams(location.search);
const screen = WORLDS.find((w) => w.id === params.get("screen"))?.id;
const brand = screen
  ? params.get("brand") === "orrery"
    ? "orrery"
    : screen
  : "orrery";
const html = document.documentElement;
html.dataset.brand = brand;
html.dataset.theme =
  screen && params.get("theme") === "dark" ? "dark" : "light";
installTokens(BRANDS[brand]);
const Screen = screen ? SCREENS[screen] : null;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {Screen ? <Screen /> : <Gallery sheet={params.has("sheet")} />}
  </StrictMode>,
);
