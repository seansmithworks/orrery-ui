import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Tabs } from "../../kit";
import "../../kit/kit.css";
import footholdCss from "../../tokens/generated/css/foothold.css?raw";
import footholdSystemCss from "../../tokens/generated/css/foothold.system.css?raw";
import "./invest.css";

// Lineup, investing: Foothold's portfolio home. The look comes from brand foothold's generated token CSS
// (tokens/brands/foothold) on the Orrery kit, wired the way example/worlds/main.tsx wires a world. This file
// and invest.css style only the page's own elements; no kit part is restyled. Light mode only.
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

const RANGES = ["1D", "1W", "1M", "3M", "YTD", "1Y", "ALL"] as const;
const INTRADAY = [
  47899, 47950, 48020, 47980, 48110, 48160, 48090, 48200, 48250, 48190, 48280,
  48300, 48290, 48312,
];
const PREV_CLOSE = 47899.19;

const HOLDINGS = [
  {
    sym: "NVDA",
    shares: 40,
    price: "$142.18",
    day: "+2.41%",
    up: true,
    value: "$5,687.20",
  },
  {
    sym: "AAPL",
    shares: 52,
    price: "$248.30",
    day: "\u22120.37%",
    up: false,
    value: "$12,911.60",
  },
  {
    sym: "VTI",
    shares: 61,
    price: "$296.52",
    day: "+0.88%",
    up: true,
    value: "$18,087.72",
  },
  {
    sym: "MSFT",
    shares: 18,
    price: "$447.10",
    day: "+0.52%",
    up: true,
    value: "$8,047.80",
  },
];
const WATCH = [
  { sym: "TSLA", price: "$431.20", day: "\u22121.94%", up: false },
  { sym: "AMZN", price: "$226.65", day: "+1.12%", up: true },
  { sym: "COST", price: "$955.40", day: "+0.21%", up: true },
];
const NAV = ["Home", "Discover", "Activity", "Account"] as const;

/** Direction as a step up or a step down, so a change never relies on colour. */
function Step({ up }: { up: boolean }) {
  return (
    <svg className="f-step" viewBox="0 0 12 12" aria-hidden="true">
      <path d={up ? "M1 10.5h4v-4h4v-4h2" : "M1 1.5h4v4h4v4h2"} />
    </svg>
  );
}

function Change({ up, children }: { up: boolean; children: string }) {
  return (
    <span className="f-change">
      <Step up={up} />
      <span className="f-sr">{up ? "Up " : "Down "}</span>
      {children}
    </span>
  );
}

/** The 1D chart: one ledge per half hour, risers between, the ground gained above yesterday's close filled. */
function DayChart() {
  const W = 358;
  const H = 148;
  const top = 12;
  const lo = 47880;
  const hi = 48330;
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (H - top);
  const w = W / INTRADAY.length;
  let line = `M0 ${y(INTRADAY[0]).toFixed(1)}`;
  INTRADAY.forEach((v, i) => {
    line += ` V${y(v).toFixed(1)} H${((i + 1) * w).toFixed(1)}`;
  });
  const base = y(PREV_CLOSE).toFixed(1);
  const area = `${line} V${base} H0 Z`;
  const end = { x: W, y: y(INTRADAY[INTRADAY.length - 1]) };
  return (
    <figure className="f-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Portfolio value today, 09:30 to 16:00, rising from $47,899 to $48,312, above the previous close of $47,899.19."
      >
        <path className="f-chart__ground" d={area} />
        <line className="f-chart__close" x1="0" x2={W} y1={base} y2={base} />
        <path className="f-chart__line" d={line} />
        <rect
          className="f-chart__hold"
          x={end.x - 7}
          y={end.y - 3.5}
          width="7"
          height="7"
        />
      </svg>
      <figcaption className="f-chart__axis">
        <span>09:30</span>
        <span>Prev close 47,899.19</span>
        <span>16:00</span>
      </figcaption>
    </figure>
  );
}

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

      <main className="f-main">
        <section className="f-value" aria-labelledby="total">
          <h1 id="total" className="f-caption">
            Total value
          </h1>
          <data className="f-total" value="48312.07">
            $48,312.07
          </data>
          <dl className="f-gains">
            <div>
              <dt>Today</dt>
              <dd>
                <Change up>+$412.88 (+0.86%)</Change>
              </dd>
            </div>
            <div>
              <dt>All time</dt>
              <dd>
                <Change up>+$9,104.50 (+23.22%)</Change>
              </dd>
            </div>
          </dl>
        </section>

        <Tabs.Root defaultValue="1D">
          <Tabs.List aria-label="Chart range">
            {RANGES.map((r) => (
              <Tabs.Tab key={r} value={r}>
                {r}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value="1D">
            <DayChart />
          </Tabs.Panel>
        </Tabs.Root>

        <section className="f-power" aria-label="Buying power">
          <div className="f-power__text">
            <span className="f-caption">Buying power</span>
            <data className="f-figure" value="2150">
              $2,150.00
            </data>
          </div>
          <Button variant="secondary">Deposit</Button>
          <Button variant="primary">Trade</Button>
        </section>

        <p className="f-note">Dividend from VTI, $41.20, pays 24 Dec.</p>

        <section aria-labelledby="holdings" className="f-section">
          <h2 id="holdings" className="f-heading">
            Holdings
          </h2>
          <ul className="f-rows">
            {HOLDINGS.map((h) => (
              <li key={h.sym} className="f-row">
                <span className="f-row__name">
                  <span className="f-sym">{h.sym}</span>
                  <span className="f-caption">
                    {h.shares} shares at {h.price}
                  </span>
                </span>
                <span className="f-row__nums">
                  <span className="f-figure">{h.value}</span>
                  <Change up={h.up}>{h.day}</Change>
                </span>
              </li>
            ))}
            <li className="f-row">
              <span className="f-row__name">
                <span className="f-sym">Cash</span>
              </span>
              <span className="f-row__nums">
                <span className="f-figure">$3,577.75</span>
              </span>
            </li>
          </ul>
        </section>

        <section aria-labelledby="watchlist" className="f-section">
          <h2 id="watchlist" className="f-heading">
            Watchlist
          </h2>
          <ul className="f-rows">
            {WATCH.map((w) => (
              <li key={w.sym} className="f-row">
                <span className="f-sym">{w.sym}</span>
                <span className="f-row__nums">
                  <span className="f-figure">{w.price}</span>
                  <Change up={w.up}>{w.day}</Change>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <p className="f-disclaimer">Prices delayed 15 min. Fictional demo.</p>
      </main>

      <nav className="f-tabbar" aria-label="Sections">
        {NAV.map((n) => (
          <a
            key={n}
            href={`#${n.toLowerCase()}`}
            className="f-tabbar__item"
            aria-current={n === "Home" ? "page" : undefined}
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
