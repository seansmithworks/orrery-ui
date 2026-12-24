// orrery-brand: skerrow
// Skerrow: book a bunk on a night ferry, built from the Orrery kit. app.css holds only the drawings (flags, chart, deck)
// and where they sit; every control, list, header and dialog is a kit part with no style of its own.
import { useRef, useState, type MouseEvent } from "react";
import {
  AppShell, Button, Card, Chip, DataList, Dialog, Figure, Heading, Icon, NavList, Page, PageHeader, RowList, Section, Sidebar,
  Split, Stack, TabBar, Text, type IconName,
} from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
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
      header={<span className="sk-wordmark">Skerrow</span>}
      sidebar={
        <Sidebar header={<Text tone="muted">Night ferries</Text>}>
          <NavList.Root aria-label="Main">
            {SCREENS.map((s) => (
              <NavList.Item key={s.id} icon={<Icon name={s.icon} size={16} />} {...link(s.id)}>{s.label}</NavList.Item>
            ))}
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
  return (
    <>
      <PageHeader title={`${ROUTE.from} to ${ROUTE.to}`} description="Overnight, bed included" />
      <Split side={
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
                title={`${s.departs} to ${s.arrives}`}
                secondary={<>{s.name}<br />{s.note}</>}
                trailing={`from ${euro(s.from)}`}
                meta={`${20 - s.taken.length} cabins left`}
                onClick={() => onShip(s)}
              />
            ))}
          </RowList.Root>
        </Section>
      }>
        <SeaChart />
      </Split>
    </>
  );
}

// Three routes over one sea: each ship's own track, its flag riding halfway.
const TRACKS = [
  { ship: SHIPS[0]!, d: "M62 150C96 104 118 60 176 52S268 66 306 60", at: [172, 52] },
  { ship: SHIPS[1]!, d: "M62 150C130 132 220 96 306 60", at: [200, 104] },
  { ship: SHIPS[2]!, d: "M62 150C120 182 236 176 270 120S296 78 306 60", at: [236, 157] },
] as const;
const SOUNDINGS = [[112, 34, 18], [226, 26, 31], [146, 88, 74], [246, 74, 112], [124, 128, 46], [176, 144, 140], [292, 150, 62], [112, 192, 27], [310, 196, 39], [200, 194, 88]] as const;
function SeaChart() {
  return (
    <svg className="sk-chart" viewBox="0 0 370 212" role="img" aria-label="Three routes from Haldness to Sandrøy. Kittiwake goes north about, Fulmar straight across, Gannet south about.">
      <path className="sk-land" d="M0 212V96l18 6 10 18 20 4 14 26-18 12-4 20-16 6-6 24z" />
      <path className="sk-land" d="M370 0v118l-22-6-8-18-16-8-18-26 14-14 2-22 18-10 4-14z" />
      <path className="sk-land" d="M206 0l10 12 20-2 8-10zM52 212l12-14 22 2 8 12z" />
      {SOUNDINGS.map(([x, y, n]) => <text key={`${x}${y}`} className="sk-sounding" x={x} y={y}>{n}</text>)}
      {TRACKS.map((t) => <path key={t.ship.id} className="sk-track" d={t.d} />)}
      {TRACKS.map((t) => (
        <svg key={t.ship.id} x={t.at[0] - 12} y={t.at[1] - 12} width="24" height="24" viewBox="0 0 24 24"><Flag letter={t.ship.letter} /></svg>
      ))}
      <circle className="sk-port" cx="62" cy="150" r="5" />
      <circle className="sk-port" cx="306" cy="60" r="5" />
      <text className="sk-place" x="54" y="176" textAnchor="middle">{ROUTE.from}</text>
      <text className="sk-place" x="316" y="42" textAnchor="middle">{ROUTE.to}</text>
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
            </div>
          </Card.Header>
          <Card.Body>
            <div className="sk-facts">
              <Stack gap={4}>
                <Text>{cabin.outside ? "Sea view" : "Inside"}</Text>
                <Text>{cabin.beds}</Text>
                <Text tone="muted">{cabin.where}</Text>
              </Stack>
              <Figure value={cabin.price} format={{ style: "currency", currency: "EUR", maximumFractionDigits: 0 }} />
            </div>
          </Card.Body>
          <Card.Footer>
            <Dialog.Root>
              <Dialog.Trigger variant="primary">{`Book cabin ${cabin.letter}`}</Dialog.Trigger>
              <Dialog.Popup>
                <Dialog.Header>
                  <Dialog.Title>{`Book cabin ${cabin.letter} on ${ship.name}?`}</Dialog.Title>
                  <Dialog.CloseIcon />
                </Dialog.Header>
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
          </Card.Footer>
        </Card.Root>
      }>
        <div className="sk-deck" role="group" aria-label="D deck, bow at the top">
          <svg className="sk-hull" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path vectorEffect="non-scaling-stroke" d="M0 100V30C0 15 24 4 50 0c26 4 50 15 50 30v70z" />
          </svg>
          {cabins.map((c) => (
            <Chip
              key={c.letter}
              className="sk-berth"
              selected={c.letter === picked}
              disabled={isTaken(ship, c)}
              onSelectedChange={() => onPick(c.letter)}
              aria-label={`Cabin ${c.letter}, ${c.outside ? "sea view" : "inside"}, ${isTaken(ship, c) ? "taken" : euro(c.price)}`}
            >
              {c.letter}
            </Chip>
          ))}
        </div>
      </Split>
    </>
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
