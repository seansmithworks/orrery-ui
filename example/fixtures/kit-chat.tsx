// Fixture for example/kit/chat.kit.spec.ts and the evidence sheet: one chat screen built from the kit's chat parts
// with no property that styles them, in the brand and mode the query names (?brand=launch&theme=dark). Any
// difference between brands comes from tokens. Sending adds the message and a streaming reply; Stop finishes it.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { CodeBlock, Composer, IconButton, Message, Thread } from "../../kit";
import "../../kit/kit.css";
import "./kit-chat.css";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import launchCss from "../../tokens/generated/css/launch.css?raw";
import launchSystemCss from "../../tokens/generated/css/launch.system.css?raw";
import ledgerCss from "../../tokens/generated/css/ledger.css?raw";
import ledgerSystemCss from "../../tokens/generated/css/ledger.system.css?raw";
import consoleCss from "../../tokens/generated/css/console.css?raw";
import consoleSystemCss from "../../tokens/generated/css/console.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";
import solarCss from "../../tokens/generated/css/solar.css?raw";
import solarSystemCss from "../../tokens/generated/css/solar.system.css?raw";

const BRANDS: Record<string, string[]> = {
  orrery: [orreryCss, orrerySystemCss],
  launch: [launchCss, launchSystemCss],
  ledger: [ledgerCss, ledgerSystemCss],
  console: [consoleCss, consoleSystemCss],
  riot: [riotCss, riotSystemCss],
  solar: [solarCss, solarSystemCss],
};

const params = new URLSearchParams(location.search);
const brand = BRANDS[params.get("brand") ?? ""] ? params.get("brand")! : "orrery";
const html = document.documentElement;
html.dataset.brand = brand;
html.dataset.theme = params.get("theme") === "dark" || brand === "solar" ? "dark" : "light";

// The OS block is dropped so data-theme alone picks the mode (as example/worlds/main.tsx does).
const style = document.createElement("style");
style.textContent = BRANDS[brand]
  .map((css) => css.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""))
  .join("\n");
document.head.prepend(style);

type Turn = {
  id: number;
  role: "user" | "assistant";
  text: string;
  status?: "done" | "streaming";
};

function AttachGlyph() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true">
      <path d="M14.5 9.5l-5 5a3 3 0 0 1-4.2-4.2l5.6-5.6a2 2 0 0 1 2.8 2.8l-5.5 5.5a1 1 0 0 1-1.4-1.4l4.7-4.7" />
    </svg>
  );
}

function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [retried, setRetried] = useState(false);
  const streaming = turns.some((t) => t.status === "streaming");

  const send = (text: string) =>
    setTurns((all) => [
      ...all,
      { id: all.length * 2 + 1, role: "user", text },
      { id: all.length * 2 + 2, role: "assistant", text: "Reading the staging project", status: "streaming" },
    ]);
  const stop = () =>
    setTurns((all) => all.map((t) => (t.status === "streaming" ? { ...t, status: "done" } : t)));

  return (
    <main
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-16)",
        height: "100vh",
        boxSizing: "border-box",
        padding: "var(--space-16) 0 var(--space-24)",
        background: "var(--page)",
      }}
    >
      <h1 className="chat-title">Staging keys</h1>
      <Thread.Root style={{ flex: 1 }} data-testid="thread">
        <Thread.Day dateTime="2026-12-18">Yesterday</Thread.Day>
        <Message role="user" time="2026-12-18T16:40:00">
          Is the staging API key still valid?
        </Message>
        <Message role="assistant" author="Orbit" time="2026-12-18T16:40:20" status="error" onRetry={() => setRetried(true)}>
          <p>{retried ? "Retried." : "Checking the key list for staging"}</p>
        </Message>
        <Thread.Day dateTime="2026-12-19">Today</Thread.Day>
        <Message role="user" time="2026-12-19T09:12:00">
          How do I rotate it without downtime?
        </Message>
        <Message role="assistant" author="Orbit" time="2026-12-19T09:12:30" onRetry={() => {}} onFeedback={() => {}}>
          <p>
            Create the new key first, then revoke the old one once every service reads <code>ORBIT_KEY</code> again:
          </p>
          <ol>
            <li>Create a key and copy it to the secret store.</li>
            <li>Redeploy the two services that read it.</li>
            <li>Revoke the keys older than ninety days.</li>
          </ol>
          <CodeBlock language="bash">
            {"orbit keys create --project staging\norbit keys revoke --project staging --older-than 90d --except-newest 1 --confirm"}
          </CodeBlock>
        </Message>
        {turns.map((t) => (
          <Message key={t.id} role={t.role} status={t.status}>
            {t.text}
          </Message>
        ))}
      </Thread.Root>
      <Composer
        onSend={send}
        streaming={streaming}
        onStop={stop}
        tools={
          <IconButton size="s" variant="quiet" aria-label="Attach a file">
            <AttachGlyph />
          </IconButton>
        }
      />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Chat />
  </StrictMode>,
);
