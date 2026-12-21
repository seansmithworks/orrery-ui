import { Heading, Prose, Text } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Prose";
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

export default function ProseSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="strings">
        <Prose>
          Signups fell on Monday, about a third below a usual weekday.
          Two regions paused their campaigns over the weekend.
        </Prose>
      </Cell>
      <Cell name="mixed">
        <Prose>
          <Heading level={3}>Causes</Heading>
          <ul>
            <li>North paused its search ads.</li>
            <li>West moved its newsletter.</li>
          </ul>
          <Text tone="muted">Tuesday is back to normal.</Text>
        </Prose>
      </Cell>
    </div>
  );
}
