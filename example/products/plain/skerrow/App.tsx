/// <reference types="vite/client" />
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { DAYS, ROUTE, SHIPS, cabinsFor, euro, isTaken, type Cabin, type Ship } from "../../skerrow/data";
import "./app.css";

type View = "crossings" | "cabin" | "pass";
type Booking = { dayId: string; ship: Ship; cabin: Cabin };

const DECK = "D";
const dayOf = (id: string) => DAYS.find((d) => d.id === id) ?? DAYS[0];
const lies = (cabin: Cabin) => (cabin.outside ? "Sea view" : "Inside");

/* ------------------------------------------------------------------ flags */

const WHITE = "var(--scale-1)";
const YELLOW = "var(--scale-2)";
const RED = "var(--scale-3)";
const BLUE = "var(--scale-4)";
const BLACK = "var(--scale-5)";

const field = (fill: string) => <rect width="60" height="60" fill={fill} />;
const SWALLOWTAIL = "M0 0H60L44 30L60 60H0Z";

/** International code flags for the letters a cabin or a ship can have, hoist on the left. */
const CLOTH: Record<string, ReactNode> = {
  A: (
    <>
      <path d={SWALLOWTAIL} fill={BLUE} />
      <rect width="30" height="60" fill={WHITE} />
    </>
  ),
  B: <path d={SWALLOWTAIL} fill={RED} />,
  C: (
    <>
      {field(BLUE)}
      <rect y="12" width="60" height="36" fill={WHITE} />
      <rect y="24" width="60" height="12" fill={RED} />
    </>
  ),
  D: (
    <>
      {field(YELLOW)}
      <rect y="12" width="60" height="36" fill={BLUE} />
    </>
  ),
  E: (
    <>
      {field(RED)}
      <rect width="60" height="30" fill={BLUE} />
    </>
  ),
  F: (
    <>
      {field(WHITE)}
      <path d="M30 0L60 30L30 60L0 30Z" fill={RED} />
    </>
  ),
  G: (
    <>
      {field(YELLOW)}
      <path d="M10 0H20V60H10ZM30 0H40V60H30ZM50 0H60V60H50Z" fill={BLUE} />
    </>
  ),
  H: (
    <>
      {field(RED)}
      <rect width="30" height="60" fill={WHITE} />
    </>
  ),
  I: (
    <>
      {field(YELLOW)}
      <circle cx="30" cy="30" r="15" fill={BLACK} />
    </>
  ),
  J: (
    <>
      {field(BLUE)}
      <rect y="20" width="60" height="20" fill={WHITE} />
    </>
  ),
  K: (
    <>
      {field(BLUE)}
      <rect width="30" height="60" fill={YELLOW} />
    </>
  ),
  L: (
    <>
      {field(YELLOW)}
      <path d="M30 0H60V30H30ZM0 30H30V60H0Z" fill={BLACK} />
    </>
  ),
  M: (
    <>
      {field(BLUE)}
      <path d="M0 0H9L30 21L51 0H60V9L39 30L60 51V60H51L30 39L9 60H0V51L21 30L0 9Z" fill={WHITE} />
    </>
  ),
  N: (
    <>
      {field(WHITE)}
      <path
        d="M0 0H15V15H0ZM30 0H45V15H30ZM15 15H30V30H15ZM45 15H60V30H45ZM0 30H15V45H0ZM30 30H45V45H30ZM15 45H30V60H15ZM45 45H60V60H45Z"
        fill={BLUE}
      />
    </>
  ),
  O: (
    <>
      {field(YELLOW)}
      <path d="M0 0H60V60Z" fill={RED} />
    </>
  ),
  P: (
    <>
      {field(BLUE)}
      <rect x="20" y="20" width="20" height="20" fill={WHITE} />
    </>
  ),
  Q: field(YELLOW),
  R: (
    <>
      {field(RED)}
      <path d="M24 0H36V24H60V36H36V60H24V36H0V24H24Z" fill={YELLOW} />
    </>
  ),
  S: (
    <>
      {field(WHITE)}
      <rect x="15" y="15" width="30" height="30" fill={BLUE} />
    </>
  ),
  T: (
    <>
      {field(RED)}
      <rect x="20" width="20" height="60" fill={WHITE} />
      <rect x="40" width="20" height="60" fill={BLUE} />
    </>
  ),
};

