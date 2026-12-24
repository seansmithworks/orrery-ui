import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  DataList,
  Figure,
  Grid,
  Page,
  PageHeader,
  Panel,
  Section,
  Stack,
  Text,
} from "../../kit";
import {
  changePage,
  Count,
  DragAway,
  MoveHandle,
  MoveList,
  MoveRoot,
  MoveShared,
  PageChange,
  ROLES,
  useCount,
  type Roles,
} from "../../packages/motion/src";
import { fares, HARBOR, passengers, QUEUE, USD, type Ship } from "./ships";
import { speed, SPEEDS } from "./speed";

const Tune = lazy(() => import("./Tune"));

type Removed = { ship: Ship; index: number };
type Berth = { ship: Ship; sailed: boolean };

/** Moves focus once React has drawn the change, for a button that goes away when it is pressed. */
function useFocusAfter() {
  const next = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (next.current === null) return;
    document.getElementById(next.current)?.focus();
    next.current = null;
  });
  return (id: string) => (next.current = id);
}

export function App({ tuning }: { tuning: boolean }) {
  const [roles, setRoles] = useState<Roles>(ROLES);
  const [queue, setQueue] = useState(QUEUE);
  const [harbor, setHarbor] = useState(HARBOR);
  const [berth, setBerth] = useState<Berth | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // Where to come back to: the row that was opened and how far down the page it was.
  const back = useRef<{ id: string; scroll: number } | null>(null);

  const focusAfter = useFocusAfter();

  const remove = (ship: Ship) => {
    setRemoved({ ship, index: queue.indexOf(ship) });
    setUndoing(true);
    setQueue(queue.filter((s) => s.id !== ship.id));
  };
  const undo = () => {
    if (!removed) return;
    focusAfter(`open-${removed.ship.id}`);
    setUndoing(false);
    setQueue(queue.toSpliced(removed.index, 0, removed.ship));
  };
  const move = (id: string, to: number) =>
    setQueue((now) => {
      const ship = now.find((s) => s.id === id)!;
      return now.filter((s) => s !== ship).toSpliced(to, 0, ship);
    });
  const book = (id: string, by: number) =>
    setQueue((now) =>
      now.map((s) =>
        s.id === id ? { ...s, booked: Math.max(0, s.booked + by) } : s,
      ),
    );
  const castOff = () => {
    if (!berth) return;
    focusAfter("berth");
    setBerth({ ...berth, sailed: true });
    setQueue(queue.filter((s) => s.id !== berth.ship.id));
  };

  const opened = queue.find((s) => s.id === open);
  return (
    <MoveRoot roles={roles}>
      <Page render={<main />}>
        <PageChange id={opened?.id ?? "queue"}>
          {opened ? (
            <Sailing
              ship={opened}
              onBook={(by) => book(opened.id, by)}
              onBack={() => changePage(() => setOpen(null))}
            />
          ) : (
            <Queue
              queue={queue}
              berth={berth}
              back={back.current}
              canAdd={harbor.length > 0}
              onAdd={() => {
                setQueue([harbor[0], ...queue]);
                setHarbor(harbor.slice(1));
              }}
              onMove={move}
              onRemove={remove}
              onBoard={(ship) => setBerth({ ship, sailed: false })}
              onSendBack={() => {
                if (berth) focusAfter(`board-${berth.ship.id}`);
                setBerth(null);
              }}
              onCastOff={castOff}
              onOpen={(id) => {
                back.current = { id, scroll: window.scrollY };
                changePage(() => setOpen(id));
              }}
            />
          )}
        </PageChange>
        <Speeds />
      </Page>
      <div className="notice" data-open={undoing ? "" : undefined}>
        <span role="status">
          {undoing && removed && `${removed.ship.id} left the queue.`}
        </span>
        <span aria-hidden="true">
          {removed && !undoing && `${removed.ship.id} left the queue.`}
        </span>
        <Button size="s" onClick={undo} disabled={!undoing}>
          Undo
        </Button>
        <Button
          size="s"
          variant="quiet"
          onClick={() => {
            focusAfter("queue");
            setUndoing(false);
          }}
          disabled={!undoing}
        >
          Close
        </Button>
      </div>
      {tuning && (
        <Suspense>
          <Tune onRoles={setRoles} />
        </Suspense>
      )}
    </MoveRoot>
  );
}

/** Its own component, because it draws again on every frame of a count and the queue should not. */
function Total({
  value,
  format,
  label,
}: {
  value: number;
  format?: Intl.NumberFormatOptions;
  label: string;
}) {
  return <Figure {...useCount(value, format)} label={label} />;
}

function Badge() {
  return (
    <svg className="badge" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M8 24h24l-4 7H12zM12 24v-6h13v6M16 18v-6h5v6" />
    </svg>
  );
}

