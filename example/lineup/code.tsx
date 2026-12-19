import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Chip, Tabs, Textarea } from "../../kit";
import "../../kit/kit.css";
import "./code.css";
import { installBrand } from "./install";
import hatchwayCss from "../../tokens/generated/css/hatchway.css?raw";
import hatchwaySystemCss from "../../tokens/generated/css/hatchway.system.css?raw";

// Lineup round 2, code hosting: one pull request in brand hatchway (seed 701, a transit map).
// Signature (tokens/brands/hatchway/signature.json): the route line, the interchange marker, line roundels.
// Kit parts are never restyled; code.css lays the page out with tokens only.
installBrand(hatchwayCss, hatchwaySystemCss);

function Glyph({ d }: { d: string }) {
  return (
    <svg
      className="hw-glyph"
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
const EYE =
  "M2 10s3-5 8-5s8 5 8 5s-3 5-8 5s-8-5-8-5zM10 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4";
const STAR =
  "M10 3l2.1 4.4l4.9.6l-3.6 3.3l.9 4.8L10 13.8l-4.3 2.3l.9-4.8L3 8l4.9-.6z";
const FORK = "M6 3v4a3 3 0 0 0 3 3h2a3 3 0 0 0 3-3V3M10 10v7";
const RERUN = "M15.5 8A6 6 0 1 0 16 11M16 4v4h-4";

const TONE: Record<string, 1 | 2 | 3 | 5> = {
  "maya-okafor": 1,
  "jonas-lindqvist": 2,
  "priya-raman": 5,
};
function Avatar({ who }: { who: string }) {
  return (
    <span className={`hw-avatar hw-avatar--${TONE[who]}`} aria-hidden="true">
      {who[0].toUpperCase()}
    </span>
  );
}
function Person({ who }: { who: string }) {
  return (
    <span className="hw-person">
      <Avatar who={who} />
      <span className="hw-strong">{who}</span>
    </span>
  );
}

/** Move 2, the interchange marker: two stops joined in one capsule where two lines meet. */
function Interchange({ from, to }: { from: string; to: string }) {
  return (
    <span className="hw-change" aria-label={`${from} into ${to}`}>
      <span className="hw-change__stop">
        <span className="hw-change__dot" aria-hidden="true" />
        <code>{to}</code>
      </span>
      <span className="hw-change__dir" aria-hidden="true">
        &larr;
      </span>
      <span className="hw-change__stop">
        <span className="hw-change__dot" aria-hidden="true" />
        <code>{from}</code>
      </span>
    </span>
  );
}

const REPO_NAV = [
  { label: "Code" },
  { label: "Pull requests", count: "23", current: true },
  { label: "Issues", count: "112" },
  { label: "Actions" },
  { label: "Settings" },
];

// Move 3, line roundels: each check has its own line colour and code.
const CHECKS = [
  { code: "T", name: "test", ok: true, time: "3m 12s", line: 3 },
  { code: "L", name: "lint", ok: true, time: "41s", line: 2 },
  { code: "TC", name: "typecheck", ok: true, time: "58s", line: 5 },
  {
    code: "IN",
    name: "integration",
    ok: false,
    time: "6m 40s",
    line: 1,
    note: "2 tests failed in webhooks.spec.ts",
  },
];

function Header() {
  return (
    <header className="hw-top">
      <div className="hw-top__row">
        <span className="hw-brand">
          <span className="hw-brand__mark" aria-hidden="true" />
          Hatchway
        </span>
        <nav className="hw-crumbs" aria-label="Repository">
          <a href="#tidal">tidal</a>
          <span className="hw-muted" aria-hidden="true">
            /
          </span>
          <a href="#ledger-sync" className="hw-strong">
            ledger-sync
          </a>
          <Chip>Public</Chip>
        </nav>
        <span className="hw-grow" />
        <Button size="s" variant="secondary">
          <Glyph d={EYE} />
          Watch <span className="hw-count">41</span>
        </Button>
        <Button size="s" variant="secondary">
          <Glyph d={STAR} />
          Star <span className="hw-count">1.2k</span>
        </Button>
        <Button size="s" variant="secondary">
          <Glyph d={FORK} />
          Fork <span className="hw-count">87</span>
        </Button>
      </div>
      <nav className="hw-repo-nav" aria-label="Repository sections">
        {REPO_NAV.map((n) => (
          <a
            key={n.label}
            href={`#${n.label}`}
            className="hw-repo-nav__item"
            aria-current={n.current ? "page" : undefined}
          >
            {n.label}
            {n.count && <span className="hw-count">{n.count}</span>}
          </a>
        ))}
      </nav>
    </header>
  );
}

/** The hero: the checks drawn as stations on the line into main; values sit on the diagram. */
function MergeLine() {
  return (
    <section className="hw-board" aria-labelledby="merge-title">
      <div className="hw-board__head">
        <div>
          <h2 id="merge-title" className="hw-board__title">
            Merge is blocked
          </h2>
          <p className="hw-muted">
            Required check <span className="hw-strong">integration</span>{" "}
            failed. 3 of 4 checks passed.
          </p>
        </div>
        <span className="hw-grow" />
        <Button variant="primary">
          <Glyph d={RERUN} />
          Re-run failed jobs
        </Button>
        <Button variant="secondary" disabled>
          Merge pull request
        </Button>
      </div>
      <ol className="hw-strip" aria-label="Checks on the way to main">
        {CHECKS.map((c) => (
          <li
            key={c.name}
            className={`hw-station${c.ok ? "" : " hw-station--failed"}`}
          >
            <span
              className={`hw-roundel hw-roundel--${c.line}`}
              aria-hidden="true"
            >
              {c.code}
            </span>
            <code className="hw-station__name">{c.name}</code>
            <span
              className={
                c.ok ? "hw-station__state" : "hw-station__state hw-bad"
              }
            >
              {c.ok ? "passed" : "failed"}{" "}
              <span className="hw-num">{c.time}</span>
            </span>
            {c.note && <span className="hw-station__note">{c.note}</span>}
          </li>
        ))}
        <li className="hw-station hw-station--end">
          <span className="hw-terminus" aria-hidden="true" />
          <code className="hw-station__name">main</code>
          <span className="hw-station__state hw-muted">not reached</span>
        </li>
      </ol>
    </section>
  );
}

function Stop({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <li className={small ? "hw-stop hw-stop--small" : "hw-stop"}>
      <span className="hw-stop__dot" aria-hidden="true" />
      <div className="hw-stop__body">{children}</div>
    </li>
  );
}

function Timeline() {
  return (
    <ol className="hw-route" aria-label="Conversation">
      <Stop>
        <article className="hw-note">
          <p className="hw-note__by">
            <Person who="maya-okafor" />
            <span className="hw-muted">opened this 2 days ago</span>
          </p>
          <p className="hw-note__text">
            Failed webhook deliveries were dropped after one attempt. This adds
            a retry queue with exponential backoff (1s, 4s, 16s, 64s, then give
            up) and a dead-letter table so support can replay them. Closes{" "}
            <a href="#455">#455</a>.
          </p>
        </article>
      </Stop>
      {[
        ["Add retry queue with backoff schedule", "a3f91c2"],
        ["Add dead_letter_deliveries table", "7be2d40"],
        ["Replay endpoint for support", "c19e8aa"],
      ].map(([msg, sha]) => (
        <Stop key={sha} small>
          <p className="hw-commit">
            <span>{msg}</span>
            <code className="hw-sha">{sha}</code>
          </p>
        </Stop>
      ))}
      <Stop>
        <p className="hw-event">
          <Person who="jonas-lindqvist" />
          <span className="hw-state hw-state--caution">requested changes</span>
          <span className="hw-muted">1 day ago</span>
        </p>
        <p className="hw-event__text">
          Backoff should have jitter, otherwise every failed delivery for an
          outage retries in lockstep.
        </p>
      </Stop>
      <Stop>
        <article className="hw-note">
          <p className="hw-note__file">
            <code>src/queue/retry.ts</code>
            <span className="hw-muted">line 42</span>
          </p>
          <div className="hw-note__reply">
            <p className="hw-note__by">
              <Person who="jonas-lindqvist" />
            </p>
            <p className="hw-note__text">
              Use full jitter here: <code>random(0, base * 2^attempt)</code>.
            </p>
          </div>
          <div className="hw-note__reply">
            <p className="hw-note__by">
              <Person who="maya-okafor" />
            </p>
            <p className="hw-note__text">
              Good call, pushed in <code className="hw-sha">5d02b7e</code>.
            </p>
          </div>
        </article>
      </Stop>
      <Stop small>
        <p className="hw-commit">
          <span>Add full jitter to backoff</span>
          <code className="hw-sha">5d02b7e</code>
        </p>
      </Stop>
      <Stop>
        <p className="hw-event">
          <Person who="priya-raman" />
          <span className="hw-state hw-state--positive">approved</span>
          <span className="hw-muted">3 hours ago</span>
        </p>
        <p className="hw-event__text">
          Dead-letter replay works locally. Nice.
        </p>
      </Stop>
      <li className="hw-stop hw-stop--compose">
        <span className="hw-stop__dot" aria-hidden="true" />
        <form className="hw-compose" onSubmit={(e) => e.preventDefault()}>
          <Tabs.Root defaultValue="write">
            <Tabs.List>
              <Tabs.Tab value="write">Write</Tabs.Tab>
              <Tabs.Tab value="preview">Preview</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="write">
              <Textarea rows={3} aria-label="Comment" />
            </Tabs.Panel>
            <Tabs.Panel value="preview">
              <p className="hw-muted">Nothing to preview.</p>
            </Tabs.Panel>
          </Tabs.Root>
          <div className="hw-compose__foot">
            <Button type="submit" variant="secondary">
              Comment
            </Button>
          </div>
        </form>
      </li>
    </ol>
  );
}

function Meta() {
  return (
    <aside className="hw-meta" aria-label="Pull request details">
      <dl>
        <div className="hw-meta__row">
          <dt>Reviewers</dt>
          <dd>
            <span className="hw-meta__line">
              <Person who="jonas-lindqvist" />
              <span className="hw-state hw-state--caution">
                changes requested
              </span>
            </span>
            <span className="hw-meta__line">
              <Person who="priya-raman" />
              <span className="hw-state hw-state--positive">approved</span>
            </span>
          </dd>
        </div>
        <div className="hw-meta__row">
          <dt>Assignees</dt>
          <dd>
            <Person who="maya-okafor" />
          </dd>
        </div>
        <div className="hw-meta__row">
          <dt>Labels</dt>
          <dd className="hw-meta__chips">
            <Chip>webhooks</Chip>
            <Chip>reliability</Chip>
          </dd>
        </div>
        <div className="hw-meta__row">
          <dt>Milestone</dt>
          <dd>Q1 reliability</dd>
        </div>
        <div className="hw-meta__row">
          <dt>Linked issue</dt>
          <dd>
            <a href="#455">#455</a> Webhooks silently dropped on 5xx
          </dd>
        </div>
      </dl>
    </aside>
  );
}

function Page() {
  return (
    <>
      <Header />
      <main className="hw-main">
        <section className="hw-head">
          <p className="hw-head__state">
            <span className="hw-state hw-state--open">Open</span>
            <span className="hw-muted hw-num">#482</span>
          </p>
          <h1 className="hw-title">
            Retry webhook deliveries with exponential backoff
          </h1>
          <p className="hw-head__sub">
            <span className="hw-strong">maya-okafor</span> wants to merge 6
            commits into
            <Interchange from="maya/webhook-retries" to="main" />
          </p>
        </section>
        <MergeLine />
        <div className="hw-cols">
          <div className="hw-conv">
            <nav className="hw-pr-tabs" aria-label="Pull request">
              {[
                ["Conversation", "9", true],
                ["Commits", "6"],
                ["Checks", "4"],
                ["Files changed", "11"],
              ].map(([label, n, cur]) => (
                <a
                  key={label as string}
                  href={`#${label}`}
                  className="hw-pr-tabs__item"
                  aria-current={cur ? "page" : undefined}
                >
                  {label} <span className="hw-count">{n}</span>
                  {label === "Files changed" && (
                    <span className="hw-diff">
                      <span className="hw-good">+418</span>{" "}
                      <span className="hw-bad">&minus;96</span>
                    </span>
                  )}
                </a>
              ))}
            </nav>
            <Timeline />
          </div>
          <Meta />
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
