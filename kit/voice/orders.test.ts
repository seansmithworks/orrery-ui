// Every order of events that engine.ts allows, played through the reducer: a first question that is left alone,
// stopped, discarded, muted or caught by a change of mode at every point, then a second question that is not. No order
// may lose a live answer, show a stopped or dropped one, or leave the bar stuck.
import { describe, expect, it } from "vitest";
import type { VoiceEvent, VoiceMode } from "./engine";
import {
  canStop,
  initialVoiceState,
  reduceVoice,
  statusOf,
  type VoiceAction,
  type VoiceState,
} from "./session";
import { captionOf } from "./words";

type Engine = {
  mode: VoiceMode;
  thinking: boolean;
  /** Which transcripts it sends. */
  words: "none" | "final" | "partial, final";
  /** Whether replies are spoken, and what an answer then looks like. */
  answer: string;
  /** A reply has the id of its question, or a numbering of its own. */
  sharedIds: boolean;
};

// t text, T final text, s speaking, S spoken.
const ANSWERS = ["tT", "stTS", "tsTS", "tTsS", "stST", "sStT"];
const ENGINES: Engine[] = [];
for (const mode of ["hands-free", "push-to-talk"] as const)
  for (const thinking of [true, false])
    for (const words of ["none", "final", "partial, final"] as const)
      for (const answer of ANSWERS)
        for (const sharedIds of [true, false])
          ENGINES.push({ mode, thinking, words, answer, sharedIds });

type Step = VoiceAction & { answers?: boolean };
const ev = (event: VoiceEvent): Step => ({ type: "engine", event });
const isWords = (s: Step) => s.type === "engine" && s.event.type === "heard";
const said = (n: number) => `Question ${n}?`;
const told = (n: number) => `Answer ${n}, all of it.`;

/** Every way to merge two lists that keeps each in order. */
function merge<T>(a: T[], b: T[]): T[][] {
  if (!a.length || !b.length) return [[...a, ...b]];
  return [
    ...merge(a.slice(1), b).map((rest) => [a[0], ...rest]),
    ...merge(a, b.slice(1)).map((rest) => [b[0], ...rest]),
  ];
}

/** Rules 1 and 2: every order of one question and its answer. */
function ask(engine: Engine, n: number, mode = engine.mode): Step[][] {
  const id = engine.sharedIds ? `${n}` : `${n + 40}`;
  const answer: Step[] = [...engine.answer].map((c) => ({
    ...ev(
      c === "s"
        ? { type: "speaking", id }
        : c === "S"
          ? { type: "spoken", id }
          : { type: "reply", id, text: c === "T" ? told(n) : "Answer", final: c === "T" },
    ),
    answers: true,
  }));
  if (engine.thinking) answer.unshift(ev({ type: "thinking" }));
  const words: Step[] = [];
  if (engine.words === "partial, final")
    words.push(ev({ type: "heard", id: `${n}`, text: "Quest", final: false }));
  if (engine.words !== "none")
    words.push(ev({ type: "heard", id: `${n}`, text: said(n), final: true }));
  const last = answer.pop()!;
  if (mode === "push-to-talk")
    return merge<Step>(words, [{ type: "release" }, ...answer]).map((o) => [{ type: "press" }, ...o, last]);
  return merge(words, answer).map((o) => [...o, last]);
}

const name = (steps: Step[]) =>
  steps.map((s) => (s.type === "engine" ? s.event.type + ("final" in s.event && s.event.final ? "!" : "") : s.type)).join(" ");
const turnOf = (s: VoiceState, n: number, role: string) =>
  s.turns.filter((t) => t.role === role && t.text.includes(role === "user" ? `${n}?` : "Answer") && (role === "user" || t.text === told(n)));

const open = (e: Engine) =>
  [{ type: "start" }, { type: "opened" }].reduce(
    (s, a) => reduceVoice(s, a as VoiceAction),
    initialVoiceState({ mode: e.mode, speakReplies: e.answer !== "tT" }),
  );

