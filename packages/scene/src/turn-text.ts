// What the slider needs before the scene loads: angles, keys and words. No imports, so the page
// pays for nothing else.

/** UN-DIALED: one press of an arrow key, in degrees. */
export const KEY_STEP = 15;

/** The same angle within -180 (not reached) to 180. */
export function wrap(degrees: number): number {
  const turned = (((degrees + 180) % 360) + 360) % 360;
  return turned === 0 ? 180 : turned - 180;
}

/** The angle equal to `to` that is nearest to `from`, so a turn never goes the long way round. */
export const nearest = (from: number, to: number) => from + wrap(to - from);

export type View = { turn: number; tilt: number };

/** Where a key takes the view, or null when the key is not ours. */
export function keyView(key: string, { turn, tilt }: View): View | null {
  switch (key) {
    case "ArrowRight":
      return { turn: turn + KEY_STEP, tilt };
    case "ArrowLeft":
      return { turn: turn - KEY_STEP, tilt };
    case "ArrowUp":
      return { turn, tilt: tilt + KEY_STEP };
    case "ArrowDown":
      return { turn, tilt: tilt - KEY_STEP };
    case "Home":
      return { turn: 0, tilt: 0 };
    default:
      return null;
  }
}

/** How the view is read out. */
export function viewText({ turn, tilt }: View): string {
  const t = Math.round(wrap(turn));
  const h = Math.round(tilt);
  const round =
    t === 0 || t === -180 || t === 180
      ? t === 0
        ? "Front"
        : "Back"
      : `${Math.abs(t)} degrees ${t > 0 ? "right" : "left"}`;
  if (h === 0) return round;
  return `${round}, ${Math.abs(h)} degrees ${h > 0 ? "higher" : "lower"}`;
}
