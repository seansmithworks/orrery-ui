// The voice glyphs, on the icon set's 24 grid and its class, so a brand's stroke, caps, corners and duotone fill
// apply (icon.css). They live here until voice needs them in the set itself.
import type { ReactNode } from "react";

function Glyph({ fill, children }: { fill: ReactNode; children?: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="orr-icon" aria-hidden="true">
      <g className="orr-icon__fill">{fill}</g>
      {fill}
      {children}
    </svg>
  );
}

const CAPSULE = <rect x={9} y={3} width={6} height={11} rx={3} />;
const STAND = "M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7";

export const MicGlyph = () => (
  <Glyph fill={CAPSULE}>
    <path d={STAND} />
  </Glyph>
);
export const MicOffGlyph = () => (
  <Glyph fill={CAPSULE}>
    <path d={STAND} />
    <path d="M4 3.5L20 20.5" />
  </Glyph>
);
export const CautionGlyph = () => (
  <Glyph fill={<path d="M12 4L21 19.5H3Z" />}>
    <path d="M12 10v4" />
    <circle className="orr-icon__dot" cx={12} cy={16.8} r={1} />
  </Glyph>
);
