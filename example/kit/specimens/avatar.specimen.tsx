import type { ReactNode } from "react";
import { Avatar } from "../../../kit";
import type { SpecimenProps } from "../specimen";
import "./avatar.specimen.css";

export const block = "Avatar";

const PICTURE = "/media/orrery-iris-portrait.jpg";
// A picture that arrives and cannot be read, with no request to a server.
const BROKEN = "data:image/png;base64,AAAA";
const NAMES = [
  "Ada Lovelace",
  "Zoë Łukasiewicz",
  "王小明",
  "محمد علي",
  "דוד לוי",
  "เกษม สุข",
];

function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="spec-cell" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      <div className="spec-avatars">{children}</div>
    </div>
  );
}

export default function AvatarSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="picture">
        {(["s", "m", "l"] as const).map((size) => (
          <Avatar.Root key={size} name="Ada Lovelace" src={PICTURE} size={size} />
        ))}
      </Cell>
      <Cell name="no picture">
        {(["s", "m", "l"] as const).map((size) => (
          <Avatar.Root key={size} name="Ada Lovelace" size={size} />
        ))}
      </Cell>
      <Cell name="failed">
        <Avatar.Root name="Ada Lovelace" src={BROKEN} />
      </Cell>
      <Cell name="any script">
        {NAMES.map((name) => (
          <Avatar.Root key={name} name={name} />
        ))}
      </Cell>
      <Cell name="stack">
        <Avatar.Stack label="Reviewers" max={3}>
          {NAMES.map((name) => (
            <Avatar.Root key={name} name={name} />
          ))}
        </Avatar.Stack>
      </Cell>
      <Cell name="stack, size s">
        <Avatar.Stack label="Reviewers" max={2} size="s">
          <Avatar.Root name="Ada Lovelace" src={PICTURE} />
          {Array.from({ length: 130 }, (_, i) => (
            <Avatar.Root key={i} name="Grace Hopper" />
          ))}
        </Avatar.Stack>
      </Cell>
    </div>
  );
}
