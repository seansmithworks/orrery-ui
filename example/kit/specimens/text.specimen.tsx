import { Text } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Text";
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

export default function TextSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Text>The nightly sync finished with two skipped files.</Text>
      </Cell>
      <Cell name="muted">
        <Text tone="muted">Finished at 03:12.</Text>
      </Cell>
      <Cell name="size s">
        <Text size="s">Took four minutes.</Text>
      </Cell>
      <Cell name="size l">
        <Text size="l">Both files stay on your device.</Text>
      </Cell>
    </div>
  );
}
