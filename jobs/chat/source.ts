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

/** One part of a reply, drawn. */
export type DrawnPart = {
  element: ReactNode;
  /** What Copy takes of it, after the words: a table's rows, a chart's summary. Empty for a button. */
  copy: string;
  /** What a screen reader is told of it once the words are read: "Table, 8 rows". */
  name: string;
};

/**
 * Draws one part of a reply (blocks.ts says how it travels), or gives null for one it can't: the rest of the reply
 * stays. It comes from a model, so check it first. `send` asks the next question; `busy` while a reply is on its way,
 * when a button should be off. Give the same function each time, as one made outside the component is.
 */
export type DrawPart = (part: unknown, options: { send: (text: string) => void; busy: boolean }) => DrawnPart | null;

export type ChatProps = {
  source: ChatSource;
  title: string;
  description?: string;
  suggestions: readonly string[];
  author?: string;
  /** The stand-in line. */
  note?: string;
  /** Lets a reply hold drawn parts below its words. Without it a reply is only words. */
  draw?: DrawPart;
};

/** Nothing came. Try again stands beside it. */
export const FAILED = "The reply didn't arrive.";
/** Some of it came. Try again stands beside it. */
export const CUT_OFF = "The reply was cut off.";
/** A failed reply with no retry to offer. */
export const STOPPED_EARLY = "The reply stopped early. Send a message to continue.";
