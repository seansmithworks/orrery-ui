import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Card, Chip, Field, Tabs, Textarea } from "../../kit";
import "../../kit/kit.css";
import "./code.css";
import hatchwayCss from "../../tokens/generated/css/hatchway.css?raw";
import hatchwaySystemCss from "../../tokens/generated/css/hatchway.system.css?raw";

// Lineup, code hosting: one pull request page in brand hatchway. Kit parts are never restyled here;
// the look comes from hatchway's token CSS, and code.css lays the page out with tokens only.
// Same install as example/worlds/main.tsx: the prefers-color-scheme block is dropped so data-theme picks the mode.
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
// Hatchway's own marks: a hatch (a square frame with its lid bar), and plain geometric status marks.
const HATCH = "M4 7h12v9H4zM4 7l2-3h8l2 3M8 11h4";
const EYE =
  "M2 10s3-5 8-5s8 5 8 5s-3 5-8 5s-8-5-8-5zM10 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4";
const STAR =
  "M10 3l2.1 4.4l4.9.6l-3.6 3.3l.9 4.8L10 13.8l-4.3 2.3l.9-4.8L3 8l4.9-.6z";
const FORK = "M6 3v4a3 3 0 0 0 3 3h2a3 3 0 0 0 3-3V3M10 10v7";
const PASS = "M4.5 10.5l3.5 3.5l7.5-8";
const FAIL = "M5.5 5.5l9 9M14.5 5.5l-9 9";
const COMMIT = "M2 10h5M13 10h5M7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0";
const CHANGES = "M10 4v7M10 14.5v.5";

function Avatar({ who, tone }: { who: string; tone: 2 | 3 | 4 }) {
  return (
    <span className={`h-avatar h-avatar--${tone}`} aria-hidden="true">
      {who[0].toUpperCase()}
    </span>
  );
}
const TONE: Record<string, 2 | 3 | 4> = {
  "maya-okafor": 3,
  "jonas-lindqvist": 2,
  "priya-raman": 4,
};
function Person({ who }: { who: string }) {
  return (
    <span className="h-person">
      <Avatar who={who} tone={TONE[who]} />
      <span className="h-strong">{who}</span>
    </span>
  );
}
function Count({ children }: { children: ReactNode }) {
  return <span className="h-count">{children}</span>;
}

const REPO_NAV = [
  { label: "Code" },
  { label: "Pull requests", count: "23", current: true },
  { label: "Issues", count: "112" },
  { label: "Actions" },
  { label: "Settings" },
];

const CHECKS = [
  { name: "test", ok: true, time: "3m 12s" },
  { name: "lint", ok: true, time: "41s" },
  { name: "typecheck", ok: true, time: "58s" },
  {
    name: "integration",
    ok: false,
    time: "6m 40s",
    note: "2 tests failed in webhooks.spec.ts",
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
        <nav className="h-crumbs" aria-label="Repository">
          <a href="#tidal">tidal</a>
          <span className="h-sep" aria-hidden="true">
            /
          </span>
          <a href="#ledger-sync" className="h-repo">
            ledger-sync
          </a>
          <Chip>Public</Chip>
        </nav>
        <span className="h-grow" />
        <div className="h-social">
          <Button size="s">
            <Glyph d={EYE} />
            Watch <Count>41</Count>
          </Button>
          <Button size="s">
            <Glyph d={STAR} />
            Star <Count>1.2k</Count>
          </Button>
          <Button size="s">
            <Glyph d={FORK} />
            Fork <Count>87</Count>
          </Button>
        </div>
      </div>
      <nav className="h-nav" aria-label="ledger-sync">
        {REPO_NAV.map((n) => (
          <a
            key={n.label}
            href={`#${n.label}`}
            className="h-nav__link"
            aria-current={n.current ? "page" : undefined}
          >
            {n.label}
            {n.count && <Count>{n.count}</Count>}
          </a>
        ))}
      </nav>
    </header>
  );
}

function Event({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <li className="h-event">
      <span className="h-event__mark">{mark}</span>
      <div className="h-event__body">{children}</div>
    </li>
  );
}

