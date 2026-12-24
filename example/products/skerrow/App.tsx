// orrery-brand: skerrow
// Skerrow: book a bunk on a night ferry, built from the Orrery kit. app.css holds only the drawings (flags, chart, deck)
// and where they sit; every control, list, header and dialog is a kit part with no style of its own.
import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import {
  AppShell, Bleed, Button, Chip, DataList, Dialog, Figure, Heading, NavList, Page, PageHeader, RowList, Section, Sidebar,
  Stack, TabBar, Text,
} from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
import { EAST, SKERRIES, WEST } from "./coast";
import { DAYS, ROUTE, SHIPS, cabinsFor, euro, isTaken, type Cabin, type Ship } from "./data";
import { Flag, Hoist } from "./flags";

type Screen = "crossings" | "cabin" | "pass";
const SCREENS: { id: Screen; label: string }[] = [
  { id: "crossings", label: "Crossings" },
  { id: "cabin", label: "Cabin" },
  { id: "pass", label: "Pass" },
];
// The kit's icon set has no route, no berth and no hoist, so the bar takes Skerrow's own.
const GLYPH: Record<Screen, string> = {
  crossings: "M7 17h7a4 4 0 0 0 0-8h-2.500M4 15h3v4H4zM8.500 7h3v4h-3z",
  cabin: "M5 21V9.500C5 6 8 4 12 2.500 16 4 19 6 19 9.500V21zM9 11h6v5H9z",
  pass: "M5 2v20M5 3h13v5H5M5 9.500h13v5H5M5 16h13v5H5",
};
const Glyph = ({ of }: { of: Screen }) => <svg className="sk-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPH[of]} /></svg>;
type Booking = { ship: Ship; cabin: Cabin; day: string };

export default function Skerrow() {
  const [screen, setScreen] = useState<Screen>("crossings");
  const [day, setDay] = useState(DAYS[0]!.id);
  const [ship, setShip] = useState(SHIPS[0]!);
  const [picked, setPicked] = useState("H");
  const [booking, setBooking] = useState<Booking | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const go = (next: Screen) => {
    setScreen(next);
    window.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  };
  const link = (id: Screen) => ({
    href: `#${id}`,
    current: screen === id,
    onClick: (event: MouseEvent) => {
      event.preventDefault();
      go(id);
    },
  });

  return (
    <AppShell
      sidebar={
        <Sidebar header={<span className="sk-wordmark">Skerrow</span>}>
          <NavList.Root aria-label="Main">
            <NavList.Section>
              {SCREENS.map((s) => (
                <NavList.Item key={s.id} {...link(s.id)}>{s.label}</NavList.Item>
              ))}
            </NavList.Section>
          </NavList.Root>
        </Sidebar>
      }
      tabBar={
        <TabBar.Root aria-label="Main">
          {SCREENS.map((s) => (
            <TabBar.Item key={s.id} icon={<Glyph of={s.id} />} {...link(s.id)}>{s.label}</TabBar.Item>
          ))}
        </TabBar.Root>
      }
    >
      <Page ref={top} tabIndex={-1} className="sk-page">
        {screen === "crossings" && (
          <Crossings
            day={day}
            onDay={setDay}
            onShip={(s) => {
              setShip(s);
              setPicked(cabinsFor(s).find((c) => c.outside && !isTaken(s, c))!.letter);
              if (s.id === "kittiwake") setPicked("H");
              go("cabin");
            }}
          />
        )}
        {screen === "cabin" && (
          <CabinPicker
            ship={ship}
            picked={picked}
            onPick={setPicked}
            onBook={(cabin) => {
              setBooking({ ship, cabin, day });
              go("pass");
            }}
          />
        )}
        {screen === "pass" && <Pass booking={booking} onChange={() => go(booking ? "cabin" : "crossings")} />}
      </Page>
    </AppShell>
  );
}

function Crossings({ day, onDay, onShip }: { day: string; onDay: (id: string) => void; onShip: (s: Ship) => void }) {
  const [sailing, setSailing] = useState(SHIPS[0]!.id);
  return (
    <Bleed
      height="fill"
      panelShape="column"
      picture={<SeaChart sailing={sailing} />}
      panel={
        <Section title={DAYS.find((d) => d.id === day)!.date}>
          <Stack direction="row" gap={12} role="group" aria-label="Day">
            {DAYS.map((d) => (
              <Chip key={d.id} selected={d.id === day} onSelectedChange={() => onDay(d.id)}>{d.label}</Chip>
            ))}
          </Stack>
          <RowList.Root size="l" aria-label="Crossings">
            {SHIPS.map((s) => (
              <RowList.Row
                key={s.id}
                leading={<Flag letter={s.letter} size="m" />}
                title={`${s.departs} to ${s.arrives}`}
                secondary={<><span className="sk-name">{s.name}</span><br />{s.note}</>}
                trailing={<><span className="sk-from">from</span> {euro(s.from)}</>}
                meta={s.hours}
                onPointerEnter={() => setSailing(s.id)}
                onFocus={() => setSailing(s.id)}
                onClick={() => onShip(s)}
              />
            ))}
          </RowList.Root>
        </Section>
      }
    >
      <PageHeader size="l" title={`${ROUTE.from} to ${ROUTE.to}`} description="Overnight, bed included" />
    </Bleed>
  );
}

