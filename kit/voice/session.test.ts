import { describe, expect, it, vi } from "vitest";
import type { VoiceEngine, VoiceEvent, VoiceProblem } from "./engine";
import { createManualClock, createScriptedEngine } from "./scripted";
import {
  canPress,
  canStop,
  createVoiceController,
  initialVoiceState,
  reduceVoice,
  statusOf,
  type VoiceAction,
  type VoiceState,
  type VoiceStatus,
} from "./session";
import { captionOf, splitHeard, statusWords } from "./words";

const ev = (event: VoiceEvent): VoiceAction => ({ type: "engine", event });
const run = (state: VoiceState, ...actions: VoiceAction[]) =>
  actions.reduce(reduceVoice, state);
const heard = (text: string, final = false, id = "1") =>
  ev({ type: "heard", id, text, final });
const reply = (text: string, final = false, id = "1") =>
  ev({ type: "reply", id, text, final });

const PTT = initialVoiceState({ needsNetwork: true });
const HANDS_FREE = initialVoiceState({ needsNetwork: true, mode: "hands-free", speakReplies: true });
const opened = (s: VoiceState) => run(s, { type: "start" }, { type: "opened" });
const asked = (s: VoiceState) =>
  run(opened(s), heard("Any room?", true), ev({ type: "thinking" }));
const spoken = run(asked(HANDS_FREE), reply("Yes, six places.", true), ev({ type: "speaking", id: "1" }));

/** One real state for each of the nine, plus the situations inside them that behave differently. */
const STATES: Record<string, [VoiceStatus, VoiceState]> = {
  "not started": ["idle", PTT],
  "ready for a press": ["idle", opened(PTT)],
  asking: ["asking", run(PTT, { type: "start" })],
  "asking, hands-free": ["asking", run(HANDS_FREE, { type: "start" })],
  listening: ["listening", opened(HANDS_FREE)],
  "hearing words": ["listening", run(opened(HANDS_FREE), heard("Any"))],
  "talking, held": ["listening", run(opened(PTT), { type: "press" }, heard("Any"))],
  "released, words on their way": ["thinking", run(opened(PTT), { type: "press" }, heard("Any"), { type: "release" })],
  thinking: ["thinking", asked(HANDS_FREE)],
  "replying in text": ["thinking", run(asked({ ...HANDS_FREE, speakReplies: false }), reply("Yes, six"))],
  speaking: ["speaking", spoken],
  "speaking, muted": ["speaking", run(spoken, { type: "mute", on: true })],
  interrupted: ["interrupted", run(spoken, { type: "stop" })],
  muted: ["muted", run(opened(HANDS_FREE), { type: "mute", on: true })],
  error: ["error", run(opened(HANDS_FREE), ev({ type: "problem", problem: "denied" }))],
  offline: ["offline", run(opened(HANDS_FREE), { type: "online", online: false })],
  "back online": ["idle", run(opened(HANDS_FREE), { type: "online", online: false }, { type: "online", online: true })],
  "offline before starting": ["offline", run(PTT, { type: "online", online: false }, { type: "start" })],
};

const EVENTS: VoiceAction[] = [
  { type: "listening" },
  { type: "heard", id: "1", text: "Any room", final: false },
  { type: "heard", id: "2", text: "Any room", final: true },
  { type: "heard", id: "2", text: "", final: true },
  { type: "thinking" },
  { type: "reply", id: "1", text: "Yes", final: false },
  { type: "reply", id: "2", text: "Yes.", final: true },
  { type: "speaking", id: "1" },
  { type: "speaking", id: "2" },
  { type: "spoken", id: "1" },
  { type: "interrupted", id: "1", heardChars: 4 },
  { type: "interrupted", id: "9", heardChars: 4 },
  { type: "problem", problem: "engine" },
  { type: "closed" },
].map((event) => ev(event as VoiceEvent));
const ACTIONS: VoiceAction[] = [
  { type: "start" },
  { type: "opened" },
  { type: "end" },
  { type: "press" },
  { type: "release" },
  { type: "discard" },
  { type: "stop" },
  { type: "mute", on: true },
  { type: "mute", on: false },
  { type: "mode", mode: "hands-free" },
  { type: "mode", mode: "push-to-talk" },
  { type: "speak", on: true },
  { type: "speak", on: false },
  { type: "online", online: false },
  { type: "online", online: true },
];
const name = (a: VoiceAction) =>
  a.type === "engine" ? JSON.stringify(a.event) : JSON.stringify(a);

