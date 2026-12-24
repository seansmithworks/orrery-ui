// A chain laid along a ruler, cut in the middle: zero on a pin at one end, the 12 mark at the other. A chain has a pin every
// half inch, so on a new one a pin sits on 12. `past` is how far, in inches, the pin has moved past it. The ruler runs on past the frame, so on a wide window it leaves by the edge.
import type { CSSProperties } from "react";

const INCH = 240; // units per inch at the 12 end
const ZERO = 34, TWELVE = 246;
const PITCH = INCH / 2;

export function ChainOnRuler({ past }: { past: number }) {
  return (
    <svg className="ct-scene ct-ruler" viewBox="0 12 300 120" role="img" aria-label="A chain along a ruler. A pin sits on zero, and the pin nearest 12 inches sits a little past the mark.">
      <defs>
        <clipPath id="ct-left"><path d="M0 0H92L84 24 94 48 84 74 94 100 86 158H0z" /></clipPath>
        <clipPath id="ct-right"><path d="M104 0H1600V158H98L106 100 96 74 106 48 96 24z" /></clipPath>
      </defs>
      <g clipPath="url(#ct-left)">
        <Rule from={ZERO} start={0} />
        <Links at={ZERO} from={0} to={2} />
      </g>
      <g clipPath="url(#ct-right)">
        <Rule from={TWELVE} start={12} />
        <rect className="ct-ruler__gap" x={TWELVE} y="75" width={INCH} height="28" style={{ "--ct-gap": past } as CSSProperties} />
        <g className="ct-ruler__chain" style={{ "--ct-past": `${past * INCH}px` } as CSSProperties}>
          <Links at={TWELVE} from={-2} to={12} />
          <path className="ct-ruler__mark" d={`M${TWELVE} 38V104`} />
          <circle className="ct-ruler__pin ct-ruler__pin--last" cx={TWELVE} cy="38" r="8" />
        </g>
      </g>
    </svg>
  );
}

function Rule({ from, start }: { from: number; start: number }) {
  const ticks = Array.from({ length: 112 }, (_, i) => i - 16).filter((t) => from + (t * INCH) / 16 > 12);
  return (
    <>
      <rect className="ct-ruler__wood" x="6" y="74" width="1600" height="66" rx="4" />
      {ticks.map((t) => (
        <path key={t} className="ct-ruler__tick" d={`M${from + (t * INCH) / 16} 74v${t % 16 === 0 ? 22 : t % 8 === 0 ? 17 : t % 4 === 0 ? 13 : t % 2 === 0 ? 10 : 7}`} />
      ))}
      <text className="ct-ruler__number" x={from} y="128" textAnchor="middle">{start}</text>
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
        const r = outer ? 19 : 15, waist = outer ? 11 : 9;
        return (
          <path
            key={p}
            className={outer ? "ct-ruler__plate" : "ct-ruler__plate ct-ruler__plate--inner"}
            d={`M${x} ${38 - r}C${x + 30} ${38 - r} ${x + 34} ${38 - waist} ${x + 60} ${38 - waist}S${x + 90} ${38 - r} ${x + 120} ${38 - r}A${r} ${r} 0 0 1 ${x + 120} ${38 + r}C${x + 90} ${38 + r} ${x + 86} ${38 + waist} ${x + 60} ${38 + waist}S${x + 30} ${38 + r} ${x} ${38 + r}A${r} ${r} 0 0 1 ${x} ${38 - r}Z`}
          />
        );
      })}
      {pins.map((p) => <circle key={p} className="ct-ruler__pin" cx={at + p * PITCH} cy="38" r="8" />)}
    </>
  );
}
