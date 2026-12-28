// Orrery's chat over a real model, beside the facts it answers from. npm run chat:live serves it (live.mjs).
//   ?brand=riot  ?theme=dark   what it opens with; the header changes both
import { StrictMode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import "../../jobs/chat/chat.css";
import "./page.css";
import { Button, Dialog, Heading, IconButton, Select, Text } from "../../kit";
import { Chat } from "../../jobs/chat/Chat";
import type { Reply } from "../../jobs/chat/source";
import { textStream } from "../../jobs/chat/textStream";
import { useReply } from "../../jobs/chat/useReply";
import { drawPart } from "./draw";
import { Facts } from "./Facts";
import { factsOf, KITCHEN, type Kitchen } from "./kitchen";

declare const __MODEL__: string;
const MODEL = /^(sonnet|opus|haiku)$/.test(__MODEL__) ? `Claude ${__MODEL__[0].toUpperCase()}${__MODEL__.slice(1)}` : __MODEL__;

const BRANDS: Record<string, string> = { orrery: "Orrery", riot: "Riot" };
const CSS = import.meta.glob<string>("../../tokens/generated/css/{orrery,riot}{,.system}.css", {
  eager: true,
  query: "?raw",
  import: "default",
});
/** A brand's tokens on the page. The system's own light or dark is left out: data-theme alone picks the mode. */
function useLook(brand: string, dark: boolean) {
  useLayoutEffect(() => {
    const style = document.createElement("style");
    style.textContent = [`${brand}.css`, `${brand}.system.css`]
      .map((file) => CSS[`../../tokens/generated/css/${file}`] ?? "")
      .map((css) => css.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""))
      .join("\n");
    document.head.prepend(style);
    document.documentElement.dataset.brand = brand;
    return () => style.remove();
  }, [brand]);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
}

const asked = new URLSearchParams(location.search);
const FIRST_BRAND = asked.get("brand") ?? "orrery";
const FIRST_DARK = asked.has("theme") ? asked.get("theme") === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;

const KNOWS = "What the chat knows";
const HOW = "Change anything. The next answer uses it.";

function App() {
  const [brand, setBrand] = useState(FIRST_BRAND in BRANDS ? FIRST_BRAND : "orrery");
  const [dark, setDark] = useState(FIRST_DARK);
  const [kitchen, setKitchen] = useState(KITCHEN);
  useLook(brand, dark);

  const shown = useRef(kitchen);
  shown.current = kitchen;
  const reply = useMemo<Reply>(
    () => (turns, options) =>
      textStream(`/ask?facts=${encodeURIComponent(JSON.stringify(factsOf(shown.current)))}`)(turns, options),
    [],
  );
  const source = useReply(reply, { id: "kitchen" });

  const change = (next: Partial<Kitchen>) => setKitchen((now) => ({ ...now, ...next }));
  const reset = (
    <Button size="s" disabled={kitchen === KITCHEN} focusableWhenDisabled onClick={() => setKitchen(KITCHEN)}>
      Reset
    </Button>
  );

  return (
    <div className="live">
      <header className="live-head">
        <Heading level={1} className="live-name">
          Kitchen
        </Heading>
        <Dialog.Root>
          <Dialog.Trigger size="s" className="live-facts-button">
            Facts
          </Dialog.Trigger>
          <Dialog.Popup narrow="sheet" className="live-sheet">
            <Dialog.Header>
              <Dialog.Title>{KNOWS}</Dialog.Title>
              <Dialog.CloseIcon />
            </Dialog.Header>
            <Dialog.Description>{HOW}</Dialog.Description>
            <Facts kitchen={kitchen} change={change} />
            <Dialog.Actions>
              {reset}
              <Dialog.Close variant="primary">Done</Dialog.Close>
            </Dialog.Actions>
          </Dialog.Popup>
        </Dialog.Root>
        <Select.Root items={BRANDS} value={brand} onValueChange={(value) => value && setBrand(value)}>
          <Select.Trigger size="s" aria-label="Brand" className="live-brand" />
          <Select.Popup>
            {Object.entries(BRANDS).map(([value, name]) => (
              <Select.Item key={value} value={value}>
                {name}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
        <IconButton
          icon={dark ? "sun" : "moon"}
          size="s"
          variant="quiet"
          aria-label={dark ? "Switch to light" : "Switch to dark"}
          onClick={() => setDark(!dark)}
        />
      </header>
      <main className="live-chat">
        <Chat
          source={source}
          draw={drawPart}
          title="Ask about your kitchen"
          description="What to use up, what to cook, and where the money goes."
          suggestions={[
            "What should I use first?",
            "Is my food spending going up?",
            "Shakshuka or the rice bowl tonight?",
            "Walk me through the shakshuka",
          ]}
          note={`${MODEL} writes each answer from the kitchen's facts. It can't change them.`}
        />
      </main>
      <aside className="live-facts" aria-label={KNOWS}>
        <div className="live-facts-head">
          <Heading level={2}>{KNOWS}</Heading>
          {reset}
        </div>
        <Text size="s" tone="muted">
          {HOW}
        </Text>
        <Facts kitchen={kitchen} change={change} />
      </aside>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
