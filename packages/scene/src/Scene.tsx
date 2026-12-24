"use client";
import {
  useCallback,
  useEffect,
  useId,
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
import { keyView, viewText, wrap, type View } from "./turn-text";
import { tellStage } from "./testing";
import type { SceneSetup, StageHandle } from "./types";
import { watchLook } from "./watch-look";

declare const process: { env: { NODE_ENV?: string } };

/** UN-DIALED: how far below or above the screen a scene starts to load. */
const NEAR = "400px";

/** UN-DIALED: how far a finger moves, in px, before it is a turn or a scroll. */
const SLOP = 8;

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
  /** turn lets a person turn and tilt the scene, by dragging it or with the slider and its arrow keys. */
  controls?: "turn" | "none";
  className?: string;
  /** Called with true when the live scene takes over from the poster, and with false when it gives way or leaves. */
  onReadyChange?: (ready: boolean) => void;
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
  onReadyChange,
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
  // Whether the scene has movement of its own, which only the stage can tell.
  const [moves, setMoves] = useState(false);
  // A new number starts a new stage, after a lost graphics context comes back.
  const [attempt, setAttempt] = useState(0);
  // What the person last chose. Until then the system's motion setting decides.
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = motion === "ambient" && (choice ?? !reduced);

  // The view changes with every frame of a drag, so it lives here and on the slider, not in state.
  const view3d = useRef<View>({ turn: 0, tilt: 0 });
  const dial = useRef<HTMLInputElement>(null);
  const showView = useCallback((next: View) => {
    view3d.current = next;
    if (!dial.current) return;
    dial.current.value = String(Math.round(wrap(next.turn)));
    dial.current.setAttribute("aria-valuetext", viewText(next));
  }, []);
  const holdDial = useCallback(
    (element: HTMLInputElement | null) => {
      dial.current = element;
      showView(view3d.current);
    },
    [showView],
  );

  // The stage starts late, so it starts from whatever is true by then.
  const now = useRef({
    load,
    pose,
    playing,
    reduced,
    onReadyChange,
  });
  const visible = useRef(false);
  useEffect(() => {
    now.current = {
      load,
      pose,
      playing,
      reduced,
      onReadyChange,
    };
  });

  useEffect(() => {
    const element = view.current!;
    const approach = new IntersectionObserver(
      (entries) => {
        // Several can wait for one call. Only the last is still true.
        if (!entries.at(-1)!.isIntersecting || savesData()) return;
        setNear(true);
        approach.disconnect();
      },
      { rootMargin: NEAR },
    );
    const sight = new IntersectionObserver((entries) => {
      visible.current = entries.at(-1)!.isIntersecting;
      stage.current?.setVisible(visible.current);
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
    const element = host.current!;
    Promise.all([import("./stage"), now.current.load()])
      .then(([{ createStage }, { default: setup }]) => {
        if (over) return;
        const look = readLook(element);
        const { pose, playing, reduced } = now.current;
        const started = createStage({
          host: element,
          setup,
          look,
          pose,
          playing,
          reduced,
          view: view3d.current,
          onView: showView,
          visible: visible.current,
          onReady: (moving) => {
            setMoves(moving);
            setReady(true);
          },
          onLost: () => setReady(false),
          onRestored: () => setAttempt((n) => n + 1),
        });
        stage.current = started;
        unwatch = watchLook(element, look, started.setLook);
        tellStage(element, started);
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
      tellStage(element, null);
    };
  }, [near, attempt, showView]);

  useEffect(() => {
    if (!ready) return;
    now.current.onReadyChange?.(true);
    return () => now.current.onReadyChange?.(false);
  }, [ready]);

  useEffect(() => {
    stage.current?.setReduced(reduced);
  }, [reduced]);
  useEffect(() => {
    stage.current?.setPlaying(playing);
  }, [playing]);

  // A key is pressed for its result, so the camera is simply there. A pointer sends it on its way.
  const keyed = useRef(false);
  useEffect(() => {
    const note = (event: Event) => {
      keyed.current = event.type === "keydown";
    };
    addEventListener("keydown", note, true);
    addEventListener("pointerdown", note, true);
    return () => {
      removeEventListener("keydown", note, true);
      removeEventListener("pointerdown", note, true);
    };
  }, []);
  const shown = useRef(pose);
  useEffect(() => {
    if (shown.current === pose) return;
    shown.current = pose;
    stage.current?.setPose(pose, keyed.current);
  }, [pose]);

  const turns = controls === "turn" && ready;
  const grip = useRef<{
    id: number;
    x: number;
    y: number;
    /** False while a finger could still turn out to be scrolling the page. */
    turning: boolean;
  } | null>(null);
  function grab(event: PointerEvent<HTMLDivElement>) {
    // One hand at a time: a second finger would make the subject jump to it.
    if (!turns || grip.current || event.button !== 0) return;
    grip.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      turning: event.pointerType !== "touch",
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    stage.current?.grab(event.timeStamp);
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    const held = grip.current;
    if (held?.id !== event.pointerId) return;
    const x = event.clientX - held.x;
    const y = event.clientY - held.y;
    if (!held.turning) {
      if (Math.hypot(x, y) < SLOP) return;
      // Up or down belongs to the page.
      if (Math.abs(x) <= Math.abs(y)) return letGo(event, false);
      // The turn starts from here, so the subject does not jump the distance it took to decide.
      held.x = event.clientX;
      held.turning = true;
      stage.current?.grab(event.timeStamp);
      return;
    }
    // Touch only turns: the page keeps up and down.
    stage.current?.drag(
      x,
      event.pointerType === "touch" ? 0 : y,
      event.timeStamp,
    );
  }
  function letGo(event: PointerEvent<HTMLDivElement>, thrown: boolean) {
    if (grip.current?.id !== event.pointerId) return;
    grip.current = null;
    stage.current?.drop(event.timeStamp, thrown);
  }
  function press(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = keyView(event.key, view3d.current);
    if (!next) return;
    event.preventDefault();
    // Kept now, not at the next frame, so two quick presses count as two.
    showView(next);
    stage.current?.setView(next.turn, next.tilt);
  }

  const keys = useId();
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
        onPointerUp={(event) => letGo(event, true)}
        onPointerCancel={(event) => letGo(event, false)}
      >
        <div className="orr-scene__poster">{poster}</div>
        <div ref={host} className="orr-scene__stage" />
      </div>
      {bar && (
        // Its height is kept from the start, so nothing below moves when the scene arrives.
        <div className="orr-scene__bar">
          {ready && moves && motion === "ambient" && (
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
                  ref={holdDial}
                  defaultValue={0}
                  aria-describedby={keys}
                  onKeyDown={press}
                  onInput={(event) =>
                    stage.current?.setView(
                      event.currentTarget.valueAsNumber,
                      view3d.current.tilt,
                    )
                  }
                />
              </span>
              <span id={keys} hidden>
                The up and down arrow keys tilt it.
              </span>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
