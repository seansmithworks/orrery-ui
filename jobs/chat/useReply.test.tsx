// @vitest-environment jsdom
import { StrictMode, act, useEffect } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChatSource, ChatTurn, Reply } from "./source";
import { useReply } from "./useReply";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 40)));
const initial: ChatTurn[] = [
  { id: "a", role: "user", text: "Saved question" },
  { id: "b", role: "assistant", text: "Saved answer" },
  { id: "c", role: "assistant", text: "" },
];

it("redraws once a frame, however many pieces arrive", async () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  const reply: Reply = async function* () {
    for (let i = 0; i < 200; i++) yield "x";
    await held;
  };
  let renders = 0;
  let source!: ChatSource;
  function Screen() {
    renders++;
    source = useReply(reply);
    return null;
  }
  root = createRoot(host);
  act(() => root!.render(<Screen />));
  await act(async () => source.send("go"));
  await settle();
  const before = renders;
  expect(frames).toHaveLength(1);
  act(() => frames.shift()!(0));
  expect(renders).toBe(before + 1);
  expect(source.turns.at(-1)!.text).toBe("x".repeat(200));
  await act(async () => release());
});

it("draws the same first screen on the server and in the browser, and never reuses an id", async () => {
  const reply: Reply = async function* () {
    yield "New answer";
  };
  let source!: ChatSource;
  function Screen() {
    source = useReply(reply, { initial });
    return <ul>{source.turns.map((t) => <li key={t.id}>{t.id + t.text}</li>)}</ul>;
  }
  host.innerHTML = renderToString(<Screen />);
  const served = host.innerHTML;
  const recovered = vi.fn();
  await act(async () => {
    root = hydrateRoot(host, <Screen />, { onRecoverableError: recovered });
  });
  expect(recovered).not.toHaveBeenCalled();
  expect(host.innerHTML).toBe(served);
  await act(async () => source.send("More"));
  await settle();
  await act(async () => source.send("And more"));
  await settle();
  expect(new Set(source.turns.map((t) => t.id)).size).toBe(source.turns.length);
  expect(source.turns).toHaveLength(7);
});

it("leaves empty replies out of what it asks", async () => {
  const asked = vi.fn();
  const reply: Reply = async function* (turns) {
    asked(turns);
    yield "ok";
  };
  let source!: ChatSource;
  function Screen() {
    source = useReply(reply, { initial });
    return null;
  }
  root = createRoot(host);
  act(() => root!.render(<Screen />));
  await act(async () => source.send("Next"));
  await settle();
  expect(asked).toHaveBeenCalledWith([
    { role: "user", text: "Saved question" },
    { role: "assistant", text: "Saved answer" },
    { role: "user", text: "Next" },
  ]);
});

it("never asks with an empty reply or two questions in a row", async () => {
  const asked: unknown[] = [];
  let mode: "fail" | "newlines" | "ok" = "fail";
  const reply: Reply = async function* (turns) {
    asked.push(turns);
    if (mode === "fail") throw new Error("no");
    yield mode === "newlines" ? "\n\n" : "ok";
    if (mode === "newlines") await new Promise(() => {});
  };
  let source!: ChatSource;
  function Screen() {
    source = useReply(reply);
    return null;
  }
  root = createRoot(host);
  act(() => root!.render(<Screen />));
  await act(async () => source.send("first"));
  await settle();
  mode = "newlines";
  await act(async () => source.send("second"));
  await settle();
  await act(async () => source.stop());
  mode = "ok";
  await act(async () => source.send("third"));
  await settle();
  expect(asked.at(-1)).toEqual([{ role: "user", text: "first\n\nsecond\n\nthird" }]);
  expect(source.turns.filter((t) => t.role === "user")).toHaveLength(3);
});

it("a first question sent on mount gets one reply under StrictMode", async () => {
  const signals: AbortSignal[] = [];
  const reply: Reply = async function* (_turns, { signal }) {
    signals.push(signal);
    await new Promise((done) => setTimeout(done, 5));
    yield "Hello";
  };
  let source!: ChatSource;
  function Child({ send }: { send: ChatSource["send"] }) {
    useEffect(() => send("auto"), [send]);
    return null;
  }
  function Screen() {
    source = useReply(reply);
    return <Child send={source.send} />;
  }
  root = createRoot(host);
  await act(async () => root!.render(<StrictMode><Screen /></StrictMode>));
  await settle();
  expect(signals).toHaveLength(1);
  expect(signals[0].aborted).toBe(false);
  expect(source.turns.map((t) => t.text)).toEqual(["auto", "Hello"]);
});

it("a Reply that ignores its signal can't write into a later reply", async () => {
  let go!: () => void;
  let first = true;
  const reply: Reply = async function* () {
    if (!first) return void (yield "second");
    first = false;
    yield "first";
    await new Promise<void>((done) => (go = done));
    yield " late";
  };
  let source!: ChatSource;
  function Screen() {
    source = useReply(reply);
    return null;
  }
  root = createRoot(host);
  act(() => root!.render(<Screen />));
  await act(async () => source.send("one"));
  await settle();
  await act(async () => source.stop());
  await act(async () => source.send("two"));
  await settle();
  await act(async () => go());
  await settle();
  expect(source.turns.map((t) => t.text)).toEqual(["one", "first", "two", "second"]);
  expect(source.status).toBe("ready");
});

it("sets nothing after the screen is gone", async () => {
  let source!: ChatSource;
  const asked = vi.fn();
  const reply: Reply = async function* () {
    asked();
    yield "x";
  };
  function Screen() {
    source = useReply(reply);
    return null;
  }
  const own = createRoot(host);
  act(() => own.render(<Screen />));
  await act(async () => own.unmount());
  await act(async () => source.send("too late"));
  await settle();
  expect(asked).not.toHaveBeenCalled();
});