/** What must hold in every state the reducer can reach. */
function check(s: VoiceState, from: string) {
  const status = statusOf(s);
  // Words for every state.
  expect(statusWords(s), from).not.toBe("");
  const caption = captionOf(s);
  expect(caption.kind === "problem" ? caption.title : caption.text, from).not.toBe("");
  // Nothing is under way without an open engine, and nothing is heard once it is gone.
  if (!s.open) expect(["idle", "asking"], from).toContain(s.phase);
  if (!s.active) expect([s.open, s.talking, s.problem], from).toEqual([false, false, null]);
  if (s.problem) expect(s.open, from).toBe(false);
  if (s.talking) expect([s.phase, s.mode], from).toEqual(["listening", "push-to-talk"]);
  // "Go ahead" and "Listening" are only said when the person can be heard.
  if (status === "interrupted" || status === "listening") expect(s.muted, from).toBe(false);
  if (s.mode === "push-to-talk") expect(s.muted, from).toBe(false);
  // A way forward from every state: start, press, stop, unmute, let go, or the bar's End and Cancel.
  const ended = reduceVoice(s, { type: "end" });
  expect([ended.active, ended.open, ended.phase], from).toEqual([false, false, "idle"]);
  // And the next session can begin.
  const again = run(ended, { type: "online", online: true }, { type: "start" });
  expect(statusOf(again), from).toBe("asking");
}

