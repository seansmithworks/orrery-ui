import type { ReactNode } from "react";
import { Button, IconButton, RowList, Table } from "../../../kit";
import type { SpecimenProps } from "../specimen";

// Two looks that run across the kit: an action that destroys something (tone negative) and a chosen place
// (--kit-chosen-fill). Each part's own block holds its other states.
export const block = "Danger and chosen";
export const note = "strawman";

const WIDE = { gridColumn: "1 / -1" } as const;
const ROW = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-12)",
} as const;
const VARIANTS = ["primary", "secondary", "quiet"] as const;

function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="spec-cell" style={WIDE} data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

export default function StatesSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="delete buttons">
        <div className="spec-states__row" style={ROW}>
          {VARIANTS.map((v) => (
            <Button key={v} variant={v} tone="negative">
              Delete
            </Button>
          ))}
          <Button tone="negative" data-preview="hover">
            Delete
          </Button>
        </div>
      </Cell>
      <Cell name="toggles">
        <div className="spec-states__row" style={ROW}>
          <IconButton icon="star" aria-label="Star" variant="quiet" pressed />
          <IconButton
            icon="eye"
            aria-label="Watch"
            variant="quiet"
            pressed={false}
          />
          <IconButton
            icon="bell"
            aria-label="Notify"
            variant="quiet"
            pressed={false}
            data-preview="hover"
          />
        </div>
      </Cell>
      <Cell name="rows">
        <RowList.Root aria-label="Checks">
          <RowList.Row
            title="Fuel line"
            trailing="Done"
            href="#fuel"
            current={false}
          />
          <RowList.Row
            title="Radio"
            trailing="Failed"
            tone="negative"
            href="#radio"
            current={false}
          />
          <RowList.Row
            title="Seals"
            trailing="Late"
            tone="caution"
            href="#seals"
            current
          />
        </RowList.Root>
      </Cell>
      <Cell name="table rows">
        <Table.Root aria-label="Checks by owner">
          <Table.Body>
            <Table.Row>
              <Table.Cell>Radio</Table.Cell>
              <Table.Cell tone="negative">Failed</Table.Cell>
            </Table.Row>
            <Table.Row selected>
              <Table.Cell>Seals</Table.Cell>
              <Table.Cell tone="negative">Failed</Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell>Fuel line</Table.Cell>
              <Table.Cell tone="positive">Done</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>
      </Cell>
    </div>
  );
}
