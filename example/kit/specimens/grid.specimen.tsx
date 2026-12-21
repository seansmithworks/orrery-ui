import { Grid, Text } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Grid";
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

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => <Text key={i}>Item {i + 1}</Text>);

export default function GridSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="auto">
        <Grid>{items(5)}</Grid>
      </Cell>
      <Cell name="auto, min s">
        <Grid min="s">{items(5)}</Grid>
      </Cell>
      <Cell name="two columns">
        <Grid columns={2}>{items(4)}</Grid>
      </Cell>
      <Cell name="three columns, two children">
        <Grid columns={3} gap={8}>{items(2)}</Grid>
      </Cell>
    </div>
  );
}
