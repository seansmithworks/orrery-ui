import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  DISHES,
  LOTS,
  PASS_MARK,
  SEEDS,
  STATUS_WORD,
  TODAY,
  abnormal,
  curve,
  nextCount,
  normal,
  record,
  remaining,
  status,
  type Lot,
  type Status,
} from "../../germane/data";
// @ts-ignore The example has no types for CSS imports.
import "./app.css";

const VIEWS = ["All", "Count today", "Growing", "Finished"] as const;
type View = (typeof VIEWS)[number];
type Sort = "none" | "desc" | "asc";

const inView = (view: View, s: Status) =>
  view === "All" || (view === "Count today" ? s === "due" : view === "Growing" ? s === "running" : s === "passed" || s === "failed");
const countedToday = (l: Lot) => l.counts.at(-1)?.day === l.day;
const lastDay = (l: Lot) => l.schedule.at(-1)!;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function App() {
  const [lots, setLots] = useState(LOTS);
  const [openId, setOpenId] = useState(LOTS[0]!.id);
  const [view, setView] = useState<View>("All");
  const [sort, setSort] = useState<Sort>("none");
  const [counting, setCounting] = useState<Lot | null>(null);
  const [fresh, setFresh] = useState<{ id: string; n: number } | null>(null);
  const [said, setSaid] = useState("");
  const detail = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const due = lots.filter((l) => status(l) === "due");
  const open = lots.find((l) => l.id === openId)!;
  const rows = useMemo(() => {
    const shown = lots.filter((l) => inView(view, status(l)));
    if (sort === "none") return shown;
    return [...shown].sort((a, b) => (sort === "desc" ? normal(b) - normal(a) : normal(a) - normal(b)));
  }, [lots, view, sort]);

  const show = (id: string) => {
    setOpenId(id);
    if (id !== openId) setFresh(null);
  };

  /** Where the open lot sits below the list, picking one takes the person to it. */
  const pick = (id: string) => {
    show(id);
    if (matchMedia("(min-width: 1360px)").matches) return;
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    });
  };

  const backToList = () => {
    const row = list.current?.querySelector<HTMLElement>("[aria-current]") ?? list.current?.querySelector<HTMLElement>("button");
    row?.focus({ preventScroll: true });
    (row ?? list.current)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
  };

  const arrows = (e: KeyboardEvent<HTMLUListElement>) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const next = buttons[buttons.indexOf(document.activeElement as HTMLButtonElement) + step];
    if (!next) return;
    e.preventDefault();
    next.focus();
    show(next.dataset.lot!);
  };

  const countNext = () => {
    const lot = due[0];
    if (!lot) return;
    show(lot.id);
    setCounting(lot);
  };

  const save = (lot: Lot, n: number, a: number) => {
    const next = record(lot, n, a);
    setLots((all) => all.map((l) => (l.id === lot.id ? next : l)));
    setFresh((f) => ({ id: lot.id, n: (f?.n ?? 0) + 1 }));
    setSaid(`Saved. ${lot.latin} is ${normal(next)}% up. ${STATUS_WORD[status(next)]}.`);
  };

  return (
    <div className="gm">
      <Sidebar due={due.length} />
      <main className="gm-main">
        <header className="gm-head">
          <div>
            <h1>
              {due.length || "No"} {plural(due.length, "tray", "trays")} to count today
            </h1>
            <p>{TODAY}, Room 2 at 20 °C</p>
          </div>
          <button type="button" className="gm-btn gm-btn-main" aria-disabled={due.length === 0 || undefined} onClick={countNext}>
            Count next tray
          </button>
        </header>

        <div className="gm-work">
          <section className="gm-list" aria-label="Lots">
            <div className="gm-views" role="group" aria-label="Views">
              {VIEWS.map((v) => (
                <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)}>
                  {v} <span>{lots.filter((l) => inView(v, status(l))).length}</span>
                </button>
              ))}
            </div>
            <div className="gm-cols">
              <span>Species</span>
              <span>Lot</span>
              <span>Day</span>
              <button
                type="button"
                data-sort={sort}
                onClick={() => setSort(sort === "none" ? "desc" : sort === "desc" ? "asc" : "none")}
              >
                Percent up
                <svg viewBox="0 0 10 14" aria-hidden="true">
                  <path className="gm-up" d="M2 5.5 5 2.5l3 3" />
                  <path className="gm-down" d="m2 8.5 3 3 3-3" />
                </svg>
                <span className="gm-sr">
                  {sort === "none" ? "not sorted" : sort === "desc" ? "sorted high to low" : "sorted low to high"}
                </span>
              </button>
              <span>Status</span>
            </div>
            <ul ref={list} className="gm-rows" onKeyDown={arrows}>
              {rows.map((l) => {
                const s = status(l);
                return (
                  <li key={l.id}>
                    <button type="button" data-lot={l.id} aria-current={l.id === openId || undefined} onClick={() => pick(l.id)}>
                      <span className="gm-name">
                        <i lang="la">{l.latin}</i> <span>{l.common}</span>
                      </span>
                      <span className="gm-lot">{l.id}</span>
                      <span className="gm-day">Day {l.day}</span>
                      <span className="gm-pct">
                        <span>{normal(l)}%</span>
                        <Trend lot={l} />
                      </span>
                      <span className="gm-status" data-s={s}>
                        {STATUS_WORD[s]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {rows.length === 0 && <p className="gm-empty">No lots here today.</p>}
          </section>

          <section ref={detail} className="gm-open" tabIndex={-1} aria-label={`${open.latin}, open lot`}>
            <OpenLot
              key={open.id}
              lot={open}
              fresh={fresh?.id === open.id ? fresh.n : 0}
              onCount={() => setCounting(open)}
              onBack={backToList}
            />
          </section>
        </div>
      </main>
      <p className="gm-sr" role="status">
        {said}
      </p>
      {counting && <CountDialog lot={counting} onSave={save} onClose={() => setCounting(null)} />}
    </div>
  );
}

/* Sidebar ------------------------------------------------------------------ */

const NAV: { name: string; icon: ReactNode }[] = [
  { name: "Germination", icon: <path d="M10 17V9.5M10 11C10 7.5 7.5 5 3.5 5 3.5 8.8 6 11 10 11ZM10 9c0-3 2.2-5 6.5-5 0 3.6-2.4 5.6-6.5 5.6" /> },
  { name: "Vault", icon: <path d="M3 4h14v12H3zM3 10h14M8.5 7h3M8.5 13h3" /> },
  { name: "Collections", icon: <path d="M3 3.5h5.5V9H3zM11.5 3.5H17V9h-5.5zM3 11.5h5.5V17H3zM11.5 11.5H17V17h-5.5z" /> },
  { name: "Reports", icon: <path d="M3 17h14M5.5 13.5v-3M10 13.5V4M14.5 13.5V7.5" /> },
];

function Sidebar({ due }: { due: number }) {
  const [menu, setMenu] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  return (
    <div
      className="gm-side"
      data-menu={menu ? "open" : "closed"}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !menu) return;
        setMenu(false);
        button.current?.focus();
      }}
    >
      <div className="gm-brand">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path className="gm-brand-leaf" d="M12 13C12 7.5 8.5 4 2.5 4 2.5 9.6 6 13 12 13ZM12 10.5C12 6 15 3 21.5 3 21.5 7.8 18 10.5 12 10.5Z" />
          <path className="gm-brand-stem" d="M12 9.5V21" />
        </svg>
        <span>Germane</span>
        <button ref={button} type="button" className="gm-menu" aria-expanded={menu} aria-controls={id} onClick={() => setMenu(!menu)}>
          Menu
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d={menu ? "m5 5 10 10M15 5 5 15" : "M3 6.5h14M3 13.5h14"} />
          </svg>
        </button>
      </div>
      <div className="gm-side-body" id={id}>
        <nav aria-label="Germane">
          {NAV.map(({ name, icon }, i) => (
            <a key={name} href={`#${name.toLowerCase()}`} aria-current={i === 0 ? "page" : undefined} onClick={() => setMenu(false)}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                {icon}
              </svg>
              {name}
              {i === 0 && due > 0 && (
                <span className="gm-badge">
                  {due}
                  <span className="gm-sr"> to count today</span>
                </span>
              )}
            </a>
          ))}
        </nav>
        <p>Mara Quill, Room 2</p>
      </div>
    </div>
  );
}

