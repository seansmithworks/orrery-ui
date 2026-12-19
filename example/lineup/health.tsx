import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, TabBar } from "../../kit";
import "../../kit/kit.css";
import "./health.css";
import { installBrand } from "./install";
import steadyCss from "../../tokens/generated/css/steady.css?raw";
import steadySystemCss from "../../tokens/generated/css/steady.system.css?raw";

// Lineup round 3, personal health: Today in brand steady (seed 703, a marathon race bib).
// Signature (tokens/brands/steady/signature.json): figure first (each card opens on its figure, the name and
// detail under it), and small units beside the figures.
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

/** Move 1, figure first: a white card that opens on its figure; the card's name and detail sit under it. */
function Card({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <section className={`st-card${className ? ` ${className}` : ""}`} aria-label={label}>
      {children}
    </section>
  );
}

/** A thin meter for progress toward a goal. */
function Meter({ share }: { share: number }) {
  return (
    <span className="st-meter" aria-hidden="true">
      <span style={{ ["--share" as string]: share }} />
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

      <Card className="st-ready" label="Readiness">
        <p className="st-figure" data-crop>
          <span className="st-big">82</span>
          <span className="st-unit">of 100</span>
        </p>
        <h2 className="st-h">Readiness</h2>
        <p className="st-lede">Well recovered. A hard workout is fine today.</p>
        <Meter share={0.82} />
      </Card>

      <section className="st-dose" aria-label="Medication reminder">
        <p className="st-dose__what">
          <strong>Vitamin D</strong>, 1 capsule, due <span className="st-num">08:00</span>
        </p>
        <div className="st-dose__do">
          <Button variant="primary" size="s">Taken</Button>
          <Button variant="secondary" size="s">Snooze</Button>
        </div>
      </section>

      <Card label="Sleep">
        <p className="st-figure">
          <span className="st-mid">7</span>
          <span className="st-unit">h</span>
          <span className="st-mid">24</span>
          <span className="st-unit">m</span>
        </p>
        <h2 className="st-h">Sleep</h2>
        <p className="st-muted">
          In bed <span className="st-num">23:10</span> to <span className="st-num">06:52</span>.{" "}
          <span className="st-good">38 min more than your weekly average.</span>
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
      </Card>

      <Card label="Heart">
        <p className="st-figure">
          <span className="st-mid">54</span>
          <span className="st-unit">bpm resting</span>
        </p>
        <h2 className="st-h">Heart</h2>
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
      </Card>

      <Card label="Activity">
        <h2 className="st-h">Activity</h2>
        <ul className="st-goals">
          {[
            ["6,240", "of 9,000 steps", 6240 / 9000],
            ["410", "of 600 kcal", 410 / 600],
            ["22", "of 30 min exercise", 22 / 30],
          ].map(([n, of, share]) => (
            <li key={of as string}>
              <p className="st-figure">
                <span className="st-small">{n}</span>
                <span className="st-unit">{of}</span>
              </p>
              <Meter share={share as number} />
            </li>
          ))}
        </ul>
      </Card>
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
