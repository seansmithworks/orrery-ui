import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Card, Field, Radio, Switch } from "../../kit";
import "../../kit/kit.css";
import "./health.css";
import "./health-settings.css";
import steadyCss from "../../tokens/generated/css/steady.css?raw";
import steadySystemCss from "../../tokens/generated/css/steady.system.css?raw";

// Steady, Settings with Notifications open. The Today screen's column, header and tab bar (health.css), with
// Profile current, since settings live under it. Nothing here styles a kit part: health-settings.css lays out
// the page from roles and tokens only.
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

const TABS = [
  { id: "today", name: "Today", d: "M3 14h14M6.5 14a3.5 3.5 0 0 1 7 0M10 5v2.5M4.6 8.2l1.6 1.6M15.4 8.2l-1.6 1.6" },
  { id: "trends", name: "Trends", d: "M3 15l4.5-5 3.5 3 6-7" },
  { id: "log", name: "Log", d: "M5 3h10v14H5zM8 7h4M8 10h4M8 13h2" },
  {
    id: "profile",
    name: "Profile",
    d: "M10 10a3 3 0 1 0 0-6a3 3 0 1 0 0 6M4 17c1-3.3 3.3-5 6-5s5 1.7 6 5",
  },
] as const;

function TabBar() {
  return (
    <nav className="s-tabbar" aria-label="Steady">
      <ul className="s-tabbar__list">
        {TABS.map((t) => (
          <li key={t.id}>
            <a
              className="s-tab"
              href={`#${t.id}`}
              aria-current={t.id === "profile" ? "page" : undefined}
            >
              <span className="s-tab__glyph">
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={t.d} />
                </svg>
              </span>
              <span className="s-tab__name">{t.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Settings() {
  return (
    <div className="s-app">
      <form className="ss-page" onSubmit={(e) => e.preventDefault()}>
        <main className="s-today ss-main">
          <header className="s-head">
            <div className="s-head__text">
              <p className="s-date">Profile</p>
              <h1 className="s-greet">Settings</h1>
            </div>
            <span className="s-avatar" aria-hidden="true">
              S
            </span>
          </header>

          <nav className="ss-sections" aria-label="Settings">
            {SECTIONS.map((s) => (
              <a
                key={s}
                href={`#${s}`}
                className="ss-section"
                aria-current={s === "Notifications" ? "page" : undefined}
              >
                {s}
              </a>
            ))}
          </nav>

          <section className="ss-notify" aria-labelledby="n-title">
            <div className="ss-head">
              <h2 id="n-title" className="ss-heading">
                Notifications
              </h2>
              <p className="s-muted">Choose what reaches you, and where.</p>
            </div>

            <Card.Root>
              <ul className="ss-rows">
                {TOGGLES.map((t) => (
                  <li key={t.name} className="ss-row">
                    <Field.Root name={t.name}>
                      <Field.Label>
                        <Switch defaultChecked={t.on} />
                        {t.label}
                      </Field.Label>
                      <Field.Description>{t.hint}</Field.Description>
                    </Field.Root>
                  </li>
                ))}
                <li className="ss-row">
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
            </Card.Root>

            <Card.Root>
              <div className="ss-where">
                <Field.Root>
                  {/* Both first: the chosen option stays above the save bar on a phone. */}
                  <Field.Label>Delivery</Field.Label>
                  <Radio.Group name="delivery" defaultValue="both">
                    <Radio.Item value="both">Both</Radio.Item>
                    <Radio.Item value="email">Email</Radio.Item>
                    <Radio.Item value="push">Push</Radio.Item>
                  </Radio.Group>
                </Field.Root>
                <div className="ss-quiet">
                  <p className="s-label">Quiet hours</p>
                  <p className="ss-quiet__time s-num">22:00 to 07:00</p>
                  <Button variant="quiet" size="s">
                    Edit
                  </Button>
                </div>
              </div>
            </Card.Root>
          </section>
        </main>

        <div className="ss-save">
          <p className="ss-status" role="status">
            Saved. Changes apply to new notifications.
          </p>
          <div className="ss-save__actions">
            <Button variant="quiet" type="reset">
              Discard
            </Button>
            <Button variant="primary" type="submit">
              Save changes
            </Button>
          </div>
        </div>
      </form>
      <TabBar />
    </div>
  );
}

installTokens([steadyCss, steadySystemCss]);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Settings />
  </StrictMode>,
);
