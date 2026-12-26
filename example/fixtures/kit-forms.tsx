// Fixture for example/kit/form.kit.spec.ts, checkboxgroup.kit.spec.ts and searchfield.kit.spec.ts: the three parts on a
// page and inside a Dialog, a Popover, a Card and a Panel, in one brand and mode.
// ?brand=<name>&theme=<light|dark>&dir=<ltr|rtl>&view=<settings|form|served|places|dialogs|sized|group|search>. The brand's generated token CSS
// loads alone, with its prefers-color-scheme block dropped so data-theme picks the mode.
import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import {
  Button,
  Card,
  CheckboxGroup,
  Dialog,
  Field,
  Form,
  Input,
  Page,
  PageHeader,
  Panel,
  Popover,
  Radio,
  SearchField,
  Select,
} from "../../kit";
import NotificationSettings from "../../kit/form/Form.example";
import FindCrew from "../../kit/searchfield/SearchField.example";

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
const html = document.documentElement;
html.dataset.brand = brand;
html.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
html.dir = params.get("dir") === "rtl" ? "rtl" : "ltr";
const style = document.createElement("style");
style.textContent = [`${brand}.css`, `${brand}.system.css`]
  .map((f) =>
    css[`../../tokens/generated/css/${f}`].replace(
      /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
      "",
    ),
  )
  .join("\n");
document.head.prepend(style);
document.body.style.margin = "0";
document.body.style.background = "var(--page)";

// Every submit a handler was given, as its entries, for the specs to read.
const submits: string[][][] = [];
Object.assign(window, { submits });
const record = (form: HTMLFormElement) =>
  submits.push([...new FormData(form)].map(([k, v]) => [k, String(v)]));

const LONG = "Änderungen an den Benachrichtigungseinstellungen speichern";
const DELETE = "Benachrichtigungen unwiderruflich löschen";
const WORD = "Benachrichtigungseinstellungsaktualisierungstag";
const PLAN = { basic: "Basic", pro: "Pro" };

/** One required field of each kind. &blank=<name> leaves only that one unanswered. */
function Required({ blank }: { blank: string }) {
  const [status, setStatus] = useState("");
  const on = (name: string) => blank !== name && blank !== "all";
  return (
    <Form.Root
      data-testid="required"
      onSubmit={async (event) => {
        event.preventDefault();
        record(event.currentTarget);
        setStatus("Saved.");
      }}
      onReset={() => setStatus("")}
    >
      <Field.Root name="email">
        <Field.Label>Email</Field.Label>
        <Input
          type="email"
          required
          defaultValue={on("email") ? "ana@orbitlab.co" : ""}
        />
        <Field.Error match="valueMissing">Enter your email address.</Field.Error>
        <Field.Error match="typeMismatch">Enter a full address.</Field.Error>
      </Field.Root>
      <Field.Root>
        <Field.Label>Send me</Field.Label>
        <CheckboxGroup.Root
          name="topics"
          required
          allValues={["replies", "summary", "news"]}
          defaultValue={on("topics") ? ["replies", "news"] : []}
        >
          <CheckboxGroup.All>Everything</CheckboxGroup.All>
          <CheckboxGroup.Item value="replies">Replies</CheckboxGroup.Item>
          <CheckboxGroup.Item value="summary">Weekly summary</CheckboxGroup.Item>
          <CheckboxGroup.Item value="news">Product news</CheckboxGroup.Item>
        </CheckboxGroup.Root>
        <Field.Error match="valueMissing">Choose at least one.</Field.Error>
      </Field.Root>
      <Field.Root>
        <Field.Label>How often</Field.Label>
        <Radio.Group
          name="often"
          required
          defaultValue={on("often") ? "daily" : undefined}
        >
          <Radio.Item value="daily">Every day</Radio.Item>
          <Radio.Item value="weekly">Every week</Radio.Item>
        </Radio.Group>
        <Field.Error match="valueMissing">Choose how often.</Field.Error>
      </Field.Root>
      <Field.Root name="plan">
        <Field.Label>Plan</Field.Label>
        <Select.Root
          items={PLAN}
          required
          defaultValue={on("plan") ? "basic" : undefined}
        >
          <Select.Trigger placeholder="Choose a plan" />
          <Select.Popup>
            <Select.Item value="basic">Basic</Select.Item>
            <Select.Item value="pro">Pro</Select.Item>
          </Select.Popup>
        </Select.Root>
        <Field.Error match="valueMissing">Choose a plan.</Field.Error>
      </Field.Root>
      <Form.Actions>
        <Button variant="primary" type="submit">
          Save
        </Button>
        <Button type="reset">Reset</Button>
      </Form.Actions>
      <Form.Status tone="positive">{status}</Form.Status>
    </Form.Root>
  );
}

