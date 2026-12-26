// Golden example: a support chat. A Thread holds a day, the exchange so far and a code answer; the Composer under
// it sends. A sent message moves near the top of the thread (follow="question"), and a streaming reply fills in below it
// until Stop ends it. No timers: the reply's words are fixed, so the example is the same every time. The page gives the thread its height.
import { useState } from "react";
import { CodeBlock, Composer, Message, Thread } from "../index";

type Turn = {
  id: number;
  role: "user" | "assistant";
  text: string;
  status?: "streaming" | "stopped";
};

export default function SupportChat() {
  const [turns, setTurns] = useState<Turn[]>([
    { id: 1, role: "user", text: "How do I rotate the API key for staging?" },
  ]);
  const streaming = turns.some((t) => t.status === "streaming");

  const send = (text: string) =>
    setTurns((all) => [
      ...all,
      { id: all.length + 1, role: "user", text },
      {
        id: all.length + 2,
        role: "assistant",
        text: "Checking the staging project for keys older than ninety days",
        status: "streaming",
      },
    ]);
  const stop = () =>
    setTurns((all) =>
      all.map((t) => (t.status === "streaming" ? { ...t, status: "stopped" } : t)),
    );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-16)",
        height: "calc(var(--space-72) * 8)",
      }}
    >
      <Thread.Root follow="question" style={{ flex: 1 }}>
        <Thread.Day dateTime="2026-12-19">Today</Thread.Day>
        {turns.slice(0, 1).map((t) => (
          <Message key={t.id} role={t.role} time="2026-12-19T09:12:00">
            {t.text}
          </Message>
        ))}
        <Message role="assistant" author="Orbit" time="2026-12-19T09:12:30" onFeedback={() => {}}>
          <p>Create the new key first, then revoke the old one, so nothing is left without a key:</p>
          <CodeBlock language="bash">
            {"orbit keys create --project staging\norbit keys revoke --project staging --older-than 90d"}
          </CodeBlock>
        </Message>
        {turns.slice(1).map((t) => (
          <Message key={t.id} role={t.role} status={t.status}>
            {t.text}
          </Message>
        ))}
      </Thread.Root>
      <Composer onSend={send} streaming={streaming} onStop={stop} />
    </div>
  );
}
