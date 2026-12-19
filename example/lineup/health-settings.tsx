import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Field, Radio, Switch, TabBar } from "../../kit";
import "../../kit/kit.css";
import "./health.css";
import "./health-settings.css";
import { installBrand } from "./install";
import steadyCss from "../../tokens/generated/css/steady.css?raw";
import steadySystemCss from "../../tokens/generated/css/steady.system.css?raw";

// Lineup round 2, shared Settings screen in brand steady. Signature moves carried here: pin holes (both white
// cards) and bib numerals (quiet hours). Ring dials are product only.
// Kit parts are never restyled; health-settings.css lays the page out with tokens only.
installBrand(steadyCss, steadySystemCss);

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const TODAY = "M12 3v2M12 19v2M3 12h2M19 12h2M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8";
const TRENDS = "M3 17l6-6l4 4l8-8M15 7h6v6";
const LOG = "M12 5v14M5 12h14";
const PROFILE = "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 20c1-4 4-6 8-6s7 2 8 6";

const SECTIONS = ["Account", "Notifications", "Privacy", "Billing", "Connected apps"];
const TOGGLES = [
  { name: "daily", label: "Daily summary", hint: "A short digest at 08:00.", on: true },
  { name: "mentions", label: "Mentions and replies", hint: "When someone addresses you directly.", on: true },
  { name: "news", label: "Product news", hint: "New features, at most twice a month.", on: false },
];

function Bib({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <section className={`st-bib${className ? ` ${className}` : ""}`} aria-label={label}>
      <span className="st-pin st-pin--tl" aria-hidden="true" />
      <span className="st-pin st-pin--tr" aria-hidden="true" />
      <span className="st-pin st-pin--bl" aria-hidden="true" />
      <span className="st-pin st-pin--br" aria-hidden="true" />
      {children}
    </section>
  );
}

function Settings() {
  return (
    <>
      <form className="st-app" onSubmit={(e) => e.preventDefault()}>
        <div className="st-status" aria-hidden="true" />
        <header className="st-hello">
          <h1 className="st-greet">Settings</h1>
        </header>
        <nav className="ss-sections" aria-label="Settings">
          {SECTIONS.map((s) => (
            <a key={s} href={`#${s}`} className="ss-section" aria-current={s === "Notifications" ? "page" : undefined}>
              {s}
            </a>
          ))}
        </nav>
        <Bib label="Quiet hours" className="ss-quiet">
          <div className="ss-quiet__head">
            <h2 className="st-h">Quiet hours</h2>
            <Button size="s" variant="secondary">Edit</Button>
          </div>
          <p className="st-figure">
            <span className="st-mid">22:00</span>
            <span className="st-unit">to</span>
            <span className="st-mid">07:00</span>
          </p>
        </Bib>
        <Bib label="Notifications">
          <h2 className="st-h ss-title">Notifications</h2>
          <p className="st-muted">Choose what reaches you, and where.</p>
          <ul className="ss-rows">
            {TOGGLES.map((t) => (
              <li key={t.name}>
                <Field.Root name={t.name} className="ss-field">
                  <Field.Label>
                    {t.label}
                    <Switch defaultChecked={t.on} placement="end" />
                  </Field.Label>
                  <Field.Description>{t.hint}</Field.Description>
                </Field.Root>
              </li>
            ))}
            <li>
              <Field.Root name="security" className="ss-field">
                <Field.Label>
                  Security alerts
                  <Switch defaultChecked locked placement="end" />
                </Field.Label>
                <Field.Description>Sign-ins from a new device. Can&rsquo;t be turned off.</Field.Description>
              </Field.Root>
            </li>
          </ul>
          <Field.Root className="ss-delivery">
            <Field.Label>Delivery</Field.Label>
            <Radio.Group name="delivery" defaultValue="both" orientation="horizontal">
              <Radio.Item value="email">Email</Radio.Item>
              <Radio.Item value="push">Push</Radio.Item>
              <Radio.Item value="both">Both</Radio.Item>
            </Radio.Group>
          </Field.Root>
        </Bib>
        <div className="ss-foot">
          <p className="ss-status" role="status">
            <span className="ss-status__dot" aria-hidden="true" />
            Saved. Changes apply to new notifications.
          </p>
          <div className="ss-foot__do">
            <Button type="reset" variant="secondary">Discard</Button>
            <Button variant="primary" type="submit">Save changes</Button>
          </div>
        </div>
      </form>
      <TabBar.Root aria-label="Steady">
        <TabBar.Item href="#today" icon={<Icon d={TODAY} />}>Today</TabBar.Item>
        <TabBar.Item href="#trends" icon={<Icon d={TRENDS} />}>Trends</TabBar.Item>
        <TabBar.Item href="#log" icon={<Icon d={LOG} />}>Log</TabBar.Item>
        <TabBar.Item href="#profile" current icon={<Icon d={PROFILE} />}>Profile</TabBar.Item>
      </TabBar.Root>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Settings />
  </StrictMode>,
);
