"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Button } from "../../../kit/button/Button";
import { cx } from "../../../kit/cx";
import { readLook } from "./look";
import { DRAG_RATE, keyTurn, turnText, wrap } from "./turn";
import type { SceneSetup, StageHandle } from "./types";
import { watchLook } from "./watch-look";

declare const process: { env: { NODE_ENV?: string } };

/** UN-DIALED: how far below or above the screen a scene starts to load. */
const NEAR = "400px";

const REDUCED = "(prefers-reduced-motion: reduce)";
function watchReduced(changed: () => void) {
  const query = matchMedia(REDUCED);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/** The person asked their browser to save data. */
const savesData = () =>
  !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

export type SceneProps = {
  /** What the picture shows, in words. A screen reader hears this in place of it. */
  label: string;
  /** The still shown first, and kept when 3D cannot run. Give its img an empty alt: `label` speaks for both. */
  poster: ReactNode;
  /** Imports the scene file. Called once the frame is near the screen. */
  load: () => Promise<{ default: SceneSetup }>;
  /** Which of the scene's poses the camera holds. A change moves it there. */
  pose?: string;
  /** ambient plays the scene's own movement, with a Pause button. still never does. */
  motion?: "ambient" | "still";
  /** turn lets a person turn the scene, by dragging or with the slider. */
  controls?: "turn" | "none";
  className?: string;
  /** For tests and tuning: the running stage, then null when it stops. */
  onStage?: (stage: StageHandle | null) => void;
};

/**
 * Scene: a frame that lights a three.js scene from the brand. The poster shows first, three.js loads when the frame
 * is near the screen, and the poster stays if it cannot run. Styles: scene.css (.orr-scene).
 *
 * ```tsx
 * <Scene
 *   label="An orrery: a sun and three planets on brass arms"
 *   poster={<img src={poster} alt="" />}
 *   load={() => import("./orrery")}
 * />
 * ```
 */
export function Scene({
  label,
  poster,
  load,
  pose = "front",
  motion = "ambient",
  controls = "turn",
  className,
  onStage,
}: SceneProps) {
  const view = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<StageHandle | null>(null);
  const reduced = useSyncExternalStore(
    watchReduced,
    () => matchMedia(REDUCED).matches,
    () => false,
  );
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  // A new number starts a new stage, after a lost graphics context comes back.
  const [attempt, setAttempt] = useState(0);
  const [turn, setTurn] = useState(0);
  // What the person last chose. Until then the system's motion setting decides.
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = motion === "ambient" && (choice ?? !reduced);

  // The stage starts late, so it starts from whatever is true by then.
  const now = useRef({ load, onStage, pose, playing, reduced, turn });
  const visible = useRef(false);
  useEffect(() => {
    now.current = { load, onStage, pose, playing, reduced, turn };
  });

  useEffect(() => {
    const element = view.current!;
    const approach = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || savesData()) return;
        setNear(true);
        approach.disconnect();
      },
      { rootMargin: NEAR },
    );
    const sight = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      stage.current?.setVisible(entry.isIntersecting);
    });
    approach.observe(element);
    sight.observe(element);
    return () => {
      approach.disconnect();
      sight.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!near) return;
    let over = false;
    let unwatch = () => {};
    Promise.all([import("./stage"), now.current.load()])
      .then(([{ createStage }, { default: setup }]) => {
        if (over) return;
        const element = host.current!;
        const look = readLook(element);
        const { pose, playing, reduced, turn } = now.current;
        const started = createStage({
          host: element,
          setup,
          look,
          pose,
          playing,
          reduced,
          turn,
          visible: visible.current,
          onReady: () => setReady(true),
          onLost: () => setReady(false),
          onRestored: () => setAttempt((n) => n + 1),
        });
        stage.current = started;
        unwatch = watchLook(element, look, started.setLook);
        now.current.onStage?.(started);
      })
      .catch((error: unknown) => {
        // The poster is already the answer for the person. This is for whoever is building the page.
        if (process.env.NODE_ENV !== "production")
          console.warn("[orrery scene] Showing the poster only:", error);
      });
    return () => {
      over = true;
      unwatch();
      setReady(false);
      if (!stage.current) return;
      stage.current.dispose();
      stage.current = null;
      now.current.onStage?.(null);
    };
  }, [near, attempt]);

  useEffect(() => {
    stage.current?.setReduced(reduced);
  }, [reduced]);
  useEffect(() => {
    stage.current?.setPlaying(playing);
  }, [playing]);

  const turnTo = useCallback((degrees: number, atOnce: boolean) => {
    setTurn(degrees);
    stage.current?.setTurn(degrees, atOnce);
  }, []);

  // A pose is framed from its own front, so a new one drops the turn.
  const shown = useRef(pose);
  useEffect(() => {
    if (shown.current === pose) return;
    shown.current = pose;
    stage.current?.setPose(pose);
    turnTo(0, false);
  }, [pose, turnTo]);

  const turns = controls === "turn" && ready;
  const grip = useRef<{ x: number; turn: number } | null>(null);
  function grab(event: PointerEvent<HTMLDivElement>) {
    if (!turns || event.button !== 0) return;
    grip.current = { x: event.clientX, turn };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!grip.current) return;
    const moved = event.clientX - grip.current.x;
    turnTo(wrap(grip.current.turn + moved * DRAG_RATE), true);
  }
  const drop = () => {
    grip.current = null;
  };
  function press(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = keyTurn(event.key, turn);
    if (next === null) return;
    event.preventDefault();
    turnTo(next, false);
  }

  const bar = controls === "turn" || motion === "ambient";
  return (
    <div className={cx("orr-scene", className)} data-ready={ready || undefined}>
      <div
        ref={view}
        className="orr-scene__view"
        role="img"
        aria-label={label}
        data-turns={turns || undefined}
        onPointerDown={grab}
        onPointerMove={drag}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        <div className="orr-scene__poster">{poster}</div>
        <div ref={host} className="orr-scene__stage" />
      </div>
      {bar && (
        // Its height is kept from the start, so nothing below moves when the scene arrives.
        <div className="orr-scene__bar">
          {ready && motion === "ambient" && (
            <Button size="s" onClick={() => setChoice(!playing)}>
              {playing ? "Pause" : "Play"}
            </Button>
          )}
          {turns && (
            <label className="orr-scene__turn">
              Turn
              <span className="orr-scene__track">
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={Math.round(turn)}
                  aria-valuetext={turnText(turn)}
                  onKeyDown={press}
                  onChange={(event) =>
                    turnTo(wrap(event.currentTarget.valueAsNumber), true)
                  }
                />
              </span>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
