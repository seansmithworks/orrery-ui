// The voice session with no React: a pure reducer (state plus action gives state) and a small controller that runs
// it against an engine. Every rule about what the person sees after an event is here, so it is tested here.
import type {
  VoiceEngine,
  VoiceEvent,
  VoiceMode,
  VoiceProblem,
} from "./engine";
import { announcementFor } from "./words";

/** The nine states, as shown. When several apply the first in statusOf() wins. */
export type VoiceStatus =
  | "idle"
  | "asking"
  | "listening"
  | "thinking"
  | "speaking"
  | "interrupted"
  | "muted"
  | "error"
  | "offline";

/** Whose turn it is. Muted, a problem and being offline are separate facts, since each can be true during any turn. */
export type VoicePhase =
  | "idle"
  | "asking"
  | "listening"
  | "thinking"
  | "speaking"
  | "interrupted";

export type VoiceTurn = {
  /** Unique across the whole session, restarts included. */
  id: string;
  role: "user" | "assistant";
  text: string;
  /** streaming until the text is complete; interrupted when it was cut off. */
  status: "streaming" | "done" | "interrupted";
  /** Interrupted replies: how many characters were heard. null when that is not known. */
  heardChars: number | null;
  /** The reply is spoken as well as shown. */
  aloud: boolean;
};

export type VoiceState = {
  /** A session is running, from Talk to End. Voice.Bar takes the Composer's place while it is true. */
  active: boolean;
  /** The engine is open. False in a running session after a problem or a lost connection. */
  open: boolean;
  phase: VoicePhase;
  mode: VoiceMode;
  muted: boolean;
  speakReplies: boolean;
  /** Push-to-talk: the person is talking, by holding or after a tap. */
  talking: boolean;
  /** Words have arrived in this turn. */
  hearing: boolean;
  /** The phrase being heard now. It lives only in the caption until it is final. */
  partial: string | null;
  /** The turn id that phrase will have. */
  partialId: string | null;
  turns: VoiceTurn[];
  problem: VoiceProblem | null;
  /** The engine's own words for the problem, shown in place of the kit's. */
  problemMessage: string | null;
  needsNetwork: boolean;
  online: boolean;
  /** What became of the last push-to-talk turn when it was not sent. */
  note: "discarded" | "nothing-heard" | null;
  /** What the status region says. */
  announcement: string;
  /** Counts openings, so ids an engine reuses after a restart stay apart. */
  run: number;
  /** The reply being spoken, and whether its playback ended before its text did. */
  speakingId: string | null;
  spokenId: string | null;
  /** How much of the reply has been spoken, in characters. null when the engine does not say. */
  spokenChars: number | null;
  /** The person stopped the answer, so no new one begins until they have said something more. */
  stopped: boolean;
  /** Ids of phrases and replies that were dropped. Whatever still arrives for them is ignored. */
  dropped: string[];
};

export type VoiceAction =
  | { type: "start" }
  | { type: "opened" }
  | { type: "end" }
  | { type: "press" }
  | { type: "release" }
  | { type: "discard" }
  | { type: "stop" }
  | { type: "mute"; on: boolean }
  | { type: "mode"; mode: VoiceMode }
  | { type: "speak"; on: boolean }
  | { type: "online"; online: boolean }
  | { type: "engine"; event: VoiceEvent };

export function initialVoiceState(
  options: Partial<
    Pick<VoiceState, "mode" | "speakReplies" | "needsNetwork" | "online">
  > = {},
): VoiceState {
  return {
    active: false,
    open: false,
    phase: "idle",
    mode: "push-to-talk",
    muted: false,
    speakReplies: false,
    talking: false,
    hearing: false,
    partial: null,
    partialId: null,
    turns: [],
    problem: null,
    problemMessage: null,
    needsNetwork: false,
    online: true,
    note: null,
    announcement: "",
    run: 0,
    speakingId: null,
    spokenId: null,
    spokenChars: null,
    stopped: false,
    dropped: [],
    ...options,
  };
}

const cutOff = (state: VoiceState) => state.needsNetwork && !state.online;

/** The one state to show. */
export function statusOf(state: VoiceState): VoiceStatus {
  if (cutOff(state)) return "offline";
  if (state.problem) return "error";
  if (state.phase === "listening" && state.muted) return "muted";
  return state.phase;
}

/** Push-to-talk can take a press now: a reply in progress is no obstacle, it gets interrupted. */
export const canPress = (s: VoiceState) =>
  s.active &&
  s.open &&
  s.mode === "push-to-talk" &&
  s.phase !== "asking" &&
  !s.talking;

