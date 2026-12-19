import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Field, Radio, Switch, TabBar } from "../../kit";
import "../../kit/kit.css";
import "./invest.css";
import "./invest-settings.css";
import { installBrand } from "./install";
import footholdCss from "../../tokens/generated/css/foothold.css?raw";
import footholdSystemCss from "../../tokens/generated/css/foothold.system.css?raw";

// Lineup round 3, shared Settings screen in brand foothold. Catalogue lots carry here: the four notification rows
// are lots 1 to 4, the number in its own margin column; serif figures set quiet hours.
// Kit parts are never restyled; invest-settings.css lays the page out with tokens only.
installBrand(footholdCss, footholdSystemCss);

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const HOME = "M4 11l8-6l8 6v8h-5v-5H9v5H4z";
const DISCOVER = "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M15 9l-2 4l-4 2l2-4z";
const ACTIVITY = "M4 12h4l2-5l4 10l2-5h4";
const ACCOUNT = "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 20c1-4 4-6 8-6s7 2 8 6";

const SECTIONS = ["Account", "Notifications", "Privacy", "Billing", "Connected apps"];
const TOGGLES: { name: string; label: string; hint: ReactNode; on: boolean; locked?: boolean }[] = [
  { name: "daily", label: "Daily summary", hint: "A short digest at 08:00.", on: true },
  { name: "mentions", label: "Mentions and replies", hint: "When someone addresses you directly.", on: true },
  { name: "news", label: "Product news", hint: "New features, at most twice a month.", on: false },
  { name: "security", label: "Security alerts", hint: <>Sign-ins from a new device. Can&rsquo;t be turned off.</>, on: true, locked: true },
];

function Settings() {
  return (
    <>
      <form className="fh-app" onSubmit={(e) => e.preventDefault()}>
        <div className="fh-status" aria-hidden="true" />
        <header className="fh-top">
          <span className="fh-brand" data-mask>Foothold</span>
          <span className="fh-muted">Settings</span>
        </header>
        <nav className="fs-sections" aria-label="Settings">
          {SECTIONS.map((s) => (
            <a key={s} href={`#${s}`} className="fs-section" aria-current={s === "Notifications" ? "page" : undefined}>
              {s}
            </a>
          ))}
        </nav>
        <section className="fh-leaf" aria-labelledby="n-title">
          <h1 id="n-title" className="fh-h" data-crop>Notifications</h1>
          <p className="fh-prose fs-lede">Choose what reaches you, and where.</p>
          <ol className="fh-lots">
            {TOGGLES.map((t, i) => (
              <li key={t.name} className="fh-lot fs-lot">
                <span className="fh-lot__no">{i + 1}</span>
                <Field.Root name={t.name} className="fs-field">
                  <Field.Label>
                    {t.label}
                    <Switch defaultChecked={t.on} locked={t.locked} placement="end" />
                  </Field.Label>
                  <Field.Description>{t.hint}</Field.Description>
                </Field.Root>
              </li>
            ))}
          </ol>
        </section>
        <section className="fh-leaf fs-leaf" aria-label="Delivery and quiet hours">
          <Field.Root className="fs-delivery">
            <Field.Label>Delivery</Field.Label>
            <Radio.Group name="delivery" defaultValue="both" orientation="horizontal">
              <Radio.Item value="email">Email</Radio.Item>
              <Radio.Item value="push">Push</Radio.Item>
              <Radio.Item value="both">Both</Radio.Item>
            </Radio.Group>
          </Field.Root>
          <div className="fs-quiet">
            <p>
              <span className="fs-quiet__label">Quiet hours</span>
              <span className="fh-prose fh-num">22:00 to 07:00</span>
            </p>
            <Button size="s" variant="secondary">Edit</Button>
          </div>
        </section>
        <section className="fh-leaf fs-leaf fs-foot" aria-label="Save">
          <p className="fs-status" role="status">Saved. Changes apply to new notifications.</p>
          <div className="fs-foot__do">
            <Button type="reset" variant="quiet">Discard</Button>
            <Button variant="primary" type="submit">Save changes</Button>
          </div>
        </section>
      </form>
      <TabBar.Root aria-label="Foothold">
        <TabBar.Item href="#home" icon={<Icon d={HOME} />}>Home</TabBar.Item>
        <TabBar.Item href="#discover" icon={<Icon d={DISCOVER} />}>Discover</TabBar.Item>
        <TabBar.Item href="#activity" icon={<Icon d={ACTIVITY} />}>Activity</TabBar.Item>
        <TabBar.Item href="#account" current icon={<Icon d={ACCOUNT} />}>Account</TabBar.Item>
      </TabBar.Root>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Settings />
  </StrictMode>,
);
