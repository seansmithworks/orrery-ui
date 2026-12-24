// Golden example: a crew list that can be empty for three reasons. A search that finds no one names what was asked and
// offers to clear it, while a status line that is always there says the count. The other two are a list not started
// yet and one that did not load. One next step each.
import { useRef, useState } from "react";
import {
  Button,
  EmptyState,
  Field,
  Input,
  RowList,
  Section,
  Stack,
  Text,
} from "../index";

const CREW = ["Ines Moreau", "Tomasz Wójcik", "Mae Jemison"];

export default function CrewStates() {
  const [query, setQuery] = useState("Vega");
  const search = useRef<HTMLInputElement>(null);
  const found = CREW.filter((n) =>
    n.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const clear = () => {
    setQuery("");
    // The button goes with the empty state, so focus moves back to the search.
    search.current?.focus();
  };
  return (
    <Stack>
      <Section title="Crew">
        <Field.Root>
          <Field.Label>Search crew</Field.Label>
          <Input
            ref={search}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </Field.Root>
        <Text role="status" size="s" tone="muted">
          {found.length === 1 ? "1 person" : `${found.length} people`}
        </Text>
        {found.length ? (
          <RowList.Root aria-label="Crew">
            {found.map((name) => (
              <RowList.Row key={name} title={name} />
            ))}
          </RowList.Root>
        ) : (
          <EmptyState
            kind="none"
            level={3}
            title={`No crew match “${query}”`}
            description="Check the spelling, or search by first name."
            actions={<Button onClick={clear}>Clear search</Button>}
          />
        )}
      </Section>
      <Section title="Flights">
        <EmptyState
          kind="first"
          level={3}
          title="No flights yet"
          description="Flights you plan appear here, with their crew and launch date."
          actions={<Button variant="primary">Plan a flight</Button>}
        />
      </Section>
      <Section title="Invoices">
        <EmptyState
          kind="error"
          level={3}
          title="Invoices did not load"
          description="The connection dropped. Nothing was lost."
          actions={<Button>Try again</Button>}
        />
      </Section>
    </Stack>
  );
}