export const canStop = (s: VoiceState) =>
  s.open && (s.phase === "thinking" || s.phase === "speaking");

/** Between turns: hands-free goes back to listening, push-to-talk waits for a press. */
const rest = (s: VoiceState): VoiceState => ({
  ...s,
  phase: s.mode === "hands-free" ? "listening" : "idle",
  talking: false,
  hearing: false,
  partial: null,
  partialId: null,
  speakingId: null,
});

const drop = (s: VoiceState, id: string | null): VoiceState =>
  id === null || s.dropped.includes(id)
    ? s
    : { ...s, dropped: [...s.dropped, id] };
/** The phrase being heard is thrown away, along with its words that are still on their way. */
const dropPhrase = (s: VoiceState): VoiceState => ({
  ...drop(s, s.partialId),
  hearing: false,
  partial: null,
  partialId: null,
});

/** Marks the reply in progress as cut off. A reply whose text and voice are both finished stays as it is. */
const cutReply = (s: VoiceState): VoiceState => ({
  ...s,
  speakingId: null,
  turns: s.turns.map((t) =>
    t.role === "assistant" &&
    t.status !== "interrupted" &&
    (t.status === "streaming" || t.id === s.speakingId)
      ? { ...t, status: "interrupted", heardChars: null }
      : t,
  ),
});

/** The engine is gone: nothing is heard, said or under way. */
const shut = (s: VoiceState): VoiceState => ({
  ...cutReply(s),
  open: false,
  phase: "idle",
  muted: false,
  talking: false,
  hearing: false,
  partial: null,
  partialId: null,
});

const ended = (s: VoiceState): VoiceState => ({
  ...shut(s),
  active: false,
  problem: null,
  problemMessage: null,
  note: null,
});

function step(s: VoiceState, a: VoiceAction): VoiceState {
  switch (a.type) {
    case "start":
      if (s.open || s.phase === "asking") return s;
      return {
        ...s,
        active: true,
        phase: cutOff(s) ? "idle" : "asking",
        run: s.run + 1,
        stopped: false,
        dropped: [],
        problem: null,
        problemMessage: null,
        note: null,
      };
    case "opened":
      return s.phase === "asking" ? rest({ ...s, open: true }) : s;
    case "end":
      return s.active ? ended(s) : s;
    case "press":
      if (!canPress(s)) return s;
      return {
        ...cutReply(s),
        phase: "listening",
        talking: true,
        hearing: false,
        partial: null,
        partialId: null,
        note: null,
        stopped: canStop(s),
      };
    case "release":
      return s.talking ? { ...s, phase: "thinking", talking: false, stopped: false }
        : s;
    case "discard":
      return s.talking
        ? { ...rest(dropPhrase(s)), note: "discarded" }
        : s;
    case "stop": {
      if (!canStop(s)) return s;
      const cut = { ...cutReply(s), stopped: true };
      // Muted, "Go ahead." would be a lie: nothing they say is heard.
      return s.muted
        ? rest(cut)
        : {
            ...cut,
            phase: "interrupted",
            hearing: false,
            partial: null,
            partialId: null,
          };
    }
    case "mute": {
      if (!s.open || s.mode !== "hands-free" || s.muted === a.on) return s;
      const next = { ...dropPhrase(s), muted: a.on };
      return s.phase === "interrupted" ? rest(next) : next;
    }
    case "mode": {
      if (s.mode === a.mode) return s;
      const next = { ...s, mode: a.mode, muted: false, note: null };
      const replying = s.phase === "thinking" || s.phase === "speaking";
      return s.open && !replying ? rest(dropPhrase(next)) : next;
    }
    case "speak": {
      if (s.speakReplies === a.on) return s;
      const next = { ...s, speakReplies: a.on };
      if (a.on) return next;
      // The voice stops and the text stays whole: nobody cut the reply off.
      const last = s.turns[s.turns.length - 1];
      if (!canStop(s) || last?.role !== "assistant") return next;
      const silent: VoiceState = {
        ...next,
        phase: "thinking",
        speakingId: null,
        turns: s.turns.map((t) => (t === last ? { ...t, aloud: false } : t)),
      };
      return last.status === "streaming" ? silent : rest(silent);
    }
    case "online": {
      if (s.online === a.online) return s;
      const next = { ...s, online: a.online };
      // Coming back waits for a press: the microphone never opens by itself.
      return !a.online && s.needsNetwork && s.active ? shut(next) : next;
    }
    case "engine":
      return s.active && !s.problem && !cutOff(s) ? onEvent(s, a.event) : s;
  }
}

