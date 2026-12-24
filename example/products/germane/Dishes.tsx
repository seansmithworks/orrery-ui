// The four dishes on the bench, one mark for each seed: a seedling when it came up, a bent one when it is abnormal, a seed
// when it has not come up. A lot's seeds keep their places, so a new count makes new marks sprout where seeds were.
import { DISHES, SEEDS, abnormal, normal, type Lot } from "./data";

const EACH = SEEDS / DISHES;
// 25 places in a sunflower spiral, so a dish fills evenly to its rim.
const PLACES = Array.from({ length: EACH }, (_, i) => {
  const r = 38 * Math.sqrt((i + 0.5) / EACH), a = i * 2.39996;
  return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a), turn: Math.round((i * 137) % 70) - 35 };
});
// The order the hundred seeds come up in, the same for every render of a lot.
const orderOf = (id: string) => {
  const seed = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
  return Array.from({ length: SEEDS }, (_, i) => i).sort((a, b) => ((a * 7919 + seed) % 101) - ((b * 7919 + seed) % 101));
};

export function Dishes({ lot }: { lot: Lot }) {
  const up = normal(lot), bad = abnormal(lot);
  const state = new Array<"up" | "bad" | "seed">(SEEDS).fill("seed");
  orderOf(lot.id).forEach((seed, rank) => {
    if (rank < up) state[seed] = "up";
    else if (rank >= SEEDS - bad) state[seed] = "bad";
  });
  return (
    <figure className="gm-dishes">
      <div className="gm-dishes__row" role="img" aria-label={`Four dishes of ${EACH} seeds: ${up} up, ${bad} abnormal, ${SEEDS - up - bad} not up yet.`}>
        {Array.from({ length: DISHES }, (_, d) => (
          <div key={d} className="gm-dishes__cell">
          <svg viewBox="0 0 100 100" className="gm-dish">
            <circle className="gm-dish__glass" cx="50" cy="50" r="48" />
            <circle className="gm-dish__paper" cx="50" cy="50" r="44.5" />
            {PLACES.map((p, i) => (
              <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.turn})`}>
                <Mark state={state[d * EACH + i]!} />
              </g>
            ))}
          </svg>
          <span><b>{d + 1}</b> {`${state.slice(d * EACH, (d + 1) * EACH).filter((s) => s === "up").length} up`}</span>
          </div>
        ))}
      </div>
      <figcaption className="gm-key">
        {([["up", `${up} up`], ["bad", `${bad} abnormal`], ["seed", `${SEEDS - up - bad} not up yet`]] as const).map(([s, words]) => (
          <span key={s} className="gm-key__item">
            <svg viewBox="-6 -6 12 12" className="gm-key__mark" aria-hidden="true"><Mark state={s} /></svg>
            {words}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function Mark({ state }: { state: "up" | "bad" | "seed" }) {
  return (
    <g className="gm-mark" data-state={state}>
      <ellipse className="gm-mark__seed" rx="1.7" ry="2.3" />
      <path className="gm-mark__up" d="M0 4.2V0M0 0C-4.6 0-5.2-3.4-4.6-4.8-1.8-4.8 0-3 0 0ZM0 0C4.6 0 5.2-3.4 4.6-4.8 1.8-4.8 0-3 0 0Z" />
      <path className="gm-mark__bad" d="M-1.5 4C-3-1 .5-4.5 3-2.5 4.3-1 2.5.8 1 0" />
    </g>
  );
}
