import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, TabBar } from "../../kit";
import "../../kit/kit.css";
import "./health.css";
import { installBrand } from "./install";
import steadyCss from "../../tokens/generated/css/steady.css?raw";
import steadySystemCss from "../../tokens/generated/css/steady.system.css?raw";

// Lineup round 2, personal health: Today in brand steady (seed 703, a marathon race bib).
// Signature (tokens/brands/steady/signature.json): pin holes, bib numerals, ring dials.
// Kit parts are never restyled; health.css lays the page out with tokens only.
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

/** Move 1: a bib card, white, with a pin hole in each corner. */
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

/** Move 3: a thick open ring with rounded ends, filled to share. */
function Ring({ share, size, tone = 1, children }: { share: number; size: "l" | "s"; tone?: 1 | 2 | 4; children?: ReactNode }) {
  return (
    <span className={`st-ring st-ring--${size}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="st-ring__track" cx="50" cy="50" r="42" pathLength={100} />
        <circle
          className={`st-ring__fill st-ring__fill--${tone}`}
          cx="50"
          cy="50"
          r="42"
          pathLength={100}
          strokeDasharray={`${share * 100} 100`}
        />
      </svg>
      {children && <span className="st-ring__in">{children}</span>}
    </span>
  );
}

const WEEK = [
  ["Mon", 57],
  ["Tue", 56],
  ["Wed", 56],
  ["Thu", 55],
  ["Fri", 55],
  ["Sat", 54],
  ["Sun", 54],
] as const;

function Today() {
  return (
    <>
    <div className="st-app">
      <div className="st-status" aria-hidden="true" />
      <header className="st-hello">
        <p className="st-date">Thursday, 18 December</p>
        <h1 className="st-greet">Good morning, Sam</h1>
      </header>

      <Bib className="st-ready" label="Readiness">
        <Ring share={0.82} size="l">
          <span className="st-big">82</span>
          <span className="st-unit">of 100</span>
        </Ring>
        <div className="st-ready__text">
          <h2 className="st-h">Readiness</h2>
          <p>Well recovered. A hard workout is fine today.</p>
        </div>
      </Bib>

      <section className="st-dose" aria-label="Medication reminder">
        <p className="st-dose__what">
          <strong>Vitamin D</strong>, 1 capsule, due <span className="st-num">08:00</span>
        </p>
        <div className="st-dose__do">
          <Button variant="primary" size="s">Taken</Button>
          <Button variant="secondary" size="s">Snooze</Button>
        </div>
      </section>

      <Bib label="Sleep">
        <h2 className="st-h">Sleep</h2>
        <p className="st-figure">
          <span className="st-mid">7</span>
          <span className="st-unit">h</span> <span className="st-mid">24</span>
          <span className="st-unit">m</span>
        </p>
        <p className="st-muted">
          In bed <span className="st-num">23:10</span> to <span className="st-num">06:52</span>
        </p>
        <div className="st-stages" aria-hidden="true">
          <span className="st-stage st-stage--deep" />
          <span className="st-stage st-stage--rem" />
          <span className="st-stage st-stage--light" />
        </div>
        <dl className="st-legend">
          <div><dt><span className="st-key st-key--deep" />Deep</dt><dd>1h 18m</dd></div>
          <div><dt><span className="st-key st-key--rem" />REM</dt><dd>1h 41m</dd></div>
          <div><dt><span className="st-key st-key--light" />Light</dt><dd>4h 25m</dd></div>
        </dl>
        <p className="st-good">38 min more than your weekly average.</p>
      </Bib>

      <Bib label="Heart">
        <h2 className="st-h">Heart</h2>
        <p className="st-figure">
          <span className="st-mid">54</span>
          <span className="st-unit">bpm resting</span>
        </p>
        <p className="st-muted">
          Down 2 from last week. HRV <strong className="st-num">68 ms</strong>.
        </p>
        <ol className="st-week" aria-label="Resting heart rate this week">
          {WEEK.map(([d, v]) => (
            <li key={d} className={d === "Thu" ? "st-day st-day--now" : "st-day"}>
              <span className="st-bar" style={{ ["--v" as string]: v - 52 }} />
              <span className="st-day__v">{v}</span>
              <span className="st-day__d">{d}</span>
            </li>
          ))}
        </ol>
      </Bib>

      <Bib label="Activity">
        <h2 className="st-h">Activity</h2>
        <ul className="st-rings">
          <li>
            <Ring share={6240 / 9000} size="s" tone={1} />
            <span className="st-ring__label"><strong className="st-num">6,240</strong> of 9,000 steps</span>
          </li>
          <li>
            <Ring share={410 / 600} size="s" tone={4} />
            <span className="st-ring__label"><strong className="st-num">410</strong> of 600 kcal</span>
          </li>
          <li>
            <Ring share={22 / 30} size="s" tone={2} />
            <span className="st-ring__label"><strong className="st-num">22</strong> of 30 min exercise</span>
          </li>
        </ul>
      </Bib>
    </div>
      <TabBar.Root aria-label="Steady">
        <TabBar.Item href="#today" current icon={<Icon d={TODAY} />}>Today</TabBar.Item>
        <TabBar.Item href="#trends" icon={<Icon d={TRENDS} />}>Trends</TabBar.Item>
        <TabBar.Item href="#log" icon={<Icon d={LOG} />}>Log</TabBar.Item>
        <TabBar.Item href="#profile" icon={<Icon d={PROFILE} />}>Profile</TabBar.Item>
      </TabBar.Root>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Today />
  </StrictMode>,
);
