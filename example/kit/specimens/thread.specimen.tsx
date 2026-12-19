import { Message, Thread } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Thread";
export const note = "strawman";

export default function ThreadSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="day and messages">
        <span className="spec-label" aria-hidden="true">
          day and messages
        </span>
        <Thread.Root
          aria-label="Specimen conversation"
          style={{ height: "calc(var(--space-72) * 4)" }}
        >
          <Thread.Day dateTime="2026-12-18">Yesterday</Thread.Day>
          <Message role="user">Is the staging key still valid?</Message>
          <Message role="assistant">It expires on Friday.</Message>
          <Thread.Day dateTime="2026-12-19">Today</Thread.Day>
          <Message role="user">Rotate it now, please.</Message>
          <Message role="assistant">Done. The old key stops working in an hour.</Message>
        </Thread.Root>
      </div>
      <div className="spec-cell" data-cell="focus">
        <span className="spec-label" aria-hidden="true">
          focus
        </span>
        <Thread.Root
          aria-label="Focused specimen conversation"
          data-preview="focus"
          tabIndex={-1}
        >
          <Message role="assistant">A log that holds no button still scrolls from the keyboard.</Message>
        </Thread.Root>
      </div>
    </div>
  );
}
