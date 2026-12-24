// What a scene may cost, and how it steps down. Pure: no DOM, no three.js.

/** UN-DIALED starting limits. Going over one is a warning in development, not an error. */
export const BUDGET = {
  calls: 100,
  triangles: 100_000,
  /** Bytes of model files, as sent. */
  models: 500 * 1024,
} as const;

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

const MODEL = /\.(glb|gltf|bin|drc|fbx|obj|ply|stl|usdz)(\?|#|$)/i;

/** How much of what the page fetched was models. A file from another site counts only if that site says how big it is. */
export const modelBytes = (
  files: Iterable<{ name: string; encodedBodySize: number }>,
) =>
  [...files]
    .filter(({ name }) => MODEL.test(name))
    .reduce((sum, file) => sum + file.encodedBodySize, 0);

type Cost = Record<keyof typeof BUDGET, number>;
const WORDS: Record<keyof Cost, (amount: number) => string> = {
  calls: (n) => `${n} draw calls`,
  triangles: (n) => `${n} triangles`,
  models: (n) => `${Math.round(n / 1024)} KB of models`,
};

/** The limits a scene is over, each with the words for it. Empty when it is within all of them. */
export const overBudget = (cost: Cost) =>
  (Object.keys(BUDGET) as (keyof Cost)[])
    .filter((what) => cost[what] > BUDGET[what])
    .map((what) => ({
      what,
      words: `${WORDS[what](cost[what])} (limit ${WORDS[what](BUDGET[what])})`,
    }));
