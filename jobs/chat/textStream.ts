import type { Reply } from "./source";

/**
 * A Reply from your own route: it POSTs the conversation and reads plain text back as it arrives.
 *
 * The request body, sent as application/json, is exactly
 *   {"messages":[{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}
 * oldest first, ending with the question.
 *
 * The route answers with text/plain, and must break the connection if it fails partway: an answer it ends cleanly
 * reads as a whole reply.
 *
 * For hosts where a route returns a web Response (a Next route handler, say). Node's pipeTextStreamToResponse ends
 * cleanly on failure, so don't send the answer with it. The AI SDK's own text answers (toTextStreamResponse, toTextStream) drop the error and end
 * cleanly, so with that SDK either use useChat with useAiSdk, or write the route like this:
 *
 *   const { stream } = streamText({ model, messages, abortSignal: request.signal });
 *   const text = stream.pipeThrough(new TransformStream({
 *     transform(part, controller) {
 *       if (part.type === "error" || part.type === "abort") controller.error(new Error("the reply broke off"));
 *       else if (part.type === "text-delta") controller.enqueue(part.text);
 *     },
 *   }));
 *   return createTextStreamResponse({ stream: text });
 *
 * With useChat and tools instead:
 * - The route must call convertToModelMessages(messages, { ignoreIncompleteToolCalls: true }), or a chat stopped
 *   while a tool runs fails on every later message (AI_MissingToolResultsError). The model isn't told that tool may
 *   have run.
 * - An app that uses sendAutomaticallyWhen needs a cap, or an empty answer after a tool loops.
 */
export function textStream(url: string, init?: RequestInit): Reply {
  return async function* (turns, { signal }) {
    const headers = new Headers(init?.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    const body = JSON.stringify({ messages: turns.map(({ role, text }) => ({ role, content: text })) });
    const either = init?.signal ? AbortSignal.any([signal, init.signal]) : signal;
    const response = await fetch(url, { ...init, method: "POST", headers, body, signal: either });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    // A sign-in page, an error object or an event stream can come with status 200, and would read as the reply.
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (/^text\/(html|event-stream)$|json$/.test(type)) {
      response.body?.cancel().catch(() => {});
      throw new Error(
        `${url} answered with ${type}, not the reply as text/plain. Check that the route is there and sends plain text. For an AI SDK UI message stream, use useChat with useAiSdk instead.`,
      );
    }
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
