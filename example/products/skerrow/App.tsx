// orrery-brand: skerrow
// Skerrow: book a bunk on a night ferry, built from the Orrery kit. app.css holds only the drawings (flags, chart, deck)
// and where they sit; every control, list, header and dialog is a kit part with no style of its own.
import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import {
  AppShell, Button, Card, Chip, DataList, Dialog, Figure, Heading, Icon, NavList, Page, PageHeader, RowList, Section, Sidebar,
  Split, Stack, TabBar, Text, type IconName,
} from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
import { EAST, SKERRIES, WEST } from "./coast";
import { DAYS, ROUTE, SHIPS, cabinsFor, euro, isTaken, type Cabin, type Ship } from "./data";
import { Flag, Hoist } from "./flags";

type Screen = "crossings" | "cabin" | "pass";
const SCREENS: { id: Screen; label: string; icon: IconName }[] = [
  { id: "crossings", label: "Crossings", icon: "moon" },
  { id: "cabin", label: "Cabin", icon: "sleep" },
  { id: "pass", label: "Pass", icon: "check" },
];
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
                <NavList.Item key={s.id} icon={<Icon name={s.icon} size={16} />} {...link(s.id)}>{s.label}</NavList.Item>
              ))}
            </NavList.Section>
          </NavList.Root>
        </Sidebar>
      }
      tabBar={
        <TabBar.Root aria-label="Main">
          {SCREENS.map((s) => (
            <TabBar.Item key={s.id} icon={<Icon name={s.icon} size={20} />} {...link(s.id)}>{s.label}</TabBar.Item>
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
    <>
      <Split side={
        <>
          <PageHeader title={`${ROUTE.from} to ${ROUTE.to}`} description="Overnight, bed included" />
          <Section title={DAYS.find((d) => d.id === day)!.date}>
            <Stack direction="row" gap={12} role="group" aria-label="Day">
              {DAYS.map((d) => (
                <Chip key={d.id} selected={d.id === day} onSelectedChange={() => onDay(d.id)}>{d.label}</Chip>
              ))}
            </Stack>
            <RowList.Root aria-label="Crossings">
              {SHIPS.map((s) => (
                <RowList.Row
                  key={s.id}
                  leading={<Flag letter={s.letter} />}
                  title={<span className="sk-time">{`${s.departs} to ${s.arrives}`}</span>}
                  secondary={<>{s.name}<br />{s.note}</>}
                  trailing={`from ${euro(s.from)}`}
                  meta={`${20 - s.taken.length} cabins left`}
                  onPointerEnter={() => setSailing(s.id)}
                  onFocus={() => setSailing(s.id)}
                  onClick={() => onShip(s)}
                />
              ))}
            </RowList.Root>
          </Section>
        </>
      }>
        <SeaChart sailing={sailing} />
      </Split>
    </>
  );
}

// Three routes over one sea: each ship's own track. The one under the pointer or the keyboard is drawn in full and its flag
// sails it; the others wait, dashed.
const TRACKS: Record<string, string> = {
  kittiwake: "M58 158C92 128 104 78 158 66S262 88 318 60",
  fulmar: "M58 158C120 160 148 108 206 98S282 86 318 60",
  gannet: "M58 158C104 206 196 208 252 176S300 96 318 60",
};
const SOUNDINGS = [[90, 104, 18], [196, 34, 31], [132, 118, 74], [248, 52, 112], [82, 216, 46], [168, 178, 140], [304, 172, 62], [118, 228, 27], [310, 206, 39], [214, 230, 88], [248, 128, 95], [70, 60, 22], [160, 20, 12]] as const;
function SeaChart({ sailing }: { sailing: string }) {
  const last = SHIPS.find((s) => s.id === sailing)!;
  return (
    <svg className="sk-chart" viewBox="0 0 370 250" data-off-grid="The chart runs to the edges of a phone" role="img" aria-label="Three routes from Haldness to Sandrøy. Kittiwake goes north about, Fulmar straight across, Gannet south about.">
      {["sk-shoal sk-shoal--far", "sk-shoal", "sk-land"].map((c) => (
        <g key={c} className={c}><path d={WEST} /><path d={EAST} /><path d={SKERRIES} /></g>
      ))}
      <path className="sk-graticule" d="M0 62.5H370M0 125H370M0 187.5H370M74 0V250M148 0V250M222 0V250M296 0V250" />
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
    <>
      <PageHeader title="Choose your cabin" description={`${ship.name}, D deck`} />
      <Split side={
        <Card.Root render={<section />} aria-labelledby="cabin-title">
          <Card.Header>
            <div className="sk-cabin">
              <Flag letter={cabin.letter} />
              <Heading level={2} id="cabin-title">Cabin {cabin.letter}</Heading>
              <Figure value={cabin.price} format={{ style: "currency", currency: "EUR", maximumFractionDigits: 0 }} />
            </div>
          </Card.Header>
          <Card.Body>
            <Text>{`${cabin.outside ? "Sea view" : "Inside"}, ${cabin.beds.toLowerCase()}`}</Text>
            <Text tone="muted">{cabin.where}</Text>
            <Dialog.Root>
              <Dialog.Trigger variant="primary" className="sk-book">{`Book cabin ${cabin.letter}`}</Dialog.Trigger>
              <Dialog.Popup>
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
          </Card.Body>
        </Card.Root>
      }>
        <DeckPlan ship={ship} cabins={cabins} picked={picked} onPick={onPick} />
      </Split>
    </>
  );
}

/** The plan of the deck, bow up: one flag for each free cabin, an empty berth for a taken one, sea on both sides. */
function DeckPlan({ ship, cabins, picked, onPick }: { ship: Ship; cabins: Cabin[]; picked: string; onPick: (l: string) => void }) {
  return (
    <fieldset className="sk-deck">
      <legend className="sk-hidden">Cabins on D deck, bow at the top</legend>
      <svg className="sk-hull" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 100V26C0 13 24 4 50 0c26 4 50 13 50 26v74z" />
      </svg>
      {cabins.map((c) => {
        const taken = isTaken(ship, c);
        return (
          <label key={c.letter} className="sk-berth" data-outside={c.outside || undefined} data-taken={taken || undefined}>
            <input
              type="radio"
              name="cabin"
              value={c.letter}
              checked={c.letter === picked}
              disabled={taken}
              onChange={() => onPick(c.letter)}
              aria-label={`Cabin ${c.letter}, ${c.outside ? "sea view" : "inside"}, ${taken ? "taken" : euro(c.price)}`}
            />
            {taken ? <span className="sk-berth__empty" /> : <Flag letter={c.letter} size="s" />}
            <span aria-hidden="true">{c.letter}</span>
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
        <PageHeader title="No crossing booked yet" />
        <Stack direction="row"><Button variant="primary" onClick={onChange}>See tonight's crossings</Button></Stack>
      </>
    );
  const { ship, cabin } = booking;
  const facts = (
    <Section title={`Check-in closes ${ship.checkIn}`} actions={<Button size="s" onClick={onChange}>Change cabin</Button>}>
      <DataList.Root>
        <DataList.Item label="Route" value={`${ROUTE.from} to ${ROUTE.to}`} />
        <DataList.Item label="Arrives" value={`${ship.arrives}, ${ship.hours}`} />
        <DataList.Item label="Bed" value={`${cabin.beds}, ${cabin.outside ? "sea view" : "inside"}`} />
        <DataList.Item label="Paid" value={euro(cabin.price)} />
      </DataList.Root>
    </Section>
  );
  return (
    <>
      <PageHeader title={`You are on the ${ship.departs}`} description={DAYS.find((d) => d.id === booking.day)!.date} />
      <Split side={facts}><Hoist ship={ship.letter} shipName={ship.name} cabin={cabin.letter} /></Split>
    </>
  );
}
