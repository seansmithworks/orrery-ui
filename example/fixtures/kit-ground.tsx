// Fixture for example/kit/ground.kit.spec.ts: parts on a solid block of the brand's accent, in one brand and mode.
// ?brand=<name>&theme=<light|dark>&view=<block|states|floating>&on=<accent|page>. on=page stands the same parts on the page,
// which is what anything opened from the block is compared with. The brand's generated token CSS loads alone, with its
// prefers-color-scheme blocks dropped so data-theme picks the mode.
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import {
  Button,
  Callout,
  Card,
  Checkbox,
  Chip,
  Composer,
  Dialog,
  Field,
  IconButton,
  Input,
  Menu,
  NumberInput,
  Popover,
  Prose,
  Radio,
  RowList,
  Select,
  Switch,
  Table,
  Tabs,
  Text,
  Textarea,
  Toast,
  Tooltip,
} from "../../kit";
import { ActionBlock } from "../kit/ground-block";
import "../kit/ground-block.css";

// Vite's import.meta.glob (the example has no vite/client types).
declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string,
      options: { eager: true; query: string; import: string },
    ): Record<string, T>;
  }
}
const css = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});

const params = new URLSearchParams(location.search);
const brand = params.get("brand") ?? "orrery";
const view = params.get("view") ?? "block";
const ground = params.get("on") === "page" ? undefined : "accent";
const html = document.documentElement;
html.dataset.brand = brand;
html.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
/** A brand's CSS with the mode only where data-theme sets it. */
const brandCss = (name: string) =>
  [`${name}.css`, `${name}.system.css`]
    .map((f) =>
      css[`../../tokens/generated/css/${f}`].replace(
        /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
        "",
      ),
    )
    .join("\n");
const style = document.createElement("style");
style.textContent = brandCss(brand);
// ?inside=<brand>: a second brand, in a data-brand scope inside the block.
const inside = params.get("inside");
if (inside)
  style.textContent += brandCss(inside).replaceAll(
    ":root",
    `[data-testid="inside"]`,
  );
// ?root=body or html: the attribute sits there instead of on the page's <main>.
const root = params.get("root");
if (root) (root === "html" ? html : document.body).dataset.ground = "accent";
document.head.prepend(style);
document.body.style.margin = "0";
if (root !== "body") document.body.style.background = "var(--page)";

const TONES = ["muted", "positive", "caution", "negative"] as const;

/** A table with each status word on a row at rest and on a chosen one. */
function Rows() {
  return (
    <Table.Root aria-label="Arrivals">
      <Table.Head>
        <Table.Row>
          <Table.Header>Bay</Table.Header>
          <Table.Header>State</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {(["positive", "caution", "negative"] as const).flatMap((tone) =>
          [false, true].map((selected) => (
            <Table.Row key={`${tone} ${selected}`} selected={selected}>
              <Table.Cell>
                North <Text tone="muted">until seven</Text>
              </Table.Cell>
              <Table.Cell tone={tone}>Said</Table.Cell>
            </Table.Row>
          )),
        )}
      </Table.Body>
    </Table.Root>
  );
}

