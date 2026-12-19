// Golden example: one exchange about a failed deploy. The person's question, then the answer with a list and inline
// code, its time and the actions: Copy, Retry and feedback. Retry turns the answer into a fresh streaming reply
// that the next press finishes, so every state shows. How the two roles differ comes from the brand's tokens.
import { useState } from "react";
import { Button, Message } from "../index";

const ASKED = "2026-12-19T14:02:00";
const ANSWERED = "2026-12-19T14:02:20";

export default function DeployAnswer() {
  const [status, setStatus] = useState<"done" | "streaming" | "error">("done");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-24)",
        maxWidth: "var(--layout-read)",
      }}
    >
      <Message role="user" time={ASKED}>
        Why did last night's deploy fail?
      </Message>
      <Message
        role="assistant"
        author="Orbit"
        time={ANSWERED}
        status={status}
        error="The reply stopped: the build log was too large to read."
        onRetry={() => setStatus("streaming")}
        onFeedback={() => {}}
      >
        <p>
          The build stopped at the type check. Two files still import{" "}
          <code>legacyTheme</code>, a color theme that was removed from the kit
          in last Tuesday's release:
        </p>
        <ul>
          <li>Settings page</li>
          <li>Invoice export</li>
        </ul>
        {status === "done" && (
          <p>Point both at the new tokens and the build will pass.</p>
        )}
      </Message>
      {status === "streaming" && (
        <div>
          <Button size="s" onClick={() => setStatus("error")}>
            Stop the reply
          </Button>
        </div>
      )}
    </div>
  );
}
