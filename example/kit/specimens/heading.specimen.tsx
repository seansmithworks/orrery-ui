import { Heading } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Heading";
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

export default function HeadingSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="level 1">
        <Heading level={1}>Release 4.2</Heading>
      </Cell>
      <Cell name="level 2, rest">
        <Heading>Improvements</Heading>
      </Cell>
      <Cell name="level 3">
        <Heading level={3}>Faster search</Heading>
      </Cell>
      <Cell name="level 4">
        <Heading level={4}>Known issue</Heading>
      </Cell>
    </div>
  );
}