type Answer = { status?: string; bad?: string };
/**
 * A form whose server is the spec: window.answer({ status, bad }) ends the wait. bad names the field it refuses, and
 * window.push does the same with no submit. &how= is what the handler tells the form: both (default), a promise, the
 * button's loading, loading set a moment late, or none.
 */
function Served() {
  const how = params.get("how") ?? "both";
  const [sending, setSending] = useState(false);
  const [answer, setAnswer] = useState<Answer>({});
  const refused = (name: string) => answer.bad === name || undefined;
  Object.assign(window, { push: setAnswer });
  const send = async () => {
    if (how === "both" || how === "loading") setSending(true);
    if (how === "late") setTimeout(() => setSending(true));
    const next = await new Promise<Answer>((resolve) =>
      Object.assign(window, { answer: resolve }),
    );
    setSending(false);
    setAnswer(next);
  };
  return (
    <Form.Root
      data-testid="served"
      onSubmit={(event) => {
        event.preventDefault();
        record(event.currentTarget);
        const sent = send();
        return how === "both" || how === "promise" ? sent : undefined;
      }}
    >
      <Field.Root name="callsign" invalid={refused("callsign")}>
        <Field.Label>Call sign</Field.Label>
        <Input defaultValue="Kestrel" />
        <Field.Error match={!!refused("callsign")}>That one is taken.</Field.Error>
      </Field.Root>
      <Field.Root invalid={refused("crew")}>
        <Field.Label>Crew</Field.Label>
        <CheckboxGroup.Root
          name="crew"
          defaultValue={["ada"]}
          allValues={["ada", "ben"]}
        >
          <CheckboxGroup.All>Everyone</CheckboxGroup.All>
          <CheckboxGroup.Item value="ada" disabled>
            Ada
          </CheckboxGroup.Item>
          <CheckboxGroup.Item value="ben">Ben</CheckboxGroup.Item>
        </CheckboxGroup.Root>
        <Field.Error match={!!refused("crew")}>Ben has to come too.</Field.Error>
      </Field.Root>
      <Field.Root invalid={refused("seat")}>
        <Field.Label>Seat</Field.Label>
        <Radio.Group name="seat" defaultValue="left">
          <Radio.Item value="right">Right</Radio.Item>
          <Radio.Item value="left">Left</Radio.Item>
        </Radio.Group>
        <Field.Error match={!!refused("seat")}>That seat is gone.</Field.Error>
      </Field.Root>
      <Field.Root name="berth" invalid={refused("berth")}>
        <Field.Label>Berth</Field.Label>
        <Select.Root items={PLAN} defaultValue="basic">
          <Select.Trigger />
          <Select.Popup>
            <Select.Item value="basic">Basic</Select.Item>
            <Select.Item value="pro">Pro</Select.Item>
          </Select.Popup>
        </Select.Root>
        <Field.Error match={!!refused("berth")}>No berths left.</Field.Error>
      </Field.Root>
      <Form.Actions>
        <Button variant="primary" type="submit" loading={sending}>
          Board
        </Button>
        <Button type="submit" name="draft" value="yes">
          Save draft
        </Button>
      </Form.Actions>
      <Form.Status tone={answer.bad ? "negative" : "positive"}>
        {answer.status}
      </Form.Status>
    </Form.Root>
  );
}

function Rename({ id, dialog = false }: { id: string; dialog?: boolean }) {
  const [status, setStatus] = useState("");
  const buttons = [
    <Button key="rename" variant="primary" type="submit">
      Rename
    </Button>,
    <Button key="cancel">Cancel</Button>,
    <Button key="delete" variant="quiet" tone="negative">
      Delete
    </Button>,
  ];
  return (
    <Form.Root
      data-testid={id}
      onSubmit={(event) => {
        event.preventDefault();
        record(event.currentTarget);
        setStatus("Renamed.");
      }}
    >
      {dialog && <SearchField label="Search orbits" name="q" />}
      <Field.Root name="name">
        <Field.Label>Name</Field.Label>
        <Input required defaultValue="Orbit 7" />
        <Field.Error match="valueMissing">Enter a name.</Field.Error>
      </Field.Root>
      <Form.Actions>{dialog ? buttons.reverse() : buttons}</Form.Actions>
      <Form.Status tone="positive">{status}</Form.Status>
    </Form.Root>
  );
}

