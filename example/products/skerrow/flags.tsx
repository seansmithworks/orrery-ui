// The international code flags for the letters Skerrow uses, drawn in the brand's five scale fills: 1 white, 2 yellow,
// 3 red, 4 blue, 5 black. A 24 grid, square cut as signal flags are.
import type { ReactNode } from "react";

const [W, Y, R, B, X] = ["1", "2", "3", "4", "5"].map((n) => `sk-cloth sk-cloth--${n}`) as [string, string, string, string, string];
const all = (c: string) => <rect className={c} width="24" height="24" />;
const box = (c: string, x: number, y: number, w: number, h: number) => <rect key={`${x}-${y}`} className={c} x={x} y={y} width={w} height={h} />;
const cols = (...c: string[]) => c.map((k, i) => box(k, (i * 24) / c.length, 0, 24 / c.length, 24));
const rows = (...c: string[]) => c.map((k, i) => box(k, 0, (i * 24) / c.length, 24, 24 / c.length));

const FLAGS: Record<string, ReactNode> = {
  A: <>{box(W, 0, 0, 12, 24)}<path className={B} d="M12 0h12l-6 12 6 12H12z" /></>,
  B: <path className={R} d="M0 0h24l-6 12 6 12H0z" />,
  C: rows(B, W, R, W, B),
  D: rows(Y, B, B, Y),
  E: rows(B, R),
  F: <>{all(W)}<path className={R} d="M12 0l12 12-12 12L0 12z" /></>,
  G: cols(Y, B, Y, B, Y, B),
  H: cols(W, R),
  I: <>{all(Y)}<circle className={X} cx="12" cy="12" r="6" /></>,
  J: rows(B, W, B),
  K: cols(Y, B),
  L: <>{all(Y)}{box(X, 12, 0, 12, 12)}{box(X, 0, 12, 12, 12)}</>,
  M: <>{all(B)}<path className={W} d="M0 0h4l8 8 8-8h4v4l-8 8 8 8v4h-4l-8-8-8 8H0v-4l8-8-8-8z" /></>,
  N: <>{all(W)}{Array.from({ length: 16 }, (_, i) => i).filter((i) => (i + Math.floor(i / 4)) % 2 === 0).map((i) => box(B, (i % 4) * 6, Math.floor(i / 4) * 6, 6, 6))}</>,
  O: <>{all(Y)}<path className={R} d="M0 0h24v24z" /></>,
  P: <>{all(B)}{box(W, 8, 8, 8, 8)}</>,
  Q: all(Y),
  R: <>{all(R)}{box(Y, 9.5, 0, 5, 24)}{box(Y, 0, 9.5, 24, 5)}</>,
  S: <>{all(W)}{box(B, 7, 7, 10, 10)}</>,
  T: cols(R, W, B),
};

/** One flag. Decoration unless `label` says what it stands for. */
export function Flag({ letter, size = "m" }: { letter: string; size?: "s" | "m" | "l" }) {
  return (
    <svg className="sk-flag" data-size={size} viewBox="0 0 24 24" aria-hidden="true">
      {FLAGS[letter]}
      <path className="sk-flag__edge" d={letter === "A" || letter === "B" ? "M0 0h24l-6 12 6 12H0z" : "M0 0h24v24H0z"} />
    </svg>
  );
}

/** A cabin spelled as a hoist: ship, deck, cabin, top to bottom, each flag with its letter and meaning. */
export function Hoist({ ship, shipName, cabin }: { ship: string; shipName: string; cabin: string }) {
  const flags = [
    { letter: ship, meaning: shipName },
    { letter: "D", meaning: "D deck" },
    { letter: cabin, meaning: `Cabin ${cabin}` },
  ];
  return (
    <ul className="sk-hoist" aria-label="Your hoist, top to bottom">
      {flags.map((f, i) => (
        <li key={i} className="sk-hoist__flag">
          <Flag letter={f.letter} size="l" />
          <span className="sk-hoist__letter" aria-hidden="true">{f.letter}</span>
          <span className="sk-hoist__meaning">{f.meaning}</span>
        </li>
      ))}
    </ul>
  );
}
