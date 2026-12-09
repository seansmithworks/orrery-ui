// Orbit 7: a small explorable planetoid whose whole interface is the Orrery kit. The scene
// (three.js) loads after first paint, in its own chunk; everything on top of it is a kit
// component over brand Orrery's tokens, and the interface theme follows the sky.
import {
  StrictMode,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createRoot } from "react-dom/client";
import "../../tokens/generated/css/orrery.css";
import "../../tokens/generated/css/orrery.system.css";
import "../../kit/kit.css";
import "./world.css";
import {
  Card,
  Dialog,
  Field,
  IconButton,
  Menu,
  Radio,
  Select,
  Switch,
  Tabs,
  Tooltip,
} from "../../kit";
import { GLIMMER_COUNT, JOURNAL_LINES } from "./content";
import type { Game, GameOptions, Quality } from "./game";
import { createSound, type SoundLevel } from "./sound";
// The kit does not re-export this yet (finding in docs/plans/world-game.md).
import { createMenuController } from "@ui-sdk/react/menu";

type Look = "sky" | "light" | "dark";

const QUALITY: Record<Quality, string> = {
  low: "Low",
  balanced: "Balanced",
  high: "High",
};
const LOOK: Record<Look, string> = {
  sky: "Follow the sky",
  light: "Always light",
  dark: "Always dark",
};

const reducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
const pauseMenu = createMenuController();
const debug = new URLSearchParams(window.location.search).has("debug");

function formatTime(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function BookGlyph() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 5.5C8.5 4.3 6.3 4 4 4.3v10.5c2.3-.3 4.5 0 6 1.2 1.5-1.2 3.7-1.5 6-1.2V4.3c-2.3-.3-4.5 0-6 1.2zM10 5.5V16" />
    </svg>
  );
}

function DialsGlyph() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 6h5M13 6h3M4 14h2M10 14h6" />
      <circle cx="11" cy="6" r="2" />
      <circle cx="8" cy="14" r="2" />
    </svg>
  );
}

