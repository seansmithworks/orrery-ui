import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Field, Radio, Switch } from "../../kit";
import "../../kit/kit.css";
import footholdCss from "../../tokens/generated/css/foothold.css?raw";
import footholdSystemCss from "../../tokens/generated/css/foothold.system.css?raw";
import "./invest.css";
import "./invest-settings.css";

// Lineup, shared Settings screen: Foothold's settings with Notifications open. The portfolio page's head and tab
// bar (invest.css), with Account current. No kit part is restyled; invest-settings.css lays out with tokens only.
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
installTokens([footholdCss, footholdSystemCss]);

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
const NAV = ["Home", "Discover", "Activity", "Account"] as const;

function App() {
  return (
    <div className="f-app">
      <div className="f-status" aria-hidden="true" />
      <header className="f-head">
        <span className="f-wordmark">Foothold</span>
        <span className="f-avatar" aria-hidden="true">
          A
        </span>
      </header>

      <form className="f-main" onSubmit={(e) => e.preventDefault()}>
        <div className="fs-title">
          <h1 className="f-total fs-h1">Settings</h1>
          <nav className="fs-sections" aria-label="Settings">
            {SECTIONS.map((s) => (
              <a
                key={s}
                href={`#${s}`}
                className="fs-section"
                aria-current={s === "Notifications" ? "page" : undefined}
              >
                {s}
              </a>
            ))}
          </nav>
        </div>

        <section className="f-section" aria-labelledby="n-title">
          <h2 id="n-title" className="f-heading">
            Notifications
          </h2>
          <p className="f-caption">Choose what reaches you, and where.</p>
          <ul className="f-rows fs-rows">
            {TOGGLES.map((t) => (
              <li key={t.name} className="fs-row">
                <Field.Root name={t.name}>
                  <Field.Label>
                    <Switch defaultChecked={t.on} />
                    {t.label}
                  </Field.Label>
                  <Field.Description>{t.hint}</Field.Description>
                </Field.Root>
              </li>
            ))}
            <li className="fs-row">
              <Field.Root name="security" disabled>
                <Field.Label>
                  <Switch defaultChecked />
                  Security alerts
                </Field.Label>
                <Field.Description>
                  Sign-ins from a new device. Can&rsquo;t be turned off.
                </Field.Description>
              </Field.Root>
            </li>
          </ul>
        </section>

        <div className="fs-where">
          <Field.Root>
            {/* Both first: the chosen option stays above the save bar on a phone. */}
            <Field.Label>Delivery</Field.Label>
            <Radio.Group name="delivery" defaultValue="both">
              <Radio.Item value="both">Both</Radio.Item>
              <Radio.Item value="email">Email</Radio.Item>
              <Radio.Item value="push">Push</Radio.Item>
            </Radio.Group>
          </Field.Root>
          <div className="fs-quiet">
            <span className="f-caption">Quiet hours</span>
            <span className="f-figure">22:00 to 07:00</span>
            <Button variant="quiet" size="s">
              Edit
            </Button>
          </div>
        </div>

        <div className="fs-save">
          <p className="fs-saved" role="status">
            Saved. Changes apply to new notifications.
          </p>
          <Button variant="secondary" type="reset">
            Discard
          </Button>
          <Button variant="primary" type="submit">
            Save changes
          </Button>
        </div>
      </form>

      <nav className="f-tabbar" aria-label="Sections">
        {NAV.map((n) => (
          <a
            key={n}
            href={`#${n.toLowerCase()}`}
            className="f-tabbar__item"
            aria-current={n === "Account" ? "page" : undefined}
          >
            {n}
          </a>
        ))}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