function Places() {
  return (
    <Stackish>
      <Card.Root data-place="card">
        <Card.Header>
          <h2>Rename orbit</h2>
        </Card.Header>
        <Rename id="in-card" />
      </Card.Root>
      <div style={{ width: 320, maxWidth: "100%" }}>
        <Card.Root data-place="narrow-card">
          <Rename id="in-narrow-card" />
        </Card.Root>
      </div>
      <Panel data-place="panel">
        <Rename id="in-panel" />
      </Panel>
      {/* A form around a dialog that holds another form: React passes the inner submit on to this one. */}
      <Form.Root
        data-testid="outer"
        onSubmit={(event) => {
          event.preventDefault();
          submits.push([["outer", "yes"]]);
        }}
      >
        <Dialog.Root>
          <Dialog.Trigger>Open dialog</Dialog.Trigger>
          <Dialog.Popup>
            <Dialog.Header>
              <Dialog.Title>Rename orbit</Dialog.Title>
              <Dialog.CloseIcon />
            </Dialog.Header>
            <Rename id="in-dialog" dialog />
          </Dialog.Popup>
        </Dialog.Root>
        <Popover.Root>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Popup>
            <Popover.Title>Find an orbit</Popover.Title>
            <SearchField label="Search orbits" hideLabel size="s" />
          </Popover.Popup>
        </Popover.Root>
      </Form.Root>
    </Stackish>
  );
}

/** The same dialog twice, its buttons once in Form.Actions and once in Dialog.Actions. &narrow=sheet, &long=1. */
function Dialogs() {
  const narrow = params.get("narrow") === "sheet" ? "sheet" : "center";
  const long = params.has("long");
  const field = (
    <Field.Root>
      <Field.Label>Name</Field.Label>
      <Input defaultValue="Orbit 7" />
    </Field.Root>
  );
  const buttons = (
    <>
      <Button>{long ? "Discard every change" : "Cancel"}</Button>
      <Button variant="primary" type="submit">
        {long ? "Rename this orbit" : "Rename"}
      </Button>
    </>
  );
  const dialog = (name: string, body: ReactNode) => (
    <Dialog.Root>
      <Dialog.Trigger>{name}</Dialog.Trigger>
      <Dialog.Popup narrow={narrow}>
        <Dialog.Header>
          <Dialog.Title>Rename orbit</Dialog.Title>
        </Dialog.Header>
        {body}
      </Dialog.Popup>
    </Dialog.Root>
  );
  return (
    <Stackish>
      {dialog(
        "Open form",
        <Form.Root>
          {field}
          <Form.Actions>{buttons}</Form.Actions>
          <Form.Status />
        </Form.Root>,
      )}
      {dialog(
        "Open plain",
        <>
          {field}
          <Dialog.Actions>{buttons}</Dialog.Actions>
        </>,
      )}
    </Stackish>
  );
}

const Stackish = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      gap: "var(--space-48)",
    }}
  >
    {children}
  </div>
);

