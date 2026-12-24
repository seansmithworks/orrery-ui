// Slow motion for the whole page. Motion's animations follow the virtual clock; plain CSS transitions and the page
// dissolve belong to the browser, so their own playback rate is set instead.
import { TICK_MS } from "../play/virtual-clock";

export const SPEEDS = [1, 0.25, 0.1];
export const speed = Number(
  new URLSearchParams(location.search).get("speed") ?? 1,
);

/** Runs the clock at ?speed=. Without a speed the clock waits for whoever holds it: the frame-by-frame tests. */
export function runSlowly() {
  const clock = window.__vistaClock;
  if (!clock || !new URLSearchParams(location.search).has("speed")) return;
  let last = clock.realNow();
  let owed = 0;
  const step = async () => {
    await clock.realFrame();
    const now = clock.realNow();
    // A long stall is not made up for: slow motion is for looking at every frame.
    owed += Math.min(now - last, 50) * speed;
    last = now;
    const ms = Math.floor(owed / TICK_MS) * TICK_MS;
    owed -= ms;
    for (const animation of document.getAnimations())
      if (
        (animation instanceof CSSTransition ||
          animation instanceof CSSAnimation) &&
        animation.playbackRate !== speed
      )
        animation.playbackRate = speed;
    if (ms > 0) await clock.tick(ms);
    void step();
  };
  void step();
}
