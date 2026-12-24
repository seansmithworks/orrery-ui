// One chain, drawn for two kit parts: along a Gauge, a link for every tenth of a percent of wear; and down a Steps list, a pin for
// each step and a plate from one pin to the next.
const LINKS = 10, PITCH = 40;
const plate = (x: number, r: number, waist: number) =>
  `M${x} ${20 - r}C${x + 12} ${20 - r} ${x + 12} ${20 - waist} ${x + 20} ${20 - waist}S${x + 28} ${20 - r} ${x + PITCH} ${20 - r}A${r} ${r} 0 0 1 ${x + PITCH} ${20 + r}C${x + 28} ${20 + r} ${x + 28} ${20 + waist} ${x + 20} ${20 + waist}S${x + 12} ${20 + r} ${x} ${20 + r}A${r} ${r} 0 0 1 ${x} ${20 - r}Z`;

/** The chain laid straight, as long as the scale: bare, or in the color of the worn part. */
export function ChainScale({ worn }: { worn?: boolean }) {
  const at = Array.from({ length: LINKS }, (_, i) => i);
  return (
    <svg className="ct-scale" data-worn={worn} viewBox="0 0 400 40" aria-hidden="true">
      {[1, 0].map((odd) => at.filter((i) => i % 2 === odd).map((i) => <path key={i} className={odd ? "ct-plate ct-plate--inner" : "ct-plate"} d={plate(i * PITCH, odd ? 12 : 15, odd ? 7 : 9)} />))}
      {[...at, LINKS].map((i) => <circle key={i} className="ct-pin" cx={i * PITCH} cy="20" r="5" />)}
    </svg>
  );
}

/** A step's pin; a tick once it is done. Its color is the step's, read from the list in app.css. */
export function LinkMarker() {
  return (
    <svg className="ct-marker" viewBox="0 0 40 40" aria-hidden="true">
      <circle className="ct-pin" cx="20" cy="20" r="11" />
      <path className="ct-marker__tick" d="M14.5 20.5l4 4 7.5-8.5" />
    </svg>
  );
}

/** The plate between two pins, waisted like a real link, stretched to the distance between two steps. */
export function LinkPlate() {
  return <span className="ct-link" />;
}

/** A part to buy, drawn from the same chain: a run of it, one link of it, or the cogs it runs on. */
export function PartPicture({ id }: { id: string }) {
  const pins = (xs: number[]) => xs.map((x) => <circle key={x} className="ct-pin" cx={x} cy="20" r="5" />);
  return (
    <svg className="ct-partpic" viewBox="0 0 72 56" aria-hidden="true">
      {id === "chain" && (
        <g transform="translate(-10 26) rotate(-18)">
          <path className="ct-plate ct-plate--inner" d={plate(PITCH, 12, 7)} />
          <path className="ct-plate" d={plate(0, 15, 9)} /><path className="ct-plate" d={plate(2 * PITCH, 15, 9)} />
          {pins([0, PITCH, 2 * PITCH, 3 * PITCH])}
        </g>
      )}
      {id === "link" && <g transform="translate(14 8)"><path className="ct-plate ct-plate--mark" d={plate(2, 15, 9)} />{pins([2, 2 + PITCH])}</g>}
      {id === "cassette" && [24, 17, 10, 4].map((r) => <circle key={r} className={r === 4 ? "ct-pin" : "ct-plate ct-plate--cog"} cx="36" cy="28" r={r} />)}
    </svg>
  );
}
