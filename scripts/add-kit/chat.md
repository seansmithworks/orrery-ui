# The chat

`Chat`, in this folder, is a finished screen. The page `add-kit --job chat` printed shows it. Change that page, not the files here. You don't need the part folders. Running `add-kit --job chat` again prints the page again.

The conversation stays while the person visits other pages, a reply being written included. New chat empties it, and so does a reload. Not in it yet: voice, attachments and saved history.

With `useReply`, a second chat in the app needs its own name, `useReply(reply, { id: "help" })`, or both show one conversation. Saved messages go in as `initial`, always with their own `id`.

## When the person changes

Where someone can sign out, or switch accounts, without a full page load, the next person can read the last one's conversation. Stop that:

- `useReply`: give each person their own, `useReply(reply, { id: userId })`.
- The AI SDK: empty it in the sign-out code, with `conversation` kept in a file of its own that the page and that code import.

```ts
import type { Chat as Conversation } from "@ai-sdk/react";
import type { UIMessage } from "ai";

export async function emptyChat(conversation: Conversation<UIMessage>) {
  await conversation.stop();
  conversation.messages = [];
  conversation.clearError();
}
```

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

- Provider code and keys stay on the server. The key goes in `.env.local`, never in the repo.
- Put the route behind the app's sign-in, and limit how long a message can be and how often one person can ask. An open route spends your money.
- If the app has no sign-in, ask the person before shipping an open route.
- An app with no server, such as plain Vite, needs one first. Until then keep the stand-in, and say so.
- A route that fails partway must break the connection. An answer that ends cleanly reads as a whole reply.

### The app already has a route

Read it before you choose, and don't rewrite a working route to fit the chat. One line in the page replaces `useReply(standIn)`.

It answers in plain text and takes `{"messages":[{"role","content"}]}`, oldest first, ending with the question. Headers go in a second argument, `{ headers }`:

```tsx
import { textStream } from "…/{{dir}}/jobs/chat/textStream";
import { useReply } from "…/{{dir}}/jobs/chat/useReply";

const source = useReply(textStream("/api/chat"));
```

It answers with the AI SDK's UI message stream (in Next, the page then needs `"use client"`). `new Conversation` goes outside the component, or the chat is lost on another page; each chat gets its own. It posts to `/api/chat`. A `transport`, `onFinish` or `onToolCall` goes in its braces; `resume` and `throttle` stay on `useChat`:

```tsx
import { Chat as Conversation, useChat } from "@ai-sdk/react";
import { useAiSdk } from "…/{{dir}}/jobs/chat/useAiSdk";

const conversation = new Conversation({}); // outside the component
const source = useAiSdk(useChat({ chat: conversation })); // inside it
```

Any other shape: write a `Reply`, which yields pieces of text and throws when it fails, then `useReply(reply)`:

```ts
import type { Reply } from "…/{{dir}}/jobs/chat/source";

export const reply: Reply = async function* (turns, { signal }) {
  // Send what your route takes, and yield the words out of what it sends back.
  const response = await fetch("/api/ask", { method: "POST", body: JSON.stringify({ history: turns }), signal });
  if (!response.ok || !response.body) throw new Error(`answered ${response.status}`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (let read = await reader.read(); !read.done; read = await reader.read()) yield read.value;
};
```

For a new route, take A if the app uses the AI SDK or needs tools, otherwise B. Each needs a server whose route returns a web `Response`, such as a Next route handler at `app/api/chat/route.ts`, and reads `ANTHROPIC_API_KEY`.

### A. The AI SDK

Install `ai`, `@ai-sdk/react` and your provider's package, such as `@ai-sdk/anthropic`.

```ts
import { anthropic } from "@ai-sdk/anthropic";
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream, type TextStreamPart, type ToolSet, type UIMessage } from "ai";

const model = anthropic("claude-opus-5-6"); // Change the model here.

export async function POST(request: Request) {
  // Check the app's sign-in here, and answer 401 without it.
  const { messages }: { messages: UIMessage[] } = await request.json();
  const history = await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true });
  const { stream } = streamText({
    model,
    instructions: "You answer questions about this app.", // What the assistant is told.
    messages: history,
    maxOutputTokens: 16000,
    abortSignal: request.signal,
  });
  // Cut off, refused or broken off: not a whole reply, so the chat is told it failed.
  const checked = stream.pipeThrough(
    new TransformStream<TextStreamPart<ToolSet>, TextStreamPart<ToolSet>>({
      transform(part, out) {
        const early = part.type === "finish" && part.finishReason !== "stop" && part.finishReason !== "tool-calls";
        out.enqueue(early ? { type: "error", error: new Error("the reply stopped early") } : part);
      },
    }),
  );
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: checked }) });
}
```

In the page, use the `useAiSdk` line above.

With tools, keep `ignoreIncompleteToolCalls`, or a chat stopped while a tool runs fails from then on. Cap tool steps in the route, with `stopWhen: isStepCount(5)` in `streamText` (without it there is one step). If the chat has `sendAutomaticallyWhen`, cap the steps there too, or an empty answer after a tool loops. Pass `{ part }` to `useAiSdk` to draw a tool.

### B. Any model library, with textStream

This route answers in plain text, with `@anthropic-ai/sdk`. In the page, use the `textStream` line above. Don't send the answer with the AI SDK's `toTextStreamResponse` or `pipeTextStreamToResponse`: they end cleanly on failure.

```ts
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();
const MODEL = "claude-opus-5-6"; // Change the model here.
export async function POST(request: Request) {
  // Check the app's sign-in here, and answer 401 without it.
  const { messages }: { messages: { role: "user" | "assistant"; content: string }[] } = await request.json();
  const reply = client.messages.stream(
    { model: MODEL, max_tokens: 16000, system: "You answer questions about this app.", messages }, // system: what the assistant is told.
    { signal: request.signal },
  );
  const body = new ReadableStream<Uint8Array>({
    async start(controller) { // a throw in here breaks the connection
      for await (const event of reply)
        if (event.type === "content_block_delta" && event.delta.type === "text_delta")
          controller.enqueue(new TextEncoder().encode(event.delta.text));
      // Cut off at the length limit, or refused: not a whole reply.
      if ((await reply.finalMessage()).stop_reason !== "end_turn") throw new Error("the reply stopped early");
      controller.close();
    },
    cancel: () => reply.abort(),
  });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
```

## Check it

The app builds. You have opened the page at a phone and a desktop size, and sent a message. `check-app` passes (it sends none). Use your app's address:

```bash
node {{check}} http://localhost:3000/chat --has "your title"
```
