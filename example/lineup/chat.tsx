import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Button,
  Chip,
  Field,
  IconButton,
  Input,
  Select,
  Switch,
  Textarea,
  Toolbar,
} from "../../kit";
import "../../kit/kit.css";
import "./chat.css";
import parleyCss from "../../tokens/generated/css/parley.css?raw";
import parleySystemCss from "../../tokens/generated/css/parley.system.css?raw";

// Lineup, chat arm: Parley's one open conversation, built from kit components on brand parley's
// token CSS (the pattern of example/worlds/main.tsx). Nothing here styles a kit part; chat.css lays
// out the page from tokens only. A look the brand could not reach is a finding, not an override.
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
const SHARE = "M10 3v10M6 7l4-4 4 4M4 12v4h12v-4";
const COPY = "M7 7h9v9H7zM4 13V4h9";
const REGEN = "M15.5 8A6 6 0 1 0 16 11.5M15.5 3.5V8H11";
const UP =
  "M7 9v7H4V9zM7 9l3-5c1.2 0 2 .8 2 2v2h3.2a1.5 1.5 0 0 1 1.5 1.8l-1 5A1.5 1.5 0 0 1 14.2 16H7";
const DOWN =
  "M7 11V4H4v7zM7 11l3 5c1.2 0 2-.8 2-2v-2h3.2a1.5 1.5 0 0 0 1.5-1.8l-1-5A1.5 1.5 0 0 0 14.2 4H7";
const CLIP =
  "M14.5 9.5l-5 5a3 3 0 0 1-4.2-4.2l5.6-5.6a2 2 0 0 1 2.8 2.8l-5.5 5.5a1 1 0 0 1-1.4-1.4l4.8-4.8";
const MIC =
  "M10 3a2.5 2.5 0 0 0-2.5 2.5v4a2.5 2.5 0 0 0 5 0v-4A2.5 2.5 0 0 0 10 3M5 9.5a5 5 0 0 0 10 0M10 14.5V17";
const SEND = "M10 16V4M5 9l5-5 5 5";
const FOLDER = "M3.5 6.5v8h13v-7H9.5L8 5.5H3.5z";

const MODELS: Record<string, string> = {
  p4: "Parley 4",
  mini: "Parley 4 Mini",
  reason: "Parley Reason",
};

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
const OPEN = "Sourdough hydration math";

const ROWS: { what: string; note?: string; g: number; key?: boolean }[] = [
  { what: "Total flour", g: 500 },
  { what: "Total water (75%)", g: 375 },
  {
    what: "Starter (20% of flour)",
    note: "holds 50 flour + 50 water",
    g: 100,
  },
  { what: "Flour to add", g: 450 },
  { what: "Water to add", g: 325, key: true },
  { what: "Salt (2%)", g: 10 },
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
                  <a
                    className="p-thread"
                    href="#"
                    aria-current={t === OPEN ? "page" : undefined}
                  >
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

function Answer() {
  return (
    <>
      <p>Count the starter&rsquo;s flour and water in the totals.</p>
      <div className="p-work">
        <section aria-labelledby="h-totals">
          <h3 id="h-totals" className="p-answer__heading">
            Totals
          </h3>
          <table className="p-table">
            <thead>
              <tr>
                <th scope="col">Ingredient</th>
                <th scope="col" className="p-num">
                  Grams
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.what} className={r.key ? "p-key" : undefined}>
                  <th scope="row">
                    {r.what}
                    {r.note && <span className="p-note">{r.note}</span>}
                  </th>
                  <td className="p-num">{r.g}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section aria-labelledby="h-code">
          <p className="p-verdict">
            So add <strong>325 g water</strong> to 450 g flour and your 100 g
            starter.
          </p>
          <h3 id="h-code" className="p-answer__heading">
            In Python
          </h3>
          <figure className="p-code">
            <figcaption>python</figcaption>
            <pre>
              <code>
                {"flour, hyd, starter = 500, 0.75, 100\n"}
                {"water_to_add = flour * hyd - starter / 2   "}
                <span className="p-comment"># 325.0</span>
              </code>
            </pre>
          </figure>
        </section>
      </div>
      <div className="p-actions">
        <Toolbar.Root aria-label="Answer actions">
          {[
            ["Copy", COPY],
            ["Regenerate", REGEN],
            ["Good answer", UP],
            ["Bad answer", DOWN],
          ].map(([label, d]) => (
            <Toolbar.Item
              key={label}
              render={
                <IconButton aria-label={label} variant="quiet">
                  <Glyph d={d} />
                </IconButton>
              }
            />
          ))}
        </Toolbar.Root>
        <span className="p-sources">Sources: none</span>
      </div>
    </>
  );
}

function Turn({
  who,
  side,
  children,
}: {
  who: string;
  side: "ask" | "answer";
  children: React.ReactNode;
}) {
  return (
    <article className={`p-turn p-turn--${side}`} aria-label={who}>
      <span className="p-speaker" aria-hidden="true">
        {who}
      </span>
      <div className="p-turn__body">{children}</div>
    </article>
  );
}

function Conversation() {
  const scroller = useRef<HTMLDivElement>(null);
  // A chat opens at its latest turn.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);
  return (
    <main className="p-main">
      <header className="p-bar">
        <h1 className="p-title">{OPEN}</h1>
        <span className="p-grow" />
        <div className="p-model">
          <Select.Root items={MODELS} defaultValue="p4">
            <Select.Trigger aria-label="Model" />
            <Select.Popup>
              {Object.entries(MODELS).map(([v, l]) => (
                <Select.Item key={v} value={v}>
                  {l}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </div>
        <Button variant="secondary">
          <Glyph d={SHARE} />
          Share
        </Button>
      </header>
      <div className="p-scroll" ref={scroller}>
        <div className="p-transcript">
          <Turn who="Ana" side="ask">
            <p>
              I want a 75% hydration loaf with 500g flour total. I use a 100%
              hydration starter at 20% of the flour. How much water do I add?
            </p>
          </Turn>
          <Turn who="Parley" side="answer">
            <Answer />
          </Turn>
          <Turn who="Ana" side="ask">
            <p>And if I bump it to 80%?</p>
          </Turn>
          <Turn who="Parley" side="answer">
            <p>
              Total water becomes 400 g, so add <strong>350 g</strong> water.
              Expect a slacker dough; give it one extra set of folds.
            </p>
          </Turn>
        </div>
      </div>
      <form className="p-composer" onSubmit={(e) => e.preventDefault()}>
        <Textarea rows={2} aria-label="Message" placeholder="Message Parley" />
        <div className="p-composer__row">
          <IconButton aria-label="Attach a file" variant="quiet">
            <Glyph d={CLIP} />
          </IconButton>
          <Field.Root>
            <Field.Label>
              <Switch name="web" />
              Search the web
            </Field.Label>
          </Field.Root>
          <span className="p-grow" />
          <IconButton aria-label="Speak a message" variant="quiet">
            <Glyph d={MIC} />
          </IconButton>
          <IconButton aria-label="Send" variant="primary" type="submit">
            <Glyph d={SEND} />
          </IconButton>
        </div>
        <p className="p-disclaimer">
          Parley can make mistakes. Check important info.
        </p>
      </form>
    </main>
  );
}

installTokens([parleyCss, parleySystemCss]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="p-app">
      <Sidebar />
      <Conversation />
    </div>
  </StrictMode>,
);