type FlagProps = { letter: string; className?: string; x?: number; y?: number; size?: number };
function Flag({ letter, className = "", x, y, size }: FlagProps) {
  const swallow = letter === "A" || letter === "B";
  return (
    <svg className={`sk-flag ${className}`} viewBox="0 0 60 60" x={x} y={y} width={size} height={size} aria-hidden="true">
      {CLOTH[letter] ?? field(WHITE)}
      <path className="sk-flag-edge" d={swallow ? SWALLOWTAIL : "M0 0H60V60H0Z"} />
    </svg>
  );
}

/* ------------------------------------------------------------------ icons */

function Icon({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg className="sk-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {children}
    </svg>
  );
}
const RouteIcon = () => (
  <Icon>
    <path d="M3 16h5v5H3zM16 3h5v5h-5z" />
    <path d="M8 18.5h6V5.5h2" />
  </Icon>
);
const DeckIcon = () => (
  <Icon>
    <path d="M12 2.5C16 5 19 8 19 12v9H5v-9c0-4 3-7 7-9.5Z" />
    <path d="M9 12v5M15 12v5" />
  </Icon>
);
const HoistIcon = () => (
  <Icon>
    <path d="M5 1.5v21" />
    <path d="M5 4h12v7H5zM5 14h12v7H5z" />
  </Icon>
);
const WindowIcon = () => (
  <Icon size={20}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3.5 13.5c2.8-2 5.7 2 8.5 0s5.7-2 8.5 0" />
  </Icon>
);
const InsideIcon = () => (
  <Icon size={20}>
    <path d="M4 3h16v18H4zM8.5 21V8h7v13" />
  </Icon>
);
const LieIcon = ({ outside }: { outside: boolean }) => (outside ? <WindowIcon /> : <InsideIcon />);

/* ------------------------------------------------------------------ chart */

type Point = [number, number];