/** Plays a live question to its end and checks that the person sees all of it. */
function live(from: VoiceState, steps: Step[], n: number, where: string, all = steps) {
  let s = from;
  for (const step of steps) {
    s = reduceVoice(s, step);
    if (step.type !== "engine") continue;
    const { type } = step.event;
    if (type === "speaking") expect(statusOf(s), where).toBe("speaking");
    if (type === "reply" && s.phase !== "idle" && !s.muted && statusOf(s) !== "listening") {
      expect(["thinking", "speaking"], where).toContain(statusOf(s));
      const caption = captionOf(s);
      expect(caption.kind === "speech" && caption.text, where).toBe(step.event.text);
    }
  }
  const asked = all.filter(isWords).length ? 1 : 0;
  const [answer] = turnOf(s, n, "assistant");
  expect([turnOf(s, n, "user").length, turnOf(s, n, "assistant").length, answer?.status], where).toEqual([asked, 1, "done"]);
  if (asked) expect(s.turns.indexOf(turnOf(s, n, "user")[0]), where).toBeLessThan(s.turns.indexOf(answer));
  atRest(s, where);
  return s;
}
function atRest(s: VoiceState, where: string) {
  expect([statusOf(s), s.partial], where).toEqual([
    s.mode === "push-to-talk" ? "idle" : s.muted ? "muted" : "listening",
    null,
  ]);
}

/** Then a second question, in every order. Many first questions leave the same state, which is played on once. */
function next(s: VoiceState, engine: Engine, where: string) {
  const seconds = ask(engine, 2, s.mode);
  orders += seconds.length;
  const same = JSON.stringify([s, engine]);
  if (played.has(same)) return;
  played.add(same);
  for (const steps of seconds) {
    live(s, steps, 2, `${where} | ${name(steps)}`);
  }
}
let orders = 0;
const played = new Set<string>();
const play = (s: VoiceState, steps: Step[]) => steps.reduce<VoiceState>(reduceVoice, s);
const other = (mode: VoiceMode): VoiceMode => (mode === "hands-free" ? "push-to-talk" : "hands-free");

/** The orders that were once wrong, by name. The table below holds them all. */
it("answers that were lost, or came back", () => {
  const heard = (text: string, final: boolean, id: string) => ev({ type: "heard", id, text, final });
  const text = (value: string, final: boolean, id: string) => ev({ type: "reply", id, text: value, final });
  const thinking = ev({ type: "thinking" });
  const from = (...steps: Step[]) =>
    play(initialVoiceState({ mode: "hands-free", speakReplies: true }), [{ type: "start" }, { type: "opened" }, ...steps]);
  const last = (s: VoiceState) => [s.turns.at(-1)?.text, s.turns.at(-1)?.status];

  const voiceFirst = from(heard("Any room?", true, "1"), ev({ type: "speaking", id: "1" }), text("Yes", false, "1"));
  expect(captionOf(voiceFirst), "a voice before any text, with no thinking").toMatchObject({ text: "Yes" });
  expect(last(play(voiceFirst, [text("Yes, six.", true, "1")]))).toEqual(["Yes, six.", "done"]);

  const stopped = from(heard("Any room?", true, "1"), thinking, { type: "stop" });
  const lagging = play(stopped, [heard("Two", false, "2"), thinking, text("Two", false, "2"), heard("Two?", true, "2"), text("Two left.", true, "2")]);
  expect(last(lagging), "after Stop, an answer before its transcript").toEqual(["Two left.", "done"]);

  const own = play(from(thinking, { type: "stop" }), [heard("Any room?", true, "1"), text("Yes", false, "1")]);
  expect(last(own), "a stopped question's own transcript").toEqual(["Any room?", "done"]);

  const silent = play(from(thinking, { type: "stop" }), [thinking, text("Two left.", true, "2")]);
  expect(last(silent), "after Stop, with no transcripts").toEqual(["Two left.", "done"]);
});

