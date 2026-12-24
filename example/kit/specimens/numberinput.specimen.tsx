import { Field, NumberInput } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "NumberInput";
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

export default function NumberInputSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Field.Root>
          <Field.Label>Copies</Field.Label>
          <NumberInput min={0} max={9} defaultValue={2} />
        </Field.Root>
      </Cell>
      <Cell name="at the end">
        <Field.Root>
          <Field.Label>Nights</Field.Label>
          <NumberInput min={1} max={9} defaultValue={9} />
        </Field.Root>
      </Cell>
      <Cell name="invalid">
        <Field.Root invalid>
          <Field.Label>Seats</Field.Label>
          <NumberInput defaultValue={44} />
          <Field.Error match>14 more than the 30 left</Field.Error>
        </Field.Root>
      </Cell>
      <Cell name="invalid, read-only">
        <Field.Root invalid>
          <Field.Label>Paid seats</Field.Label>
          <NumberInput defaultValue={44} readOnly />
          <Field.Error match>14 more than you paid for</Field.Error>
        </Field.Root>
      </Cell>
      <Cell name="disabled">
        <NumberInput aria-label="Guests" disabled defaultValue={1} />
      </Cell>
    </div>
  );
}
