# The chat

`Chat`, in this folder, is a finished screen. The page `add-kit --job chat` printed shows it. Change that page, not the files here. You don't need the part folders.

Not in it yet: voice, attachments and history. A reload empties the conversation.

## Props

- `source`: the conversation, from `useReply` or `useAiSdk`.
- `title`, `suggestions`: write them for this app. Suggestions are about three real questions its users would ask.
- `description`, `author`: optional. A sentence under the title, and the assistant's name.
- `note`: keep the sample-reply note until a real model is connected, then remove it.

## Where to put it

`Chat` fills its box. The printed page is a full page. A side panel is an element with a width and a height.

- **Under a header:** make the outer box `height: "100dvh"`, a flex column. Put the header, then `<div style={{ flex: 1, minHeight: 0 }}>` around `Chat`.
- A box with only a `max-height` doesn't limit the chat. Give it a `height`, or make it a flex column.
- If the full page scrolls a few pixels, that is the browser's body margin: set `body { margin: 0 }`.

## Connect a model

Both routes need a server whose route returns a web `Response`, such as a Next route handler at `app/api/chat/route.ts`. Both read `ANTHROPIC_API_KEY`.

- Provider code and keys stay on the server.
- Put the route behind the app's sign-in. An open one spends your money.
- A route that fails partway must break the connection. An answer that ends cleanly reads as a whole reply.

### A. The AI SDK

Install `ai`, `@ai-sdk/react` and your provider's package, such as `@ai-sdk/anthropic`.

```ts
import { anthropic } from "@ai-sdk/anthropic";
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type UIMessage } from "ai";

const model = anthropic("claude-opus-5-6"); // Change the model here.

export async function POST(request: Request) {
  // Check the app's sign-in here, and answer 401 without it.
  const { messages }: { messages: UIMessage[] } = await request.json();
  const history = await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true });
  const { stream } = streamText({ model, messages: history, abortSignal: request.signal });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream }) });
}
```

### B. Any model library, with textStream

The route answers in plain text. This one uses `@anthropic-ai/sdk`. Don't send it with the AI SDK's `toTextStreamResponse` or `pipeTextStreamToResponse`: they end cleanly on failure.

```ts
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();
const MODEL = "claude-opus-5-6"; // Change the model here.
export async function POST(request: Request) {
  // Check the app's sign-in here, and answer 401 without it.
  const { messages }: { messages: { role: "user" | "assistant"; content: string }[] } = await request.json();
  const reply = client.messages.stream({ model: MODEL, max_tokens: 16000, messages }, { signal: request.signal });
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of reply)
          if (event.type === "content_block_delta" && event.delta.type === "text_delta")
            controller.enqueue(new TextEncoder().encode(event.delta.text));
        // Cut off at the length limit, or refused: not a whole reply.
        if ((await reply.finalMessage()).stop_reason !== "end_turn") throw new Error("the reply stopped early");
        controller.close();
      } catch (error) {
        console.error(error);
        controller.error(error); // breaks the connection
      }
    },
    cancel: () => reply.abort(),
  });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
```

### In the chat page

`const source = useAiSource();` (A) or `useTextSource();` (B) replaces `useReply(standIn)`. A page in Next needs `"use client"`.

With tools, keep `ignoreIncompleteToolCalls`, or a chat stopped while a tool runs fails from then on. If results are sent back automatically, cap it, as here. Pass `{ part }` to `useAiSdk` to draw a tool.

```tsx
import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithToolCalls, type UIMessage } from "ai";
import { textStream } from "…/{{dir}}/jobs/chat/textStream";
import { useAiSdk } from "…/{{dir}}/jobs/chat/useAiSdk";
import { useReply } from "…/{{dir}}/jobs/chat/useReply";

export const useAiSource = () => useAiSdk(useChat()); // useChat posts to /api/chat
export const useTextSource = () => useReply(textStream("/api/chat"));
export const sendAutomaticallyWhen = ({ messages }: { messages: UIMessage[] }) => // useChat({ sendAutomaticallyWhen })
  lastAssistantMessageIsCompleteWithToolCalls({ messages }) && messages[messages.length - 1].parts.filter((p) => p.type === "step-start").length < 5;
```

## Check it

The app builds. You have opened the page at a phone and a desktop size, and sent a message. `check-app` passes (it sends none). Use your app's address:

```bash
node {{check}} http://localhost:3000/chat --has "your title"
```
