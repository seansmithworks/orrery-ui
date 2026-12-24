// Golden example: repotting a plant. The reader ticks each step, and the next one becomes the current step.
import { useState } from "react";
import { Heading, Stack, Steps } from "../index";

const STEPS = [
  { do: "Water the plant an hour before", detail: "A wet root ball holds together" },
  { do: "Fill a third of the new pot" },
  { do: "Lift the plant out by its base" },
  { do: "Fill around the roots and press down" },
];

export default function Repotting() {
  const [done, setDone] = useState(1);
  return (
    <Stack>
      <Heading level={2}>Repot your fern</Heading>
      <Steps.Root aria-label="Repotting steps">
        {STEPS.map((s, i) => (
          <Steps.Step
            key={s.do}
            detail={s.detail}
            status={i < done ? "done" : i === done ? "current" : "todo"}
            onDoneChange={(on) => setDone(on ? i + 1 : i)}
          >
            {s.do}
          </Steps.Step>
        ))}
      </Steps.Root>
    </Stack>
  );
}
