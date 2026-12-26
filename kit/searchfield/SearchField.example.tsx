// Golden example: find someone in the crew. The list follows the text as it is typed, and the count is said once typing
// pauses. When nobody matches, the page says so in words and the field's own button brings everyone back.
import { useState } from "react";
import { RowList, SearchField, Stack, Text } from "../index";

const CREW = [
  { name: "Ada Okafor", role: "Flight engineer" },
  { name: "Ben Castillo", role: "Senior navigator" },
  { name: "Mina Sato", role: "Flight surgeon" },
];

export default function FindCrew() {
  const [query, setQuery] = useState("");
  const found = CREW.filter((p) =>
    `${p.name} ${p.role}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Stack gap={16}>
      <SearchField
        label="Search crew"
        placeholder="Name or role"
        value={query}
        onValueChange={setQuery}
        results={found.length === 1 ? "1 person" : `${found.length} people`}
      />
      {found.length > 0 ? (
        <RowList.Root aria-label="Crew">
          {found.map((p) => (
            <RowList.Row key={p.name} title={p.name} secondary={p.role} />
          ))}
        </RowList.Root>
      ) : (
        <Text tone="muted">Nobody matches. Try part of a name or a role.</Text>
      )}
    </Stack>
  );
}
