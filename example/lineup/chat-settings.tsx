import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Field, Radio, Switch } from "../../kit";
import "../../kit/kit.css";
import "./chat.css";
import "./chat-settings.css";
import { installBrand } from "./install";
import parleyCss from "../../tokens/generated/css/parley.css?raw";
import parleySystemCss from "../../tokens/generated/css/parley.system.css?raw";

// Lineup round 2, shared Settings screen in brand parley. All three signature moves carry here: status code
// chips (On, Off, Locked on each row), the call-sign column (each label), and log rules (between the rows).
// Kit parts are never restyled; chat-settings.css lays the page out with tokens only.
installBrand(parleyCss, parleySystemCss);

const SECTIONS = ["Account", "Notifications", "Privacy", "Billing", "Connected apps"];
const TOGGLES = [
  { name: "daily", label: "Daily summary", hint: "A short digest at 08:00.", on: true },
  { name: "mentions", label: "Mentions and replies", hint: "When someone addresses you directly.", on: true },
  { name: "news", label: "Product news", hint: "New features, at most twice a month.", on: false },
];

function Code({ tone, children }: { tone: "on" | "off" | "locked"; children: ReactNode }) {
  return <span className={`pl-code pl-code--${tone}`}>{children}</span>;
}

function Row({ name, label, hint, children }: { name: string; label: string; hint: ReactNode; children: ReactNode }) {
  return (
    <li className="ps-row">
      <Field.Root name={name} className="ps-field">
        <Field.Label className="ps-sign">{label}</Field.Label>
        <Field.Description className="ps-hint">{hint}</Field.Description>
        <span className="ps-ctl">{children}</span>
      </Field.Root>
    </li>
  );
}

function Settings() {
  return (
    <div className="pl-app">
      <aside className="pl-rail" aria-label="Settings sections">
        <div className="pl-rail__top">
          <span className="pl-brand">
            <span className="pl-brand__mark" aria-hidden="true" />
            Parley
          </span>
        </div>
        <nav className="pl-threads" aria-label="Settings">
          <section className="pl-group">
            <h2 className="pl-group__label">Settings</h2>
            <ul>
              {SECTIONS.map((s) => (
                <li key={s}>
                  <a className="pl-thread" href={`#${s}`} aria-current={s === "Notifications" ? "page" : undefined}>
                    {s}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </nav>
        <div className="pl-account">
          <span className="pl-avatar" aria-hidden="true">A</span>
          <span className="pl-account__name">Ana Ruiz</span>
          <Code tone="on">Plus</Code>
        </div>
      </aside>
      <main className="pl-main">
        <form className="ps-form" onSubmit={(e) => e.preventDefault()} aria-labelledby="n-title">
          <header className="ps-head">
            <h1 id="n-title" className="pl-h">Notifications</h1>
            <p className="ps-lede">Choose what reaches you, and where.</p>
          </header>
          <ol className="ps-log">
            {TOGGLES.map((t) => (
              <Row key={t.name} name={t.name} label={t.label} hint={t.hint}>
                <Code tone={t.on ? "on" : "off"}>{t.on ? "On" : "Off"}</Code>
                <Switch defaultChecked={t.on} aria-label={t.label} />
              </Row>
            ))}
            <Row name="security" label="Security alerts" hint={<>Sign-ins from a new device. Can&rsquo;t be turned off.</>}>
              <Code tone="locked">Locked</Code>
              <Switch defaultChecked locked aria-label="Security alerts" />
            </Row>
            <li className="ps-row">
              <Field.Root className="ps-field">
                <Field.Label className="ps-sign">Delivery</Field.Label>
                <Radio.Group name="delivery" defaultValue="both" orientation="horizontal" className="ps-wide">
                  <Radio.Item value="email">Email</Radio.Item>
                  <Radio.Item value="push">Push</Radio.Item>
                  <Radio.Item value="both">Both</Radio.Item>
                </Radio.Group>
              </Field.Root>
            </li>
            <li className="ps-row">
              <div className="ps-field">
                <span className="ps-sign">Quiet hours</span>
                <span className="ps-hint ps-time">
                  <strong>22:00</strong> to <strong>07:00</strong>
                </span>
                <span className="ps-ctl">
                  <Button size="s" variant="secondary">Edit</Button>
                </span>
              </div>
            </li>
          </ol>
          <footer className="ps-foot">
            <p className="ps-status" role="status">
              <Code tone="on">Saved</Code>
              Saved. Changes apply to new notifications.
            </p>
            <Button type="reset" variant="secondary">Discard</Button>
            <Button variant="primary" type="submit">Save changes</Button>
          </footer>
        </form>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Settings />
  </StrictMode>,
);