function Queue({
  queue,
  berth,
  back,
  canAdd,
  onAdd,
  onMove,
  onRemove,
  onBoard,
  onSendBack,
  onCastOff,
  onOpen,
}: {
  queue: Ship[];
  berth: Berth | null;
  back: { id: string; scroll: number } | null;
  canAdd: boolean;
  onAdd: () => void;
  onMove: (id: string, to: number) => void;
  onRemove: (ship: Ship) => void;
  onBoard: (ship: Ship) => void;
  onSendBack: () => void;
  onCastOff: () => void;
  onOpen: (id: string) => void;
}) {
  useLayoutEffect(() => {
    if (!back) return;
    window.scrollTo(0, back.scroll);
    document.getElementById(`open-${back.id}`)?.focus({ preventScroll: true });
  }, [back]);

  const boarding = berth && !berth.sailed ? berth.ship.id : null;
  return (
    <Stack gap={48}>
      <PageHeader
        title="Motion"
        description="The boarding queue at Seabright Ferries, north pier"
        actions={
          <Button variant="primary" onClick={onAdd} disabled={!canAdd}>
            Add a ship
          </Button>
        }
      />
      <Grid columns={2}>
        <Total value={passengers(queue)} label="Passengers waiting" />
        <Total value={fares(queue)} format={USD} label="Fares taken" />
      </Grid>
      <Section title="At the berth">
        <Panel className="berth">
          <div className="dock dock--large">
            {berth && (
              <div
                className="moored"
                data-sailed={berth.sailed ? "" : undefined}
              >
                <MoveShared key={berth.ship.id} id={berth.ship.id}>
                  <Badge />
                </MoveShared>
              </div>
            )}
          </div>
          <div className="berth__side" id="berth" tabIndex={-1}>
            <Text role="status">
              {!berth
                ? "The berth is free. Board a ship from the queue."
                : berth.sailed
                  ? `${berth.ship.id} sailed for ${berth.ship.to}.`
                  : `${berth.ship.id} is boarding for ${berth.ship.to}.`}
            </Text>
            {boarding && (
              <Stack direction="row" gap={12}>
                <Button size="s" onClick={onCastOff}>
                  Cast off
                </Button>
                <Button size="s" variant="quiet" onClick={onSendBack}>
                  Send back
                </Button>
              </Stack>
            )}
          </div>
        </Panel>
      </Section>
      <Section
        id="queue"
        tabIndex={-1}
        title="Waiting"
        description="Drag a handle to change the order. Swipe a ship left to remove it."
      >
        <MoveList
          items={queue}
          getKey={(ship) => ship.id}
          getName={(ship) => ship.id}
          label="Ships waiting"
          onMove={onMove}
          className="queue"
        >
          {(ship) => (
            <DragAway
              only="start"
              actionLabel="Remove"
              actionTarget={ship.id}
              onAway={() => onRemove(ship)}
            >
              <div className="ship">
                <MoveHandle />
                <div className="dock">
                  {boarding !== ship.id && (
                    <MoveShared id={ship.id} home>
                      <Badge />
                    </MoveShared>
                  )}
                </div>
                <div className="ship__words">
                  <button
                    type="button"
                    id={`open-${ship.id}`}
                    className="ship__name"
                    onClick={() => onOpen(ship.id)}
                  >
                    {ship.id}
                  </button>
                  <Text tone="muted" size="s">
                    {ship.to},{" "}
                    <span className="ship__booked">
                      <Count value={ship.booked} /> booked
                    </span>
                  </Text>
                </div>
                <Button
                  size="s"
                  id={`board-${ship.id}`}
                  disabled={boarding === ship.id}
                  focusableWhenDisabled
                  aria-label={`Board ${ship.id}`}
                  onClick={() => onBoard(ship)}
                >
                  Board
                </Button>
              </div>
            </DragAway>
          )}
        </MoveList>
      </Section>
    </Stack>
  );
}

function Sailing({
  ship,
  onBook,
  onBack,
}: {
  ship: Ship;
  onBook: (by: number) => void;
  onBack: () => void;
}) {
  const heading = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <Stack gap={48}>
      <div ref={heading} tabIndex={-1} className="sailing">
        <PageHeader
          title={ship.id}
          description={`Sailing to ${ship.to}`}
          actions={<Button onClick={onBack}>Back to the queue</Button>}
        />
      </div>
      <Grid columns={2}>
        <Total value={ship.booked} label="Passengers booked" />
        <Total value={fares([ship])} format={USD} label="Fares taken" />
      </Grid>
      <Stack direction="row" gap={12}>
        <Button onClick={() => onBook(25)}>Add 25 passengers</Button>
        <Button onClick={() => onBook(-25)} disabled={ship.booked === 0}>
          Remove 25
        </Button>
      </Stack>
      <Section title="Details">
        <DataList.Root>
          <DataList.Item label="Destination" value={ship.to} />
          <DataList.Item
            label="Fare"
            value={new Intl.NumberFormat("en-US", USD).format(ship.fare)}
          />
          <DataList.Item label="Pier" value="North" />
        </DataList.Root>
      </Section>
    </Stack>
  );
}

function Speeds() {
  const link = (at: number) =>
    at === 1 ? "motion.html" : `motion.html?stage=1&clock=1&speed=${at}`;
  return (
    <nav aria-label="Playback" className="speeds">
      {SPEEDS.map((at) => (
        <a
          key={at}
          href={link(at)}
          aria-current={at === speed ? "true" : undefined}
        >
          {at === 1 ? "Full speed" : `${at}x`}
        </a>
      ))}
      <a href="motion.html?tune=1">Tune the springs</a>
    </nav>
  );
}
