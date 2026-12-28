/** What a chat screen knows about a conversation. useReply and useAiSdk each make one. */
import type { ReactNode } from "react";

export type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  /** Markdown for the assistant; what Copy copies. */
  text: string;
  /** A reply that didn't finish. It can have no words at all. */
  end?: "stopped" | "failed";
  /** What a failed reply says, for as long as it is shown. */
  error?: string;
  /** This reply is still arriving: draw it with <Markdown streaming>. */
  streaming?: boolean;
  /** Drawn instead of text: a tool, a file. */
  body?: ReactNode;
};

export type ChatSource = {
  turns: readonly ChatTurn[];
  /** waiting: asked, with nothing to draw yet, and no turn for the reply. */
  status: "ready" | "waiting" | "streaming" | "failed";
  /** Plain words for the screen, never a raw server message. */
  error?: string;
  /** Does nothing while canSend is false, or with only spaces. */
  send(text: string): void;
  stop(): void;
  /**
   * Asks again for the last reply only: replaces it, goes on from a tool's result so the tool isn't run again, or
   * answers an unanswered question.
   */
  retry(): void;
  /**
   * False when retry() would do nothing, so offer no Retry and no Try again: while a reply is on its way, before any
   * question, or when asking again could run a tool twice or would be refused.
   */
  canRetry: boolean;
  /**
   * False while send() would do nothing: a reply is on its way, or one just stopped or cleared is still winding down.
   * The screen keeps the person's words until it is true.
   */
  canSend: boolean;
  /** Stops a running reply and empties the conversation. */
  clear(): void;
};

/** The one function to write for any other source. Yields new pieces of text; throws when it fails. */
export type Reply = (
  turns: readonly { role: "user" | "assistant"; text: string }[],
  options: { signal: AbortSignal },
) => AsyncIterable<string>;

/** Takes what useChat returns, by shape. */
export type AiSdkChat = {
  messages: readonly {
    id: string;
    role: "system" | "user" | "assistant";
    parts: readonly { type: string }[];
  }[];
  status: "submitted" | "streaming" | "ready" | "error";
  error?: Error;
  /** With no message it goes on with the last reply. */
  sendMessage(message?: { text: string }): unknown;
  stop(): unknown;
  regenerate(): unknown;
  setMessages(messages: []): unknown;
  clearError(): unknown;
};

export type ChatProps = {
  source: ChatSource;
  title: string;
  description?: string;
  suggestions: readonly string[];
  author?: string;
  /** The stand-in line. */
  note?: string;
};

/** Nothing came. Try again stands beside it. */
export const FAILED = "The reply didn't arrive.";
/** Some of it came. Try again stands beside it. */
export const CUT_OFF = "The reply was cut off.";
/** A failed reply with no retry to offer. */
export const STOPPED_EARLY = "The reply stopped early. Send a message to continue.";