describe("the reducer", () => {
  it.each(Object.entries(STATES))("%s shows its state", (_, [status, state]) => {
    expect(statusOf(state)).toBe(status);
  });

  it("covers all nine states", () => {
    expect(new Set(Object.values(STATES).map(([status]) => status)).size).toBe(9);
  });

  for (const [label, [, state]] of Object.entries(STATES))
    it(`${label}: every event and action, then every one after that, leaves a sound state`, () => {
      for (const first of [...EVENTS, ...ACTIONS]) {
        const one = reduceVoice(state, first);
        check(one, `${label} > ${name(first)}`);
        for (const second of [...EVENTS, ...ACTIONS])
          check(reduceVoice(one, second), `${label} > ${name(first)} > ${name(second)}`);
      }
    });

  it("picks the first state that applies", () => {
    const s: VoiceState = { ...opened(HANDS_FREE), muted: true };
    expect(statusOf({ ...s, phase: "speaking" })).toBe("speaking");
    expect(statusOf(s)).toBe("muted");
    expect(statusOf({ ...s, problem: "engine" })).toBe("error");
    expect(statusOf({ ...s, problem: "engine", online: false })).toBe("offline");
    expect(statusOf({ ...s, online: false, needsNetwork: false })).toBe("muted");
  });

  it("keeps a partial phrase in the caption and only a finished one in the turns", () => {
    const partial = run(opened(HANDS_FREE), heard("Any"), heard("Any room"));
    expect(captionOf(partial)).toEqual({ kind: "speech", who: "user", text: "Any room" });
    expect(partial.turns).toEqual([]);
    expect(statusWords(partial)).toBe("Hearing you");
    const final = reduceVoice(partial, heard("Any room?", true));
    expect(final.turns.map((t) => t.text)).toEqual(["Any room?"]);
    expect(final.partial).toBeNull();
  });

  it("announces changes, never partial words, thinking or speaking", () => {
    const said: string[] = [];
    let s = HANDS_FREE;
    for (const a of [
      { type: "start" },
      { type: "opened" },
      heard("Any"),
      heard("Any room"),
      heard("Any room?", true),
      ev({ type: "thinking" }),
      reply("Yes,"),
      reply("Yes, six.", true),
      ev({ type: "speaking", id: "1" }),
      { type: "stop" },
      { type: "mute", on: true },
      { type: "end" },
    ] as VoiceAction[]) {
      const next = reduceVoice(s, a);
      if (next.announcement !== s.announcement) said.push(next.announcement);
      s = next;
    }
    expect(said).toEqual([
      "Allow the microphone in your browser.",
      "Listening.",
      "",
      "Go ahead.",
      "Muted.",
      "Voice ended.",
    ]);
  });

  it("an interrupted reply keeps its whole text and marks the unheard part", () => {
    const cut = run(spoken, { type: "stop" }, ev({ type: "interrupted", id: "1", heardChars: 8 }));
    expect(statusOf(cut)).toBe("interrupted");
    expect(splitHeard(cut.turns[1])).toEqual(["Yes, six", " places."]);
    // Text that was still on its way joins it, and does not bring the reply back.
    const late = reduceVoice(cut, reply("Yes, six places. Shall I book?", true));
    expect(statusOf(late)).toBe("interrupted");
    expect(splitHeard(late.turns[1])[1]).toBe(" places. Shall I book?");
    // The first words heard end it.
    expect(statusOf(reduceVoice(late, heard("No", false, "2")))).toBe("listening");
  });

  it("a cut-off reply with no count of what was heard marks nothing as unheard", () => {
    const cut = run(spoken, ev({ type: "interrupted", id: "1" }));
    expect([statusOf(cut), cut.turns[1].status]).toEqual(["interrupted", "interrupted"]);
    expect(splitHeard(cut.turns[1])).toEqual(["Yes, six places.", ""]);
  });

  it("stopping while muted does not invite the person to talk", () => {
    expect(statusOf(run(spoken, { type: "mute", on: true }, { type: "stop" }))).toBe("muted");
  });

  it("turning off spoken replies silences the voice and keeps the reply whole", () => {
    const s = reduceVoice(spoken, { type: "speak", on: false });
    expect(statusOf(s)).toBe("listening");
    expect(s.turns[1]).toMatchObject({ status: "done", aloud: false });
  });

  it("losing the connection closes the microphone, and its return waits for a press", () => {
    const lost = reduceVoice(opened(HANDS_FREE), { type: "online", online: false });
    expect([lost.active, lost.open]).toEqual([true, false]);
    const back = reduceVoice(lost, { type: "online", online: true });
    expect([statusOf(back), back.open]).toEqual(["idle", false]);
    expect(back.announcement).toMatch(/^Ready\. Press the microphone/);
  });

  it("keeps turns apart when an engine reuses its ids after a restart", () => {
    const once = run(opened(HANDS_FREE), heard("One", true), { type: "end" });
    const twice = run(opened(once), heard("Two", true));
    expect(twice.turns.map((t) => t.text)).toEqual(["One", "Two"]);
    expect(new Set(twice.turns.map((t) => t.id)).size).toBe(2);
  });

  it("says so when nothing was heard, and when a turn was dropped", () => {
    const talking = run(opened(PTT), { type: "press" });
    const empty = run(talking, { type: "release" }, heard("", true));
    expect([statusOf(empty), empty.announcement]).toEqual(["idle", "Nothing was heard."]);
    const dropped = run(talking, heard("Any"), { type: "discard" });
    expect([statusOf(dropped), dropped.announcement]).toEqual(["idle", "Not sent."]);
    // A word that arrives late does not bring it back.
    expect(reduceVoice(dropped, heard("Any room", true)).turns).toEqual([]);
  });

  it("a dropped phrase stays dropped, however late its last words come", () => {
    const talking = run(opened(PTT), { type: "press" });
    const late = heard("Any room?", true);
    const next = heard("Two bikes", true, "2");
    const words = (s: VoiceState) => s.turns.map((t) => t.text);
    // During the next press, and after it was let go.
    const dropped = run(talking, heard("Any"), { type: "discard" }, { type: "press" });
    expect(words(run(dropped, late, { type: "release" }, next))).toEqual(["Two bikes"]);
    expect(words(run(dropped, { type: "release" }, late, next))).toEqual(["Two bikes"]);
    // Its first words came only after it was dropped.
    const unseen = run(talking, { type: "discard" }, heard("Any"), { type: "press" });
    expect(words(run(unseen, late, { type: "release" }, next))).toEqual(["Two bikes"]);
    // Dropped by a change of mode, and by muting.
    expect(words(run(talking, heard("Any"), { type: "mode", mode: "hands-free" }, late, next))).toEqual(["Two bikes"]);
    expect(words(run(opened(HANDS_FREE), heard("Any"), { type: "mute", on: true }, late))).toEqual([]);
  });

  it("an answer stopped before its first word never begins", () => {
    const speaking = ev({ type: "speaking", id: "1" });
    const stopped = run(asked(HANDS_FREE), { type: "stop" });
    const hearing = reduceVoice(stopped, heard("No", false, "2"));
    for (const from of [stopped, hearing]) {
      expect(statusOf(reduceVoice(from, speaking))).toBe(statusOf(from));
      const s = run(from, speaking, reply("Yes, six"), heard("No, two", true, "2"), ev({ type: "thinking" }), speaking, reply("Yes, six places.", true));
      expect([statusOf(s), s.turns.map((t) => t.text)]).toEqual(["thinking", ["Any room?", "No, two"]]);
      expect(statusOf(run(s, reply("Two left.", true, "2"), ev({ type: "speaking", id: "2" })))).toBe("speaking");
    }
  });

  it("late text of a stopped answer does not begin it, while the person talks or is muted", () => {
    const stopped = run(asked(HANDS_FREE), { type: "stop" });
    const muted = run(asked(HANDS_FREE), { type: "mute", on: true }, { type: "stop" });
    for (const from of [reduceVoice(stopped, heard("No", false, "2")), muted]) {
      const s = run(from, reply("Yes, six"), ev({ type: "speaking", id: "1" }));
      expect([statusOf(s), s.turns.length]).toEqual([statusOf(from), 1]);
    }
  });

  it("a voice that starts before its text is shown as speaking", () => {
    const s = run(asked(HANDS_FREE), ev({ type: "speaking", id: "1" }));
    expect(statusOf(s)).toBe("speaking");
    expect(statusOf(run(s, reply("Yes.", true), ev({ type: "spoken", id: "1" })))).toBe("listening");
  });

  it("the caption follows the voice when the engine reports it, and shows the whole text when it does not", () => {
    const at = (heardChars?: number) => ev({ type: "speaking", id: "1", heardChars });
    const text = (s: VoiceState) => (captionOf(s) as { text: string }).text;
    expect(text(spoken)).toBe("Yes, six places.");
    const s = run(asked(HANDS_FREE), reply("Yes, six places.", true), at(4));
    expect(text(s)).toBe("Yes,");
    expect(text(reduceVoice(s, at(8)))).toBe("Yes, six");
    expect(s.turns[1].text).toBe("Yes, six places.");
    // A late report does not start a finished or a stopped reply again.
    const finished = run(s, ev({ type: "spoken", id: "1" }), at(16));
    expect(statusOf(finished)).toBe("listening");
    expect(statusOf(run(s, { type: "stop" }, at(16)))).toBe("interrupted");
  });

  it("the spoken count is for the reply alone, stays inside its text and never splits a character", () => {
    const at = (heardChars: number) => ev({ type: "speaking", id: "1", heardChars });
    const text = (s: VoiceState) => (captionOf(s) as { text: string }).text;
    // The voice before the text: the question stays whole.
    expect(text(run(asked(HANDS_FREE), at(3)))).toBe("Any room?");
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    const s = run(asked(HANDS_FREE), reply(`Hi ${family} there`, true));
    expect(text(run(s, at(5)))).toBe("Hi ");
    expect(text(run(s, at(3 + family.length)))).toBe(`Hi ${family}`);
    expect(text(run(s, at(999)))).toBe(`Hi ${family} there`);
    for (const [heardChars, said] of [[-5, ""], [NaN, ""], [4, "Hi "], [999, `Hi ${family} there`]] as const) {
      const cut = run(s, at(1), { type: "stop" }, ev({ type: "interrupted", id: "1", heardChars }));
      expect(splitHeard(cut.turns[1])[0]).toBe(said);
    }
  });

  it.each<[string, VoiceAction]>([
    ["End", { type: "end" }],
    ["a problem", ev({ type: "problem", problem: "engine" })],
    ["the engine closing", ev({ type: "closed" })],
    ["a lost connection", { type: "online", online: false }],
  ])("%s cuts off the reply in progress", (_, action) => {
    const writing = run(asked(HANDS_FREE), reply("Yes, six"));
    for (const s of [spoken, writing])
      expect(reduceVoice(s, action).turns[1].status).toBe("interrupted");
  });

  it.each<VoiceProblem>(["denied", "no-device", "device-busy", "insecure", "engine"])(
    "%s has its own words and Try again works",
    (problem) => {
      const s = run(PTT, { type: "start" }, ev({ type: "problem", problem }));
      const caption = captionOf(s);
      expect(caption.kind).toBe("problem");
      expect(s.announcement).toContain(caption.kind === "problem" ? caption.title : "?");
      expect(statusOf(reduceVoice(s, { type: "start" }))).toBe("asking");
    },
  );
});

