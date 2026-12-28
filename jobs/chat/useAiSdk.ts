"use client";
import { Fragment, createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { Markdown } from "./Markdown";
import { CUT_OFF, FAILED, STOPPED_EARLY, type AiSdkChat, type ChatSource, type ChatTurn } from "./source";

type Message = AiSdkChat["messages"][number];
type Part = Message["parts"][number];
type Draw = (part: Part) => ReactNode;

/**
 * How a reply ended, which the SDK doesn't keep, on the question it answered. The chat holds on to that message
 * object, so a chat the app shares still reads "Stopped." when a screen comes back to it. Not after a reload, or if
 * the app swaps in copies of its messages.
 */
const ENDS = new WeakMap<Message, ChatTurn["end"]>();
/** Questions a screen has seen a reply being made for: not a saved one that was never answered. */
const ASKED = new WeakSet<Message>();
/** Part types already warned about. */
const warned = new Set<string>();

const words = (part: Part) => (part.type === "text" ? ((part as { text?: string }).text ?? "") : "");
const running = (status: AiSdkChat["status"]) => status === "submitted" || status === "streaming";
const lastQuestion = (messages: AiSdkChat["messages"]) => [...messages].reverse().find((m) => m.role === "user");
/** What @ai-sdk/anthropic notes about a reply: its id and usage, the tools a server listed, a change of model. */
const NOTES = ["anthropic.message_start", "anthropic.mcp_tool_listing", "anthropic.fallback"];
/**
 * A part a person sees nothing of, that ran nothing. A `custom` part is the provider's own, so only the kinds named
 * above count as that: another may be a file it made.
 */
const silent = (part: Part) =>
  part.type === "step-start" ||
  part.type === "reasoning" ||
  (part.type === "custom" && NOTES.includes((part as { kind?: string }).kind ?? ""));
/** A part that means the model did something: a tool, a file, a source, data. Running it again could do it twice. */
const deed = (message: Message | undefined) => message?.parts.find((part) => part.type !== "text" && !silent(part))?.type;

const isTool = (part: Part) => part.type === "dynamic-tool" || part.type.startsWith("tool-");
const hasResult = (part: Part) => {
  const { state, preliminary } = part as { state?: string; preliminary?: boolean };
  return !!state?.startsWith("output-") && !preliminary;
};

/**
 * How to ask again without running a tool twice. Regenerating drops a reply's tool results, so one that ends on a
 * result is gone on with. Undefined when neither is safe: a tool with no result may have run, and going on from words
 * that follow a result sends a request ending in the reply's own words, which current Claude models refuse.
 */
function howToRetry(reply: Message | undefined) {
  const parts = reply?.parts.filter((part) => !silent(part)) ?? [];
  const tools = parts.filter(isTool);
  if (!tools.length) return "regenerate";
  if (tools.every(hasResult) && isTool(parts[parts.length - 1])) return "continue";
  return undefined;
}

/** What a failed reply says: by its words, and whether it can be asked for again. */
const failure = (reply: { message: Message; turn: ChatTurn } | undefined) =>
  !howToRetry(reply?.message) ? STOPPED_EARLY : reply?.turn.text.trim() ? CUT_OFF : FAILED;

function toTurn(message: Message, draw: Draw | undefined, streaming: boolean): ChatTurn {
  const turn: ChatTurn = {
    id: message.id,
    role: message.role as ChatTurn["role"],
    text: message.parts.map(words).filter(Boolean).join("\n\n"),
    ...(streaming && { streaming }),
  };
  const drawn = message.parts.map((part) => (part.type === "text" ? null : (draw?.(part) ?? null)));
  if (drawn.every((node) => node === null || node === false)) return turn;
  const last = message.parts.map((part) => part.type).lastIndexOf("text");
  turn.body = message.parts.map((part, i) =>
    createElement(
      Fragment,
      { key: i },
      part.type === "text" ? createElement(Markdown, { text: words(part), streaming: streaming && i === last }) : drawn[i],
    ),
  );
  return turn;
}

const nothing = (turn: ChatTurn) => !turn.text.trim() && turn.body === undefined;

/**
 * The conversation as turns, and the last question with its reply. A reply with nothing to draw has no turn, unless
 * it ended early.
 */
function read(messages: AiSdkChat["messages"], status: AiSdkChat["status"], draw?: Draw) {
  const turns: ChatTurn[] = [];
  let question: Message | undefined;
  let reply: { message: Message; turn: ChatTurn } | undefined;
  let shown: number | undefined;
  const close = () => {
    const end = question && ENDS.get(question);
    if (!end) return;
    const how = { end, ...(end === "failed" && { error: failure(reply) }) };
    if (shown === undefined) turns.push({ id: `${question!.id}-reply`, role: "assistant", text: "", ...how });
    else turns[shown] = { ...turns[shown], ...how, streaming: false };
  };
  messages.forEach((message, i) => {
    if (message.role === "system") return;
    if (message.role === "user") {
      close();
      question = message;
      reply = shown = undefined;
      turns.push(toTurn(message, draw, false));
      return;
    }
    const turn = toTurn(message, draw, running(status) && i === messages.length - 1);
    reply = { message, turn };
    if (nothing(turn)) return;
    shown = turns.length;
    turns.push(turn);
  });
  return { turns, question, reply, close };
}

/**
 * A conversation over what useChat returns. To keep it while the person is on another page, make the SDK's Chat outside
 * the component and pass it in, useChat({ chat }): useChat stops and drops a chat it made itself.
 */
export function useAiSdk(chat: AiSdkChat, options?: { part?: Draw }): ChatSource {
  // Worked out while rendering, from how the status changed.
  const [before, setBefore] = useState<AiSdkChat["status"]>("ready");
  const [, redraw] = useState(0);
  const { turns, question, reply, close } = read(chat.messages, chat.status, options?.part);
  const empty = !reply || nothing(reply.turn);
  if (question && running(chat.status)) ASKED.add(question);
  if (before !== chat.status) {
    // A new reply is being asked for, so how the last one ended no longer holds.
    if (question && chat.status === "submitted") ENDS.delete(question);
    setBefore(chat.status);
  }
  if (question && !ENDS.has(question)) {
    const nothingCame = chat.status === "ready" && ASKED.has(question) && empty && !deed(reply?.message);
    if (chat.status === "error" || nothingCame) ENDS.set(question, "failed");
  }
  // The last reply's mark goes on once the marks are up to date.
  close();

  // A cleared chat still says it is running until its request has wound down.
  const busy = running(chat.status) && chat.messages.length > 0;
  const end = question && ENDS.get(question);
  const failed = chat.status === "error" || (chat.status === "ready" && end === "failed");
  const status = failed ? "failed" : busy && end !== "stopped" ? (empty ? "waiting" : "streaming") : "ready";

  useEffect(() => {
    if (chat.error) console.error(chat.error);
  }, [chat.error]);

  const unseen = chat.status === "ready" && !end && empty ? deed(reply?.message) : undefined;
  useEffect(() => {
    if (!unseen || warned.has(unseen)) return;
    warned.add(unseen);
    console.warn(`useAiSdk: a reply was only a "${unseen}" part and nothing draws it. Pass { part } to useAiSdk to show it.`);
  }, [unseen]);

  // A finished reply that used a tool and shows nothing has nothing to retry.
  const how = busy || !question || unseen ? undefined : howToRetry(reply?.message);

  const latest = useRef(chat);
  latest.current = chat;
  // Holds off a second press that arrives before the SDK's status has caught up.
  const asked = useRef(false);
  useEffect(() => {
    asked.current = false;
  });
  const busyNow = () => asked.current || running(latest.current.status);
  return {
    turns,
    status,
    ...(status === "failed" && { error: failure(reply) }),
    send(text) {
      if (busyNow() || !text.trim()) return;
      asked.current = true;
      latest.current.sendMessage({ text });
    },
    stop() {
      if (!running(latest.current.status)) return;
      const last = lastQuestion(latest.current.messages);
      if (last) {
        ENDS.set(last, "stopped");
        redraw((n) => n + 1);
      }
      latest.current.stop();
    },
    clear() {
      asked.current = false;
      // Stopping aborts at once, so nothing more is written into the emptied chat.
      if (running(latest.current.status)) latest.current.stop();
      latest.current.setMessages([]);
      latest.current.clearError();
    },
    // The SDK stays running until a stopped request has wound down, and refuses a send until then.
    canSend: !running(chat.status),
    canRetry: how !== undefined,
    retry() {
      if (!how || busyNow()) return;
      asked.current = true;
      if (how === "continue") latest.current.sendMessage();
      else latest.current.regenerate();
    },
  };
}