function Conversation() {
  return (
    <div className="h-convo">
      <Card.Root render={<article />} aria-labelledby="desc-by">
        <Card.Header>
          <p id="desc-by" className="h-byline">
            <Person who="maya-okafor" />
            <span className="h-muted">opened this 2 days ago</span>
          </p>
        </Card.Header>
        <Card.Body>
          <p className="h-prose">
            Failed webhook deliveries were dropped after one attempt. This adds
            a retry queue with exponential backoff (1s, 4s, 16s, 64s, then give
            up) and a dead-letter table so support can replay them. Closes{" "}
            <a href="#455">#455</a>.
          </p>
        </Card.Body>
      </Card.Root>

      <ol className="h-log">
        <Event mark={<Glyph d={COMMIT} />}>
          <ul className="h-commits">
            {[
              ["Add retry queue with backoff schedule", "a3f91c2"],
              ["Add dead_letter_deliveries table", "7be2d40"],
              ["Replay endpoint for support", "c19e8aa"],
            ].map(([msg, sha]) => (
              <li key={sha} className="h-commit">
                <span>{msg}</span>
                <code className="h-sha">{sha}</code>
              </li>
            ))}
          </ul>
        </Event>

        <Event mark={<Avatar who="jonas-lindqvist" tone={2} />}>
          <Card.Root render={<article />} aria-labelledby="rev-jonas">
            <Card.Header>
              <p id="rev-jonas" className="h-byline">
                <span className="h-strong">jonas-lindqvist</span>
                <span className="h-verdict">
                  <Glyph d={CHANGES} />
                  Requested changes
                </span>
                <span className="h-muted">1 day ago</span>
              </p>
            </Card.Header>
            <Card.Body>
              <p className="h-prose">
                Backoff should have jitter, otherwise every failed delivery for
                an outage retries in lockstep.
              </p>
            </Card.Body>
          </Card.Root>
        </Event>

        <Event mark={<Avatar who="jonas-lindqvist" tone={2} />}>
          <Card.Root render={<article />} aria-labelledby="thread-file">
            <Card.Header>
              <p id="thread-file" className="h-file">
                <code>src/queue/retry.ts</code>
                <span className="h-muted">line 42</span>
              </p>
            </Card.Header>
            <Card.Body>
              <div className="h-reply">
                <p className="h-byline">
                  <Person who="jonas-lindqvist" />
                </p>
                <p className="h-prose">
                  Use full jitter here: <code>random(0, base * 2^attempt)</code>
                  .
                </p>
              </div>
              <div className="h-reply h-reply--next">
                <p className="h-byline">
                  <Person who="maya-okafor" />
                </p>
                <p className="h-prose">
                  Good call, pushed in <code className="h-sha">5d02b7e</code>.
                </p>
              </div>
            </Card.Body>
          </Card.Root>
        </Event>

        <Event mark={<Glyph d={COMMIT} />}>
          <ul className="h-commits">
            <li className="h-commit">
              <span>Add full jitter to backoff</span>
              <code className="h-sha">5d02b7e</code>
            </li>
          </ul>
        </Event>

        <Event mark={<Avatar who="priya-raman" tone={4} />}>
          <Card.Root render={<article />} aria-labelledby="rev-priya">
            <Card.Header>
              <p id="rev-priya" className="h-byline">
                <span className="h-strong">priya-raman</span>
                <span className="h-verdict">
                  <Glyph d={PASS} />
                  Approved
                </span>
                <span className="h-muted">3 hours ago</span>
              </p>
            </Card.Header>
            <Card.Body>
              <p className="h-prose">Dead-letter replay works locally. Nice.</p>
            </Card.Body>
          </Card.Root>
        </Event>
      </ol>

      <Card.Root render={<section />} aria-label="Add a comment">
        <Card.Body>
          <Tabs.Root defaultValue="write">
            <Tabs.List aria-label="Comment editor">
              <Tabs.Tab value="write">Write</Tabs.Tab>
              <Tabs.Tab value="preview">Preview</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="write">
              <Field.Root name="comment">
                <Field.Label>Comment</Field.Label>
                <Textarea rows={4} />
              </Field.Root>
            </Tabs.Panel>
            <Tabs.Panel value="preview" />
          </Tabs.Root>
        </Card.Body>
        <Card.Footer>
          <Button>Comment</Button>
        </Card.Footer>
      </Card.Root>
    </div>
  );
}