/** A coast from a few hand-placed points: each stretch is split and nudged, the same way every time. */
function coast(points: Point[], seed: number, rough = 0.34, passes = 4): string {
  let s = seed;
  const random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let line = points;
  for (let pass = 0; pass < passes; pass++) {
    const next: Point[] = [];
    line.forEach((a, i) => {
      const b = line[(i + 1) % line.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const length = Math.hypot(dx, dy) || 1;
      const push = (random() - 0.5) * Math.min(length, 48) * rough;
      next.push(a, [(a[0] + b[0]) / 2 - (dy / length) * push, (a[1] + b[1]) / 2 + (dx / length) * push]);
    });
    line = next;
  }
  return `M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

const WEST = coast(
  [[-260, 120], [-60, 150], [0, 168], [38, 178], [58, 204], [44, 226], [84, 222], [112, 240], [134, 258], [118, 280], [84, 286], [70, 306], [106, 318], [122, 344], [112, 380], [150, 420], [140, 560], [-260, 560]],
  7,
);
const EAST = coast(
  [[660, 20], [440, 36], [396, 52], [362, 80], [344, 108], [354, 132], [324, 144], [302, 168], [308, 192], [332, 206], [322, 230], [348, 250], [384, 254], [420, 280], [660, 310]],
  21,
);
const SKERRIES = [
  coast([[182, 224], [192, 217], [201, 223], [198, 235], [187, 237]], 3, 0.5, 3),
  coast([[207, 211], [214, 209], [216, 217], [209, 219]], 5, 0.5, 2),
  coast([[170, 240], [176, 238], [178, 245], [172, 247]], 9, 0.5, 2),
];
const LAND = [WEST, EAST, ...SKERRIES].join("");
const COURSE = "M137 259C168 292 222 290 240 246S268 180 297 169";

const SOUNDINGS: [number, number, number][] = [
  [58, 146, 38], [112, 152, 92], [166, 146, 118], [214, 128, 131], [128, 200, 47], [244, 206, 24], [276, 226, 45],
  [216, 312, 44], [170, 330, 37], [262, 300, 62], [250, 338, 73], [298, 262, 29], [150, 226, 16], [94, 188, 21], [340, 300, 41],
];

function Chart() {
  const id = useId();
  return (
    <svg
      className="sk-chart"
      viewBox="0 0 390 380"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`Chart of the crossing from ${ROUTE.from} to ${ROUTE.to}`}
    >
      <defs>
        <radialGradient id={`${id}a`} gradientUnits="userSpaceOnUse" cx="192" cy="227" r="74">
          <stop offset="0" stopColor={YELLOW} stopOpacity="0.62" />
          <stop offset="1" stopColor={YELLOW} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}b`} gradientUnits="userSpaceOnUse" cx="322" cy="230" r="62">
          <stop offset="0" stopColor={YELLOW} stopOpacity="0.55" />
          <stop offset="1" stopColor={YELLOW} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Depth bands: the same coast, stroked ever narrower, so the lines run parallel to the shore. */}
      {[96, 56, 24].map((width, i) => (
        <g key={width}>
          <path className="sk-depth-line" d={LAND} strokeWidth={width + 1.2} />
          <path className={`sk-depth sk-depth-${i + 1}`} d={LAND} strokeWidth={width} />
        </g>
      ))}

      <path
        className="sk-grid"
        d="M-39 -200V600M39 -200V600M117 -200V600M195 -200V600M273 -200V600M351 -200V600M429 -200V600M-260 -21H660M-260 57H660M-260 135H660M-260 213H660M-260 291H660M-260 369H660"
      />

      <g className="sk-soundings">
        {SOUNDINGS.map(([x, y, depth]) => (
          <text key={`${x}-${y}`} x={x} y={y}>
            {depth}
          </text>
        ))}
      </g>

      {/* The lights: one on the skerries, one on the Sandrøy shore. */}
      <path d="M192 227L140 174A74 74 0 0 1 206 154Z" fill={`url(#${id}a)`} />
      <path d="M322 230L262 214A62 62 0 0 0 278 274Z" fill={`url(#${id}b)`} />

      <path className="sk-land" d={LAND} />
      <circle cx="192" cy="227" r="2.6" fill={YELLOW} />
      <circle cx="322" cy="230" r="2.6" fill={YELLOW} />

      <g className="sk-rose" transform="translate(312 324)">
        <circle r="24" />
        <circle r="17" />
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d={i % 6 === 0 ? "M0 -24V-14" : "M0 -24V-20"} transform={`rotate(${i * 15})`} />
        ))}
        <path className="sk-rose-north" d="M0 -31L4.5 0L0 9L-4.5 0Z" />
      </g>

      <path className="sk-course-halo" d={COURSE} />
      <path className="sk-course" d={COURSE} pathLength={1} />
      <g className="sk-port">
        <rect x="130" y="254" width="9" height="9" />
        <rect x="293" y="164" width="9" height="9" />
      </g>
      <path className="sk-hull-mark" transform="translate(169.5 279) rotate(106)" d="M0 -11C4 -7 5 -4 5 0V9H-5V0C-5 -4 -4 -7 0 -11Z" />

      <text className="sk-place sk-place-land" x="120" y="263" textAnchor="end">
        {ROUTE.from}
      </text>
      <text className="sk-place sk-place-sea" x="290" y="156" textAnchor="end">
        {ROUTE.to}
      </text>
    </svg>
  );
}

/* -------------------------------------------------------------- crossings */

/** Minutes after 21:00, so three nights of different length share one line. */
const NIGHT = 14 * 60;
const afterNine = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return (((h - 21 + 24) % 24) * 60 + m) / NIGHT;
};

function Night({ ship }: { ship: Ship }) {
  const start = afterNine(ship.departs), end = afterNine(ship.arrives);
  return (
    <span className="sk-night" aria-hidden="true">
      <span className="sk-night-sail" style={{ left: `${start * 100}%`, width: `${(end - start) * 100}%` }} />
      <span className="sk-night-midnight" style={{ left: `${afterNine("00:00") * 100}%` }} />
    </span>
  );
}