// ---- The same session tests on two engines, so the adapter is not shaped around the fake.

const TURNS = [
  { says: "Is there room on the ferry?", reply: "Yes, six places are left on Friday." },
  { says: "Book two", reply: "Two seats are ready to book." },
];

/** A second engine in thirty lines: it answers in one piece, at once, and has no timers. */
function plainEngine() {
  let send: (e: VoiceEvent) => void = () => {};
  let speak = false;
  let handsFree = false;
  let n = 0;
  let playing = "";
  const answer = () => {
    const { says, reply } = TURNS[n % TURNS.length];
    const id = `t${n++}`;
    send({ type: "heard", id, text: says, final: true });
    send({ type: "thinking" });
    send({ type: "reply", id, text: reply, final: true });
    if (speak) send({ type: "speaking", id: (playing = id) });
    else if (handsFree) send({ type: "listening" });
  };
  const finish = () => (send({ type: "spoken", id: playing }), (playing = ""));
  const engine: VoiceEngine = {
    needsNetwork: true,
    open: async (o) => void ((speak = o.speakReplies), (handsFree = o.mode === "hands-free")),
    close: () => {},
    setMode: (m) => void (handsFree = m === "hands-free"),
    setMuted: () => {},
    setSpeakReplies: (on) => void (speak = on),
    press: () => send({ type: "heard", id: `t${n}`, text: "…", final: false }),
    release: answer,
    discard: () => void n++,
    interrupt: () => void (playing && send({ type: "interrupted", id: playing, heardChars: 5 })),
    subscribe: (fn) => ((send = fn), () => void (send = () => {})),
    level: () => 0,
  };
  return { engine, talk: answer, finish };
}

