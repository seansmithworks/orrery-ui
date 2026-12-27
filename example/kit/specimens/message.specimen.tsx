import type { CSSProperties, ReactNode } from "react";
import { IconButton, Message } from "../../../kit";
import { RichText } from "../../fixtures/rich-text";
import type { SpecimenProps } from "../specimen";
import "./message.specimen.css";

export const block = "Message";
export const note = "strawman";

const noop = () => {};
// The other two brand styles, set on the cell the way a brand's tokens set them, so all three show in every panel.
const BUBBLE = {
  "--kit-message-label-width": "0px",
  "--kit-message-align-user": "1",
  "--kit-message-bubble": "1",
} as CSSProperties;
const ALIGNED = {
  "--kit-message-label-width": "0px",
  "--kit-message-align-user": "1",
  "--kit-message-bubble": "0",
} as CSSProperties;

const COPY = (
  <IconButton size="s" variant="quiet" icon="copy" aria-label="Copy" />
);

const TIME = "2026-12-19T14:02:00";

function Cell({
  name,
  vars,
  children,
}: {
  name: string;
  vars?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className="spec-cell" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      <div className="spec-message-still" style={vars}>
        {children}
      </div>
    </div>
  );
}

export default function MessageSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="user">
        <Message role="user" time={TIME}>
          Why did last night's deploy fail?
        </Message>
      </Cell>
      <Cell name="assistant">
        <Message
          role="assistant"
          author="Orbit"
          time={TIME}
          onRetry={noop}
          onFeedback={noop}
        >
          <p>
            Two files still import <code>legacyTheme</code>:
          </p>
          <ul>
            <li>Settings page</li>
            <li>Invoice export</li>
          </ul>
        </Message>
      </Cell>
      <Cell name="streaming">
        <Message role="assistant" status="streaming">
          <p>Reading the build log</p>
        </Message>
      </Cell>
      <Cell name="error">
        <Message role="assistant" status="error" onRetry={noop}>
          <p>The build stopped at the type check.</p>
        </Message>
      </Cell>
      <Cell name="stopped">
        <Message role="assistant" status="stopped" onRetry={noop}>
          <p>The build stopped at the type check.</p>
        </Message>
      </Cell>
      <Cell name="failed">
        <Message role="assistant" status="failed" onRetry={noop}>
          <p>The build stopped at the type check.</p>
        </Message>
      </Cell>
      <Cell name="streaming a list">
        <Message role="assistant" status="streaming">
          <p>Two files:</p>
          <ul>
            <li>Settings page</li>
            <li>Invoice</li>
          </ul>
        </Message>
      </Cell>
      <Cell name="rich text">
        <Message role="assistant">
          <RichText />
        </Message>
      </Cell>
      <Cell name="user, bubble tokens" vars={BUBBLE}>
        <Message role="user" time={TIME}>
          Why did last night's deploy fail?
        </Message>
      </Cell>
      <Cell name="user, aligned tokens" vars={ALIGNED}>
        <Message role="user" time={TIME}>
          Why did last night's deploy fail?
        </Message>
      </Cell>
      <Cell name="assistant, no time">
        <Message role="assistant" onRetry={noop} onFeedback={noop}>
          Rebuilt. The deploy is live.
        </Message>
      </Cell>
      <Cell name="user, actions, bubble tokens" vars={BUBBLE}>
        <Message role="user" actions={COPY}>
          Why did last night's deploy fail?
        </Message>
      </Cell>
      <Cell name="user, actions, aligned tokens" vars={ALIGNED}>
        <Message role="user" actions={COPY}>
          Why did last night's deploy fail?
        </Message>
      </Cell>
    </div>
  );
}
