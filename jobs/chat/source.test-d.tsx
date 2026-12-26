// Checked by `npm run typecheck`: what useChat really returns is what useAiSdk takes.
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import type { ChatSource } from "./source";
import { useAiSdk } from "./useAiSdk";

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
