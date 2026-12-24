// What a scene may cost, and how it steps down. Pure: no DOM, no three.js.

/** UN-DIALED starting limits. Going over one is a warning in development, not an error. */
export const BUDGET = { calls: 100, triangles: 100_000 } as const;

/** Device pixels per CSS pixel, best first. */
export const RATIOS = [2, 1.5, 1] as const;

/** UN-DIALED: a median frame slower than this, in ms, steps the resolution down. */
export const SLOW_FRAME_MS = 20;
/** UN-DIALED: how many frames in a row make a judgment. */
export const SAMPLE = 90;
/** A gap longer than this is a stopped tab or a sleeping machine, not a slow frame. */
const GAP_MS = 250;

/** The resolution to draw at: the screen's own, up to the cap. */
export const cappedRatio = (device: number, cap: number) =>
  Math.min(device > 0 ? device : 1, cap);

/** Watches frame times and answers with a lower cap when the machine cannot keep up. Never steps back up. */
export function createGovernor(cap: number = RATIOS[0]) {
  let times: number[] = [];
  return {
    get cap() {
      return cap;
    },
    /** Returns the new cap when this frame is the one that lowers it. `drawn` is the ratio in use. */
    frame(ms: number, drawn: number): number | null {
      if (ms <= 0 || ms > GAP_MS) {
        times = [];
        return null;
      }
      times.push(ms);
      if (times.length < SAMPLE) return null;
      const median = times.sort((a, b) => a - b)[SAMPLE >> 1];
      times = [];
      if (median <= SLOW_FRAME_MS) return null;
      const next = RATIOS.find((ratio) => ratio < drawn);
      if (next === undefined) return null;
      cap = next;
      return cap;
    },
    /** Forget the run so far: drawing stopped, so the next gap means nothing. */
    rest() {
      times = [];
    },
  };
}

/** The limits a scene is over, in words. Empty when it is within all of them. */
export function overBudget(cost: { calls: number; triangles: number }) {
  return (["calls", "triangles"] as const)
    .filter((what) => cost[what] > BUDGET[what])
    .map(
      (what) =>
        `${cost[what]} ${what === "calls" ? "draw calls" : "triangles"} (limit ${BUDGET[what]})`,
    );
}
