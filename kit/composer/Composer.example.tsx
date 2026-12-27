// Golden example: an empty chat. Three suggested prompts sit over the composer; pressing one sends it, as typing it
// and pressing Enter would. They go with the press, so focus moves on to the text box (inputRef). An attach button sits
// in the composer's tool slot. Spacing is token variables only.
import { useRef, useState } from "react";
import { Button, Composer, IconButton } from "../index";

const SUGGESTIONS = [
  "Summarize this week's releases",
  "Draft a reply to the open ticket",
  "Find slow pages",
];

function AttachGlyph() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M14.5 9.5l-5 5a3 3 0 0 1-4.2-4.2l5.6-5.6a2 2 0 0 1 2.8 2.8l-5.5 5.5a1 1 0 0 1-1.4-1.4l4.7-4.7" />
    </svg>
  );
}

export default function EmptyChat() {
  const [sent, setSent] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-24)",
        maxWidth: "var(--layout-read)",
      }}
    >
      <h2 style={{ margin: 0 }}>What can I help with?</h2>
      {sent === null && (
        <div
          role="group"
          aria-label="Suggested prompts"
          style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-12)" }}
        >
          {SUGGESTIONS.map((s) => (
            <Button
              key={s}
              size="s"
              onClick={() => {
                setSent(s);
                box.current?.focus();
              }}
            >
              {s}
            </Button>
          ))}
        </div>
      )}
      <Composer
        inputRef={box}
        onSend={setSent}
        tools={
          <IconButton size="s" variant="quiet" aria-label="Attach a file">
            <AttachGlyph />
          </IconButton>
        }
      />
      <p role="status" style={{ margin: 0 }}>
        {sent ? `Sent: ${sent}` : ""}
      </p>
    </div>
  );
}
