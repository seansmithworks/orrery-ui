import type { Reply } from "./source";

const SAMPLE = "This is a sample reply. No model is connected yet.";

const LIST = `${SAMPLE}

Here is how a list looks:

- **Start small.** Pick the one question people ask most.
- **Answer in order.** Put what they need first at the top.
- **Offer a next step.** End with something they can do.

Ask again to see a longer answer.`;

const LONG = `${SAMPLE}

## A longer answer

This one shows how a reply with several parts reads on your screen. It has a heading, a few paragraphs, a block of code and a table, so you can check the spacing before a real model writes anything.

Words arrive a few at a time, the way they will later. You can scroll away while it writes, or press Stop to keep only what has arrived.

\`\`\`ts
function greet(name: string) {
  return \`Hello, \${name}. A long line like this one should scroll sideways rather than stretch the page.\`;
}
\`\`\`

| Part | What to check | On a phone |
| --- | --- | --- |
| Heading | Stands apart from the text | Wraps cleanly |
| Code | Keeps its own spacing | Scrolls sideways |
| Table | Lines up in columns | Scrolls sideways |

When a model is connected, its replies take this place.`;

const SHORT = `${SAMPLE} Short answers look like this.`;

const REPLIES = [LIST, LONG, SHORT];

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      fail(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      done();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });

/** A Reply with no key and no network. The first question gets a list, the next a long answer, then a short one. */
export const standIn: Reply = async function* (turns, { signal }) {
  const asked = turns.filter((t) => t.role === "user").length;
  await wait(600, signal);
  // Each word with the space before it.
  for (const word of REPLIES[Math.max(asked - 1, 0) % REPLIES.length].match(/\s*\S+/g)!) {
    yield word;
    await wait(30, signal);
  }
};
