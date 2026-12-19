// Fixture for example/kit/options.kit.spec.ts and the evidence sheet: each opt-in kit option beside its default,
// in brand orrery and brand riot (light). Every row is [data-option="<name>"], each cell [data-cell="default"|"new"],
// inside [data-panel="<brand>"]. Tokens are scoped per panel the way example/kit/scope.ts scopes them.
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Button,
  Chip,
  Field,
  Input,
  Radio,
  Select,
  Switch,
  TabBar,
  Textarea,
} from "../../kit";
import "../../kit/kit.css";
import "./kit-options.css";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";

const SOURCES: Record<string, string[]> = {
  orrery: [orreryCss, orrerySystemCss],
  riot: [riotCss, riotSystemCss],
};
for (const [brand, files] of Object.entries(SOURCES)) {
  const style = document.createElement("style");
  style.dataset.brandTokens = brand;
  style.textContent = files
    .map((css) =>
      css
        .replace(/@import [^;]+;\n/g, "")
        .replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, "")
        .replaceAll(":root", `[data-brand="${brand}"]`),
    )
    .join("\n");
  document.head.append(style);
}

const ITEMS = { day: "Day", week: "Week", month: "Month" };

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

function Row({
  name,
  label,
  base,
  next,
}: {
  name: string;
  label: string;
  base: ReactNode;
  next: ReactNode;
}) {
  return (
    <div className="opt-row" data-option={name}>
      <span className="opt-row__name">{label}</span>
      <div className="opt-cell" data-cell="default">
        <span className="opt-cell__tag">default</span>
        {base}
      </div>
      <div className="opt-cell" data-cell="new">
        <span className="opt-cell__tag">new</span>
        {next}
      </div>
    </div>
  );
}

