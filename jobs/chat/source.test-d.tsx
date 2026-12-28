// Checked by `npm run typecheck`: what useChat really returns is what useAiSdk takes.
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import type { ChatSource, ChatTurn, Reply } from "./source";
import { useAiSdk } from "./useAiSdk";
import { useReply } from "./useReply";

export function Plain(): ChatSource {
  return useAiSdk(useChat());
}

// A typed chat: tool, data and file parts, and message metadata.
type Typed = UIMessage<
  { model: string },
  { weather: { degrees: number } },
  { search: { input: { query: string }; output: string } }
>;

export function WithParts(): ChatSource {
  return useAiSdk(useChat<Typed>(), {
    part: (part) => (part.type === "tool-search" || part.type === "file" ? part.type : null),
  });
}

// Saved messages belong to one conversation, so they ask for its id.
export function Saved(reply: Reply, saved: ChatTurn[] | undefined, person: string | undefined): ChatSource {
  useReply(reply, { id: "thread-7", initial: saved });
  useReply(reply, { id: person });
  // @ts-expect-error -- every page would show the first thread it saw.
  useReply(reply, { initial: [] });
  // @ts-expect-error -- an id that may be missing is no id.
  return useReply(reply, { id: person, initial: [] });
}
