"use client";
import { useMemo, useSyncExternalStore } from "react";
import { CUT_OFF, FAILED, type ChatSource, type ChatTurn, type Reply } from "./source";

type State = Pick<ChatSource, "turns" | "status" | "error">;
type Run = { controller: AbortController; id: string; text: string; frame?: number };

// Hidden tabs hold frames back; the words wait and land when the reply ends.
const nextFrame = (draw: () => void): number =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(draw) : (setTimeout(draw, 16) as unknown as number);
const dropFrame = (frame: number) =>
  typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(frame) : clearTimeout(frame);

// Only ever made after a press, so the server never makes one. Not crypto.randomUUID: it needs https.
let made = 0;
const newId = () => `${Date.now().toString(36)}-${(made++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** What the Reply is asked: no empty turns, so a question nothing answered joins the next one. */
function toAsk(history: readonly ChatTurn[]) {
  const asked: { role: ChatTurn["role"]; text: string }[] = [];
  for (const { role, text } of history) {
    if (!text.trim()) continue;
    const before = asked.at(-1);
    if (role === "user" && before?.role === "user") before.text += `\n\n${text}`;
    else asked.push({ role, text });
  }
  return asked;
}

function createStore(initial: readonly ChatTurn[], first: Reply) {
  const server: State = { turns: initial, status: "ready" };
  let state = server;
  let run: Run | undefined;
  const listeners = new Set<() => void>();
  const set = (next: State) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  /** The turns with this run's reply as it stands. */
  const withReply = (current: Run, how: Pick<ChatTurn, "end" | "error" | "streaming">): ChatTurn[] => {
    const turn: ChatTurn = { id: current.id, role: "assistant", text: current.text, ...how };
    const rest = state.turns.filter((t) => t.id !== current.id);
    return [...rest, turn];
  };

  /** Ends the running reply; anything it yields from now on is dropped. */
  const close = (end?: ChatTurn["end"]) => {
    const current = run!;
    run = undefined;
    if (current.frame !== undefined) dropFrame(current.frame);
    const failed = end === "failed" && { error: current.text.trim() ? CUT_OFF : FAILED };
    set({
      turns: withReply(current, { ...(end && { end }), ...failed }),
      status: failed ? "failed" : "ready",
      ...failed,
    });
  };

  async function ask(history: readonly ChatTurn[]) {
    const current: Run = { controller: new AbortController(), id: newId(), text: "" };
    run = current;
    set({ turns: history, status: "waiting" });
    try {
      for await (const piece of store.reply(toAsk(history), { signal: current.controller.signal })) {
        if (run !== current) return;
        current.text += piece;
        if (!current.text.trim()) continue;
        current.frame ??= nextFrame(() => {
          current.frame = undefined;
          set({ turns: withReply(current, { streaming: true }), status: "streaming" });
        });
      }
      if (run !== current) return;
      if (!current.text.trim()) throw new Error("the reply was empty");
      close();
    } catch (error) {
      if (run !== current) return;
      console.error(error);
      close("failed");
    }
  }

  const stop = () => {
    if (!run) return;
    run.controller.abort();
    close("stopped");
  };

  const store = {
    reply: first,
    server,
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    send(text: string) {
      if (run || !text.trim()) return;
      void ask([...state.turns, { id: newId(), role: "user", text }]);
    },
    stop,
    retry() {
      if (run) return;
      const turns = state.turns.slice(0, state.turns.map((t) => t.role).lastIndexOf("user") + 1);
      if (turns.length) void ask(turns);
    },
    clear() {
      run?.controller.abort();
      if (run?.frame !== undefined) dropFrame(run.frame);
      run = undefined;
      set({ turns: [], status: "ready" });
    },
  };
  return store;
}

/**
 * The conversations, outside any component: a screen that goes away finds its own again, and a reply goes on while it
 * is away. In a browser only. A server has one of these modules for all its visitors, so there nothing is kept.
 */
const kept = new Map<string, ReturnType<typeof createStore>>();

function storeFor(id: string, initial: readonly ChatTurn[], reply: Reply) {
  if (typeof window === "undefined") return createStore(initial, reply);
  let store = kept.get(id);
  if (!store) kept.set(id, (store = createStore(initial, reply)));
  return store;
}

/**
 * A conversation over any Reply. It is kept until the page is reloaded, under `id`: give each chat in an app its own.
 * `initial` is read when the conversation is first made, and asks for an `id`, or every page would show the first one
 * it saw.
 */
export function useReply(
  reply: Reply,
  options?: { id?: string; initial?: undefined } | { id: string; initial?: ChatTurn[] },
): ChatSource {
  const id = options?.id ?? "chat";
  const store = useMemo(() => storeFor(id, options?.initial ?? [], reply), [id]);
  store.reply = reply;
  const state = useSyncExternalStore(store.subscribe, store.get, () => store.server);
  const canSend = state.status === "ready" || state.status === "failed";
  const canRetry = canSend && state.turns.some((t) => t.role === "user");
  return { ...state, canSend, canRetry, send: store.send, stop: store.stop, retry: store.retry, clear: store.clear };
}
