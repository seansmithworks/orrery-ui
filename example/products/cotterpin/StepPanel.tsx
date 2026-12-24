// The rear wheel, close up: its cogs, the chain over them and the derailleur's two small wheels, with the part to touch in the accent
// color. One drawing, posed by step. The wheel and the chain run on past the frame.
type Pose = { cog?: number; chain: "on" | "open" | "off" | "pair"; mark?: "cog" | "link" | "lockring" | "barrel" | "cassette"; turning?: boolean };
const POSES: Record<string, Pose> = {
  "Shift to the smallest cog": { cog: 2, chain: "on", mark: "cog" },
  "Open the quick link and pull the old chain out": { cog: 2, chain: "open", mark: "link" },
  "Lay both chains side by side and match the length": { chain: "pair", mark: "link" },
  "Thread the new chain and close the link": { cog: 2, chain: "on", mark: "link" },
  "Pedal hard in every gear and listen": { cog: 1, chain: "on", turning: true },
  "Take the rear wheel off": { chain: "off", mark: "cassette" },
  "Undo the lockring and slide the old cassette off": { chain: "off", mark: "lockring" },
  "Slide the new cassette on and tighten the lockring": { chain: "off", mark: "lockring", turning: true },
  "Shift to the third cog": { cog: 1, chain: "on", mark: "cog" },
  "Turn the barrel adjuster a quarter turn toward you": { cog: 1, chain: "on", mark: "barrel", turning: true },
  "Pedal and shift up and down": { cog: 0, chain: "on", turning: true },
  "Repeat until it shifts without a click": { cog: 1, chain: "on", mark: "barrel" },
};
const AT_REST: Pose = { chain: "on", cog: 1 };
const HUB = { x: 118, y: 74 }, COGS = [54, 40, 27], RIM = 158;

const SPOKES = Array.from({ length: 24 }, (_, i) => {
  const a = ((i + 0.5) / 24) * Math.PI * 2, b = a + (i % 2 ? 0.7 : -0.7);
  return `M${(HUB.x + 18 * Math.cos(b)).toFixed(1)} ${(HUB.y + 18 * Math.sin(b)).toFixed(1)}L${(HUB.x + RIM * Math.cos(a)).toFixed(1)} ${(HUB.y + RIM * Math.sin(a)).toFixed(1)}`;
}).join("");


/** A toothed wheel: a circle whose edge steps out at every tooth. */
const cog = (r: number) => {
  const teeth = Math.round(r / 2.4), points: string[] = [];
  for (let i = 0; i < teeth; i++)
    for (const [at, reach] of [[-0.3, 0], [-0.14, 5], [0.14, 5], [0.3, 0]] as const) {
      const a = ((i + at) / teeth) * Math.PI * 2;
      points.push(`${(HUB.x + (r + reach) * Math.cos(a)).toFixed(1)} ${(HUB.y + (r + reach) * Math.sin(a)).toFixed(1)}`);
    }
  return `M${points.join("L")}Z`;
};

function Chain({ d }: { d: string }) {
  return <><path className="ct-chain" d={d} /><path className="ct-chain ct-chain--fill" d={d} /><path className="ct-chain ct-chain--pins" d={d} /></>;
}

/** `tall` closes in on the hub, for a frame taller than it is wide. */
export function StepPanel({ step, tall }: { step?: string; tall?: boolean }) {
  const { cog: on, chain, mark, turning } = (step && POSES[step]) || AT_REST;
  const r = COGS[on ?? 2]!, top = HUB.y - r - 1;
  const wheels = <>{[[160, 146], [128, 172]].map(([x, y]) => <g key={x}><circle className="ct-wheel" cx={x} cy={y} r="10" /><circle className="ct-hub" cx={x} cy={y} r="3" /></g>)}</>;
  return (
    <svg className="ct-scene" viewBox={tall ? "10 -20 260 230" : "0 16 330 134"} aria-hidden="true">
      {chain === "pair" ? (
        <>
          <Chain d="M-900 70H300" />
          <Chain d="M-900 126H300" />
          <path className="ct-chain ct-chain--mark" d="M300 126h34" />
          <path className="ct-cut" d="M308 40V152" />
        </>
      ) : (
        <>
          <path className="ct-spoke" d={SPOKES} />
          <circle className="ct-tire" cx={HUB.x} cy={HUB.y} r={RIM + 15} />
          <circle className="ct-rim" cx={HUB.x} cy={HUB.y} r={RIM} />
          {turning && <path className="ct-turn" d="M44 40A80 80 0 0 1 84 4M34 58A86 86 0 0 1 38 50M192 108A80 80 0 0 1 168 140" />}
          {chain !== "off" && <path className="ct-arm" d="M150 84L176 120 160 146 128 172" />}
          {COGS.map((c, i) => <path key={c} className="ct-cog" data-mark={(mark === "cog" && i === on) || mark === "cassette" || undefined} d={cog(c)} />)}
          <circle className="ct-cog" data-mark={mark === "lockring" || undefined} cx={HUB.x} cy={HUB.y} r="13" />
          <circle className="ct-hub" cx={HUB.x} cy={HUB.y} r="5" />
          {mark === "barrel" && <><rect className="ct-cog" data-mark x="178" y="92" width="30" height="16" rx="4" /><path className="ct-cut" d="M208 100C240 100 244 72 276 66" /></>}
          {chain !== "off" && wheels}
          {chain === "on" && <Chain d={`M1600 ${top + 6}L${HUB.x} ${top}A${r + 1} ${r + 1} 0 0 0 ${HUB.x} ${HUB.y + r + 1}C${HUB.x + 30} ${HUB.y + r + 1} 176 128 171 146A11 11 0 0 1 154 155L134 162A11 11 0 1 0 128 183L1600 90`} />}
          {chain === "open" && <><Chain d={`M1600 ${top + 22}L286 ${top + 16}`} /><Chain d={`M206 ${top - 6}L${HUB.x} ${top}A${r + 1} ${r + 1} 0 0 0 ${HUB.x} ${HUB.y + r + 1}C${HUB.x + 30} ${HUB.y + r + 1} 176 128 171 146A11 11 0 0 1 154 155L134 162A11 11 0 1 0 128 183L1600 90`} /></>}
          {mark === "link" && (
            <g transform={chain === "open" ? `translate(246 ${top - 2}) rotate(14)` : `translate(246 ${top + 3})`}>
              <path className="ct-chain ct-chain--edge" d="M-17 0H17" /><path className="ct-chain ct-chain--mark" d="M-17 0H17" />
              <circle className="ct-wheel" cx="-15" r="4" /><circle className="ct-wheel" cx="15" r="4" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
