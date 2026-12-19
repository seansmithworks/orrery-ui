import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, IconButton, Input, Select, Switch, Textarea } from "../../kit";
import "../../kit/kit.css";
import "./chat.css";
import { installBrand } from "./install";
import parleyCss from "../../tokens/generated/css/parley.css?raw";
import parleySystemCss from "../../tokens/generated/css/parley.system.css?raw";

// Lineup round 2, AI chat: one open conversation in brand parley (seed 702, a radio dispatcher's log).
// Signature (tokens/brands/parley/signature.json): status code chips, the call-sign column, log rules.
// Kit parts are never restyled; chat.css lays the page out with tokens only.
installBrand(parleyCss, parleySystemCss);

function Glyph({ d }: { d: string }) {
  return (
    <svg className="pl-glyph" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const PLUS = "M10 4v12M4 10h12";
const SEARCH = "M9 3.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11M13 13l4 4";
const SHARE = "M10 3v10M6 7l4-4l4 4M4 12v4h12v-4";
const CLIP = "M14 9l-5 5a3 3 0 0 1-4-4l6-6a2 2 0 0 1 3 3l-6 6a1 1 0 0 1-1.5-1.5L11 7";
const MIC = "M10 3a2.5 2.5 0 0 0-2.5 2.5v4a2.5 2.5 0 0 0 5 0v-4A2.5 2.5 0 0 0 10 3M5 9.5a5 5 0 0 0 10 0M10 14.5V17";
const SEND = "M10 16V4M5 9l5-5l5 5";
const COPY = "M7 7h9v9H7zM4 13V4h9";
const REGEN = "M15.5 8A6 6 0 1 0 16 11M16 4v4h-4";
const UP = "M7 9l3-6c1 0 2 1 2 2v3h4l-1.5 8H7zM4 9h3v8H4z";
const DOWN = "M13 11l-3 6c-1 0-2-1-2-2v-3H4l1.5-8H13zM16 11h-3V3h3z";

/** Move 1: a status code chip, square, in condensed bold. */
function Code({ tone, children }: { tone: "on" | "off" | "locked"; children: ReactNode }) {
  return <span className={`pl-code pl-code--${tone}`}>{children}</span>;
}

const MODELS = { p4: "Parley 4", mini: "Parley 4 Mini", reason: "Parley Reason" };
const GROUPS = [
  { label: "Projects", items: ["Kitchen renovation", "Grant application"] },
  { label: "Today", items: ["Sourdough hydration math"] },
  { label: "Yesterday", items: ["Explain SQL window functions", "Birthday toast for Dad"] },
  { label: "Previous 7 days", items: ["Trip to Lisbon in March", "Fix my resume summary"] },
];
const OPEN = "Sourdough hydration math";
const ROWS: { what: string; note?: string; g: number; key?: boolean }[] = [
  { what: "Total flour", g: 500 },
  { what: "Total water (75%)", g: 375 },
  { what: "Starter (20% of flour)", note: "holds 50 flour + 50 water", g: 100 },
  { what: "Flour to add", g: 450 },
  { what: "Water to add", g: 325, key: true },
  { what: "Salt (2%)", g: 10 },
];

function Rail() {
  return (
    <aside className="pl-rail" aria-label="Chats">
      <div className="pl-rail__top">
        <span className="pl-brand">
          <span className="pl-brand__mark" aria-hidden="true" />
          Parley
        </span>
        <Button variant="secondary">
          <Glyph d={PLUS} />
          New chat
        </Button>
        <label className="pl-search">
          <Glyph d={SEARCH} />
          <Input aria-label="Search chats" placeholder="Search chats" size="s" />
        </label>
      </div>
      <nav className="pl-threads" aria-label="Chat history">
        {GROUPS.map((g) => (
          <section key={g.label} className="pl-group">
            <h2 className="pl-group__label">{g.label}</h2>
            <ul>
              {g.items.map((t) => (
                <li key={t}>
                  <a className="pl-thread" href="#" aria-current={t === OPEN ? "page" : undefined}>
                    {t}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      <div className="pl-account">
        <span className="pl-avatar" aria-hidden="true">A</span>
        <span className="pl-account__name">Ana Ruiz</span>
        <Code tone="on">Plus</Code>
      </div>
    </aside>
  );
}

/** Moves 2 and 3: one ruled log entry, the call sign in its own narrow column. */
function Entry({ who, children, you }: { who: string; children: ReactNode; you?: boolean }) {
  return (
    <li className={you ? "pl-entry pl-entry--you" : "pl-entry"}>
      <span className="pl-sign">{who}</span>
      <div className="pl-entry__text">{children}</div>
    </li>
  );
}

function Conversation() {
  return (
    <ol className="pl-log" aria-label="Conversation">
      <Entry who="Ana" you>
        <p>
          I want a 75% hydration loaf with 500g flour total. I use a 100% hydration starter at 20% of the flour. How
          much water do I add?
        </p>
      </Entry>
      <Entry who="Assistant">
        <h3 className="pl-h">Count the starter&rsquo;s flour and water in the totals.</h3>
        <div className="pl-answer">
          <table className="pl-table">
            <thead>
              <tr>
                <th scope="col">Ingredient</th>
                <th scope="col">Grams</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.what} className={r.key ? "pl-key" : undefined}>
                  <th scope="row">
                    {r.what}
                    {r.note && <span className="pl-note">, which {r.note}</span>}
                  </th>
                  <td>{r.g}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pl-side">
            <p>
              So add <strong>325 g water</strong> to 450 g flour and your 100 g starter.
            </p>
            <figure className="pl-code-block">
              <figcaption>python</figcaption>
              <pre>
                <code>
                  {"flour, hyd, starter = 500, 0.75, 100\nwater_to_add = flour * hyd - starter / 2   # 325.0"}
                </code>
              </pre>
            </figure>
          </div>
        </div>
        <div className="pl-actions">
          <IconButton aria-label="Copy" size="s" variant="quiet"><Glyph d={COPY} /></IconButton>
          <IconButton aria-label="Regenerate" size="s" variant="quiet"><Glyph d={REGEN} /></IconButton>
          <IconButton aria-label="Good answer" size="s" variant="quiet"><Glyph d={UP} /></IconButton>
          <IconButton aria-label="Bad answer" size="s" variant="quiet"><Glyph d={DOWN} /></IconButton>
          <span className="pl-sources">
            Sources <Code tone="off">None</Code>
          </span>
        </div>
      </Entry>
      <Entry who="Ana" you>
        <p>And if I bump it to 80%?</p>
      </Entry>
      <Entry who="Assistant">
        <p>
          Total water becomes 400 g, so add <strong>350 g</strong> water. Expect a slacker dough; give it one extra set
          of folds.
        </p>
      </Entry>
    </ol>
  );
}

function Composer() {
  return (
    <form className="pl-composer" onSubmit={(e) => e.preventDefault()}>
      <div className="pl-composer__box">
        <Textarea bare rows={1} placeholder="Message Parley" aria-label="Message Parley" />
        <div className="pl-composer__row">
          <IconButton aria-label="Attach" size="s" variant="quiet"><Glyph d={CLIP} /></IconButton>
          <label className="pl-web">
            <Switch />
            Search the web
            <Code tone="off">Off</Code>
          </label>
          <span className="pl-grow" />
          <IconButton aria-label="Voice" size="s" variant="quiet"><Glyph d={MIC} /></IconButton>
          <IconButton aria-label="Send" size="s" variant="primary" type="submit"><Glyph d={SEND} /></IconButton>
        </div>
      </div>
      <p className="pl-fine">Parley can make mistakes. Check important info.</p>
    </form>
  );
}

function Page() {
  return (
    <div className="pl-app">
      <Rail />
      <main className="pl-main">
        <header className="pl-bar">
          <div className="pl-model">
          <Select.Root items={MODELS} defaultValue="p4">
            <Select.Trigger aria-label="Model" size="s" />
            <Select.Popup>
              {Object.entries(MODELS).map(([v, l]) => (
                <Select.Item key={v} value={v}>{l}</Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
          </div>
          <h1 className="pl-title">Sourdough hydration math</h1>
          <Button size="s" variant="secondary">
            <Glyph d={SHARE} />
            Share
          </Button>
        </header>
        <Conversation />
        <Composer />
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
