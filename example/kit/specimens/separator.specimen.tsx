import { Separator, Stack, Text } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Separator";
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

export default function SeparatorSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Separator />
      </Cell>
      <Cell name="in a stack">
        <Stack gap={12}>
          <Text>Subtotal: $96.00</Text>
          <Separator />
          <Text>Total: $108.00</Text>
        </Stack>
      </Cell>
    </div>
  );
}
