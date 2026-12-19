import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Card, Chip } from "../../kit";
import "../../kit/kit.css";
import "./health.css";
import steadyCss from "../../tokens/generated/css/steady.css?raw";
import steadySystemCss from "../../tokens/generated/css/steady.system.css?raw";

// Steady, the Today screen. Brand steady's token CSS goes first in <head> (it opens with the font
// @import), as example/worlds/main.tsx installs a world's brand. Nothing here styles a kit part:
// health.css lays out the page and draws the charts from roles and scales only.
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

const READINESS = 82;

// Minutes per stage; they sum to the night's 7h 24m.
const STAGES = [
  { id: "deep", name: "Deep", minutes: 78, label: "1h 18m" },
  { id: "rem", name: "REM", minutes: 101, label: "1h 41m" },
  { id: "light", name: "Light", minutes: 265, label: "4h 25m" },
] as const;

const RESTING_WEEK = [
  { day: "Mon", bpm: 57 },
  { day: "Tue", bpm: 56 },
  { day: "Wed", bpm: 56 },
  { day: "Thu", bpm: 55 },
  { day: "Fri", bpm: 55 },
  { day: "Sat", bpm: 54 },
  { day: "Sun", bpm: 54 },
] as const;

const ACTIVITY = [
  {
    name: "Steps",
    value: "6,240",
    goal: "9,000",
    unit: "",
    share: 6240 / 9000,
  },
  {
    name: "Active energy",
    value: "410",
    goal: "600",
    unit: " kcal",
    share: 410 / 600,
  },
  { name: "Exercise", value: "22", goal: "30", unit: " min", share: 22 / 30 },
] as const;