// Three routes over one sea: each ship's own track. The one under the pointer or the keyboard is drawn in full and its flag
// sails it; the others wait, dashed.
const TRACKS: Record<string, string> = {
  kittiwake: "M58 158C92 128 104 78 158 66S262 88 318 60",
  fulmar: "M58 158C120 160 148 108 206 98S282 86 318 60",
  gannet: "M58 158C104 206 196 208 252 176S300 96 318 60",
};
// The sea runs on past the chart's frame, so it reaches the edges of any window.
const GRATICULE = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map((n) => `M-900 ${n * 62.5}H1600`).join("") + Array.from({ length: 28 }, (_, n) => `M${(n - 10) * 74} -320V620`).join("");
const SOUNDINGS = [[90, 104, 18], [132, 118, 74], [248, 52, 112], [82, 216, 46], [168, 178, 140], [304, 172, 62], [118, 228, 27], [310, 206, 39], [214, 230, 88], [248, 128, 95], [70, 60, 22], [20, -60, 64], [132, 300, 51], [232, 292, 73], [286, 268, 44], [204, 366, 116]] as const;
// Lights as a chart prints them: how they flash, and how far they reach.
const LIGHTS = [[152, 178, "Fl 5s 12M"], [44, 214, "Iso 4s 9M"]] as const;
function SeaChart({ sailing }: { sailing: string }) {
  const last = SHIPS.find((s) => s.id === sailing)!;
  return (
    <svg className="sk-chart" viewBox="0 0 370 250" role="img" aria-label="Three routes from Haldness to Sandrøy. Kittiwake goes north about, Fulmar straight across, Gannet south about.">
      {["sk-shoal sk-shoal--far", "sk-shoal", "sk-land"].map((c) => (
        <g key={c} className={c}><path d={WEST} /><path d={EAST} /><path d={SKERRIES} /></g>
      ))}
      <path className="sk-graticule" d={GRATICULE} />
      <defs><linearGradient id="sk-haze" x1="0" y1="0" x2="0" y2="1"><stop className="sk-haze" offset="0.700" /><stop className="sk-haze sk-haze--clear" offset="1" /></linearGradient></defs>
      <rect x="-900" y="-320" width="2500" height="368" fill="url(#sk-haze)" />
      {LIGHTS.map(([x, y, says]) => (
        <g key={says} transform={`translate(${x} ${y})`}>
          <path className="sk-light" d="M0 0C6 -4 12 -12 22 -16 17 -7 9 -1 0 0Z" />
          <circle className="sk-light sk-light--lamp" r="2.500" />
          <text className="sk-sounding" x="26" y="-10" textAnchor="start">{says}</text>
        </g>
      ))}
      {SOUNDINGS.map(([x, y, n]) => <text key={`${x}-${y}`} className="sk-sounding" x={x} y={y}>{n}</text>)}
      {SHIPS.map((s) => <path key={s.id} className="sk-track" data-sailing={s.id === sailing || undefined} d={TRACKS[s.id]} pathLength={100} />)}
      {SHIPS.filter((s) => s.id !== sailing).map((s) => (
        <g key={s.id} className="sk-ship sk-ship--waiting" style={{ "--sk-track": `path("${TRACKS[s.id]}")` } as CSSProperties}>
          <svg x="-8" y="-8" width="16" height="16" viewBox="0 0 24 24"><Flag letter={s.letter} /></svg>
        </g>
      ))}
      <circle className="sk-port" cx="58" cy="158" r="5" />
      <circle className="sk-port" cx="318" cy="60" r="5" />
      <text className="sk-place" x="8" y="184">{ROUTE.from}</text>
      <text className="sk-place" x="310" y="44" textAnchor="end">{ROUTE.to}</text>
      <g key={sailing} className="sk-ship" style={{ "--sk-track": `path("${TRACKS[sailing]}")` } as CSSProperties}>
        <rect className="sk-ship__edge" x="-15" y="-15" width="30" height="30" />
        <svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24"><Flag letter={last.letter} /></svg>
      </g>
    </svg>
  );
}

