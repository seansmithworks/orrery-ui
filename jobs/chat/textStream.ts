import type { Reply } from "./source";

/**
 * A Reply from your own route: it POSTs the conversation and reads plain text back as it arrives.
 *
 * The request body, sent as application/json, is exactly
 *   {"messages":[{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}
 * oldest first, ending with the question. The route answers with text/plain. It must break the connection
 * if it fails partway: a stream it ends cleanly reads as a whole reply.
 */
export function textStream(url: string, init?: RequestInit): Reply {
  return async function* (turns, { signal }) {
    const headers = new Headers(init?.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    const body = JSON.stringify({ messages: turns.map(({ role, text }) => ({ role, content: text })) });
    const response = await fetch(url, { ...init, method: "POST", headers, body, signal });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    if (!response.body) throw new Error(`${url} answered with no body`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        // The last call flushes a letter cut off at the very end.
        const text = done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (text) yield text;
        if (done) return;
      }
    } finally {
      // Lets the connection go when the caller stops early. A broken stream rejects here too; read() said so already.
      reader.cancel().catch(() => {});
    }
  };
}
