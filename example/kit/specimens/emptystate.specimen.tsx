import type { ReactNode } from "react";
import { Button, EmptyState } from "../../../kit";
import type { SpecimenProps } from "../specimen";
import "./emptystate.specimen.css";

export const block = "EmptyState";
// The kit's CSS declares the height of the buttons.
export const fixedSize = { height: ".orr-button" };

function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="spec-cell spec-emptystate" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

export default function EmptyStateSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="first">
        <EmptyState
          kind="first"
          level={4}
          title="No invoices yet"
          description="Invoices you send appear here."
          actions={
            <>
              <Button variant="primary">New invoice</Button>
              <Button variant="quiet">Import</Button>
            </>
          }
        />
      </Cell>
      <Cell name="none">
        <EmptyState
          kind="none"
          level={4}
          title="No crew match “Vega”"
          description="Check the spelling."
          actions={<Button>Clear search</Button>}
        />
      </Cell>
      <Cell name="error">
        <EmptyState
          kind="error"
          level={4}
          title="Invoices did not load"
          description="The connection dropped."
          actions={<Button>Try again</Button>}
        />
      </Cell>
      <Cell name="title alone">
        <EmptyState kind="first" level={4} title="Nothing due today" />
      </Cell>
    </div>
  );
}