function CabinPicker({ ship, picked, onPick, onBook }: { ship: Ship; picked: string; onPick: (l: string) => void; onBook: (c: Cabin) => void }) {
  const cabins = cabinsFor(ship);
  const cabin = cabins.find((c) => c.letter === picked)!;
  return (
    <Bleed
      height="fill"
      panelShape="column"
      picture={<DeckPlan ship={ship} cabins={cabins} picked={picked} onPick={onPick} />}
      panel={
        <>
          <div className="sk-cabin">
            <Flag letter={cabin.letter} />
            <div>
              <Heading level={2}>Cabin {cabin.letter}</Heading>
              <Text>{`${cabin.outside ? "Sea view" : "Inside"}, ${cabin.beds.toLowerCase()}`}</Text>
              <Text tone="muted">{cabin.where}</Text>
            </div>
            <Figure size="l" value={cabin.price} format={{ style: "currency", currency: "EUR", maximumFractionDigits: 0 }} />
          </div>
          <Dialog.Root>
            <Dialog.Trigger variant="primary" size="l">{`Book cabin ${cabin.letter}`}</Dialog.Trigger>
            <Dialog.Popup narrow="sheet">
              <Dialog.Header>
                <Dialog.Title>{`Book cabin ${cabin.letter} on ${ship.name}?`}</Dialog.Title>
                <Dialog.CloseIcon />
              </Dialog.Header>
              <div className="sk-spelled"><Flag letter={ship.letter} /><Flag letter="D" /><Flag letter={cabin.letter} /></div>
              <DataList.Root>
                <DataList.Item label="Crossing" value={`${ship.departs} to ${ship.arrives}`} />
                <DataList.Item label="Cabin" value={`${cabin.letter}, ${cabin.outside ? "sea view" : "inside"}`} />
                <DataList.Item label="Total" value={euro(cabin.price)} />
              </DataList.Root>
              <Dialog.Actions>
                <Dialog.Close variant="secondary">Keep looking</Dialog.Close>
                <Dialog.Close variant="primary" onClick={() => onBook(cabin)}>{`Book for ${euro(cabin.price)}`}</Dialog.Close>
              </Dialog.Actions>
            </Dialog.Popup>
          </Dialog.Root>
          <DataList.Root className="sk-key">
            {[true, false].map((outside) => {
              const free = cabins.filter((c) => c.outside === outside && !isTaken(ship, c));
              return <DataList.Item key={String(outside)} label={`${outside ? "Sea view" : "Inside"}, ${free.length} free`} value={`from ${euro(Math.min(...free.map((c) => c.price)))}`} />;
            })}
          </DataList.Root>
        </>
      }
    >
      <PageHeader size="l" title="Choose your cabin" description={`${ship.name}, D deck`} />
    </Bleed>
  );
}

/** The plan of the deck, bow up: one flag for each free cabin, an empty berth for a taken one, sea on both sides. */
function DeckPlan({ ship, cabins, picked, onPick }: { ship: Ship; cabins: Cabin[]; picked: string; onPick: (l: string) => void }) {
  return (
    <fieldset className="sk-deck">
      <legend className="sk-hidden">Cabins on D deck, bow at the top</legend>
      <svg className="sk-hull" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 96V17C0 8 26 2 50 0c24 2 50 8 50 17v79l-6 4H6z" />
      </svg>
      {["Sea view", "Inside", "Sea view"].map((side, i) => <span key={i} className="sk-side" aria-hidden="true">{side}</span>)}
      {cabins.map((c) => {
        const taken = isTaken(ship, c);
        return (
          <label key={c.letter} className="sk-berth" data-outside={c.outside || undefined} data-taken={taken || undefined} style={{ gridRow: c.row + 3 }}>
            <input
              type="radio"
              name="cabin"
              value={c.letter}
              checked={c.letter === picked}
              disabled={taken}
              onChange={() => onPick(c.letter)}
              aria-label={`Cabin ${c.letter}, ${c.outside ? "sea view" : "inside"}, ${taken ? "taken" : euro(c.price)}`}
            />
            {taken ? <svg className="sk-berth__empty" viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0h24v24H0zM0 0l24 24" /></svg> : <Flag letter={c.letter} size="l" />}
            <span className="sk-berth__letter" aria-hidden="true">{c.letter}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

function Pass({ booking, onChange }: { booking: Booking | null; onChange: () => void }) {
  if (!booking)
    return (
      <>
        <PageHeader size="l" title="No crossing booked yet" />
        <Stack direction="row"><Button variant="primary" onClick={onChange}>See tonight's crossings</Button></Stack>
      </>
    );
  const { ship, cabin } = booking;
  return (
    <Bleed
      height="fill"
      panelShape="column"
      picture={<Hoist ship={ship.letter} shipName={ship.name} cabin={cabin.letter} />}
      panel={
        <>
          <div className="sk-times">
            <div><Text>Check-in closes</Text><Figure size="display" value={ship.checkIn} /></div>
            <div><Text tone="muted">Arrives</Text><Figure size="l" value={ship.arrives} /></div>
          </div>
          <DataList.Root>
            <DataList.Item label="Bed" value={`${cabin.beds}, ${cabin.outside ? "sea view" : "inside"}`} />
            <DataList.Item label="Paid" value={euro(cabin.price)} />
          </DataList.Root>
          <Button size="l" onClick={onChange}>Change cabin</Button>
        </>
      }
    >
      <PageHeader size="l" title={`You are on the ${ship.departs}`} description={DAYS.find((d) => d.id === booking.day)!.date} />
    </Bleed>
  );
}
