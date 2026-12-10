// Golden example: filtering a list of orbits. Selectable chips narrow the list and stay pressed; each applied
// search term is a removable chip. Removing one moves focus to the next term, else the previous, else the search
// field before the row. Spacing is token variables only; chips sit --space-12 apart so each owns its hit area.
import { useState, type FormEvent } from "react";
import { Chip, Field, Input } from "../index";

const KINDS = ["Has moons", "Inner planets", "Ringed"];

export default function OrbitFilters() {
  const [kinds, setKinds] = useState<string[]>(["Has moons"]);
  const [terms, setTerms] = useState(["Jupiter", "Saturn"]);
  const [draft, setDraft] = useState("");

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = draft.trim();
    if (term && !terms.includes(term)) setTerms([...terms, term]);
    setDraft("");
  }

  const row = {
    display: "flex",
    flexWrap: "wrap",
    gap: "var(--space-12)",
  } as const;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-20)",
      }}
    >
      <div role="group" aria-label="Kind of orbit" style={row}>
        {KINDS.map((kind) => (
          <Chip
            key={kind}
            selected={kinds.includes(kind)}
            onSelectedChange={(on: boolean) =>
              setKinds(on ? [...kinds, kind] : kinds.filter((k) => k !== kind))
            }
          >
            {kind}
          </Chip>
        ))}
      </div>
      <form onSubmit={add}>
        <Field.Root>
          <Field.Label>Search orbits</Field.Label>
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Field.Description>Press Enter to add a term.</Field.Description>
        </Field.Root>
      </form>
      <div role="group" aria-label="Search terms" style={row}>
        {terms.map((term) => (
          <Chip
            key={term}
            onRemove={() => setTerms(terms.filter((t) => t !== term))}
          >
            {term}
          </Chip>
        ))}
        <Chip>{terms.length === 1 ? "1 term" : `${terms.length} terms`}</Chip>
      </div>
    </div>
  );
}