function onEvent(s: VoiceState, e: VoiceEvent): VoiceState {
  const key = "id" in e ? `${s.run}-${e.type === "heard" ? "u" : "a"}-${e.id}` : "";
  if (s.dropped.includes(key)) return s;
  const turn = s.turns.find((t) => t.id === key);
  const patch = (change: Partial<VoiceTurn>) =>
    s.turns.map((t) => (t.id === key ? { ...t, ...change } : t));

  switch (e.type) {
    case "listening":
      if (s.phase === "asking") return rest({ ...s, open: true });
      // "Go ahead." stays until words are heard, and push-to-talk listens only to a press.
      return s.mode === "hands-free" && s.phase === "thinking" ? rest(s) : s;

    case "heard": {
      if (!s.open) return s;
      const pushed = s.mode === "push-to-talk";
      // Words nobody pressed for: a late one of a discarded turn, whose id the session had not seen yet.
      if (pushed && !s.talking && s.phase !== "thinking") return drop(s, key);
      if (!e.final) {
        // Talking over a reply counts once the engine says `interrupted`; until then it may be an echo.
        const replying = s.turns.some((t) => t.status === "streaming");
        if (s.muted || s.phase === "speaking" || replying) return s;
        return {
          ...s,
          phase: pushed ? s.phase : "listening",
          hearing: true,
          partial: e.text,
          partialId: key,
        };
      }
      const text = e.text.trim();
      const next = { ...s, hearing: false, partial: null, partialId: null };
      if (!text)
        return pushed && !s.talking
          ? { ...rest(next), note: "nothing-heard" }
          : next;
      return {
        ...next,
        phase: s.phase === "interrupted" ? "listening" : s.phase,
        stopped: false,
        turns: turn
          ? patch({ text })
          : [
              ...s.turns,
              {
                id: key,
                role: "user",
                text,
                status: "done",
                heardChars: null,
                aloud: false,
              },
            ],
      };
    }

    case "thinking":
      return s.phase === "listening" && !s.talking
        ? { ...s, phase: "thinking", hearing: false }
        : s;

    case "reply": {
      if (!s.open) return s;
      // Its text may still be arriving after it was cut off: keep the whole reply, change nothing else.
      if (turn?.status === "interrupted")
        return {
          ...s,
          turns: patch({ text: e.text }),
        };
      const late = s.talking || s.phase === "interrupted" || s.phase === "idle";
      if (!turn && (late || s.stopped)) return drop(s, key);
      const aloud = turn?.aloud ?? s.speakReplies;
      const status = e.final ? "done" : "streaming";
      const turns: VoiceTurn[] = turn
        ? patch({ text: e.text, status })
        : [
            ...s.turns,
            {
              id: key,
              role: "assistant",
              text: e.text,
              status,
              heardChars: null,
              aloud,
            },
          ];
      const next: VoiceState = {
        ...s,
        turns,
        phase: s.phase === "speaking" || late ? s.phase : "thinking",
      };
      const over = e.final && !late && (!aloud || s.spokenId === key);
      return over ? rest(next) : next;
    }

    case "speaking": {
      if (!s.open) return s;
      if (s.phase === "speaking" && s.speakingId === key)
        return e.heardChars === undefined || e.heardChars === s.spokenChars
          ? s
          : { ...s, spokenChars: e.heardChars };
      // The voice may start before the text, but only for an answer that is awaited.
      if (!turn && (s.stopped || s.phase !== "thinking")) return drop(s, key);
      return !s.talking &&
        (s.phase === "thinking" || s.phase === "listening") &&
        (turn ? turn.aloud && turn.status !== "interrupted" : s.speakReplies) &&
        s.spokenId !== key
        ? {
            ...s,
            phase: "speaking",
            speakingId: key,
            spokenChars: e.heardChars ?? null,
            partial: null,
            partialId: null,
          }
        : s;
    }

    case "spoken":
      if (s.phase !== "speaking" || s.speakingId !== key) return s;
      return turn?.status === "done"
        ? rest({ ...s, spokenId: key })
        : { ...s, phase: "thinking", speakingId: null, spokenId: key };

    case "interrupted": {
      if (!turn) return s;
      const known = Math.max(0, Math.min(turn.text.length, e.heardChars));
      const current = s.speakingId === key || turn.status === "streaming";
      // An answer to stop() or press(), which already changed the turn, or news that the person talked over it.
      if (!current && turn.status !== "interrupted") return s;
      const next: VoiceState = {
        ...s,
        speakingId: null,
        turns: patch({ status: "interrupted", heardChars: known }),
      };
      if (!current || !canStop(s)) return next;
      return s.muted
        ? rest(next)
        : {
            ...next,
            phase: "interrupted",
            hearing: false,
            partial: null,
            partialId: null,
          };
    }

    case "problem":
      return {
        ...shut(s),
        problem: e.problem,
        problemMessage: e.message ?? null,
      };

    case "closed":
      return ended(s);
  }
}

