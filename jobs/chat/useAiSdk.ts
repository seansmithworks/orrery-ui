"use client";
import { Fragment, createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { useLeaving } from "./leaving";
import { Markdown } from "./Markdown";
import { FAILED, type AiSdkChat, type ChatSource, type ChatTurn } from "./source";

type Message = AiSdkChat["messages"][number];
type Draw = (part: Message["parts"][number]) => ReactNode;
/** How a reply ended, by the id of the question it answered: the SDK doesn't keep it. */
type Ends = Readonly<Record<string, ChatTurn["end"]>>;

const words = (part: Message["parts"][number]) => (part.type === "text" ? ((part as { text?: string }).text ?? "") : "");
const running = (status: AiSdkChat["status"]) => status === "submitted" || status === "streaming";
const lastQuestion = (messages: AiSdkChat["messages"]) => [...messages].reverse().find((m) => m.role === "user")?.id;

function toTurn(message: Message, draw?: Draw): ChatTurn {
  const role = message.role as ChatTurn["role"];
  const text = message.parts.map(words).filter(Boolean).join("\n\n");
  const drawn = message.parts.map((part) => (part.type === "text" ? null : (draw?.(part) ?? null)));
  if (drawn.every((node) => node === null || node === false)) return { id: message.id, role, text };
  const body = message.parts.map((part, i) =>
    createElement(Fragment, { key: i }, part.type === "text" ? createElement(Markdown, { text: words(part) }) : drawn[i]),
  );
  return { id: message.id, role, text, body };
}

const nothing = (turn: ChatTurn | undefined) => !turn || (!turn.text.trim() && turn.body === undefined);

/** The conversation as turns, and the reply to the last question if there is one. */
function read(messages: AiSdkChat["messages"], draw?: Draw) {
  const turns: ChatTurn[] = [];
  const answers = new Map<string, number>();
  let question: string | undefined;
  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.role === "user") question = message.id;
    else if (question !== undefined) answers.set(question, turns.length);
    turns.push(toTurn(message, draw));
  }
  const reply = question === undefined ? undefined : turns[answers.get(question) ?? -1];
  return { turns, answers, question, reply };
}

/** A conversation over what useChat returns. */
export function useAiSdk(chat: AiSdkChat, options?: { part?: Draw }): ChatSource {
  const { turns, answers, question, reply } = read(chat.messages, options?.part);

  // Worked out while rendering, from how the status changed.
  const [memo, setMemo] = useState<{ status: AiSdkChat["status"]; ends: Ends }>({ status: "ready", ends: {} });
  if (memo.status !== chat.status) {
    const ends = { ...memo.ends };
    if (question !== undefined) {
      if (chat.status === "submitted") delete ends[question];
      else if (chat.status === "error") ends[question] ??= "failed";
      else if (chat.status === "ready" && running(memo.status) && nothing(reply)) ends[question] ??= "failed";
    }
    setMemo({ status: chat.status, ends });
  }
  const mark = (id: string, end: ChatTurn["end"]) => setMemo((m) => ({ ...m, ends: { ...m.ends, [id]: end } }));

  const out: ChatTurn[] = [];
  const marked = new Map<number, ChatTurn["end"]>();
  for (const [id, end] of Object.entries(memo.ends)) {
    const at = answers.get(id);
    if (at !== undefined) marked.set(at, end);
  }
  turns.forEach((turn, i) => {
    const end = marked.get(i);
    out.push(end ? { ...turn, end } : turn);
    // An ended reply the SDK never made a message for.
    const unanswered = turn.role === "user" && !answers.has(turn.id) && memo.ends[turn.id];
    if (unanswered) out.push({ id: `${turn.id}-reply`, role: "assistant", text: "", end: unanswered });
  });

  const busy = running(chat.status);
  const stopped = question !== undefined && memo.ends[question] === "stopped";
  const failed = chat.status === "error" || (chat.status === "ready" && question !== undefined && memo.ends[question] === "failed");
  const status = failed ? "failed" : busy && !stopped ? (nothing(reply) ? "waiting" : "streaming") : "ready";

  useEffect(() => {
    if (chat.error) console.error(chat.error);
  }, [chat.error]);

  const latest = useRef(chat);
  latest.current = chat;
  // Holds off a second press that arrives before the SDK's status has caught up.
  const asked = useRef(false);
  useEffect(() => {
    asked.current = false;
  });
  const busyNow = () => asked.current || running(latest.current.status);

  useLeaving(() => {
    if (running(latest.current.status)) latest.current.stop();
  });

  return {
    turns: out,
    status,
    ...(status === "failed" && { error: FAILED }),
    send(text) {
      if (busyNow() || !text.trim()) return;
      asked.current = true;
      latest.current.sendMessage({ text });
    },
    stop() {
      if (!running(latest.current.status)) return;
      const id = lastQuestion(latest.current.messages);
      if (id !== undefined) mark(id, "stopped");
      latest.current.stop();
    },
    retry() {
      const id = lastQuestion(latest.current.messages);
      if (busyNow() || id === undefined) return;
      asked.current = true;
      mark(id, undefined);
      latest.current.regenerate();
    },
  };
}
