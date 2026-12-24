// A chain laid along a ruler, cut in the middle: zero on a pin at one end, the 12 mark at the other. A chain has a pin every
// half inch, so on a new one a pin sits on 12. `past` is how far, in inches, the pin has moved past it. The ruler runs on past the frame, so on a wide window it leaves by the edge.
import type { CSSProperties } from "react";

const INCH = 140; // units per inch
const ZERO = 32, TWELVE = 246;
const PITCH = INCH / 2;

export function ChainOnRuler({ past }: { past: number }) {
  return (
    <svg className="ct-scene ct-ruler" viewBox="0 14 300 114" role="img" aria-label="A chain along a ruler. A pin sits on zero, and the pin nearest 12 inches sits a little past the mark.">
      <defs>
        <clipPath id="ct-left"><path d="M0 0H64L56 24 66 48 56 74 66 100 58 158H0z" /></clipPath>
        <clipPath id="ct-right"><path d="M76 0H1600V158H70L78 100 68 74 78 48 68 24z" /></clipPath>
      </defs>
      <g clipPath="url(#ct-left)">
        <Rule from={ZERO} start={0} />
        <Links at={ZERO} from={0} to={2} />
        <path className="ct-ruler__mark" d={`M${ZERO} 38V104`} />
        <circle className="ct-ruler__pin ct-ruler__pin--last" cx={ZERO} cy="38" r="7" />
      </g>
      <g clipPath="url(#ct-right)">
        <Rule from={TWELVE} start={12} />
        <rect className="ct-ruler__gap" x={TWELVE} y="75" width={INCH} height="28" style={{ "--ct-gap": past } as CSSProperties} />
        <g className="ct-ruler__chain" style={{ "--ct-past": `${past * INCH}px` } as CSSProperties}>
          <Links at={TWELVE} from={-3} to={12} />
          <path className="ct-ruler__mark" d={`M${TWELVE} 38V104`} />
          <circle className="ct-ruler__pin ct-ruler__pin--last" cx={TWELVE} cy="38" r="7" />
        </g>
      </g>
    </svg>
  );
}

function Rule({ from, start }: { from: number; start: number }) {
  const ticks = Array.from({ length: 112 }, (_, i) => i - 20).filter((t) => from + (t * INCH) / 16 > 12);
  return (
    <>
      <rect className="ct-ruler__wood" x="6" y="74" width="1600" height="66" rx="4" />
      {ticks.map((t) => (
        <path key={t} className="ct-ruler__tick" d={`M${from + (t * INCH) / 16} 74v${t % 16 === 0 ? 22 : t % 8 === 0 ? 17 : t % 4 === 0 ? 13 : t % 2 === 0 ? 10 : 7}`} />
      ))}
      <text className="ct-ruler__number" x={from} y="124" textAnchor="middle">{start}</text>
      {start > 0 && <text className="ct-ruler__number" x={from - INCH} y="124" textAnchor="middle">{start - 1}</text>}
    </>
  );
}

/** Links between pins, outer and inner plates in turn. */
function Links({ at, from, to }: { at: number; from: number; to: number }) {
  const pins = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return (
    <>
      {pins.slice(0, -1).map((p) => {
        const x = at + p * PITCH, outer = p % 2 === 0;
        const r = outer ? 17 : 14, waist = outer ? 10 : 8, k = PITCH / 120;
        return (
          <path
            key={p}
            className={outer ? "ct-ruler__plate" : "ct-ruler__plate ct-ruler__plate--inner"}
            d={`M${x} ${38 - r}C${x + 30 * k} ${38 - r} ${x + 34 * k} ${38 - waist} ${x + 60 * k} ${38 - waist}S${x + 90 * k} ${38 - r} ${x + PITCH} ${38 - r}A${r} ${r} 0 0 1 ${x + PITCH} ${38 + r}C${x + 90 * k} ${38 + r} ${x + 86 * k} ${38 + waist} ${x + 60 * k} ${38 + waist}S${x + 30 * k} ${38 + r} ${x} ${38 + r}A${r} ${r} 0 0 1 ${x} ${38 - r}Z`}
          />
        );
      })}
      {pins.map((p) => <circle key={p} className="ct-ruler__pin" cx={at + p * PITCH} cy="38" r="7" />)}
    </>
  );
}