describe.each<[title: string, play: (e: Engine, first: Step[], at: number, where: string) => void]>([
  ["left alone", (e, first, at, where) => {
    if (at === 0) next(live(open(e), first, 1, where), e, where);
  }],
  ["Stop", (e, first, at, where) => {
    const before = play(open(e), first.slice(0, at));
    if (!canStop(before)) return;
    const begun = first.slice(0, at).some((s) => s.answers);
    const after = first.slice(at);
    const late = [
      // Nothing more; what rule 3 allows; and an answer that begins although it must not.
      [],
      after.filter((s) => isWords(s) || (begun && s.type === "engine" && s.event.type === "reply")),
      ...(!begun && (e.thinking || e.mode === "push-to-talk") ? [after.filter((s) => isWords(s) || s.answers)] : []),
    ];
    for (const rest of late) {
      const here = `${where} > late: ${name(rest)}`;
      let s = reduceVoice(before, { type: "stop" });
      expect(statusOf(s), here).toBe("interrupted");
      for (const step of rest) {
        s = reduceVoice(s, step);
        expect(["interrupted", "listening"], here).toContain(statusOf(s));
      }
      const shown = s.turns.filter((t) => t.role === "assistant");
      expect(shown.every((t) => t.status === "interrupted"), here).toBe(true);
      if (!begun) expect(shown, here).toEqual([]);
      if (first.slice(0, at).concat(rest).some((x) => isWords(x) && name([x]) === "heard!"))
        expect(turnOf(s, 1, "user").length, here).toBe(1);
      next(s, e, here);
    }
  }],
  ["discard", (e, first, at, where) => {
    if (e.mode !== "push-to-talk" || at === 0 || at > first.findIndex((s) => s.type === "release")) return;
    dropped(e, first, at, { type: "discard" }, where);
  }],
  ["mute", (e, first, at, where) => {
    if (e.mode !== "hands-free") return;
    const mute = { type: "mute", on: true } as const;
    const unmute = { type: "mute", on: false } as const;
    if (midPhrase(first, at)) return dropped(e, first, at, mute, where, unmute);
    if (at === 0) return;
    const s = live(play(open(e), [...first.slice(0, at), mute]), first.slice(at), 1, where, first);
    next(reduceVoice(s, unmute), e, where);
  }],
  ["a change of mode", (e, first, at, where) => {
    const change = { type: "mode", mode: other(e.mode) } as const;
    const talking = e.mode === "push-to-talk" && at > 0 && at <= first.findIndex((s) => s.type === "release");
    if (talking || midPhrase(first, at)) return dropped(e, first, at, change, where);
    if (at === 0) return;
    next(live(play(open(e), [...first.slice(0, at), change]), first.slice(at), 1, where, first), e, where);
  }],
])("%s", (title, play) => {
  it.each(["hands-free", "push-to-talk"] as const)("%s: every order", (mode) => {
    orders = 0;
    for (const engine of ENGINES.filter((e) => e.mode === mode))
      for (const first of ask(engine, 1))
        for (let at = 0; at < first.length; at++)
          play(engine, first, at, `${JSON.stringify(engine)} ${name(first.slice(0, at))} [${title}] ${name(first.slice(at))}`);
    expect(orders > 0).toBe(!(title === "discard" && mode === "hands-free") && !(title === "mute" && mode === "push-to-talk"));
  });
});
/** Hands-free: some words of the phrase came, but nothing yet that ends it. */
function midPhrase(first: Step[], at: number) {
  return first[0].type === "engine" && at > 0 && first.slice(0, at).every((s) => name([s]) === "heard");
}

/** Rule 4: the question is dropped. Its words may lag; an answer to it is ignored for as long as it can be told apart. */
function dropped(e: Engine, first: Step[], at: number, by: VoiceAction, where: string, then?: VoiceAction) {
  const from = reduceVoice(play(open(e), first.slice(0, at)), by);
  const words = first.slice(at).filter(isWords);
  const toldApart = from.muted || from.mode === "push-to-talk";
  const seen = first.slice(0, at).some(isWords);
  for (const rest of [[], ...(seen || toldApart ? [words] : []), ...(toldApart ? [first.slice(at).filter((s) => s.type === "engine")] : [])]) {
    const here = `${where} > late: ${name(rest)}`;
    let s = from;
    for (const step of rest) {
      s = reduceVoice(s, step);
      atRest(s, here);
    }
    expect(s.turns.filter((t) => t.role === "assistant"), here).toEqual([]);
    expect(s.turns.filter((t) => t.role === "user").length, here).toBe(first.slice(0, at).some((x) => name([x]) === "heard!") ? 1 : 0);
    next(then ? reduceVoice(s, then) : s, e, here);
  }
}
