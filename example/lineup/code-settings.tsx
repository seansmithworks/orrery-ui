import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Field, Radio, Switch } from "../../kit";
import "../../kit/kit.css";
import "./code.css";
import "./code-settings.css";
import { installBrand } from "./install";
import hatchwayCss from "../../tokens/generated/css/hatchway.css?raw";
import hatchwaySystemCss from "../../tokens/generated/css/hatchway.system.css?raw";

// Lineup round 2, shared Settings screen in brand hatchway. Signature moves carried here: the route line
// (the four notification rows hang from it, one stop each) and the interchange marker (the Both option).
// Kit parts are never restyled; code-settings.css lays the page out with tokens only.
installBrand(hatchwayCss, hatchwaySystemCss);

const SECTIONS = ["Account", "Notifications", "Privacy", "Billing", "Connected apps"];
const TOGGLES = [
  { name: "daily", label: "Daily summary", hint: "A short digest at 08:00.", on: true },
  { name: "mentions", label: "Mentions and replies", hint: "When someone addresses you directly.", on: true },
  { name: "news", label: "Product news", hint: "New features, at most twice a month.", on: false },
];

function Header() {
  return (
    <header className="hw-top">
      <div className="hw-top__row hw-top__row--solo">
        <span className="hw-brand">
          <span className="hw-brand__mark" aria-hidden="true" />
          Hatchway
        </span>
        <nav className="hw-crumbs" aria-label="Account">
          <a href="#maya-okafor">maya-okafor</a>
          <span className="hw-muted" aria-hidden="true">
            /
          </span>
          <a href="#settings" className="hw-strong" aria-current="page">
            Settings
          </a>
        </nav>
        <span className="hw-grow" />
        <span className="hw-avatar hw-avatar--1" aria-hidden="true">
          M
        </span>
      </div>
    </header>
  );
}

function Dot() {
  return <span className="hw-change__dot" aria-hidden="true" />;
}

function Notifications() {
  return (
    <form className="hs-panel" onSubmit={(e) => e.preventDefault()} aria-labelledby="n-title">
      <div className="hs-panel__head">
        <h2 id="n-title" className="hw-board__title">
          Notifications
        </h2>
        <p className="hw-muted">Choose what reaches you, and where.</p>
      </div>
      <ol className="hw-route hs-route" aria-label="Notifications">
        {TOGGLES.map((t) => (
          <li key={t.name} className="hw-stop hs-stop">
            <span className="hw-stop__dot" aria-hidden="true" />
            <Field.Root name={t.name} className="hs-field">
              <Field.Label>
                {t.label}
                <Switch defaultChecked={t.on} placement="end" />
              </Field.Label>
              <Field.Description>{t.hint}</Field.Description>
            </Field.Root>
          </li>
        ))}
        <li className="hw-stop hs-stop">
          <span className="hw-stop__dot" aria-hidden="true" />
          <Field.Root name="security" className="hs-field">
            <Field.Label>
              Security alerts
              <Switch defaultChecked locked placement="end" />
            </Field.Label>
            <Field.Description>Sign-ins from a new device. Can&rsquo;t be turned off.</Field.Description>
          </Field.Root>
        </li>
      </ol>
      <div className="hs-group">
        <Field.Root className="hs-delivery">
          <Field.Label>Delivery</Field.Label>
          <Radio.Group name="delivery" defaultValue="both" orientation="horizontal">
            <Radio.Item value="email">
              <span className="hs-opt hs-opt--email">
                <Dot />
                Email
              </span>
            </Radio.Item>
            <Radio.Item value="push">
              <span className="hs-opt">
                <Dot />
                Push
              </span>
            </Radio.Item>
            <Radio.Item value="both">
              <span className="hw-change hs-both">
                <span className="hw-change__stop">
                  <Dot />
                </span>
                <span className="hw-change__stop">
                  <Dot />
                </span>
                Both
              </span>
            </Radio.Item>
          </Radio.Group>
        </Field.Root>
        <div className="hs-quiet">
          <p className="hs-quiet__label">Quiet hours</p>
          <p className="hs-quiet__time">
            <span className="hw-num hw-strong">22:00</span>
            <span className="hw-muted">to</span>
            <span className="hw-num hw-strong">07:00</span>
            <Button size="s" variant="quiet">
              Edit
            </Button>
          </p>
        </div>
      </div>
      <div className="hs-foot">
        <p className="hs-status" role="status">
          <span className="hs-status__dot" aria-hidden="true" />
          Saved. Changes apply to new notifications.
        </p>
        <Button type="reset" variant="secondary">
          Discard
        </Button>
        <Button variant="primary" type="submit">
          Save changes
        </Button>
      </div>
    </form>
  );
}

function Settings() {
  return (
    <>
      <Header />
      <main className="hw-main">
        <h1 className="hw-title hs-title">Settings</h1>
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