/** One of each control and state that draws its own color. data-case names it in a failure. */
function States() {
  const of = (name: string, children: ReactNode) => (
    <div data-case={name}>{children}</div>
  );
  return (
    <div className="ground-states">
      {of("text", <Text>The bay is clear.</Text>)}
      {of("quiet text", <Text tone="muted">Until seven.</Text>)}
      {of(
        "link",
        <Prose>
          <p>
            <a href="#plan">See the plan</a>
          </p>
        </Prose>,
      )}
      {of("bare link", <a href="#crew">See the crew</a>)}
      {of("primary", <Button variant="primary">Dock</Button>)}
      {of("secondary", <Button>Hold</Button>)}
      {of("quiet", <Button variant="quiet">Skip</Button>)}
      {of(
        "delete",
        <Button tone="negative" variant="quiet">
          Remove
        </Button>,
      )}
      {of("delete, filled", <Button tone="negative">Remove</Button>)}
      {of(
        "delete, sure",
        <Button tone="negative" variant="primary">
          Remove
        </Button>,
      )}
      {of("icon", <IconButton icon="bell" aria-label="Alerts" />)}
      {of("toggle on", <IconButton icon="bell" pressed aria-label="Muted" />)}
      {of(
        "toggle off",
        <IconButton
          icon="bell"
          variant="quiet"
          pressed={false}
          aria-label="Unmuted"
        />,
      )}
      {of("disabled", <Button disabled>Hold</Button>)}
      {of("chip on", <Chip selected>Near</Chip>)}
      {of("chip off", <Chip selected={false}>Far</Chip>)}
      {of(
        "field",
        <Field.Root>
          <Field.Label>Bay</Field.Label>
          <Input placeholder="North" />
          <Field.Description>Three are free.</Field.Description>
        </Field.Root>,
      )}
      {of(
        "field, wrong",
        <Field.Root invalid>
          <Field.Label>Bay</Field.Label>
          <Input defaultValue="West" />
          <Field.Error match>There is no west bay.</Field.Error>
        </Field.Root>,
      )}
      {of(
        "field, off",
        <Field.Root disabled>
          <Field.Label>Bay</Field.Label>
          <Input defaultValue="North" />
        </Field.Root>,
      )}
      {of("textarea", <Textarea aria-label="Note" placeholder="A note" />)}
      {of("number", <NumberInput aria-label="Crew" defaultValue={3} />)}
      {of(
        "select",
        <Select.Root items={{ north: "North", south: "South" }}>
          <Select.Trigger aria-label="Bay" placeholder="Pick a bay" />
          <Select.Popup>
            <Select.Item value="north">North</Select.Item>
            <Select.Item value="south">South</Select.Item>
          </Select.Popup>
        </Select.Root>,
      )}
      {of("checkbox off", <Checkbox aria-label="Off" />)}
      {of("checkbox on", <Checkbox defaultChecked aria-label="On" />)}
      {of("switch off", <Switch aria-label="Off" />)}
      {of("switch on", <Switch defaultChecked aria-label="On" />)}
      {of(
        "radio",
        <Radio.Group defaultValue="a" aria-label="Side">
          <Radio.Item value="a">Port</Radio.Item>
          <Radio.Item value="b">Starboard</Radio.Item>
        </Radio.Group>,
      )}
      {of(
        "tabs",
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="Days">
            <Tabs.Tab value="a">Today</Tabs.Tab>
            <Tabs.Tab value="b">Tomorrow</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">Two arrivals.</Tabs.Panel>
          <Tabs.Panel value="b">None.</Tabs.Panel>
        </Tabs.Root>,
      )}
      {of(
        "card",
        <Card.Root>
          <Card.Body>
            <Text>In a card.</Text>
            <Text tone="muted">Quiet, in a card.</Text>
            <Button>Hold</Button>
          </Card.Body>
        </Card.Root>,
      )}
      {of(
        "rows",
        <RowList.Root>
          <RowList.Row title="North bay" onClick={() => {}} />
        </RowList.Root>,
      )}
      {of(
        "toned rows",
        <RowList.Root>
          {TONES.flatMap((tone) =>
            [false, true].map((current) => (
              <RowList.Row
                key={`${tone} ${current}`}
                title={`Bay, ${tone}`}
                secondary="Until seven"
                trailing="Said"
                meta="6:40"
                tone={tone}
                current={current}
                onClick={() => {}}
              />
            )),
          )}
        </RowList.Root>,
      )}
      {of("table", <Rows />)}
      {of(
        "table in a card",
        <Card.Root>
          <Card.Body>
            <Rows />
          </Card.Body>
        </Card.Root>,
      )}
      {of(
        "callout",
        <Callout tone="caution">The bay closes at seven.</Callout>,
      )}
      {of("composer", <Composer onSend={() => {}} />)}
    </div>
  );
}