/** The next state. Returns the same object when nothing changes. */
export function reduceVoice(state: VoiceState, action: VoiceAction): VoiceState {
  const next = step(state, action);
  if (next === state) return state;
  const announcement = announcementFor(state, next);
  return announcement === next.announcement ? next : { ...next, announcement };
}

/** Ends the session that is running on this page. There is one microphone and one person, so there is one session. */
let endRunning: (() => void) | null = null;

export type VoiceController = ReturnType<typeof createVoiceController>;

/** Runs the reducer against an engine. useVoice binds one to React; tests drive it directly. */
export function createVoiceController(
  engine: VoiceEngine,
  options: { mode?: VoiceMode; speakReplies?: boolean } = {},
) {
  let state = initialVoiceState({
    mode: options.mode ?? "push-to-talk",
    speakReplies: options.speakReplies ?? false,
    needsNetwork: engine.needsNetwork,
  });
  const listeners = new Set<() => void>();
  // The current opening. Its signal also marks events and results of an earlier one as stale.
  let opening: AbortController | null = null;

  const set = (action: VoiceAction) => {
    const next = reduceVoice(state, action);
    if (next === state) return;
    state = next;
    for (const listener of [...listeners]) listener();
  };
  const shutEngine = () => {
    if (!opening) return;
    const current = opening;
    opening = null;
    if (endRunning === end) endRunning = null;
    current.abort();
    engine.close();
  };
  const end = () => {
    shutEngine();
    set({ type: "end" });
  };
  const receive = (event: VoiceEvent) => {
    if (!opening) return;
    set({ type: "engine", event });
    if (event.type === "problem" || event.type === "closed") shutEngine();
  };

  async function openEngine(current: AbortController) {
    const { mode, speakReplies } = state;
    try {
      await engine.open({ mode, speakReplies, signal: current.signal });
      if (opening !== current) return;
      set({ type: "opened" });
      // Changed while the browser was asking.
      if (state.mode !== mode) engine.setMode(state.mode);
      if (state.speakReplies !== speakReplies)
        engine.setSpeakReplies(state.speakReplies);
    } catch {
      if (opening === current) receive({ type: "problem", problem: "engine" });
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Listens to the engine. The returned function ends the session and lets go of the microphone. */
    attach() {
      const off = engine.subscribe(receive);
      return () => {
        end();
        off();
      };
    },
    /** Opens the microphone, and ends any other session on the page. Call it only from a press. */
    start() {
      set({ type: "start" });
      if (state.phase !== "asking" || opening) return;
      endRunning?.();
      endRunning = end;
      opening = new AbortController();
      void openEngine(opening);
    },
    end,
    press() {
      if (!canPress(state)) return;
      const replying = canStop(state);
      set({ type: "press" });
      if (replying) engine.interrupt();
      engine.press();
    },
    release() {
      if (!state.talking) return;
      set({ type: "release" });
      engine.release();
    },
    discard() {
      if (!state.talking) return;
      set({ type: "discard" });
      engine.discard();
    },
    /** Stops the reply. The state leaves speaking before the engine is asked, so the interface never waits for it. */
    stop() {
      if (!canStop(state)) return;
      set({ type: "stop" });
      engine.interrupt();
    },
    setMuted(on: boolean) {
      const was = state.muted;
      set({ type: "mute", on });
      if (state.muted !== was) engine.setMuted(on);
    },
    setMode(mode: VoiceMode) {
      if (state.mode === mode) return;
      const { muted, open } = state;
      if (state.talking) engine.discard();
      set({ type: "mode", mode });
      if (!open) return;
      if (muted) engine.setMuted(false);
      engine.setMode(mode);
    },
    setSpeakReplies(on: boolean) {
      if (state.speakReplies === on) return;
      set({ type: "speak", on });
      if (state.open) engine.setSpeakReplies(on);
    },
    setOnline(online: boolean) {
      set({ type: "online", online });
      if (cutOff(state)) shutEngine();
    },
    level: (who: "person" | "assistant") => (opening ? engine.level(who) : 0),
  };
}
