// Fixture for example/kit/thread.kit.spec.ts and the rich text tests of chat.kit.spec.ts: a chat in a fixed box, driven
// from the test through window.chat, so a reply arrives as fast or as slow as the test asks. Brand orrery until the test
// sets another (page-brand.ts).
//   ?follow=question  the thread's new behavior; without it, the one it always had
//   ?room=free        the thread is as tall as its messages, and the page scrolls; ?room=500 stops it at 500px
//   ?view=rich        one message that holds every kind of rich text, then the ways a reply can end
//   ?ground=accent    the whole chat on a block of the brand's accent
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Composer, Message, Thread, type MessageStatus } from "../../kit";
import "../../tokens/generated/css/orrery.css";
import "../../tokens/generated/css/orrery.system.css";
import "../../kit/kit.css";
import "./kit-chat.css";
import { RichText } from "./rich-text";

type Turn = { id: number | string; role: "user" | "assistant"; text: string; status?: MessageStatus };

const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
const FOLLOW = params.get("follow") === "question" ? "question" : undefined;
const free = params.get("room");

const LINES = "The staging key was made in March. Two services read it, and neither has been changed since.";
const talk = (length: number, from = ""): Turn[] =>
  Array.from({ length }, (_, i) => ({
    id: from + (i + 1),
    role: i % 2 ? "assistant" : "user",
    text: i % 2 ? LINES : `Question ${i / 2 + 1} about the staging key?`,
  }));

declare global {
  interface Window {
    chat: {
      /** Adds words to the reply, each paragraph a new one. */
      say: (paragraphs: string[]) => void;
      /** The whole reply so far, in place of what it was: a line break starts a paragraph. */
      write: (text: string) => void;
      /** Ends the reply. */
      end: (status: MessageStatus) => void;
      /** The chat's height in pixels, or null for the window's. */
      height: (px: number | null) => void;
      clear: () => void;
      /** A temporary id gives way to the server's: the last question's, or every message's. */
      rekey: (which: "question" | "all") => void;
      /** Older messages arrive, over what is there. */
      older: (count: number) => void;
      follow: (mode: "end" | "question") => void;
      /** Any other change of the messages, in one commit. */
      set: (change: (all: Turn[]) => Turn[]) => void;
    };
  }
}

function Chat() {
  const [turns, setTurns] = useState(() => talk(8));
  const [height, setHeight] = useState<number | null>(null);
  const [follow, setFollow] = useState<"end" | "question" | undefined>(FOLLOW);
  const last = turns.at(-1);
  const streaming = last?.status === "streaming";
  const edit = (change: (t: Turn) => Partial<Turn>) =>
    flushSync(() => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? { ...t, ...change(t) } : t))));
  window.chat = {
    say: (paragraphs) => edit((t) => ({ text: [t.text, ...paragraphs].filter(Boolean).join("\n") })),
    write: (text) => edit(() => ({ text })),
    end: (status) => edit(() => ({ status })),
    height: (px) => flushSync(() => setHeight(px)),
    clear: () => flushSync(() => setTurns([])),
    rekey: (which) =>
      flushSync(() =>
        setTurns((all) => {
          const asked = all.map((t) => t.role).lastIndexOf("user");
          return all.map((t, i) => (which === "all" || i === asked ? { ...t, id: `server-${i}` } : t));
        }),
      ),
    older: (count) => flushSync(() => setTurns((all) => [...talk(count, `older-${all.length}-`), ...all])),
    follow: (mode) => flushSync(() => setFollow(mode)),
    set: (change) => flushSync(() => setTurns(change)),
  };

  return (
    <main
      data-ground={params.get("ground") ?? undefined}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-12)",
        height: height ?? (free ? undefined : "100dvh"),
        boxSizing: "border-box",
        paddingBlock: "var(--space-12)",
      }}
    >
      <Thread.Root follow={follow} style={free ? { maxHeight: Number(free) || undefined } : { flex: 1 }}>
        {turns.map((t) => (
          <Message key={t.id} role={t.role} status={t.status} onRetry={() => edit(() => ({ text: "", status: "streaming" }))}>
            {t.text.split("\n").map((p, i) => p && <p key={i}>{p}</p>)}
          </Message>
        ))}
      </Thread.Root>
      <Composer
        streaming={streaming}
        onStop={() => window.chat.end("stopped")}
        onSend={(text) =>
          setTurns((all) => [
            ...all,
            { id: `sent-${all.length + 1}`, role: "user", text },
            { id: `sent-${all.length + 2}`, role: "assistant", text: "", status: "streaming" },
          ])
        }
      />
    </main>
  );
}

function Rich() {
  return (
    <main
      data-ground={params.get("ground") ?? undefined}
      style={{ display: "grid", gap: "var(--space-24)", gridTemplateColumns: "minmax(0, 1fr)", padding: "var(--space-24) var(--space-16)" }}
    >
      <Message role="user">Which keys should I rotate first?</Message>
      <Message data-testid="rich"><RichText /></Message>
      <Message data-testid="stopped" status="stopped" onRetry={() => {}}>
        <p>Start with the two that are older than ninety days, then</p>
      </Message>
      <Message data-testid="failed" status="failed" onRetry={() => {}}>
        <p>Start with the two</p>
      </Message>
      <Message data-testid="user-rich" role="user"><RichText /></Message>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>{params.get("view") === "rich" ? <Rich /> : <Chat />}</StrictMode>,
);
