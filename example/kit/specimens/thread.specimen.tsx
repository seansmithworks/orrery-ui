import { Message, Thread } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Thread";
export const note = "strawman";

/** Read from its start, so its end is out of view and the arrow shows. A frame after the thread opened at its end. */
const toTop = (el: HTMLDivElement | null) => {
  if (el)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => (el.scrollTop = 0)),
    );
};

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
      <div className="spec-cell" data-cell="arrow to the end">
        <span className="spec-label" aria-hidden="true">
          arrow to the end
        </span>
        <Thread.Root
          ref={toTop}
          aria-label="Long specimen conversation"
          follow="question"
          style={{ height: "calc(var(--space-72) * 3)" }}
        >
          <Message role="user">How do I rotate the key without downtime?</Message>
          <Message role="assistant" copyText={false}>
            <p>Create the new key first, and store it next to the old one.</p>
            <p>Redeploy both services that read it, one after the other, and check that each one starts.</p>
            <p>Give both of them a day. A nightly job may still hold the old key, and the access log will say so.</p>
            <p>Then revoke the old key. It stops working in an hour, so nothing in flight is cut off.</p>
            <p>If an invoice fails along the way, put the old key back and redeploy the worker that sends them.</p>
            <p>Last, put the next rotation on the calendar, so that nobody has to remember it.</p>
          </Message>
        </Thread.Root>
      </div>
    </div>
  );
}