function World() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  // Settings opened from the pause menu hand focus back to the world, not the HUD button.
  const settingsFromMenu = useRef(false);
  const gameRef = useRef<Game | null>(null);
  const soundRef = useRef(createSound());

  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [introOpen, setIntroOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const [winOpen, setWinOpen] = useState(false);
  const [foundAt, setFoundAt] = useState<number[]>([]);
  const [winTime, setWinTime] = useState(0);
  const [moved, setMoved] = useState(false);
  const [skyDay, setSkyDay] = useState(true);
  const [status, setStatus] = useState("");

  const [quality, setQuality] = useState<Quality>("balanced");
  const [sound, setSound] = useState<SoundLevel>("on");
  const [look, setLook] = useState<Look>("sky");
  const [dayCycle, setDayCycle] = useState(!reducedMotion);
  const [sway, setSway] = useState(!reducedMotion);

  // The win dialog leaves the world running behind it, so the rings can light up; being modal,
  // it already keeps the keyboard and pointer off the canvas.
  const paused = !started || introOpen || menuOpen || settingsOpen;

  // Play time counts only while the world runs.
  const playMs = useRef(0);
  const runningSince = useRef<number | null>(null);
  const now = () =>
    playMs.current +
    (runningSince.current === null
      ? 0
      : performance.now() - runningSince.current);
  useEffect(() => {
    if (paused) {
      if (runningSince.current !== null)
        playMs.current += performance.now() - runningSince.current;
      runningSince.current = null;
    } else {
      runningSince.current = performance.now();
    }
  }, [paused]);

  // Load the scene after first paint.
  const options = useRef<GameOptions>({ quality, dayCycle, sway });
  useEffect(() => {
    let cancelled = false;
    let game: Game | null = null;
    import("./game").then(({ createGame }) => {
      if (cancelled || !canvasRef.current) return;
      game = createGame(canvasRef.current, options.current, {
        onCollect(_index, found) {
          const at = now();
          setFoundAt((list) => [...list, at]);
          setStatus(
            found === GLIMMER_COUNT
              ? "Every glimmer found."
              : `Glimmer found. ${found} of ${GLIMMER_COUNT}.`,
          );
          if (found === GLIMMER_COUNT) {
            soundRef.current.win();
            setWinTime(at);
            setWinOpen(true);
          } else {
            soundRef.current.chime(found);
          }
        },
        onDaylight: setSkyDay,
        onFirstMove: () => setMoved(true),
      });
      gameRef.current = game;
      if (debug) {
        (window as unknown as { __orbit7: unknown }).__orbit7 = {
          goTo: (i: number) => game?.debugGoTo(i),
          takeFrameTimes: () => game?.takeFrameTimes() ?? [],
        };
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
      game?.dispose();
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    gameRef.current?.setPaused(paused);
    soundRef.current.setPaused(menuOpen || settingsOpen);
  }, [paused, ready, menuOpen, settingsOpen]);

  useEffect(() => {
    options.current = { quality, dayCycle, sway };
    gameRef.current?.setOptions(options.current);
  }, [quality, dayCycle, sway, ready]);

  useEffect(() => soundRef.current.setLevel(sound), [sound]);

  // The interface takes the sky's mode unless the player fixed one.
  const theme = look === "sky" ? (skyDay ? "light" : "dark") : look;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const focusWorld = useCallback(() => canvasRef.current, []);

  function begin() {
    soundRef.current.start();
    setStarted(true);
    setIntroOpen(false);
  }

  function restart() {
    gameRef.current?.restart();
    playMs.current = 0;
    runningSince.current = null;
    setFoundAt([]);
    setMoved(false);
    setStatus("A new run. Six glimmers to find.");
  }

  // Escape or P pauses; J opens the journal. Only while the world has the keyboard.
  const overlay = useRef(false);
  const journal = useRef(false);
  journal.current = journalOpen;
  overlay.current =
    !started || introOpen || menuOpen || settingsOpen || winOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (overlay.current || e.defaultPrevented || e.repeat) return;
      const inWorld =
        e.target === canvasRef.current || e.target === document.body;
      // Escape closes the journal first, the way it would close any open panel.
      if (e.key === "Escape" && journal.current) {
        e.preventDefault();
        setJournalOpen(false);
        canvasRef.current?.focus();
      } else if (e.key === "Escape" || ((e.key === "p" || e.key === "P") && inWorld)) {
        e.preventDefault();
        // A hotkey opens the menu through its controller, which moves focus to the first item.
        pauseMenu.open({ focus: "first" });
      } else if ((e.key === "j" || e.key === "J") && inWorld) {
        e.preventDefault();
        setJournalOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onMenuAction(value: string) {
    if (value === "resume") return;
    if (value === "intro") setIntroOpen(true);
    if (value === "settings") {
      settingsFromMenu.current = true;
      setSettingsOpen(true);
    }
    if (value === "journal") setJournalOpen(true);
    if (value === "restart") restart();
  }

  function onJournalKey(e: ReactKeyboardEvent) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    setJournalOpen(false);
    canvasRef.current?.focus();
  }

  const found = foundAt.length;
  const hint = !ready
    ? "Loading the planetoid."
    : !moved
      ? "Walk with W A S D or the arrow keys. Drag to look around. Escape pauses."
      : "Follow the white beams. Hold Shift to run.";

  return (
    <>
      <canvas
        ref={canvasRef}
        className="world-canvas"
        tabIndex={0}
        role="application"
        aria-label="Orbit 7, a small planetoid. Walk with W A S D or the arrow keys, drag to look around."
      />

      <div className="world-hud">
        <header className="world-bar">
          <div className="world-panel">
            <h1 className="world-title">Orbit 7</h1>
            <Tooltip.Root>
              <Tooltip.Trigger
                size="s"
                variant="quiet"
                onClick={() => setJournalOpen((open) => !open)}
                aria-expanded={journalOpen}
                aria-controls="world-journal"
              >
                <span className="world-num">
                  {found} of {GLIMMER_COUNT}
                </span>{" "}
                glimmers
              </Tooltip.Trigger>
              <Tooltip.Popup>Opens the journal. Shortcut J.</Tooltip.Popup>
            </Tooltip.Root>
          </div>

          <div role="toolbar" aria-label="Game" className="world-panel">
            <Tooltip.Root type="label">
              <Tooltip.Trigger
                render={
                  <IconButton
                    aria-label="Journal"
                    variant="quiet"
                    size="s"
                    aria-expanded={journalOpen}
                    aria-controls="world-journal"
                    onClick={() => setJournalOpen((open) => !open)}
                  >
                    <BookGlyph />
                  </IconButton>
                }
              />
              <Tooltip.Popup>Journal</Tooltip.Popup>
            </Tooltip.Root>
            <Tooltip.Root type="label">
              <Tooltip.Trigger
                render={
                  <IconButton
                    ref={settingsButton}
                    aria-label="Settings"
                    variant="quiet"
                    size="s"
                    onClick={() => {
                      settingsFromMenu.current = false;
                      setSettingsOpen(true);
                    }}
                  >
                    <DialsGlyph />
                  </IconButton>
                }
              />
              <Tooltip.Popup>Settings</Tooltip.Popup>
            </Tooltip.Root>
            <Menu.Root
              controller={pauseMenu}
              onOpenChange={setMenuOpen}
              onAction={(value) => onMenuAction(String(value))}
            >
              <Menu.Trigger size="s" variant="secondary" disabled={!started}>
                Pause
              </Menu.Trigger>
              <Menu.Popup align="end" finalFocus={focusWorld}>
                <Menu.Item value="resume">Resume</Menu.Item>
                <Menu.Item value="journal">Journal</Menu.Item>
                <Menu.Item value="settings">Settings</Menu.Item>
                <Menu.Item value="intro">How to play</Menu.Item>
                <Menu.Separator />
                <Menu.Item value="restart">Restart run</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </div>
        </header>

        <p role="status" className="world-panel world-hint">
          {status || hint}
        </p>

        {journalOpen && (
          <aside
            id="world-journal"
            className="world-journal"
            aria-label="Journal"
            onKeyDown={onJournalKey}
          >
            <Card.Root className="world-journal-card">
              <Card.Header>
                <h2 id="journal-title">Journal</h2>
              </Card.Header>
              <Card.Body>
                <Tabs.Root defaultValue="found">
                  <Tabs.List aria-labelledby="journal-title">
                    <Tabs.Tab value="found">Found</Tabs.Tab>
                    <Tabs.Tab value="log">Log</Tabs.Tab>
                    <Tabs.Tab value="keys">Keys</Tabs.Tab>
                  </Tabs.List>
                  <Tabs.Panel value="found">
                    <ol className="world-list">
                      {Array.from({ length: GLIMMER_COUNT }, (_, i) => (
                        <li key={i} data-found={i < found || undefined}>
                          <span>Glimmer {i + 1}</span>
                          <span className="world-num world-muted">
                            {i < found ? formatTime(foundAt[i]) : "Not yet"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </Tabs.Panel>
                  <Tabs.Panel value="log">
                    {found === 0 ? (
                      <p className="world-muted">
                        Nothing yet. Each glimmer you find adds a line here.
                      </p>
                    ) : (
                      <ol className="world-log">
                        {JOURNAL_LINES.slice(0, found).map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ol>
                    )}
                  </Tabs.Panel>
                  <Tabs.Panel value="keys">
                    <dl className="world-keys">
                      <dt>W A S D, arrows</dt>
                      <dd>Walk and turn</dd>
                      <dt>Shift</dt>
                      <dd>Run</dd>
                      <dt>Drag, wheel</dt>
                      <dd>Look, zoom</dd>
                      <dt>J</dt>
                      <dd>Journal</dd>
                      <dt>Escape, P</dt>
                      <dd>Pause</dd>
                    </dl>
                  </Tabs.Panel>
                </Tabs.Root>
              </Card.Body>
            </Card.Root>
          </aside>
        )}
      </div>

      <Dialog.Root
        open={introOpen}
        onOpenChange={(open) => (open ? setIntroOpen(true) : begin())}
        disablePointerDismissal
      >
        <Dialog.Popup finalFocus={focusWorld}>
          <Dialog.Header>
            <Dialog.Title>Orbit 7</Dialog.Title>
          </Dialog.Header>
          <Dialog.Description>
            A small world has gone dark. Six glimmers fell somewhere on its
            surface. Find all six and the orbit lights again.
          </Dialog.Description>
          <dl className="world-keys">
            <dt>W A S D, arrows</dt>
            <dd>Walk and turn</dd>
            <dt>Drag</dt>
            <dd>Look around</dd>
            <dt>Escape</dt>
            <dd>Pause</dd>
          </dl>
          <Dialog.Actions>
            <Dialog.Close variant="primary">
              {started ? "Back to it" : "Begin"}
            </Dialog.Close>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>

      <Dialog.Root open={settingsOpen} onOpenChange={setSettingsOpen}>
        <Dialog.Popup
          finalFocus={() =>
            settingsFromMenu.current ? canvasRef.current : settingsButton.current
          }
        >
          <Dialog.Header>
            <Dialog.Title>Settings</Dialog.Title>
            <Dialog.CloseIcon />
          </Dialog.Header>
          <div className="world-form">
            <Field.Root name="quality">
              <Field.Label>Quality</Field.Label>
              <Select.Root
                items={QUALITY}
                value={quality}
                onValueChange={(v) => setQuality(v as Quality)}
              >
                <Select.Trigger />
                <Select.Popup>
                  {Object.entries(QUALITY).map(([value, label]) => (
                    <Select.Item key={value} value={value}>
                      {label}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
              <Field.Description>
                Low draws fewer trees at a lower resolution. High adds shadows.
              </Field.Description>
            </Field.Root>
            <Field.Root>
              <Field.Label>Sound</Field.Label>
              <Radio.Group
                name="sound"
                value={sound}
                onValueChange={(v) => setSound(v as SoundLevel)}
              >
                <Radio.Item value="on">On</Radio.Item>
                <Radio.Item value="quiet">Quiet</Radio.Item>
                <Radio.Item value="off">Off</Radio.Item>
              </Radio.Group>
            </Field.Root>
            <Field.Root name="look">
              <Field.Label>Interface</Field.Label>
              <Select.Root
                items={LOOK}
                value={look}
                onValueChange={(v) => setLook(v as Look)}
              >
                <Select.Trigger />
                <Select.Popup>
                  {Object.entries(LOOK).map(([value, label]) => (
                    <Select.Item key={value} value={value}>
                      {label}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
              <Field.Description>
                Following the sky, the interface turns dark on the night side.
              </Field.Description>
            </Field.Root>
            <Field.Root>
              <Field.Label>
                <Switch checked={dayCycle} onCheckedChange={setDayCycle} />
                Day and night
              </Field.Label>
              <Field.Description>
                The sun circles the planetoid. Off holds the light where it is.
              </Field.Description>
            </Field.Root>
            <Field.Root>
              <Field.Label>
                <Switch checked={sway} onCheckedChange={setSway} />
                Ambient motion
              </Field.Label>
              <Field.Description>
                Camera sway and spinning glimmers.
                {reducedMotion
                  ? " Off because your system asks for less motion."
                  : ""}
              </Field.Description>
            </Field.Root>
          </div>
          <Dialog.Actions>
            <Dialog.Close variant="primary">Done</Dialog.Close>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>

      <Dialog.Root open={winOpen} onOpenChange={setWinOpen}>
        <Dialog.Popup finalFocus={focusWorld}>
          <Dialog.Header>
            <Dialog.Title>Orbit 7 is lit</Dialog.Title>
          </Dialog.Header>
          <Dialog.Description>
            All six glimmers found in{" "}
            <span className="world-num">{formatTime(winTime)}</span>. The rings
            were an orrery all along.
          </Dialog.Description>
          <Dialog.Actions>
            <Dialog.Close variant="secondary">Keep exploring</Dialog.Close>
            <Dialog.Close variant="primary" onClick={restart}>
              Play again
            </Dialog.Close>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <World />
  </StrictMode>,
);