/** What is inside each floating part: enough parts to read every role, and a block of its own. */
function Inside({ nested }: { nested: string }) {
  return (
    <>
      <Text tone="muted">Quiet words.</Text>
      <a href="#more">A bare link</a>
      <Input aria-label="Name" placeholder="Name" />
      <Checkbox aria-label="Keep" defaultChecked />
      <Button variant="primary">Done</Button>
      <Button>Hold</Button>
      <Button variant="quiet" tone="negative">
        Remove
      </Button>
      <IconButton icon="bell" pressed aria-label="Muted" />
      <Card.Root>
        <Card.Body>In a card.</Card.Body>
      </Card.Root>
      <Callout tone="caution">The bay closes at seven.</Callout>
      <div data-ground="accent" data-nested={nested}>
        <Text>On a block of its own</Text>
        <Button variant="primary">Dock</Button>
        <Input aria-label="Bay" placeholder="Bay" />
        <Popover.Root>
          <Popover.Trigger>Deeper</Popover.Trigger>
          <Popover.Popup>
            <Popover.Title>Deeper</Popover.Title>
            <Button variant="primary">Deep</Button>
          </Popover.Popup>
        </Popover.Root>
      </div>
    </>
  );
}

/** Another brand's part of the page, in a scope of its own. */
function Inner({ brand }: { brand: string }) {
  return (
    <div
      data-brand={brand}
      data-theme={html.dataset.theme}
      data-testid="inside"
      style={{ backgroundColor: "var(--page)", color: "var(--text)" }}
    >
      <p>Words of its own</p>
      <Text tone="muted">Quiet words</Text>
      <a href="#more">A bare link</a>
      <Button variant="primary">Dock</Button>
      <Button>Hold</Button>
      <Button variant="quiet">Skip</Button>
      <Chip selected={false}>Far</Chip>
      <Input aria-label="Bay" placeholder="Bay" />
      <Callout tone="caution">The bay closes at seven.</Callout>
      <Rows />
    </div>
  );
}

function Floating() {
  return (
    <div className="ground-states">
      <Menu.Root>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup shadow="soft">
          <Menu.Item value="a">First</Menu.Item>
          <Menu.CheckboxItem value="b" defaultChecked>
            Second
          </Menu.CheckboxItem>
          <Menu.Item value="c" tone="negative">
            Remove
          </Menu.Item>
          <Menu.Sub>
            <Menu.SubTrigger>More</Menu.SubTrigger>
            <Menu.SubPopup>
              <Menu.Item value="d">Third</Menu.Item>
            </Menu.SubPopup>
          </Menu.Sub>
        </Menu.Popup>
      </Menu.Root>
      <Select.Root items={{ a: "One", b: "Two" }} defaultValue="a">
        <Select.Trigger aria-label="Select" />
        <Select.Popup>
          <Select.Item value="a">One</Select.Item>
          <Select.Item value="b">Two</Select.Item>
        </Select.Popup>
      </Select.Root>
      <Popover.Root>
        <Popover.Trigger>Popover</Popover.Trigger>
        <Popover.Popup>
          <Popover.Title>Popover</Popover.Title>
          <Inside nested="popover" />
        </Popover.Popup>
      </Popover.Root>
      <Dialog.Root>
        <Dialog.Trigger>Dialog</Dialog.Trigger>
        <Dialog.Popup>
          <Dialog.Title>Dialog</Dialog.Title>
          <Inside nested="dialog" />
        </Dialog.Popup>
      </Dialog.Root>
      <Tooltip.Root>
        <Tooltip.Trigger>Tooltip</Tooltip.Trigger>
        <Tooltip.Popup>What it does</Tooltip.Popup>
      </Tooltip.Root>
      <Button
        onClick={() =>
          Toast.show("Docked", {
            tone: "positive",
            description: "At the north bay.",
            action: { label: "Undo", onAction: () => {} },
          })
        }
      >
        Toast
      </Button>
      <Toast.Region />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main data-ground={ground} data-testid="ground" className="ground-page">
      {view === "states" ? (
        <States />
      ) : inside ? (
        <Inner brand={inside} />
      ) : view === "floating" ? (
        <Floating />
      ) : (
        <ActionBlock />
      )}
    </main>
  </StrictMode>,
);
