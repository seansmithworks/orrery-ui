import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, Card, Field, Radio, Switch } from "../../kit";
import "../../kit/kit.css";
import "./code.css";
import "./code-settings.css";
import hatchwayCss from "../../tokens/generated/css/hatchway.css?raw";
import hatchwaySystemCss from "../../tokens/generated/css/hatchway.system.css?raw";

// Lineup, shared Settings screen in brand hatchway: the pull request page's top bar (code.css), then the
// account's settings. Kit parts are never restyled; code-settings.css lays the page out with tokens only.
const style = document.createElement("style");
style.textContent = [hatchwayCss, hatchwaySystemCss]
  .map((f) =>
    f.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""),
  )
  .join("\n");
document.head.prepend(style);

function Glyph({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      className={className ?? "h-glyph"}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
const HATCH = "M4 7h12v9H4zM4 7l2-3h8l2 3M8 11h4";
const PASS = "M4.5 10.5l3.5 3.5l7.5-8";
const LOCK = "M5.5 9h9v7.5h-9zM7.5 9V6.5a2.5 2.5 0 0 1 5 0V9";

const SECTIONS = [
  "Account",
  "Notifications",
  "Privacy",
  "Billing",
  "Connected apps",
];

const TOGGLES = [
  {
    name: "daily",
    label: "Daily summary",
    hint: "A short digest at 08:00.",
    on: true,
  },
  {
    name: "mentions",
    label: "Mentions and replies",
    hint: "When someone addresses you directly.",
    on: true,
  },
  {
    name: "news",
    label: "Product news",
    hint: "New features, at most twice a month.",
    on: false,
  },
];

function Header() {
  return (
    <header className="h-top">
      <div className="h-top__row">
        <span className="h-brand">
          <Glyph d={HATCH} className="h-brand__mark" />
          Hatchway
        </span>
        <nav className="h-crumbs" aria-label="Account">
          <a href="#maya-okafor">maya-okafor</a>
          <span className="h-sep" aria-hidden="true">
            /
          </span>
          <a href="#settings" className="h-repo" aria-current="page">
            Settings
          </a>
        </nav>
        <span className="h-grow" />
        <span className="h-avatar h-avatar--3" aria-hidden="true">
          M
        </span>
      </div>
    </header>
  );
}

function Notifications() {
  const [saved] = useState(true);
  return (
    <Card.Root
      render={<form onSubmit={(e) => e.preventDefault()} />}
      aria-labelledby="n-title"
    >
      <Card.Header>
        <h2 id="n-title" className="hs-heading">
          Notifications
        </h2>
        <p className="h-muted">Choose what reaches you, and where.</p>
      </Card.Header>
      <Card.Body>
        <ul className="hs-rows">
          {TOGGLES.map((t) => (
            <li key={t.name} className="hs-row">
              <Field.Root name={t.name}>
                <Field.Label>
                  <Switch defaultChecked={t.on} />
                  {t.label}
                </Field.Label>
                <Field.Description>{t.hint}</Field.Description>
              </Field.Root>
            </li>
          ))}
          <li className="hs-row">
            <Field.Root name="security" disabled>
              <Field.Label>
                <Switch defaultChecked />
                Security alerts
              </Field.Label>
              <Field.Description>
                Sign-ins from a new device. Can&rsquo;t be turned off.
              </Field.Description>
            </Field.Root>
            <span className="hs-lock">
              <Glyph d={LOCK} />
              Locked
            </span>
          </li>
        </ul>

        <div className="hs-where">
          <Field.Root>
            <Field.Label>Delivery</Field.Label>
            <Radio.Group name="delivery" defaultValue="both">
              <Radio.Item value="email">Email</Radio.Item>
              <Radio.Item value="push">Push</Radio.Item>
              <Radio.Item value="both">Both</Radio.Item>
            </Radio.Group>
          </Field.Root>
          <div className="hs-quiet">
            <p className="hs-quiet__label">Quiet hours</p>
            <p className="hs-quiet__time">
              <code className="h-ref">22:00</code>
              <span className="h-muted">to</span>
              <code className="h-ref">07:00</code>
              <Button size="s" variant="quiet">
                Edit
              </Button>
            </p>
          </div>
        </div>
      </Card.Body>
      <Card.Footer>
        <p className="hs-status" role="status">
          {saved && (
            <>
              <Glyph d={PASS} />
              Saved. Changes apply to new notifications.
            </>
          )}
        </p>
        <Button type="reset">Discard</Button>
        <Button variant="primary" type="submit">
          Save changes
        </Button>
      </Card.Footer>
    </Card.Root>
  );
}

function Settings() {
  return (
    <>
      <Header />
      <main className="h-page">
        <div className="h-head">
          <h1 className="h-title">Settings</h1>
        </div>
        <div className="hs-columns">
          <nav className="hs-sections" aria-label="Settings">
            {SECTIONS.map((s) => (
              <a
                key={s}
                href={`#${s}`}
                className="hs-section"
                aria-current={s === "Notifications" ? "page" : undefined}
              >
                {s}
              </a>
            ))}
          </nav>
          <Notifications />
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Settings />
  </StrictMode>,
);
