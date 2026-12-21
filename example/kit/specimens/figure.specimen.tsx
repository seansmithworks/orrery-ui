import { Figure } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Figure";
export const note = "strawman";

const money = { style: "currency", currency: "USD" } as const;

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

export default function FigureSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Figure value={1284} />
      </Cell>
      <Cell name="split currency">
        <Figure value={48312.07} format={money} label="Available balance" />
      </Cell>
      <Cell name="unit, size s">
        <Figure size="s" value={312} unit="ms" label="Response time" />
      </Cell>
      <Cell name="size l">
        <Figure
          size="l"
          value={0.982}
          format={{ style: "percent", maximumFractionDigits: 1 }}
          label="Uptime"
        />
      </Cell>
      <Cell name="positive">
        <Figure
          value={1688}
          label="Visitors"
          change={0.042}
          changeLabel="vs last week"
        />
      </Cell>
      <Cell name="negative">
        <Figure
          value={92}
          label="Orders"
          change={-0.12}
          changeLabel="vs last week"
        />
      </Cell>
      <Cell name="caution">
        <Figure
          value={7}
          label="Open incidents"
          change={0.4}
          changeTone="caution"
        />
      </Cell>
      <Cell name="number change">
        <Figure
          value={213}
          unit="signups"
          label="Signups"
          change={-81}
          changeAs="number"
          changeLabel="vs July"
        />
      </Cell>
      <Cell name="flat">
        <Figure value="99.9%" label="Availability" change={0} />
      </Cell>
    </div>
  );
}
