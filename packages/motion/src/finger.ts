import { createVelocityTracker } from "@ui-sdk/react/gesture";
import { DRAG_THRESHOLD_PX } from "../../../src/motion.ts";
import { usedPointer } from "./press.ts";

export type FingerHandlers = {
  /** The press became a drag, or caught something already moving. */
  onStart(event: PointerEvent): void;
  /** Every move after that, and every scroll under a still finger. Returns the position actually drawn. */
  onMove(point: { x: number; y: number }): number;
  /** Let go, with the speed of what was drawn, in px per second. */
  onEnd(velocity: number): void;
  /** The browser took the touch, Escape was pressed, the window lost focus or the button came up out of sight. */
  onCancel(): void;
  /** The press is over, however it ended and whether or not it became a drag. Runs before onEnd and onCancel. */
  onDone?(): void;
};

/**
 * Follows one press from pointerdown until it ends, on the window, so the element may move in the page meanwhile.
 * A press that goes the other way first is left to the browser, to scroll or select text. Returns a function that drops
 * the press without a word, for a piece that is going away itself.
 */
export function followFinger(
  down: PointerEvent,
  axis: "x" | "y",
  { onStart, onMove, onEnd, onCancel, onDone }: FingerHandlers,
  { catching = false }: { catching?: boolean } = {},
): () => void {
  const listening = new AbortController();
  const options = { signal: listening.signal };
  const speed = createVelocityTracker();
  let point = { x: down.clientX, y: down.clientY };
  let dragging = false;
  let lost = false;
  /** Where the piece is drawn, and the farthest it has been each way. */
  let at = 0;
  let low = Infinity;
  let high = -Infinity;

  const start = (event: PointerEvent) => {
    dragging = true;
    getSelection()?.removeAllRanges();
    onStart(event);
  };
  const stop = () => {
    if (listening.signal.aborted) return;
    listening.abort();
    onDone?.();
  };
  const cancel = () => {
    if (listening.signal.aborted) return;
    stop();
    if (dragging) onCancel();
  };

  if (catching) start(down);
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerId !== down.pointerId) return;
      // The button came up where the page is not told, such as under the browser's own menu after a Control-click.
      // Once is not enough: a browser that reads the buttons late can say none on the last move of a quick flick.
      const up = down.buttons > 0 && !event.buttons;
      if (up && (lost || !dragging)) return cancel();
      lost = up;
      point = { x: event.clientX, y: event.clientY };
      if (!dragging) {
        const x = Math.abs(point.x - down.clientX);
        const y = Math.abs(point.y - down.clientY);
        if (Math.max(x, y) < DRAG_THRESHOLD_PX) return;
        if (axis === "x" ? y > x : x > y) return stop();
        start(event);
      }
      usedPointer();
      at = onMove(point);
      low = Math.min(low, at);
      high = Math.max(high, at);
      speed.add(event.timeStamp, at);
    },
    options,
  );
  window.addEventListener(
    "pointerup",
    (event) => {
      if (event.pointerId !== down.pointerId) return;
      stop();
      if (!dragging) return;
      usedPointer();
      const velocity = speed.velocity(event.timeStamp) * 1000;
      // The speed is a curve fitted to the last few moves, and for a finger that slows down fast the curve can turn
      // back where the finger did not. At the farthest it has been, it is not on its way back. A finger also settles
      // a little as it lifts: less than it takes to start a drag is still the farthest.
      const fromHigh = high - at;
      const fromLow = at - low;
      if (fromHigh < Math.min(fromLow, DRAG_THRESHOLD_PX))
        onEnd(Math.max(0, velocity));
      else if (fromLow < Math.min(fromHigh, DRAG_THRESHOLD_PX))
        onEnd(Math.min(0, velocity));
      else onEnd(velocity);
    },
    options,
  );
  // Pressed again with no release in between: that release came where the page is not told. Heard on the way in, so
  // the lost press is over before anything else sees the new one.
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerId === down.pointerId) cancel();
    },
    { ...options, capture: true },
  );
  window.addEventListener(
    "pointercancel",
    (event) => {
      if (event.pointerId === down.pointerId) cancel();
    },
    options,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !dragging) return;
      event.preventDefault();
      cancel();
    },
    options,
  );
  window.addEventListener("blur", cancel, options);
  if (axis === "y")
    window.addEventListener(
      "scroll",
      () => {
        if (dragging) onMove(point);
      },
      { ...options, capture: true },
    );
  return stop;
}