type Rig = {
  engine: VoiceEngine;
  /** Lets the browser answer. */
  settle: () => Promise<void>;
  /** Hands-free: the person says the next line and the reply begins. */
  talk: () => void;
  /** Time for words to be heard while a button is held. */
  hold: () => void;
  /** The reply begins, then ends. */
  begin: () => void;
  finish: () => void;
};
const RIGS: Record<string, () => Rig> = {
  scripted() {
    const clock = createManualClock();
    const until = (ms: number) => () => clock.advance(ms);
    return {
      engine: createScriptedEngine({ turns: TURNS, needsNetwork: true }, clock),
      settle: async () => {
        clock.advance(500);
        await Promise.resolve();
        await Promise.resolve();
      },
      talk: until(700 + 190 * 5 + 700 + 900 + 400),
      hold: until(600),
      begin: until(900 + 400),
      finish: until(8000),
    };
  },
  plain() {
    const plain = plainEngine();
    return {
      engine: plain.engine,
      settle: async () => {
        await Promise.resolve();
        await Promise.resolve();
      },
      talk: plain.talk,
      hold: () => {},
      begin: () => {},
      finish: plain.finish,
    };
  },
};

describe.each(Object.keys(RIGS))("a session on the %s engine", (which) => {
  const start = async (options: Parameters<typeof createVoiceController>[1]) => {
    const rig = RIGS[which]();
    const close = vi.spyOn(rig.engine, "close");
    const voice = createVoiceController(rig.engine, options);
    const detach = voice.attach();
    voice.start();
    expect(statusOf(voice.getState())).toBe("asking");
    await rig.settle();
    return { ...rig, voice, close, detach, status: () => statusOf(voice.getState()) };
  };

  it("push-to-talk: hold, let go, read the reply, end", async () => {
    const { voice, status, hold, begin, finish, close } = await start({});
    expect([status(), canPress(voice.getState())]).toEqual(["idle", true]);
    voice.press();
    hold();
    expect([status(), statusWords(voice.getState())]).toEqual(["listening", "Hearing you"]);
    voice.release();
    begin();
    if (which === "scripted") finish();
    const { turns } = voice.getState();
    expect(turns.map((t) => [t.role, t.text, t.status, t.aloud])).toEqual([
      ["user", TURNS[0].says, "done", false],
      ["assistant", TURNS[0].reply, "done", false],
    ]);
    expect(status()).toBe("idle");
    voice.end();
    expect(close).toHaveBeenCalledTimes(1);
    expect(voice.getState().turns).toHaveLength(2);
  });

  it("push-to-talk: a discarded turn sends nothing", async () => {
    const { voice, status, hold, finish } = await start({});
    voice.press();
    hold();
    voice.discard();
    if (which === "scripted") finish();
    expect([status(), voice.getState().turns.length]).toEqual(["idle", 0]);
  });

  it("hands-free, spoken: listen, speak, listen again", async () => {
    const { status, talk, finish, voice } = await start({ mode: "hands-free", speakReplies: true });
    expect(status()).toBe("listening");
    talk();
    expect([status(), canStop(voice.getState())]).toEqual(["speaking", true]);
    expect(voice.getState().turns[1].aloud).toBe(true);
    const seen: string[] = [];
    voice.subscribe(() => seen.push(status()));
    finish();
    expect(seen).toContain("listening");
    expect(voice.getState().turns[1].status).toBe("done");
  });

  it("Stop leaves speaking at once and the unheard words are marked", async () => {
    const { voice, status, talk } = await start({ mode: "hands-free", speakReplies: true });
    talk();
    const seen: string[] = [];
    voice.subscribe(() => seen.push(status()));
    voice.stop();
    expect(seen[0]).toBe("interrupted");
    expect(status()).toBe("interrupted");
    const [said, unheard] = splitHeard(voice.getState().turns[1]);
    expect(unheard).not.toBe("");
    expect(said + unheard).toBe(TURNS[0].reply);
  });

  it("the connection drops: the engine is closed, and only a press opens it again", async () => {
    const { voice, status, close, settle, engine } = await start({ mode: "hands-free" });
    const open = vi.spyOn(engine, "open");
    voice.setOnline(false);
    expect([status(), close.mock.calls.length]).toEqual(["offline", 1]);
    voice.setOnline(true);
    await settle();
    expect([status(), voice.getState().open]).toEqual(["idle", false]);
    expect(open).not.toHaveBeenCalled();
    voice.start();
    await settle();
    expect(status()).toBe("listening");
    expect(open).toHaveBeenCalledTimes(1);
  });

  it.each<VoiceEvent>([{ type: "problem", problem: "no-device" }, { type: "closed" }])(
    "the engine is closed after its own %o",
    async (event) => {
      const rig = RIGS[which]();
      const close = vi.spyOn(rig.engine, "close");
      let send: (e: VoiceEvent) => void = () => {};
      const { subscribe } = rig.engine;
      rig.engine.subscribe = (fn) => subscribe((send = fn));
      const voice = createVoiceController(rig.engine, { mode: "hands-free" });
      voice.attach();
      voice.start();
      await rig.settle();
      expect(voice.getState().open).toBe(true);
      send(event);
      expect(close).toHaveBeenCalledTimes(1);
      expect([voice.getState().open, voice.level("person")]).toEqual([false, 0]);
    },
  );

  it("starting a second session ends the first", async () => {
    const one = await start({ mode: "hands-free" });
    const two = await start({ mode: "hands-free" });
    expect([one.close.mock.calls.length, one.voice.getState().active]).toEqual([1, false]);
    expect([two.close.mock.calls.length, two.status()]).toEqual([0, "listening"]);
    // Ending the first again leaves the second alone, and it still gives way to a third.
    one.voice.end();
    expect(two.status()).toBe("listening");
    await start({});
    expect([two.close.mock.calls.length, two.voice.getState().active]).toEqual([1, false]);
  });

  it("detaching lets go of the microphone", async () => {
    const { voice, detach, close } = await start({ mode: "hands-free" });
    detach();
    expect(close).toHaveBeenCalledTimes(1);
    expect(voice.getState().active).toBe(false);
  });
});

