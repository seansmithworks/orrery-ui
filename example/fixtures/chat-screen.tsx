// The finished chat screen (jobs/chat/Chat.tsx) in a small app, and the page example/kit/chat-screen.kit.spec.ts drives.
// Open it as it is and the stand-in answers, as it does after `add-kit --job chat`.
//   ?brand=riot  ?theme=dark
//   ?layout=page   under a header, in a box with a height (the default)
//   ?layout=loose  under a header, in a parent with no height
//   ?layout=shell  under a header, in an app at least as tall as the window, as many starters are
//   ?layout=panel  a side panel 360px wide
//   ?layout=sheet  a full-screen sheet that slides up;  ?layout=drawer  a side panel that slides in
//   ?layout=card   600px tall, 1000px down a page;      ?layout=grow    its height grows from 0 to 600px
//   ?layout=dialog 500px tall, in a dialog the page opens later
//   ?layout=grid   a header and the chat in a grid the height of the window
//   ?margin=8      the body's own margin, which a browser gives a page with no styles
//   ?reply=script  replies arrive as window.reply says them
//   ?draw=yes      a reply may hold drawn parts, as in gen/chat
//   ?retry=no      a source that can't be asked again
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import "../../jobs/chat/chat.css";
import "./chat-screen.css";
import { drawPart } from "../../gen/chat/draw";
import { Chat } from "../../jobs/chat/Chat";
import { STOPPED_EARLY, type ChatSource, type Reply } from "../../jobs/chat/source";
import { standIn } from "../../jobs/chat/standIn";
import { useReply } from "../../jobs/chat/useReply";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";

const params = new URLSearchParams(location.search);
const riot = params.get("brand") === "riot";
document.documentElement.dataset.brand = riot ? "riot" : "orrery";
document.documentElement.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
// The OS block is dropped so data-theme alone picks the mode.
const style = document.createElement("style");
style.textContent = (riot ? [riotCss, riotSystemCss] : [orreryCss, orrerySystemCss])
  .map((css) => css.replace(/@import [^;]+;\n/g, "").replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""))
  .join("\n");
document.head.prepend(style);
if (params.has("margin")) document.body.style.margin = `${params.get("margin")}px`;

declare global {
  interface Window {
    /** What the reply does next. Said before a question, it waits for one. */
    reply: { say: (text: string) => void; end: () => void; fail: () => void };
  }
}
const todo: ({ say: string } | "end" | "fail")[] = [];
let wake = () => {};
const then = (next: (typeof todo)[number]) => {
  todo.push(next);
  wake();
};
window.reply = { say: (say) => then({ say }), end: () => then("end"), fail: () => then("fail") };

const script: Reply = async function* (_turns, { signal }) {
  signal.addEventListener("abort", () => wake());
  while (!signal.aborted) {
    const next = todo.shift();
    if (!next) await new Promise<void>((done) => (wake = done));
    else if (next === "end") return;
    else if (next === "fail") throw new Error("the test broke the reply off");
    else yield next.say;
  }
};
const scripted = params.get("reply") === "script";

function App() {
  const made = useReply(scripted ? script : standIn);
  const source: ChatSource =
    params.get("retry") === "no"
      ? {
          ...made,
          canRetry: false,
          turns: made.turns.map((t) => (t.end === "failed" ? { ...t, error: STOPPED_EARLY } : t)),
          ...(made.error && { error: STOPPED_EARLY }),
        }
      : made;
  const layout = params.get("layout") ?? "page";
  const Box = layout === "dialog" ? "dialog" : "div";
  return (
    <div className="app" data-layout={layout}>
      {layout === "panel" ? (
        <main className="app-page">
          <h1>October jobs</h1>
          <p>Clear the beds, plant garlic, and lift the last of the potatoes before the first hard frost.</p>
        </main>
      ) : (
        <header className="app-head">Greenhouse</header>
      )}
      <Box className="app-chat">
        <Chat
          source={source}
          title="Ask about your garden"
          description="Watering, pests, and what to plant next."
          suggestions={[
            "What can I plant in October?",
            "Why are my tomato leaves turning yellow?",
            "Make a watering plan for a small balcony that gets full sun all afternoon",
          ]}
          author="Fern"
          draw={params.has("draw") ? drawPart : undefined}
          note={scripted ? undefined : "Sample reply. No model is connected yet."}
        />
      </Box>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
