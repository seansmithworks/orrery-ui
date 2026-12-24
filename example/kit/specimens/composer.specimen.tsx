import { Composer } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Composer";
export const note = "strawman";

const noop = () => {};

const STATES = [
  { name: "empty", props: {} },
  { name: "filled", props: { defaultValue: "Summarize this week's releases" } },
  { name: "streaming", props: { streaming: true, onStop: noop } },
  { name: "disabled", props: { disabled: true } },
  { name: "no hint", props: { hint: "" } },
  { name: "compact", props: { hint: "", compact: true } },
];

export default function ComposerSpecimen({ panel }: SpecimenProps) {
  return (
    <div className="spec-fields">
      {STATES.map((s) => (
        <div key={s.name} className="spec-cell" data-cell={s.name}>
          <span className="spec-label" aria-hidden="true">
            {s.name}
          </span>
          <Composer
            {...s.props}
            label={`Message, ${s.name}, ${panel.id}`}
            onSend={noop}
          />
        </div>
      ))}
    </div>
  );
}
