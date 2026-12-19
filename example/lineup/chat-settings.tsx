import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Chip, Field, Input, Radio, Switch } from "../../kit";
import "../../kit/kit.css";
import "./chat.css";
import "./chat-settings.css";
import parleyCss from "../../tokens/generated/css/parley.css?raw";
import parleySystemCss from "../../tokens/generated/css/parley.system.css?raw";

// Lineup, shared Settings screen in brand parley: the chat screen's sidebar and sheet (chat.css), with the
// sheet showing Settings. Nothing here styles a kit part; chat-settings.css lays out from tokens only.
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
const PLUS = "M10 4v12M4 10h12";
const FOLDER = "M3.5 6.5v8h13v-7H9.5L8 5.5H3.5z";
const PASS = "M4.5 10.5l3.5 3.5l7.5-8";

const HISTORY = [
  { label: "Today", items: ["Sourdough hydration math"] },
  {
    label: "Yesterday",
    items: ["Explain SQL window functions", "Birthday toast for Dad"],
  },
  {
    label: "Previous 7 days",
    items: ["Trip to Lisbon in March", "Fix my resume summary"],
  },
];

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

function Sidebar() {
  return (
    <nav className="p-side" aria-label="Chats">
      <div className="p-side__top">
        <span className="p-wordmark">Parley</span>
        <Button variant="primary">
          <Glyph d={PLUS} />
          New chat
        </Button>
      </div>
      <Input
        type="search"
        aria-label="Search chats"
        placeholder="Search chats"
      />
      <div className="p-groups">
        <section aria-labelledby="g-projects">
          <h2 id="g-projects" className="p-group__label">
            Projects
          </h2>
          <ul className="p-threads">
            {["Kitchen renovation", "Grant application"].map((p) => (
              <li key={p}>
                <a className="p-thread" href="#">
                  <Glyph d={FOLDER} />
                  {p}
                </a>
              </li>
            ))}
          </ul>
        </section>
        {HISTORY.map((g, i) => (
          <section key={g.label} aria-labelledby={`g-${i}`}>
            <h2 id={`g-${i}`} className="p-group__label">
              {g.label}
            </h2>
            <ul className="p-threads">
              {g.items.map((t) => (
                <li key={t}>
                  <a className="p-thread" href="#">
                    {t}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="p-account">
        <span className="p-avatar" aria-hidden="true">
          A
        </span>
        <span className="p-account__name">Ana Ruiz</span>
        <Chip>Plus</Chip>
      </div>
    </nav>
  );
}

function Settings() {
  return (
    <main className="p-main">
      <header className="p-bar">
        <h1 className="p-title">Settings</h1>
      </header>
      <div className="p-scroll">
        <div className="ps-layout">
          <nav className="ps-sections" aria-label="Settings">
            <ul className="p-threads">
              {SECTIONS.map((s) => (
                <li key={s}>
                  <a
                    className="p-thread"
                    href={`#${s}`}
                    aria-current={s === "Notifications" ? "page" : undefined}
                  >
                    {s}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <form
            className="ps-form"
            aria-labelledby="n-title"
            onSubmit={(e) => e.preventDefault()}
          >
            <div className="ps-head">
              <h2 id="n-title" className="ps-heading">
                Notifications
              </h2>
              <p className="ps-lede">Choose what reaches you, and where.</p>
            </div>

            <ul className="ps-rows">
              {TOGGLES.map((t) => (
                <li key={t.name} className="ps-row">
                  <Field.Root name={t.name}>
                    <Field.Label>
                      <Switch defaultChecked={t.on} />
                      {t.label}
                    </Field.Label>
                    <Field.Description>{t.hint}</Field.Description>
                  </Field.Root>
                </li>
              ))}
              <li className="ps-row">
                <Field.Root name="security" disabled>
                  <Field.Label>
                    <Switch defaultChecked />
                    Security alerts
                  </Field.Label>
                  <Field.Description>
                    Sign-ins from a new device. Can&rsquo;t be turned off.
                  </Field.Description>
                </Field.Root>
                <span className="ps-tag">always on</span>
              </li>
            </ul>

            <div className="ps-pair">
              <section className="ps-group" aria-label="Delivery">
                <Field.Root>
                  <Field.Label>Delivery</Field.Label>
                  <Radio.Group name="delivery" defaultValue="both">
                    <Radio.Item value="email">Email</Radio.Item>
                    <Radio.Item value="push">Push</Radio.Item>
                    <Radio.Item value="both">Both</Radio.Item>
                  </Radio.Group>
                </Field.Root>
              </section>
              <section className="ps-group" aria-labelledby="q-title">
                <h3 id="q-title" className="ps-label">
                  Quiet hours
                </h3>
                <p className="ps-quiet">
                  22:00 <span className="ps-to">to</span> 07:00
                </p>
                <div>
                  <Button variant="secondary" size="s">
                    Edit
                  </Button>
                </div>
              </section>
            </div>

            <div className="ps-actions">
              <Button variant="primary" type="submit">
                Save changes
              </Button>
              <Button variant="quiet" type="reset">
                Discard
              </Button>
              <p className="ps-status" role="status">
                <Glyph d={PASS} />
                Saved. Changes apply to new notifications.
              </p>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

installTokens([parleyCss, parleySystemCss]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="p-app">
      <Sidebar />
      <Settings />
    </div>
  </StrictMode>,
);