describe("the controller", () => {
  it("cancels an ignored prompt, and a late yes does not start anything", async () => {
    const engine = plainEngine().engine;
    let allow = () => {};
    let signal: AbortSignal | undefined;
    engine.open = (o) => ((signal = o.signal), new Promise((r) => (allow = () => r())));
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    voice.end();
    expect(signal?.aborted).toBe(true);
    allow();
    await Promise.resolve();
    expect(voice.getState()).toMatchObject({ active: false, open: false });
  });

  it("an open that rejects reads as the engine problem", async () => {
    const engine = plainEngine().engine;
    engine.open = () => Promise.reject(new Error("no"));
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    await new Promise((r) => setTimeout(r));
    expect(voice.getState().problem).toBe("engine");
  });

  it("passes on a mode changed while the browser was asking", async () => {
    const engine = plainEngine().engine;
    const setMode = vi.spyOn(engine, "setMode");
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    voice.setMode("hands-free");
    expect(setMode).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r));
    expect(setMode).toHaveBeenCalledWith("hands-free");
    expect(statusOf(voice.getState())).toBe("listening");
  });

  const talking = async () => {
    const engine = plainEngine().engine;
    const calls: string[] = [];
    for (const method of ["press", "release", "discard", "interrupt", "setMode"] as const)
      vi.spyOn(engine, method).mockImplementation(() => void calls.push(method));
    let send: (e: VoiceEvent) => void = () => {};
    engine.subscribe = (fn) => ((send = fn), () => {});
    const voice = createVoiceController(engine, { speakReplies: true });
    voice.attach();
    voice.start();
    await new Promise((r) => setTimeout(r));
    voice.press();
    send({ type: "heard", id: "1", text: "Any room", final: false });
    return { voice, calls, send };
  };

  it("a press during a reply stops the reply, then listens", async () => {
    const { voice, calls, send } = await talking();
    voice.release();
    send({ type: "reply", id: "1", text: "Yes, six", final: false });
    send({ type: "speaking", id: "1" });
    expect(statusOf(voice.getState())).toBe("speaking");
    calls.length = 0;
    voice.press();
    expect(calls).toEqual(["interrupt", "press"]);
    expect(voice.getState().turns[0].status).toBe("interrupted");
  });

  it("a voice nobody asked for is stopped, unless something else is under way", async () => {
    const { voice, calls, send } = await talking();
    const stray = (id: string) => {
      calls.length = 0;
      send({ type: "speaking", id });
      send({ type: "reply", id, text: "By the way", final: false });
      return calls;
    };
    // While they talk it is left alone, so that no word is lost.
    expect(stray("7")).toEqual([]);
    voice.discard();
    expect(stray("8")).toEqual(["interrupt"]);
    expect([statusOf(voice.getState()), voice.getState().turns.length]).toEqual(["idle", 0]);
    // Held, and nothing said yet.
    voice.press();
    expect(stray("10")).toEqual([]);
    voice.discard();
    // Hands-free, after Stop, in the middle of the next phrase.
    voice.setMode("hands-free");
    send({ type: "thinking" });
    voice.stop();
    send({ type: "heard", id: "20", text: "And a", final: false });
    expect(stray("11")).toEqual([]);
    voice.setMode("push-to-talk");
    // An answer that is wanted is never the one interrupted.
    voice.press();
    voice.release();
    expect(stray("9")).toEqual([]);
    expect(statusOf(voice.getState())).toBe("speaking");
    expect(stray("8")).toEqual([]);
  });

  it("a change of mode drops the turn being held", async () => {
    const { voice, calls } = await talking();
    calls.length = 0;
    voice.setMode("hands-free");
    expect(calls).toEqual(["discard", "setMode"]);
    expect(voice.getState()).toMatchObject({ talking: false, partial: null, turns: [] });
  });

  it("never opens the engine on its own", () => {
    const engine = plainEngine().engine;
    const open = vi.spyOn(engine, "open");
    const voice = createVoiceController(engine, { mode: "hands-free" });
    voice.attach();
    voice.press();
    voice.setMode("push-to-talk");
    voice.setMuted(true);
    voice.setSpeakReplies(true);
    voice.setOnline(false);
    voice.setOnline(true);
    expect(open).not.toHaveBeenCalled();
  });
});

describe("the scripted engine", () => {
  const play = () => {
    const clock = createManualClock();
    const engine = createScriptedEngine(
      { turns: [{ ...TURNS[0], talkedOverAfter: 3 }, TURNS[1]] },
      clock,
    );
    const log: string[] = [];
    engine.subscribe((e) => log.push(`${clock.now()} ${JSON.stringify(e)}`));
    void engine.open({ mode: "hands-free", speakReplies: true, signal: new AbortController().signal });
    clock.advance(20_000);
    return log;
  };

  it("plays the same conversation every time", () => {
    expect(play()).toEqual(play());
  });

  it("lets the person talk over a reply", () => {
    const log = play().join("\n");
    expect(log).toContain('"type":"interrupted","id":"0","heardChars":15');
    expect(log).toContain('"text":"Two seats are ready to book.","final":true');
  });
});
