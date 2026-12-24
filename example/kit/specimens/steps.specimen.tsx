import { useState } from "react";
import { Steps } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Steps";
export const note = "strawman";

function Cell({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="spec-cell" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

const WORDS = ["Pack the box", "Print the label", "Drop it off"];

function Ticking() {
  const [done, setDone] = useState(1);
  return (
    <Steps.Root aria-label="Send a parcel, ticked">
      {WORDS.map((w, i) => (
        <Steps.Step
          key={w}
          status={i < done ? "done" : i === done ? "current" : "todo"}
          onDoneChange={(on) => setDone(on ? i + 1 : i)}
        >
          {w}
        </Steps.Step>
      ))}
    </Steps.Root>
  );
}

export default function StepsSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="rest">
        <Steps.Root aria-label="Send a parcel">
          <Steps.Step status="done">{WORDS[0]}</Steps.Step>
          <Steps.Step status="current" detail="Label 4 by 6 inches">
            {WORDS[1]}
          </Steps.Step>
          <Steps.Step>{WORDS[2]}</Steps.Step>
        </Steps.Root>
      </Cell>
      <Cell name="checkable">
        <Ticking />
      </Cell>
      <Cell name="own drawing">
        <Steps.Root
          aria-label="Send a parcel, drawn"
          marker={
            <svg viewBox="0 0 24 24" width="24" height="24">
              <path
                d="M12 3l9 9-9 9-9-9z"
                fill="var(--layer-1)"
                stroke="var(--line-strong)"
              />
            </svg>
          }
          connector={
            <svg viewBox="0 0 24 24" preserveAspectRatio="none">
              <path d="M9 0V24M15 0V24" stroke="var(--line-strong)" />
            </svg>
          }
        >
          {WORDS.map((w) => (
            <Steps.Step key={w}>{w}</Steps.Step>
          ))}
        </Steps.Root>
      </Cell>
    </div>
  );
}
