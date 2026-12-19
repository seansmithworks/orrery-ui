import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Button, TabBar } from "../../kit";
import "../../kit/kit.css";
import "./invest.css";
import { installBrand } from "./install";
import footholdCss from "../../tokens/generated/css/foothold.css?raw";
import footholdSystemCss from "../../tokens/generated/css/foothold.system.css?raw";

// Lineup round 3, investing: Portfolio home in brand foothold (seed 704, an auction catalogue).
// Signature (tokens/brands/foothold/signature.json): catalogue lots (every list is numbered lots, the number in
// its own margin column), and serif figures over the sans labels.
// Kit parts are never restyled; invest.css lays the page out with tokens only.
installBrand(footholdCss, footholdSystemCss);

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const HOME = "M4 11l8-6l8 6v8h-5v-5H9v5H4z";
const DISCOVER = "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M15 9l-2 4l-4 2l2-4z";
const ACTIVITY = "M4 12h4l2-5l4 10l2-5h4";
const ACCOUNT = "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 20c1-4 4-6 8-6s7 2 8 6";

const POINTS = [47899, 47950, 48020, 47980, 48110, 48160, 48090, 48200, 48250, 48190, 48280, 48300, 48290, 48312];
const PREV = 47899.19;
const W = 358, H = 96, LO = 47870, HI = 48330;
const x = (i: number) => (i / 13) * W;
const y = (v: number) => H - ((v - LO) / (HI - LO)) * H;
const PATH = POINTS.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
const RANGES = ["1D", "1W", "1M", "3M", "YTD", "1Y", "ALL"];

const HOLDINGS = [
  { sym: "NVDA", shares: "40 shares", price: "$142.18", day: "+2.41%", up: true, value: "$5,687.20" },
  { sym: "AAPL", shares: "52 shares", price: "$248.30", day: "\u22120.37%", up: false, value: "$12,911.60" },
  { sym: "VTI", shares: "61 shares", price: "$296.52", day: "+0.88%", up: true, value: "$18,087.72" },
  { sym: "MSFT", shares: "18 shares", price: "$447.10", day: "+0.52%", up: true, value: "$8,047.80" },
];
const WATCH = [
  { sym: "TSLA", price: "$431.20", day: "\u22121.94%", up: false },
  { sym: "AMZN", price: "$226.65", day: "+1.12%", up: true },
  { sym: "COST", price: "$955.40", day: "+0.21%", up: true },
];

function Home() {
  return (
    <>
      <div className="fh-app">
        <div className="fh-status" aria-hidden="true" />
        <header className="fh-top">
          <span className="fh-brand" data-mask>Foothold</span>
          <span className="fh-muted">Portfolio</span>
        </header>

        <section className="fh-leaf fh-hero" aria-label="Portfolio value" data-crop>
          <h1 className="fh-total">$48,312.07</h1>
          {/* The day and all-time change, written as a sentence. */}
          <p className="fh-prose">
            Up <span className="fh-up">$412.88</span> today, or <span className="fh-up">+0.86%</span>; up{" "}
            <span className="fh-up">$9,104.50</span> all time, or <span className="fh-up">+23.22%</span>.
          </p>
          <figure className="fh-chart">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Portfolio value today, 09:30 to 16:00, rising from 47,899 to 48,312">
              <line className="fh-chart__prev" x1="0" x2={W} y1={y(PREV)} y2={y(PREV)} />
              <path className="fh-chart__line" d={PATH} />
              <circle className="fh-chart__dot" cx={x(13)} cy={y(48312)} r="4" />
            </svg>
            <figcaption className="fh-chart__cap">
              <span>09:30</span>
              <span>Previous close 47,899.19</span>
              <span>16:00</span>
            </figcaption>
          </figure>
          <div className="fh-ranges" role="group" aria-label="Chart range">
            {RANGES.map((r) => (
              <button key={r} type="button" className="fh-range" aria-pressed={r === "1D"}>
                {r}
              </button>
            ))}
          </div>
          <div className="fh-cash">
            <p>
              <span className="fh-muted">Buying power</span>
              <strong className="fh-num fh-cash__v">$2,150.00</strong>
            </p>
            <div className="fh-cash__do">
              <Button variant="quiet" size="s">Deposit</Button>
              <Button variant="primary" size="s">Trade</Button>
            </div>
          </div>
        </section>

        <section className="fh-leaf" aria-labelledby="h-hold">
          <h2 id="h-hold" className="fh-h">Holdings</h2>
          {/* Move 1: catalogue lots, the number in its own margin column. */}
          <ol className="fh-lots">
            {HOLDINGS.map((h, i) => (
              <li key={h.sym} className="fh-lot">
                <span className="fh-lot__no">{i + 1}</span>
                <span className="fh-lot__what">
                  <strong>{h.sym}</strong>
                  <span className="fh-muted">
                    {h.shares} at {h.price}
                  </span>
                </span>
                <span className="fh-lot__val">
                  <strong className="fh-num">{h.value}</strong>
                  <span className={h.up ? "fh-up" : "fh-down"}>{h.day}</span>
                </span>
              </li>
            ))}
            <li className="fh-lot">
              <span className="fh-lot__no">5</span>
              <span className="fh-lot__what">
                <strong>Cash</strong>
              </span>
              <span className="fh-lot__val">
                <strong className="fh-num">$3,577.75</strong>
              </span>
            </li>
          </ol>
          <p className="fh-note">Dividend from VTI, $41.20, pays 24 Dec.</p>
        </section>

        <section className="fh-leaf" aria-labelledby="h-watch">
          <h2 id="h-watch" className="fh-h">Watchlist</h2>
          <ol className="fh-lots">
            {WATCH.map((w, i) => (
              <li key={w.sym} className="fh-lot">
                <span className="fh-lot__no">{i + 1}</span>
                <span className="fh-lot__what">
                  <strong>{w.sym}</strong>
                </span>
                <span className="fh-lot__val">
                  <strong className="fh-num">{w.price}</strong>
                  <span className={w.up ? "fh-up" : "fh-down"}>{w.day}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <p className="fh-fine">Prices delayed 15 min. Fictional demo.</p>
      </div>
      <TabBar.Root aria-label="Foothold">
        <TabBar.Item href="#home" current icon={<Icon d={HOME} />}>Home</TabBar.Item>
        <TabBar.Item href="#discover" icon={<Icon d={DISCOVER} />}>Discover</TabBar.Item>
        <TabBar.Item href="#activity" icon={<Icon d={ACTIVITY} />}>Activity</TabBar.Item>
        <TabBar.Item href="#account" icon={<Icon d={ACCOUNT} />}>Account</TabBar.Item>
      </TabBar.Root>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
