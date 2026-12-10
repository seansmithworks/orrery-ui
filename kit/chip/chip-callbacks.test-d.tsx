// Typecheck-only (npm run typecheck): the callback shapes a coding agent writes for a chip must compile, as
// kit/agent-callbacks.test-d.tsx does for Checkbox, Radio and Menu.
import { useState, type ReactElement } from "react";
import { Chip } from "../index";

export function ChipCallbacks(): ReactElement {
  const [moons, setMoons] = useState(false);
  const [tags, setTags] = useState(["Jupiter"]);
  return (
    <>
      {/* A useState setter. */}
      <Chip selected={moons} onSelectedChange={setMoons}>
        Has moons
      </Chip>
      {/* A one-argument arrow typed with the value it expects. */}
      <Chip selected={moons} onSelectedChange={(on: boolean) => setMoons(on)}>
        Has moons
      </Chip>
      {/* The details argument is still there for those who want it. */}
      <Chip onSelectedChange={(on, details) => void [on, details.reason]}>
        Ringed
      </Chip>
      {/* Removal takes no argument; an id-closing arrow is what agents write. */}
      {tags.map((t) => (
        <Chip key={t} onRemove={() => setTags(tags.filter((x) => x !== t))}>
          {t}
        </Chip>
      ))}
      <Chip>Beta</Chip>
    </>
  );
}
