// Turning and tilting, in degrees. A turn of 0 is the front, and positive turns the subject to its
// right as you face it. A tilt of 0 is the pose's own height, and positive looks from higher up.
import { createVelocityTracker, rubberBand } from "@ui-sdk/core/gesture";
import { DEFAULT_OPEN_SPRING, SNAP_SPRING } from "../../../src/motion";
import { pull, type SpringShape } from "./spring";
import { nearest } from "./turn-text";

/** UN-DIALED: degrees for each pixel of drag. */
const DRAG_RATE = 0.4;
/** UN-DIALED: how much of its speed a thrown turn keeps each millisecond. */
const COAST_RATE = 0.995;
/** UN-DIALED: slower than this, in degrees a second, a turn is at rest. */
const COAST_FROM = 4;
/** UN-DIALED: the furthest a tilt stretches past its limit, in degrees. */
const STRETCH = 14;
/** UI SDK's rubber band, at its iOS setting. */
const BAND = 0.55;

/** How far past an edge a drag has to be for `rubberBand` to show this much. */
const unband = (shown: number) =>
  (1 / (1 - Math.min(shown / STRETCH, 0.99)) - 1) * (STRETCH / BAND);

type Axis = {
  value: number;
  /** Degrees a second. */
  speed: number;
  /** On a spring to here, or null when it is held, coasting or at rest. */
  target: number | null;
  shape: SpringShape;
};
const axis = (): Axis => ({
  value: 0,
  speed: 0,
  target: null,
  shape: SNAP_SPRING as SpringShape,
});

/**
 * The turntable the subject stands on. A drag moves it one to one, a throw keeps it going, a touch
 * catches it, and a tilt past its limit resists and springs back.
 */
export function createTurntable() {
  const turn = axis();
  const tilt = axis();
  let low = 0;
  let high = 0;
  let held: { x: number; y: number } | null = null;
  const across = createVelocityTracker();
  const down = createVelocityTracker();

  const over = () =>
    tilt.value > high
      ? tilt.value - high
      : tilt.value < low
        ? tilt.value - low
        : 0;
  function spring(which: Axis, target: number, shape: SpringShape) {
    which.target = target;
    which.shape = shape;
  }
  function coast(which: Axis, seconds: number) {
    // The exact distance for the time gone, so a slow frame lands in the same place.
    const kept = COAST_RATE ** (seconds * 1000);
    const slowing = -Math.log(COAST_RATE) * 1000;
    which.value += (which.speed * (1 - kept)) / slowing;
    which.speed *= kept;
    if (Math.abs(which.speed) < COAST_FROM) which.speed = 0;
  }
  function advance(which: Axis, seconds: number) {
    if (which.target === null) return coast(which, seconds);
    const { shape, value, speed, target } = which;
    [which.value, which.speed] = pull(shape, value, speed, target, seconds);
    if (which.value === target && which.speed === 0) which.target = null;
  }

  return {
    get turn() {
      return turn.value;
    },
    get tilt() {
      return tilt.value;
    },
    get moving() {
      return (
        !held && [turn, tilt].some((a) => a.target !== null || a.speed !== 0)
      );
    },
    /** How far the tilt may go each way. */
    limit(lowest: number, highest: number) {
      low = lowest;
      high = highest;
    },
    /** Take hold of it where it is, moving or not. */
    grab(time: number) {
      const past = over();
      held = {
        x: turn.value,
        y: tilt.value - past + Math.sign(past) * unband(Math.abs(past)),
      };
      for (const which of [turn, tilt]) {
        which.target = null;
        which.speed = 0;
      }
      across.reset();
      down.reset();
      across.add(time, 0);
      down.add(time, 0);
    },
    /** `x` and `y` are pixels from where it was grabbed. */
    drag(x: number, y: number, time: number) {
      if (!held) return;
      across.add(time, x);
      down.add(time, y);
      turn.value = held.x + x * DRAG_RATE;
      const wanted = held.y + y * DRAG_RATE;
      tilt.value =
        wanted > high
          ? high + rubberBand(wanted - high, STRETCH, BAND)
          : wanted < low
            ? low - rubberBand(low - wanted, STRETCH, BAND)
            : wanted;
    },
    /** Let go. `thrown`, it keeps the speed of the hand. Either way a tilt past its limit springs back. */
    drop(time: number, thrown: boolean) {
      if (!held) return;
      held = null;
      const past = over();
      const speed = (hand: typeof across) =>
        thrown ? hand.velocity(time) * 1000 * DRAG_RATE : 0;
      turn.speed = speed(across);
      if (past) spring(tilt, tilt.value - past, SNAP_SPRING as SpringShape);
      else tilt.speed = speed(down);
    },
    /** Be there now: a key, or the slider's own thumb. */
    set(nextTurn: number, nextTilt: number) {
      held = null;
      turn.value = nextTurn;
      tilt.value = Math.min(high, Math.max(low, nextTilt));
      for (const which of [turn, tilt]) {
        which.target = null;
        which.speed = 0;
      }
    },
    /** Be at once where it was going: no coast, no spring. A hand that holds it keeps it. */
    settle() {
      if (held) return;
      for (const which of [turn, tilt]) {
        which.value = which.target ?? which.value;
        which.target = null;
        which.speed = 0;
      }
      tilt.value -= over();
    },
    /** Back to the pose's own front, on the spring the camera's move uses, so the two arrive as one. */
    home() {
      held = null;
      spring(turn, nearest(turn.value, 0), DEFAULT_OPEN_SPRING as SpringShape);
      spring(tilt, 0, DEFAULT_OPEN_SPRING as SpringShape);
    },
    advance(seconds: number) {
      if (held) return;
      advance(turn, seconds);
      advance(tilt, seconds);
      // Thrown past the limit: the spring takes over at the speed it has.
      const past = over();
      if (past && tilt.target === null)
        spring(tilt, tilt.value - past, SNAP_SPRING as SpringShape);
    },
  };
}
