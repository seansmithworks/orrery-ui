// Turning, in degrees. 0 is the front; positive turns the subject to its right as you face it.

/** UN-DIALED: one press of an arrow key. */
export const KEY_STEP = 15;
/** UN-DIALED: degrees for each pixel of drag. */
export const DRAG_RATE = 0.4;

/** The same angle within -180 (not reached) to 180. */
export function wrap(degrees: number): number {
  const turned = (((degrees + 180) % 360) + 360) % 360;
  return turned === 0 ? 180 : turned - 180;
}

/** The angle equal to `to` that is nearest to `from`, so a turn never goes the long way round. */
export const nearest = (from: number, to: number) => from + wrap(to - from);

/** Where a key takes the turn, or null when the key is not ours. */
export function keyTurn(key: string, now: number): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return wrap(now + KEY_STEP);
    case "ArrowLeft":
    case "ArrowDown":
      return wrap(now - KEY_STEP);
    case "Home":
      return 0;
    default:
      return null;
  }
}

/** How the turn is read out. */
export function turnText(degrees: number): string {
  const d = Math.round(wrap(degrees));
  if (d === 0) return "Front";
  if (d === 180) return "Back";
  return `${Math.abs(d)} degrees ${d > 0 ? "right" : "left"}`;
}
