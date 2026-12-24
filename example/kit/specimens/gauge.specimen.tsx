import { Gauge } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Gauge";
export const note = "strawman";
export const fixedSize = { height: ".orr-gauge__track, .orr-gauge__fill" };

function Cell({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="spec-cell" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

/** A brand's own scale: ten dots, empty and full. */
function Dots({ full }: { full?: boolean }) {
  return (
    <svg viewBox="0 0 200 20">
      {Array.from({ length: 10 }, (_, i) => (
        <circle
          key={i}
          cx={10 + i * 20}
          cy="10"
          r="8"
          fill={full ? "var(--selected)" : "none"}
          stroke="var(--line-strong)"
        />
      ))}
    </svg>
  );
}

export default function GaugeSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Gauge label="Storage" value={40} valueText="40 of 100 GB" />
      </Cell>
      <Cell name="mark">
        <Gauge
          label="Battery"
          value={68}
          valueText="68%"
          mark={85}
          markLabel="Leave at 85%"
          tone="positive"
        />
      </Cell>
      <Cell name="caution">
        <Gauge label="Tread" value={82} valueText="82%" tone="caution" />
      </Cell>
      <Cell name="negative">
        <Gauge label="Errors" value={120} valueText="Over" tone="negative" />
      </Cell>
      <Cell name="adding">
        <Gauge label="Seats held" value={40} adding={25} valueText="65 of 100" />
      </Cell>
      <Cell name="adding past the end">
        <Gauge label="Seats sold" value={80} adding={40} valueText="20 too many" />
      </Cell>
      <Cell name="own drawing">
        <Gauge
          label="Seats"
          value={6}
          max={10}
          valueText="6 of 10"
          track={<Dots />}
          fill={<Dots full />}
        />
      </Cell>
    </div>
  );
}
