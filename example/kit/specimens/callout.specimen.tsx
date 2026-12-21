import { Callout } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Callout";
export const note = "strawman";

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

export default function CalloutSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Callout>Invoices are sent on the first of each month.</Callout>
      </Cell>
      <Cell name="positive">
        <Callout tone="positive" title="Backup complete">
          All 1,204 files are safe.
        </Callout>
      </Cell>
      <Cell name="caution">
        <Callout tone="caution" title="Sync paused">
          Two accounts need you to sign in again.
        </Callout>
      </Cell>
      <Cell name="negative">
        <Callout tone="negative" title="Payment failed">
          The card was declined. Nothing was charged.
        </Callout>
      </Cell>
    </div>
  );
}