function Header({ size, id }: { size: "s" | "m"; id: string }) {
  return (
    <div className="opt-line">
      <Input aria-label={`Search ${id}`} placeholder="Search" size={size} />
      <Select.Root items={ITEMS} defaultValue="week">
        <Select.Trigger aria-label={`Range ${id}`} size={size} />
        <Select.Popup>
          {Object.entries(ITEMS).map(([value, label]) => (
            <Select.Item key={value} value={value}>
              {label}
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
      <Button variant="primary" size={size}>
        Export
      </Button>
    </div>
  );
}

function Composer({ bare, id }: { bare: boolean; id: string }) {
  const field = (
    <Textarea
      aria-label={`Message ${id}`}
      placeholder="Ask anything"
      rows={2}
      bare={bare}
    />
  );
  return bare ? (
    <div className="opt-composer">
      {field}
      <div className="opt-composer__bar">
        <Button variant="primary" size="s">
          Send
        </Button>
      </div>
    </div>
  ) : (
    <div className="opt-cell">
      {field}
      <div className="opt-composer__bar">
        <Button variant="primary" size="s">
          Send
        </Button>
      </div>
    </div>
  );
}

const PAGES = [
  { href: "#home", label: "Home", d: "M3.5 9 10 3.5 16.5 9v7.5h-13z" },
  { href: "#activity", label: "Activity", d: "M2.5 10h3l2-5 5 10 2-5h3" },
  { href: "#settings", label: "Settings", d: "M10 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" },
];

function Panel({ brand }: { brand: string }) {
  const id = brand;
  return (
    <section
      className="opt-panel"
      data-panel={brand}
      data-brand={brand}
      data-theme="light"
      aria-label={`Brand ${brand}`}
    >
      <h2 className="opt-panel__title">Brand {brand}</h2>
      <Row
        name="dense"
        label="1 size s"
        base={<Header size="m" id={`${id} m`} />}
        next={<Header size="s" id={`${id} s`} />}
      />
      <Row
        name="bare"
        label="2 bare"
        base={<Composer bare={false} id={`${id} framed`} />}
        next={<Composer bare id={`${id} bare`} />}
      />
      <Row
        name="chip"
        label="3 chip"
        base={
          <div className="opt-line" role="group" aria-label={`Filters ${id} round`}>
            <Chip defaultSelected>Open</Chip>
            <Chip>Merged</Chip>
          </div>
        }
        next={
          <div
            className="opt-line opt-chip-square"
            role="group"
            aria-label={`Filters ${id} square`}
          >
            <Chip defaultSelected>Open</Chip>
            <Chip>Merged</Chip>
          </div>
        }
      />
      <Row
        name="tabbar"
        label="4 TabBar"
        base={
          <div className="opt-phone">
            <div className="opt-phone__screen">No bar: links by hand</div>
          </div>
        }
        next={
          <div className="opt-phone">
            <div className="opt-phone__screen">Activity</div>
            <TabBar.Root aria-label={`Main ${id}`}>
              {PAGES.map((p) => (
                <TabBar.Item
                  key={p.href}
                  href={p.href}
                  current={p.href === "#activity"}
                  icon={<Glyph d={p.d} />}
                >
                  {p.label}
                </TabBar.Item>
              ))}
            </TabBar.Root>
          </div>
        }
      />
      <Row
        name="hero"
        label="5 hero"
        base={<p className="opt-hero-default">82</p>}
        next={<p className="opt-hero">82</p>}
      />
      <Row
        name="tracking"
        label="6 tracking"
        base={<p className="opt-track">Readiness score</p>}
        next={
          <>
            <p className="opt-track opt-track--tight">Readiness score</p>
            <p className="opt-track opt-track--normal">Readiness score</p>
            <p className="opt-track opt-track--wide">Readiness score</p>
          </>
        }
      />
      <Row
        name="face"
        label="7 display"
        base={<p className="opt-face opt-face--sans">Portfolio</p>}
        next={<p className="opt-face opt-face--display">Portfolio</p>}
      />
      <Row
        name="radio"
        label="8 radio"
        base={
          <Field.Root>
            <Field.Label>Theme</Field.Label>
            <Radio.Group defaultValue="auto" name={`theme-v-${id}`}>
              <Radio.Item value="light">Light</Radio.Item>
              <Radio.Item value="dark">Dark</Radio.Item>
              <Radio.Item value="auto">Auto</Radio.Item>
            </Radio.Group>
          </Field.Root>
        }
        next={
          <Field.Root>
            <Field.Label>Theme</Field.Label>
            <Radio.Group
              defaultValue="auto"
              name={`theme-h-${id}`}
              orientation="horizontal"
            >
              <Radio.Item value="light">Light</Radio.Item>
              <Radio.Item value="dark">Dark</Radio.Item>
              <Radio.Item value="auto">Auto</Radio.Item>
            </Radio.Group>
          </Field.Root>
        }
      />
      <Row
        name="trailing"
        label="9 switch end"
        base={
          <Field.Root>
            <Field.Label>
              <Switch defaultChecked />
              Weekly digest
            </Field.Label>
            <Field.Description>A summary every Monday.</Field.Description>
          </Field.Root>
        }
        next={
          <Field.Root>
            <Field.Label>
              Weekly digest
              <Switch defaultChecked placement="end" />
            </Field.Label>
            <Field.Description>A summary every Monday.</Field.Description>
          </Field.Root>
        }
      />
      <Row
        name="locked"
        label="10 locked"
        base={
          <Field.Root disabled>
            <Field.Label>
              Single sign-on
              <Switch defaultChecked placement="end" />
            </Field.Label>
            <Field.Description>Disabled: reads as off-limits.</Field.Description>
          </Field.Root>
        }
        next={
          <Field.Root>
            <Field.Label>
              Single sign-on
              <Switch defaultChecked placement="end" locked />
            </Field.Label>
            <Field.Description>Set by your workspace admin.</Field.Description>
          </Field.Root>
        }
      />
    </section>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="opt-panels">
      <h1 hidden>Kit options</h1>
      <Panel brand="orrery" />
      <Panel brand="riot" />
    </main>
  </StrictMode>,
);
