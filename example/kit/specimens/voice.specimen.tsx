import { Composer, Voice } from "../../../kit";
import { STATUSES, stillSession } from "../../voice/states";
import type { SpecimenProps } from "../specimen";

export const block = "Voice";
export const note = "strawman";

const noop = () => {};
// The level moves on its own clock, so in the lock it holds at rest: the bars' height is not what is being recorded.
const still = (status: (typeof STATUSES)[number]) => ({
  ...stillSession(status),
  level: () => 0,
});
const REST = {
  ...stillSession("idle"),
  active: false,
  open: false,
  announcement: "",
};

export default function VoiceSpecimen({ panel }: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="in the composer">
        <span className="spec-label" aria-hidden="true">
          in the composer
        </span>
        <Voice.Root session={REST}>
          <Composer
            label={`Message, voice, ${panel.id}`}
            onSend={noop}
            tools={<Voice.Button />}
          />
        </Voice.Root>
      </div>
      {STATUSES.map((status) => (
        <div key={status} className="spec-cell" data-cell={status}>
          <span className="spec-label" aria-hidden="true">
            {status}
          </span>
          <Voice.Root session={still(status)}>
            <Voice.Bar aria-label={`Voice, ${status}, ${panel.id}`} />
          </Voice.Root>
        </div>
      ))}
    </div>
  );
}