function MergeGate() {
  return (
    <Card.Root render={<section />} aria-labelledby="gate-title">
      <Card.Header>
        <h2 id="gate-title">Merge is blocked</h2>
        <p className="h-muted">Required check integration failed.</p>
      </Card.Header>
      <Card.Body>
        <ul className="h-checks" aria-label="4 checks">
          {CHECKS.map((c) => (
            <li
              key={c.name}
              className={c.ok ? "h-check" : "h-check h-check--failed"}
            >
              <Glyph d={c.ok ? PASS : FAIL} />
              <code className="h-check__name">{c.name}</code>
              <span className="h-check__state">
                {c.ok ? "passed" : "failed"}
              </span>
              <span className="h-check__time">{c.time}</span>
              {c.note && <span className="h-check__note">{c.note}</span>}
            </li>
          ))}
        </ul>
      </Card.Body>
      <Card.Footer>
        <Button disabled>Merge pull request</Button>
        <Button variant="primary">Re-run failed jobs</Button>
      </Card.Footer>
    </Card.Root>
  );
}

function Meta() {
  return (
    <dl className="h-meta">
      <div className="h-meta__group">
        <dt>Reviewers</dt>
        <dd>
          <Person who="jonas-lindqvist" />
          <span className="h-verdict">
            <Glyph d={CHANGES} />
            changes requested
          </span>
        </dd>
        <dd>
          <Person who="priya-raman" />
          <span className="h-verdict">
            <Glyph d={PASS} />
            approved
          </span>
        </dd>
      </div>
      <div className="h-meta__group">
        <dt>Assignees</dt>
        <dd>
          <Person who="maya-okafor" />
        </dd>
      </div>
      <div className="h-meta__group">
        <dt>Labels</dt>
        <dd className="h-chips">
          <Chip>webhooks</Chip>
          <Chip>reliability</Chip>
        </dd>
      </div>
      <div className="h-meta__group">
        <dt>Milestone</dt>
        <dd>Q1 reliability</dd>
      </div>
      <div className="h-meta__group">
        <dt>Linked issue</dt>
        <dd className="h-issue">
          <a href="#455">
            <span className="h-num">#455</span> Webhooks silently dropped on 5xx
          </a>
        </dd>
      </div>
    </dl>
  );
}

function PullRequest() {
  return (
    <>
      <Header />
      <main className="h-page">
        <div className="h-head">
          <p className="h-state">
            <Chip>Open</Chip>
            <span className="h-num">#482</span>
          </p>
          <h1 className="h-title">
            Retry webhook deliveries with exponential backoff
          </h1>
          <p className="h-sub">
            <span className="h-strong">maya-okafor</span> wants to merge 6
            commits into <code className="h-ref">main</code> from{" "}
            <code className="h-ref">maya/webhook-retries</code>
          </p>
        </div>
        <div className="h-columns">
          <Tabs.Root defaultValue="conversation">
            <Tabs.List aria-label="Pull request">
              <Tabs.Tab value="conversation">
                Conversation <Count>9</Count>
              </Tabs.Tab>
              <Tabs.Tab value="commits">
                Commits <Count>6</Count>
              </Tabs.Tab>
              <Tabs.Tab value="checks">
                Checks <Count>4</Count>
              </Tabs.Tab>
              <Tabs.Tab value="files">
                Files changed <Count>11</Count>
                <span className="h-diff">+418 &minus;96</span>
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="conversation">
              <Conversation />
            </Tabs.Panel>
            <Tabs.Panel value="commits" />
            <Tabs.Panel value="checks" />
            <Tabs.Panel value="files" />
          </Tabs.Root>
          <aside className="h-side" aria-label="Pull request details">
            <MergeGate />
            <Meta />
          </aside>
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PullRequest />
  </StrictMode>,
);