/** A level ruler, 0 to 100: minor ticks every 5, major every 10, the reading as a filled run. */
function ReadinessRuler({ value }: { value: number }) {
  const ticks = Array.from({ length: 21 }, (_, i) => i * 5);
  return (
    <div className="s-ruler">
      <svg
        className="s-ruler__svg"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {ticks.map((t) => (
          <line
            key={t}
            className={t % 50 === 0 ? "s-tick s-tick--major" : "s-tick"}
            x1={t}
            x2={t}
            y1={t % 10 === 0 ? 6 : 10}
            y2={14}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line
          className="s-ruler__run"
          x1={0}
          x2={value}
          y1={17}
          y2={17}
          vectorEffect="non-scaling-stroke"
        />
        <line
          className="s-ruler__mark"
          x1={value}
          x2={value}
          y1={2}
          y2={20}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="s-ruler__scale" aria-hidden="true">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </div>
  );
}

/** The night as one strip, each stage as wide as its minutes. */
function SleepStrip() {
  const total = STAGES.reduce((n, s) => n + s.minutes, 0);
  const gap = 3;
  let x = 0;
  return (
    <svg
      className="s-strip"
      viewBox={`0 0 ${total} 10`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {STAGES.map((s, i) => {
        const rect = (
          <rect
            key={s.id}
            className={`s-stage s-stage--${s.id}`}
            x={x}
            y={0}
            width={s.minutes - (i < STAGES.length - 1 ? gap : 0)}
            height={10}
          />
        );
        x += s.minutes;
        return rect;
      })}
    </svg>
  );
}

/** Resting heart rate across the week: a line through seven column centres, today's point solid. */
function RestingTrend() {
  const min = 53;
  const max = 58;
  const pts = RESTING_WEEK.map((d, i) => ({
    x: ((i + 0.5) / RESTING_WEEK.length) * 700,
    y: 6 + ((max - d.bpm) / (max - min)) * 48,
  }));
  return (
    <figure className="s-trend">
      <figcaption className="s-trend__caption">
        Resting heart rate, this week
      </figcaption>
      <svg
        className="s-trend__svg"
        viewBox="0 0 700 60"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <polyline
          className="s-trend__line"
          points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
          vectorEffect="non-scaling-stroke"
        />
        {pts.map((p, i) => (
          <line
            key={i}
            className={
              i === pts.length - 1
                ? "s-trend__dot s-trend__dot--now"
                : "s-trend__dot"
            }
            x1={p.x}
            x2={p.x}
            y1={p.y}
            y2={p.y}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <ol className="s-trend__values" aria-label="Resting heart rate by day">
        {RESTING_WEEK.map((d) => (
          <li key={d.day}>
            <span className="s-trend__bpm">{d.bpm}</span>
            <span className="s-visually-hidden"> bpm on </span>
            <span className="s-trend__day">{d.day}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Meter({ share }: { share: number }) {
  return (
    <svg
      className="s-meter"
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <line
        className="s-meter__track"
        x1={0}
        x2={100}
        y1={3}
        y2={3}
        vectorEffect="non-scaling-stroke"
      />
      <line
        className="s-meter__fill"
        x1={0}
        x2={share * 100}
        y1={3}
        y2={3}
        vectorEffect="non-scaling-stroke"
      />
      <line
        className="s-meter__goal"
        x1={100}
        x2={100}
        y1={0}
        y2={6}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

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
              aria-current={t.id === "today" ? "page" : undefined}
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

function Today() {
  return (
    <div className="s-app">
      <main className="s-today">
        <header className="s-head">
          <div className="s-head__text">
            <p className="s-date">Thursday, 18 December</p>
            <h1 className="s-greet">Good morning, Sam</h1>
          </div>
          <span className="s-avatar" aria-hidden="true">
            S
          </span>
        </header>

        <section className="s-ready" aria-labelledby="ready-title">
          <h2 id="ready-title" className="s-label">
            Readiness
          </h2>
          <p className="s-score">
            <span className="s-score__value">{READINESS}</span>
            <span className="s-score__of">of 100</span>
          </p>
          <p className="s-ready__note">
            Well recovered. A hard workout is fine today.
          </p>
          <ReadinessRuler value={READINESS} />
        </section>

        <Card.Root render={<section />} aria-labelledby="med-title">
          <div className="s-med">
            <div className="s-med__text">
              <h2 id="med-title" className="s-med__name">
                Vitamin D
              </h2>
              <p className="s-muted">
                1 capsule, due <span className="s-num">08:00</span>
              </p>
            </div>
            <div className="s-med__actions">
              <Button variant="quiet" size="s">
                Snooze
              </Button>
              <Button variant="primary" size="s">
                Taken
              </Button>
            </div>
          </div>
        </Card.Root>

        <Card.Root render={<section />} aria-labelledby="sleep-title">
          <Card.Header>
            <h2 id="sleep-title">Sleep</h2>
          </Card.Header>
          <Card.Body>
            <div className="s-stat-row">
              <p className="s-stat">
                7<span className="s-stat__unit">h</span> 24
                <span className="s-stat__unit">m</span>
              </p>
              <p className="s-muted s-num">In bed 23:10 to 06:52</p>
            </div>
            <SleepStrip />
            <dl className="s-stages">
              {STAGES.map((s) => (
                <div key={s.id} className="s-stages__item">
                  <dt>
                    <span
                      className={`s-swatch s-stage--${s.id}`}
                      aria-hidden="true"
                    />
                    {s.name}
                  </dt>
                  <dd className="s-num">{s.label}</dd>
                </div>
              ))}
            </dl>
            <p className="s-muted">38 min more than your weekly average.</p>
          </Card.Body>
        </Card.Root>

        <Card.Root render={<section />} aria-labelledby="heart-title">
          <Card.Header>
            <h2 id="heart-title">Heart</h2>
          </Card.Header>
          <Card.Body>
            <div className="s-pair">
              <div>
                <p className="s-label">Resting</p>
                <p className="s-stat">
                  54<span className="s-stat__unit"> bpm</span>
                </p>
                <Chip>Down 2 from last week</Chip>
              </div>
              <div>
                <p className="s-label">HRV</p>
                <p className="s-stat">
                  68<span className="s-stat__unit"> ms</span>
                </p>
              </div>
            </div>
            <RestingTrend />
          </Card.Body>
        </Card.Root>

        <Card.Root render={<section />} aria-labelledby="move-title">
          <Card.Header>
            <h2 id="move-title">Activity</h2>
          </Card.Header>
          <Card.Body>
            <ul className="s-moves">
              {ACTIVITY.map((a) => (
                <li key={a.name} className="s-move">
                  <div className="s-move__row">
                    <span>{a.name}</span>
                    <span className="s-num">
                      {a.value}
                      <span className="s-muted">
                        {" "}
                        of {a.goal}
                        {a.unit}
                      </span>
                    </span>
                  </div>
                  <Meter share={a.share} />
                </li>
              ))}
            </ul>
          </Card.Body>
        </Card.Root>
      </main>
      <TabBar />
    </div>
  );
}

installTokens([steadyCss, steadySystemCss]);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Today />
  </StrictMode>,
);