/** Parents that size a form by what is in it. */
function Sized() {
  const boxes: Record<string, [React.CSSProperties, React.CSSProperties]> = {
    "inline-block": [{}, { display: "inline-block", maxWidth: "100%" }],
    "flex item": [{ display: "flex" }, { minWidth: 0 }],
    "centered column": [
      { display: "flex", flexDirection: "column", alignItems: "center" },
      { maxWidth: "100%" },
    ],
    "auto column": [
      { display: "grid", gridTemplateColumns: "auto auto", justifyContent: "start" },
      { minWidth: 0 },
    ],
    float: [{ display: "flow-root" }, { float: "left", maxWidth: "100%" }],
  };
  return (
    <Stackish>
      {Object.entries(boxes).map(([name, [outer, inner]]) => (
        <div key={name} style={outer}>
          <div data-sized={name} style={inner}>
            <Rename id={`sized-${name}`} />
          </div>
        </div>
      ))}
      {/* The form is itself the flex item and the grid item. */}
      <div style={{ display: "flex" }} data-sized="bare flex item">
        <Rename id="sized-bare-flex" />
      </div>
      <div
        style={{ display: "grid", gridTemplateColumns: "auto", justifyItems: "start" }}
        data-sized="bare grid item"
      >
        <Rename id="sized-bare-grid" />
      </div>
      <Form.Root data-testid="long">
        <Field.Root name="c">
          <Field.Label>{WORD}</Field.Label>
          <Input />
        </Field.Root>
        <Form.Row>
          <Field.Root name="a">
            <Field.Label>Von</Field.Label>
            <Input />
          </Field.Root>
          <Field.Root name="b">
            <Field.Label>Bis</Field.Label>
            <Input />
          </Field.Root>
        </Form.Row>
        <Form.Actions>
          <Button variant="primary" type="submit">
            {LONG}
          </Button>
          <Button>Verwerfen</Button>
          <Button tone="negative">{DELETE}</Button>
        </Form.Actions>
        <Form.Status tone="negative">
          Die Einstellungen konnten nicht gespeichert werden. Prüfe deine
          Verbindung.
        </Form.Status>
      </Form.Root>
    </Stackish>
  );
}

const DAYS = ["mon", "tue", "wed"];
function Groups() {
  const [picked, setPicked] = useState<string[]>(["tue"]);
  return (
    <Form.Root
      data-testid="groups"
      onSubmit={(event) => {
        event.preventDefault();
        record(event.currentTarget);
      }}
    >
      <Field.Root>
        <Field.Label>Days</Field.Label>
        <CheckboxGroup.Root
          data-testid="days"
          name="days"
          value={picked}
          onValueChange={setPicked}
          allValues={DAYS}
        >
          <CheckboxGroup.All>Every day</CheckboxGroup.All>
          <CheckboxGroup.Item value="mon">Monday</CheckboxGroup.Item>
          <CheckboxGroup.Item value="tue">
            Tuesday, when the ground station in Svalbard is out for its weekly
            service and passes are relayed through Kiruna instead
          </CheckboxGroup.Item>
          <CheckboxGroup.Item value="wed">Wednesday</CheckboxGroup.Item>
        </CheckboxGroup.Root>
      </Field.Root>
      <output data-testid="picked">{picked.join(" ")}</output>
      <Form.Actions>
        <Button variant="primary" type="submit">
          Save
        </Button>
        <Button type="reset">Reset</Button>
      </Form.Actions>
    </Form.Root>
  );
}

function Searches() {
  const [value, setValue] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [escapes, setEscapes] = useState(0);
  return (
    <Stackish>
      <FindCrew />
      {/* The page's own Escape, which a cleared search must not reach. */}
      <div
        data-testid="controlled"
        data-escapes={escapes}
        onKeyDown={(event) => {
          if (event.key === "Escape") setEscapes((n) => n + 1);
        }}
      >
        <SearchField
          label="Controlled"
          value={value}
          onValueChange={setValue}
          onClear={() => setLog((l) => [...l, "clear"])}
          results={value ? `${value.length} found` : undefined}
        />
        <output>{`${value}|${log.join(" ")}`}</output>
      </div>
      <form
        data-testid="own"
        onSubmit={(event) => {
          event.preventDefault();
          record(event.currentTarget);
        }}
      >
        <SearchField label="Its own" name="q" size="s" defaultValue="luna" />
        <Button type="reset">Reset</Button>
      </form>
      <SearchField label="Off" disabled defaultValue="luna" />
      <SearchField label="Fixed" readOnly defaultValue="luna" />
    </Stackish>
  );
}

const views: Record<string, () => ReactNode> = {
  settings: () => <NotificationSettings />,
  form: () => <Required blank={params.get("blank") ?? ""} />,
  served: () => (
    <>
      <Served />
      <p style={{ marginBottom: "200vh" }}>Boarding closes at noon.</p>
    </>
  ),
  dialogs: () => <Dialogs />,
  places: () => <Places />,
  sized: () => <Sized />,
  group: () => <Groups />,
  search: () => <Searches />,
};
const view = params.get("view") ?? "settings";
const TITLES: Record<string, string> = {
  settings: "Notifications",
  group: "Schedule",
  search: "Crew",
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page render={<main />}>
      <PageHeader title={TITLES[view] ?? "Forms"} />
      {views[view]()}
    </Page>
  </StrictMode>,
);
