// The movement of the level meter: five bars that follow one number, the middle bar first. Pure, so it is tested.

/** UN-DIALED: how tall each bar stands at full level. The number of bars is this list's length. */
export const BAR_REACH = [0.45, 0.75, 1, 0.75, 0.45];
/** UN-DIALED: how fast a bar rises to a louder level, and falls back, as time constants in ms. */
export const LEVEL_ATTACK_MS = 50;
export const LEVEL_RELEASE_MS = 180;
/** UN-DIALED: how fast the bars come to rest once nobody is talking. They are down in under 300ms. */
export const LEVEL_SETTLE_MS = 45;
/** A bar at rest, as a part of its full height: as tall as it is wide. voice.css draws the same before any script. */
export const BAR_REST = 0.125;

const follow = (from: number, to: number, elapsed: number) =>
  from +
  (to - from) *
    (1 - Math.exp(-elapsed / (to > from ? LEVEL_ATTACK_MS : LEVEL_RELEASE_MS)));

/** The bars after `elapsed` ms. Each bar follows its neighbor nearer the middle, so sound runs outward. */
export function moveBars(
  bars: readonly number[],
  level: number,
  elapsed: number,
): number[] {
  const middle = Math.floor(bars.length / 2);
  return bars.map((bar, i) => {
    const inner = i === middle ? level : bars[i < middle ? i + 1 : i - 1];
    return follow(bar, inner, elapsed);
  });
}

/** The bars after `elapsed` ms with nobody talking: all together, since there is no sound to run outward. */
export const settleBars = (bars: readonly number[], elapsed: number) => {
  const next = bars.map((bar) => bar * Math.exp(-elapsed / LEVEL_SETTLE_MS));
  return next.every((bar) => bar < 0.005) ? bars.map(() => 0) : next;
};

/** The level in three steps, for reduced motion. */
export const stepOf = (level: number): 0 | 1 | 2 =>
  level < 0.15 ? 0 : level < 0.5 ? 1 : 2;