function Crossings({ dayId, onDay, onShip }: { dayId: string; onDay: (id: string) => void; onShip: (ship: Ship) => void }) {
  return (
    <div className="sk-crossings">
      <header className="sk-sea">
        <Chart />
        <div className="sk-sea-head">
          <p className="sk-brand sk-brand-phone">
            <Flag letter="S" />
            Skerrow
          </p>
          <h1 tabIndex={-1}>
            {ROUTE.from} to {ROUTE.to}
          </h1>
          <p className="sk-line">Overnight, bed included</p>
        </div>
      </header>

      <div className="sk-sailings">
        <fieldset className="sk-days">
          <legend className="sk-hidden">Day</legend>
          {DAYS.map((day) => (
            <label key={day.id} className="sk-day">
              <input
                type="radio"
                name="day"
                value={day.id}
                checked={day.id === dayId}
                aria-label={`${day.label}, ${day.date}`}
                onChange={() => onDay(day.id)}
              />
              <span>{day.label}</span>
            </label>
          ))}
        </fieldset>
        <h2 className="sk-date" aria-live="polite">
          {dayOf(dayId).date}
        </h2>
        <ul className="sk-ships">
          {SHIPS.map((ship) => (
            <li key={ship.id}>
              <button
                type="button"
                className="sk-ship"
                aria-label={`${ship.name}, ${ship.departs} to ${ship.arrives}, ${ship.hours}, from ${euro(ship.from)}. ${ship.note}`}
                onClick={() => onShip(ship)}
              >
                <Flag letter={ship.letter} />
                <span className="sk-ship-name">{ship.name}</span>
                <span className="sk-ship-price">
                  from <b>{euro(ship.from)}</b>
                </span>
                <span className="sk-ship-times">
                  {ship.departs} to {ship.arrives}
                </span>
                <span className="sk-ship-hours">{ship.hours}</span>
                <Night ship={ship} />
                <span className="sk-ship-note">{ship.note}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ cabin */

const HULL = "M170 2C252 14 338 62 338 128V474L320 498H20L2 474V128C2 62 88 14 170 2Z";
/** Grid lines for the four cabins of a row; the lines between them are the two corridors and the middle wall. */
const COLUMN = [1, 3, 5, 7];

function Deck({ ship, picked, onPick }: { ship: Ship; picked: Cabin | null; onPick: (cabin: Cabin) => void }) {
  const cabins = cabinsFor(ship);
  const plan = useRef<HTMLFieldSetElement>(null);

  // Up and down move along the ship, past anything taken. Left and right are the browser's own.
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowDown" ? 4 : event.key === "ArrowUp" ? -4 : 0;
    if (!step) return;
    event.preventDefault();
    const letter = (event.target as HTMLInputElement).value;
    let i = cabins.findIndex((c) => c.letter === letter) + step;
    while (cabins[i] && isTaken(ship, cabins[i])) i += step;
    const next = cabins[i];
    if (!next) return;
    onPick(next);
    plan.current?.querySelector<HTMLInputElement>(`input[value="${next.letter}"]`)?.focus();
  };

  return (
    <div className="sk-hull">
      <svg className="sk-hull-plan" viewBox="0 0 340 500" aria-hidden="true">
        <path className="sk-wake" d={HULL} strokeWidth="60" />
        <path className="sk-wake sk-wake-near" d={HULL} strokeWidth="28" />
        <path className="sk-hull-body" d={HULL} />
        <path className="sk-corridor" d="M78 118H100V478H78ZM240 118H262V478H240Z" />
        <Flag letter={ship.letter} x={148} y={28} size={44} />
        {Array.from({ length: 5 }, (_, row) => (
          <path key={row} className="sk-window" d={`M2 ${138 + row * 72}v32M338 ${138 + row * 72}v32`} />
        ))}
        <g className="sk-hull-text">
          <text x="46" y="110">Sea view</text>
          <text x="170" y="110">Inside</text>
          <text x="294" y="110">Sea view</text>
        </g>
      </svg>
      <fieldset className="sk-cabins" ref={plan} onKeyDown={onKeyDown}>
        <legend className="sk-hidden">Cabins on D deck, bow first</legend>
        {cabins.map((cabin) => {
          const taken = isTaken(ship, cabin);
          return (
            <label
              key={cabin.letter}
              className={`sk-cabin ${taken ? "is-taken" : ""}`}
              style={{ gridColumn: COLUMN[cabin.column], gridRow: cabin.row * 2 + 1 }}
            >
              <input
                type="radio"
                name="cabin"
                value={cabin.letter}
                disabled={taken}
                checked={picked?.letter === cabin.letter}
                onChange={() => onPick(cabin)}
                aria-label={
                  taken
                    ? `Cabin ${cabin.letter}, taken`
                    : `Cabin ${cabin.letter}, ${lies(cabin)}, ${cabin.beds}, ${cabin.where}, ${euro(cabin.price)}`
                }
              />
              {!taken && <Flag letter={cabin.letter} />}
              <span className="sk-cabin-letter">{cabin.letter}</span>
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}

function DeckKey({ ship }: { ship: Ship }) {
  const cabins = cabinsFor(ship);
  const free = cabins.filter((c) => !isTaken(ship, c));
  const kinds = [free.filter((c) => c.outside), free.filter((c) => !c.outside)];
  return (
    <ul className="sk-key">
      {kinds.map(
        (kind, i) =>
          kind.length > 0 && (
            <li key={i}>
              <span className="sk-key-name">
                <LieIcon outside={i === 0} />
                {lies(kind[0])}
              </span>
              <span className="sk-key-price">
                from <b>{euro(Math.min(...kind.map((c) => c.price)))}</b>
              </span>
              <span className="sk-key-count">{kind.length} free</span>
            </li>
          ),
      )}
      <li>
        <span className="sk-key-name">
          <span className="sk-key-swatch" aria-hidden="true" />
          Taken
        </span>
        <span className="sk-key-price">
          <b>{cabins.length - free.length}</b>
        </span>
        <span className="sk-key-count">of {cabins.length}</span>
      </li>
    </ul>
  );
}

type CabinsProps = {
  dayId: string;
  ship: Ship;
  picked: Cabin | null;
  yours: boolean;
  onPick: (cabin: Cabin) => void;
  onBook: () => void;
  onPass: () => void;
};
function Cabins({ dayId, ship, picked, yours, onPick, onBook, onPass }: CabinsProps) {
  return (
    <div className="sk-choose">
      <header className="sk-head">
        <h1 tabIndex={-1}>Choose your cabin</h1>
        <p className="sk-line sk-line-split">
          <span>{ship.name}, D deck</span>
          <span>
            {dayOf(dayId).label}, {ship.departs}
          </span>
        </p>
      </header>
      <Deck ship={ship} picked={picked} onPick={onPick} />
      <section className="sk-sheet" aria-label={picked ? `Cabin ${picked.letter}` : "Cabins"}>
        {picked ? (
          <div className="sk-picked" key={picked.letter}>
            <Flag letter={picked.letter} />
            <div className="sk-picked-what">
              <h2>Cabin {picked.letter}</h2>
              <p>{picked.beds}</p>
              <p>{picked.where}</p>
            </div>
            <div className="sk-picked-price">
              <strong>{euro(picked.price)}</strong>
              <span>
                <LieIcon outside={picked.outside} />
                {lies(picked)}
              </span>
            </div>
            <button type="button" className="sk-button" onClick={yours ? onPass : onBook}>
              {yours ? "Show your pass" : `Book cabin ${picked.letter}`}
            </button>
          </div>
        ) : (
          <DeckKey ship={ship} />
        )}
        {picked && (
          <div className="sk-key-under">
            <DeckKey ship={ship} />
          </div>
        )}
      </section>
    </div>
  );
}

function Confirm({ dayId, ship, cabin, onClose, onBook }: { dayId: string; ship: Ship; cabin: Cabin; onClose: () => void; onBook: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sk-dialog"
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sk-dialog-body">
        <div className="sk-dialog-flags">
          {[ship.letter, DECK, cabin.letter].map((letter, i) => (
            <Flag key={i} letter={letter} />
          ))}
        </div>
        <h2 id={title}>
          Book cabin {cabin.letter} on {ship.name}?
        </h2>
        <dl className="sk-terms">
          <div>
            <dt>Crossing</dt>
            <dd>
              {ROUTE.from} to {ROUTE.to}
              <span>{dayOf(dayId).date}</span>
              <span>
                {ship.departs} to {ship.arrives}
              </span>
            </dd>
          </div>
          <div>
            <dt>Cabin</dt>
            <dd>
              {cabin.letter}, {lies(cabin)}
              <span>{cabin.beds}</span>
            </dd>
          </div>
          <div className="sk-total">
            <dt>Total</dt>
            <dd>{euro(cabin.price)}</dd>
          </div>
        </dl>
        <div className="sk-dialog-actions">
          <button type="button" className="sk-button sk-button-quiet" onClick={onClose}>
            Keep looking
          </button>
          <button type="button" className="sk-button" onClick={onBook}>
            Book for {euro(cabin.price)}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/* ------------------------------------------------------------------- pass */

function Pass({ booking, onChange, onTonight }: { booking: Booking | null; onChange: () => void; onTonight: () => void }) {
  if (!booking) {
    return (
      <div className="sk-pass is-empty">
        <header className="sk-head">
          <h1 tabIndex={-1}>No crossing booked yet</h1>
        </header>
        <div className="sk-hoist" aria-hidden="true">
          <span className="sk-blank" />
          <span className="sk-blank" />
          <span className="sk-blank" />
        </div>
        <button type="button" className="sk-button" onClick={onTonight}>
          See tonight's crossings
        </button>
      </div>
    );
  }
  const { ship, cabin, dayId } = booking;
  const hoist = [
    { letter: ship.letter, means: ship.name },
    { letter: DECK, means: "D deck" },
    { letter: cabin.letter, means: `Cabin ${cabin.letter}` },
  ];
  return (
    <div className="sk-pass">
      <header className="sk-head">
        <h1 tabIndex={-1}>You are on the {ship.departs}</h1>
        <p className="sk-line">
          {dayOf(dayId).date}, {ROUTE.from} to {ROUTE.to}
        </p>
      </header>
      <ol className="sk-hoist">
        {hoist.map((flag, i) => (
          <li key={i} style={{ animationDelay: `${i * 90}ms` }}>
            <Flag letter={flag.letter} />
            <span className="sk-hoist-letter">{flag.letter}</span>
            <span className="sk-hoist-means">{flag.means}</span>
          </li>
        ))}
      </ol>
      <div className="sk-pass-foot">
        <dl className="sk-facts">
          <div className="sk-fact-first">
            <dt>Check-in closes</dt> <dd>{ship.checkIn}</dd>
          </div>
          <div>
            <dt>Arrives</dt> <dd>{ship.arrives}</dd>
          </div>
          <div>
            <dt>Price</dt> <dd>{euro(cabin.price)}</dd>
          </div>
        </dl>
        <button type="button" className="sk-button sk-button-quiet" onClick={onChange}>
          Change cabin
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- app */

export default function App() {
  const [view, setView] = useState<View>("crossings");
  const [dayId, setDayId] = useState(DAYS[0].id);
  const [ship, setShip] = useState<Ship>(SHIPS[0]);
  const [picked, setPicked] = useState<Cabin | null>(null);
  const [asking, setAsking] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const main = useRef<HTMLElement>(null);
  const shown = useRef(view);

  // A new screen starts at its top, and its title takes the focus so it is read out.
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    window.scrollTo(0, 0);
    main.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [view]);

  const openShip = (next: Ship) => {
    if (next.id !== ship.id) setPicked(null);
    setShip(next);
    setView("cabin");
  };
  const openDay = (id: string) => {
    if (id !== dayId) setPicked(null);
    setDayId(id);
  };
  const book = () => {
    if (!picked) return;
    setAsking(false);
    setBooking({ dayId, ship, cabin: picked });
    setView("pass");
  };
  const change = () => {
    if (!booking) return;
    setDayId(booking.dayId);
    setShip(booking.ship);
    setPicked(booking.cabin);
    setView("cabin");
  };

  const yours =
    booking !== null && booking.dayId === dayId && booking.ship.id === ship.id && booking.cabin.letter === picked?.letter;

  const tabs: { id: View; label: string; icon: ReactNode }[] = [
    { id: "crossings", label: "Crossings", icon: <RouteIcon /> },
    { id: "cabin", label: "Cabin", icon: <DeckIcon /> },
    { id: "pass", label: "Pass", icon: booking ? <Flag letter={booking.cabin.letter} /> : <HoistIcon /> },
  ];

  return (
    <div className="sk">
      <nav className="sk-nav" aria-label="Skerrow">
        <p className="sk-brand sk-brand-wide">
          <Flag letter="S" />
          Skerrow
        </p>
        <div className="sk-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="sk-tab"
              aria-current={view === tab.id ? "page" : undefined}
              onClick={() => setView(tab.id)}
            >
              <span className="sk-tab-icon">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>
      </nav>
      <main className="sk-main" ref={main} key={view}>
        {view === "crossings" && <Crossings dayId={dayId} onDay={openDay} onShip={openShip} />}
        {view === "cabin" && (
          <Cabins
            dayId={dayId}
            ship={ship}
            picked={picked}
            yours={yours}
            onPick={setPicked}
            onBook={() => setAsking(true)}
            onPass={() => setView("pass")}
          />
        )}
        {view === "pass" && (
          <Pass
            booking={booking}
            onChange={change}
            onTonight={() => {
              openDay(DAYS[0].id);
              setView("crossings");
            }}
          />
        )}
      </main>
      {asking && picked && (
        <Confirm dayId={dayId} ship={ship} cabin={picked} onClose={() => setAsking(false)} onBook={book} />
      )}
    </div>
  );
}