/* List trend --------------------------------------------------------------- */

function Trend({ lot }: { lot: Lot }) {
  const x = (d: number) => 2 + (d / lastDay(lot)) * 40;
  const y = (t: number) => 18 - (t / SEEDS) * 16;
  const points = curve(lot);
  const end = points.at(-1)!;
  return (
    <svg className="gm-trend" viewBox="0 0 45 20" aria-hidden="true">
      <path className="gm-trend-pass" d={`M2 ${y(PASS_MARK)}H42`} />
      <path className="gm-trend-line" d={"M" + points.map((p) => `${x(p.day)} ${y(p.total)}`).join("L")} />
      <circle cx={x(end.day)} cy={y(end.total)} r="2.2" />
    </svg>
  );
}

/* Open lot ----------------------------------------------------------------- */

function OpenLot({ lot, fresh, onCount, onBack }: { lot: Lot; fresh: number; onCount: () => void; onBack: () => void }) {
  const [lit, setLit] = useState<number | null>(null);
  const s = status(lot);
  const up = normal(lot);
  const next = nextCount(lot);
  const gap = Math.abs(PASS_MARK - up);
  const canCount = s === "due" || countedToday(lot);
  const ended = s === "passed" || s === "failed";

  return (
    <div className="gm-lotpage">
      <button type="button" className="gm-back" onClick={onBack}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m5 11.5 5-5 5 5" />
        </svg>
        Back to the list
      </button>

      <div className="gm-title">
        <div>
          <h2 lang="la">{lot.latin}</h2>
          <p>
            <span>{lot.common}</span>
            <span className="gm-mono">{lot.id}</span>
            <span>Day {lot.day}</span>
            <span className="gm-status" data-s={s}>
              {STATUS_WORD[s]}
            </span>
          </p>
        </div>
        {canCount ? (
          <button type="button" className="gm-btn" onClick={onCount}>
            {countedToday(lot) ? "Correct count" : "Count tray"}
          </button>
        ) : (
          <p className="gm-next">{ended ? `Test ended on day ${lot.counts.at(-1)!.day}` : `Next count on day ${next}`}</p>
        )}
      </div>

      <div className="gm-pair">
        <Tray lot={lot} lit={lit} fresh={fresh} />
        <div className="gm-result">
          <p className="gm-figure">
            {up}
            <span>%</span>
          </p>
          <p className="gm-against">
            {s === "passed"
              ? gap === 0
                ? "Up, right on the 85% pass mark"
                : `Up, ${gap} over the 85% pass mark`
              : s === "failed"
                ? `Up, ${gap} short of the 85% pass mark`
                : `Up, ${gap} more to the 85% pass mark`}
          </p>
          <Chart lot={lot} lit={lit} />
        </div>
      </div>

      <div className="gm-pair gm-pair-low">
        <Counts lot={lot} onLight={setLit} />
        <div className="gm-label" role="group" aria-label="Label">
          <div>
            <p className="gm-label-name" lang="la">
              {lot.latin}
            </p>
            <dl>
              <div>
                <dt>Collector</dt>
                <dd>{lot.collector}</dd>
              </div>
              <div>
                <dt>Place</dt>
                <dd>{lot.place}</dd>
              </div>
              <div>
                <dt>Collected</dt>
                <dd>{lot.collected}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

function Counts({ lot, onLight }: { lot: Lot; onLight: (day: number | null) => void }) {
  const s = status(lot);
  const totals = curve(lot);
  const last = lot.counts.at(-1)?.day ?? 0;
  const ahead = s === "due" || s === "running" ? lot.schedule.filter((d) => d > last) : [];
  return (
    <table className="gm-counts">
      <caption>Counts so far</caption>
      <thead>
        <tr>
          <th scope="col">Day</th>
          <th scope="col">Normal</th>
          <th scope="col">Abnormal</th>
          <th scope="col">Total up</th>
        </tr>
      </thead>
      <tbody>
        {lot.counts.map((c, i) => (
          <tr key={c.day} onPointerEnter={() => onLight(c.day)} onPointerLeave={() => onLight(null)}>
            <th scope="row">{c.day}</th>
            <td>
              {c.was !== undefined && (
                <>
                  <span className="gm-sr">corrected from </span>
                  <del>{c.was}</del>
                  <span className="gm-sr"> to </span>
                </>
              )}
              {c.normal}
            </td>
            <td>
              {c.wasAbnormal !== undefined && (
                <>
                  <span className="gm-sr">corrected from </span>
                  <del>{c.wasAbnormal}</del>
                  <span className="gm-sr"> to </span>
                </>
              )}
              {c.abnormal}
            </td>
            <td>{totals[i + 1]!.total}</td>
          </tr>
        ))}
        {ahead.map((d) => (
          <tr key={d} className="gm-ahead" data-today={d === lot.day || undefined}>
            <th scope="row">{d}</th>
            <td colSpan={3}>{d === lot.day ? "Count today" : "Not counted yet"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* Dishes ------------------------------------------------------------------- */

const PER_DISH = SEEDS / DISHES;
/** 25 places in a dish, laid out the way a sunflower packs its seeds. */
const PLACES = Array.from({ length: PER_DISH }, (_, i) => {
  const r = 7.9 * Math.sqrt(i + 0.5);
  const turn = i * 2.39996;
  return { x: 50 + r * Math.cos(turn), y: 50 + r * Math.sin(turn) };
});

/** The order seeds come up in, fixed per lot, so a seedling that is up stays where it is at the next count. */
const comingUp = (id: string) => {
  let h = [...id].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const random = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: SEEDS }, (_, i) => i);
  for (let i = SEEDS - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return { order, turns: order.map(() => Math.round(random() * 360)) };
};

type Seed = { kind: "up" | "abnormal" | "seed"; day: number };

const LEAF = "M0 0C1.3-2.7 4.7-3.3 6.9 0 4.7 3.3 1.3 2.7 0 0Z";

function Seedling({ seed, age }: { seed: Seed; age: number }) {
  if (seed.kind === "seed") return <ellipse className="gm-seed" rx="2.3" ry="1.6" />;
  if (seed.kind === "abnormal") return <path className="gm-curl" d="M-3.6 4C-5-1.5-.5-5.5 3-3.6 5.8-2 4.6 2.2 1.8 1.8.2 1.5.2-.4 1.5-.6" />;
  return (
    <g transform={`scale(${age === 0 ? 0.8 : 0.95})`}>
      <path className="gm-leaf" d={LEAF} />
      <path className="gm-leaf" d={LEAF} transform="scale(-1)" />
      {age >= 4 && (
        <>
          <path className="gm-leaf-2" d={LEAF} transform={`rotate(90) scale(${age >= 7 ? 0.72 : 0.5})`} />
          <path className="gm-leaf-2" d={LEAF} transform={`rotate(-90) scale(${age >= 7 ? 0.72 : 0.5})`} />
        </>
      )}
    </g>
  );
}

function Tray({ lot, lit, fresh }: { lot: Lot; lit: number | null; fresh: number }) {
  const { order, turns } = useMemo(() => comingUp(lot.id), [lot.id]);
  const seeds = Array.from({ length: SEEDS }, (): Seed => ({ kind: "seed", day: 0 }));
  let at = 0;
  for (const c of lot.counts) {
    for (let i = 0; i < c.normal; i++) seeds[order[at++]!] = { kind: "up", day: c.day };
    for (let i = 0; i < c.abnormal; i++) seeds[order[at++]!] = { kind: "abnormal", day: c.day };
  }
  const label = `Four dishes of 25 seeds: ${normal(lot)} up, ${abnormal(lot)} abnormal, ${remaining(lot)} not up yet`;

  return (
    <div className="gm-dishes">
      <div className="gm-tray" role="img" aria-label={label}>
        {Array.from({ length: DISHES }, (_, d) => {
          const own = seeds.slice(d * PER_DISH, (d + 1) * PER_DISH);
          return (
            <div key={d} className="gm-dish">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle className="gm-glass" cx="50" cy="50" r="49.4" />
                <circle className="gm-rim" cx="50" cy="50" r="47" />
                {own.map((seed, i) => {
                  const place = PLACES[i]!;
                  const isNew = fresh > 0 && seed.kind !== "seed" && seed.day === lot.day;
                  return (
                    <g
                      key={isNew ? `${i}-${fresh}` : i}
                      className="gm-spot"
                      data-dim={(lit !== null && seed.day !== lit) || undefined}
                      transform={`translate(${place.x.toFixed(2)} ${place.y.toFixed(2)}) rotate(${turns[d * PER_DISH + i]})`}
                    >
                      <g className={isNew ? "gm-new" : undefined} style={isNew ? { animationDelay: `${(i * 37 + d * 90) % 620}ms` } : undefined}>
                        <Seedling seed={seed} age={lot.day - seed.day} />
                      </g>
                    </g>
                  );
                })}
              </svg>
              <span className="gm-dish-n">{d + 1}</span>
              <span className="gm-dish-up">{own.filter((x) => x.kind === "up").length} up</span>
            </div>
          );
        })}
      </div>
      <ul className="gm-key">
        <li>
          <svg viewBox="-8 -8 16 16" aria-hidden="true">
            <Seedling seed={{ kind: "up", day: 0 }} age={1} />
          </svg>
          Up <b>{normal(lot)}</b>
        </li>
        <li>
          <svg viewBox="-8 -8 16 16" aria-hidden="true">
            <Seedling seed={{ kind: "abnormal", day: 0 }} age={1} />
          </svg>
          Abnormal <b>{abnormal(lot)}</b>
        </li>
        <li>
          <svg viewBox="-6 -6 12 12" aria-hidden="true">
            <Seedling seed={{ kind: "seed", day: 0 }} age={1} />
          </svg>
          Not up yet <b>{remaining(lot)}</b>
        </li>
      </ul>
    </div>
  );
}

/* Chart -------------------------------------------------------------------- */

function Chart({ lot, lit }: { lot: Lot; lit: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(222);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setWidth(Math.max(160, Math.floor(el.clientWidth)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const height = 184;
  const top = 20;
  const base = height - 24;
  const right = width - 9;
  const end = Math.max(lot.day, lastDay(lot));
  const x = (d: number) => 1 + (d / end) * (right - 1);
  const y = (t: number) => base - (t / SEEDS) * (base - top);
  const points = curve(lot);
  const line = "M" + points.map((p) => `${x(p.day).toFixed(1)} ${y(p.total).toFixed(1)}`).join("L");
  const last = points.at(-1)!;
  const today = x(lot.day);
  const nearEdge = today > width - 24;
  const label = `Running total by day against the 85% pass mark: ${points
    .slice(1)
    .map((p) => `day ${p.day}, ${p.total}`)
    .join("; ")}`;

  return (
    <div className="gm-chart">
      <h3>Running total by day</h3>
      <div ref={box}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
          <path className="gm-area" d={`${line}V${base}H${x(0)}Z`} />
          <path className="gm-today" d={`M${today} ${top - 4}V${base}`} />
          <text className="gm-today-word" x={nearEdge ? width : today} y={top - 9} textAnchor={nearEdge ? "end" : "middle"}>
            Today
          </text>
          <path className="gm-pass" d={`M0 ${y(PASS_MARK)}H${width}`} />
          <text x="0" y={y(PASS_MARK) - 6}>
            85% pass mark
          </text>
          <path className="gm-base" d={`M0 ${base}H${width}`} />
          <text x="0" y={height - 6}>
            Sown
          </text>
          {lot.schedule.map((d) => (
            <g key={d}>
              <path className="gm-tick" d={`M${x(d)} ${base}v5`} />
              <text x={x(d)} y={height - 6} textAnchor="middle" data-today={d === lot.day || undefined}>
                {d}
              </text>
            </g>
          ))}
          <path className="gm-line" d={line} />
          {points.slice(1).map((p) => {
            const under = p.total > 90;
            const isLast = p === last;
            return (
              <g key={p.day} className="gm-point" data-last={isLast || undefined} data-lit={p.day === lit || undefined}>
                <circle cx={x(p.day)} cy={y(p.total)} r={isLast || p.day === lit ? 4.5 : 3} />
                <text x={x(p.day) + (under ? 6 : -1)} y={y(p.total) + (under ? 20 : -9)} textAnchor={under ? "end" : x(p.day) > right - 4 ? "middle" : "end"}>
                  {p.total}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* Counting ----------------------------------------------------------------- */

function CountDialog({ lot, onSave, onClose }: { lot: Lot; onSave: (lot: Lot, n: number, a: number) => void; onClose: () => void }) {
  const again = countedToday(lot) ? lot.counts.at(-1)! : null;
  const [n, setN] = useState(again ? String(again.normal) : "");
  const [a, setA] = useState(again ? String(again.abnormal) : "0");
  const [tried, setTried] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    first.current?.focus();
    first.current?.select();
  }, []);

  const free = remaining(lot) + (again ? again.normal + again.abnormal : 0);
  const upBefore = normal(lot) - (again?.normal ?? 0);
  const abnormalBefore = abnormal(lot) - (again?.abnormal ?? 0);
  const left = free - Number(n) - Number(a);
  const over = left < 0;
  const blank = tried && n === "";
  const error = over
    ? `That is ${-left} more than the ${free} ${plural(free, "seed", "seeds")} left.`
    : blank
      ? "Enter the normal seedlings, or 0 for none."
      : "";
  const upAfter = upBefore + Number(n);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (over || n === "") {
      first.current?.focus();
      return;
    }
    onSave(lot, Number(n), Number(a));
    dialog.current?.close();
  };

  return (
    <dialog ref={dialog} className="gm-dialog" aria-labelledby={`${id}t`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <h2 id={`${id}t`}>
          {again ? "Correct" : "Count"} <i lang="la">{lot.latin}</i>, day {lot.day}
        </h2>
        <div className="gm-fields">
          <Stepper label="Normal seedlings today" noun="normal seedling" value={n} onChange={setN} inputRef={first} bad={!!error} note={`${id}n`} />
          <Stepper label="Abnormal today" noun="abnormal seedling" value={a} onChange={setA} bad={over} note={`${id}n`} />
        </div>

        <div className="gm-after">
          <div className="gm-bar" aria-hidden="true">
            <div>
              <span data-part="before" style={{ width: `${upBefore}%` }} />
              <span data-part="today" style={{ width: `${Math.min(Number(n), free)}%` }} />
              <span data-part="abnormal" style={{ width: `${abnormalBefore + Number(a)}%` }} />
            </div>
            <i style={{ left: `${PASS_MARK}%` }} />
            <small style={{ right: `${100 - PASS_MARK}%` }}>85% pass mark</small>
          </div>
          <p id={`${id}n`} role="status" className="gm-left" data-error={!!error || undefined}>
            {error ? (
              <>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 1.5 15 14H1ZM8 6v3.8M8 11.8v.2" />
                </svg>
                {error}
              </>
            ) : (
              <>
                <span>
                  {left === 0 ? "No" : left} {plural(left, "seed", "seeds")} left after this
                </span>
                <span>{upAfter}% up</span>
              </>
            )}
          </p>
        </div>

        {again && <p className="gm-keep">If the normal number changes, the old one stays in the counts, struck through.</p>}

        <div className="gm-actions">
          <button type="button" className="gm-btn" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="gm-btn gm-btn-main">
            Save count
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Stepper(props: {
  label: string;
  noun: string;
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  bad: boolean;
  note: string;
}) {
  const { label, noun, value, onChange, inputRef, bad, note } = props;
  const id = useId();
  const step = (by: number) => onChange(String(Math.min(SEEDS, Math.max(0, Number(value) + by))));
  return (
    <div className="gm-field">
      <label htmlFor={id}>{label}</label>
      <div className="gm-step" data-bad={bad || undefined}>
        <button type="button" aria-label={`One ${noun} fewer`} onClick={() => step(-1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h10" />
          </svg>
        </button>
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          placeholder="0"
          aria-invalid={bad || undefined}
          aria-describedby={note}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 3))}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            step(e.key === "ArrowUp" ? 1 : -1);
          }}
        />
        <button type="button" aria-label={`One ${noun} more`} onClick={() => step(1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h10M8 3v10" />
          </svg>
        </button>
      </div>
    </div>
  );
}
