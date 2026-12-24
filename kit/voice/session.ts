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
  "idle" | "asking" | "listening" | "thinking" | "speaking" | "interrupted";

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
  /** The turn id of the last phrase heard since the session was last at rest. */
  phraseId: string | null;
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
  /**
   * The question the person has asked, by the order engine.ts allows. asked: an answer may come. thinking: the engine
   * said so with an event, so it will for the next one too. null: no question.
   *
   * Two refuse an answer whose id is not known yet, and each ends when a new question can be told from it. stopped,
   * by Stop: at the next `thinking` or press. It is only used once this engine has sent `thinking`, so one will come.
   * dropped, by muting in the middle of a phrase: when they are heard again, by unmuting or a change of mode.
   */
  question: "asked" | "thinking" | "stopped" | "dropped" | null;
  /** The answer to that question, once it has begun. */
  replyId: string | null;
  /** The reply being spoken, and the one whose playback has ended. */
  speakingId: string | null;
  spokenId: string | null;
  /** How much of the reply has been spoken, in characters. null when the engine does not say. */
  spokenChars: number | null;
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

/** Nobody is saying anything and nothing is asked or answered. */
const QUIET = {
  talking: false,
  hearing: false,
  partial: null,
  phraseId: null,
  question: null,
  replyId: null,
  speakingId: null,
};
/** No problem, and nothing to say about the last turn. */
const CLEAR = { problem: null, problemMessage: null, note: null };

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
    turns: [],
    needsNetwork: false,
    online: true,
    announcement: "",
    run: 0,
    ...QUIET,
    ...CLEAR,
    spokenId: null,
    spokenChars: null,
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
  s.open && s.mode === "push-to-talk" && !s.talking;

export const canStop = (s: VoiceState) =>
  s.open && (s.phase === "thinking" || s.phase === "speaking");

/** Between turns: hands-free goes back to listening, push-to-talk waits for a press. */
const rest = (s: VoiceState): VoiceState => ({
  ...s,
  ...QUIET,
  phase: s.mode === "hands-free" ? "listening" : "idle",
});

/** The turns, with this one changed. */
const edit = (s: VoiceState, id: string | null, change: Partial<VoiceTurn>) =>
  s.turns.map((t) => (t.id === id ? { ...t, ...change } : t));

const drop = (s: VoiceState, id: string | null): VoiceState =>
  id ? { ...s, dropped: [...s.dropped, id] } : s;
/** The phrase being said is thrown away, along with its words that are still on their way. */
const dropPhrase = (s: VoiceState): VoiceState =>
  rest(s.partial === null ? s : drop(s, s.phraseId));

const wanted = (s: VoiceState) =>
  s.question === "asked" || s.question === "thinking";
/** Whether a reply not seen before answers a question the person still wants answered. Hands-free, nobody presses
 * for a question and the engine need not say it heard one, so it is awaited until a stop or a dropped phrase. */
const awaited = (s: VoiceState) =>
  wanted(s) || (!s.question && s.mode === "hands-free");

/** Cuts off the answer in progress. One with words is marked; one with only a voice so far is dropped. */
const cutReply = (
  s: VoiceState,
  heardChars: number | null = null,
): VoiceState => ({
  ...(s.turns.some((t) => t.id === s.replyId) ? s : drop(s, s.replyId)),
  turns: s.turns.map((t) =>
    t.status === "streaming" || t.id === s.replyId
      ? { ...t, status: "interrupted", heardChars }
      : t,
  ),
});

/** After an answer was cut off: "Go ahead.", unless they are muted, when that would be a lie. */
const halt = (s: VoiceState): VoiceState =>
  s.muted ? rest(s) : { ...rest(s), phase: "interrupted" };

/** The engine is gone: nothing is heard, said or under way. */
const shut = (s: VoiceState): VoiceState => ({
  ...rest(cutReply(s)),
  open: false,
  phase: "idle",
  muted: false,
});

const ended = (s: VoiceState): VoiceState => ({
  ...shut(s),
  ...CLEAR,
  active: false,
});

function step(s: VoiceState, a: VoiceAction): VoiceState {
  /** The question, for someone who is heard again. */
  const kept = s.question === "dropped" ? null : s.question;
  switch (a.type) {
    case "start":
      if (s.open || s.phase === "asking") return s;
      return {
        ...s,
        ...CLEAR,
        active: true,
        phase: cutOff(s) ? "idle" : "asking",
        run: s.run + 1,
        dropped: [],
      };
    case "opened":
      return s.phase === "asking" ? rest({ ...s, open: true }) : s;
    case "end":
      return s.active ? ended(s) : s;
    case "press":
      if (!canPress(s)) return s;
      return {
        ...rest(cutReply(s)),
        phase: "listening",
        talking: true,
        note: null,
      };
    case "release":
      return s.talking
        ? { ...s, phase: "thinking", talking: false, question: "asked" }
        : s;
    case "discard":
      return s.talking ? { ...dropPhrase(s), note: "discarded" } : s;
    case "stop": {
      if (!canStop(s)) return s;
      const cut = halt(cutReply(s));
      return s.question === "thinking" && s.replyId === null
        ? { ...cut, question: "stopped" }
        : cut;
    }
    case "mute": {
      if (!s.open || s.mode !== "hands-free" || s.muted === a.on) return s;
      const next = { ...s, muted: a.on };
      if (canStop(s)) return next;
      return {
        ...dropPhrase(next),
        // Muted in the middle of a phrase.
        question: a.on && s.partial !== null && !wanted(s) ? "dropped" : kept,
      };
    }
    case "mode": {
      if (s.mode === a.mode) return s;
      const next = { ...s, mode: a.mode, muted: false, note: null };
      // A question already asked is still answered.
      return s.open && !canStop(s)
        ? { ...dropPhrase(next), question: kept }
        : next;
    }
    case "speak": {
      if (s.speakReplies === a.on) return s;
      const next = { ...s, speakReplies: a.on };
      if (a.on) return next;
      // The voice stops and the text stays whole: nobody cut the reply off.
      if (!canStop(s)) return next;
      const reply = s.turns.find((t) => t.id === s.replyId);
      const silent: VoiceState = {
        ...next,
        phase: "thinking",
        speakingId: null,
        turns: edit(s, s.replyId, { aloud: false }),
      };
      return reply?.status === "done" ? rest(silent) : silent;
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

const keyOf = (s: VoiceState, e: VoiceEvent) =>
  "id" in e ? `${s.run}-${e.type === "heard" ? "u" : "a"}-${e.id}` : "";

const turnFor = (
  id: string,
  role: VoiceTurn["role"],
  text: string,
  status: VoiceTurn["status"],
  aloud: boolean,
): VoiceTurn => ({ id, role, text, status, heardChars: null, aloud });

/** What an event changes. The orders an engine may send them in are written down once, in engine.ts. */
function onEvent(s: VoiceState, e: VoiceEvent): VoiceState {
  const key = keyOf(s, e);
  if (key && (!s.open || s.dropped.includes(key))) return s;
  const turn = s.turns.find((t) => t.id === key);
  const patch = (change: Partial<VoiceTurn>) => edit(s, key, change);
  const pushed = s.mode === "push-to-talk";
  const answers = e.type === "reply" || e.type === "speaking";
  if (answers && !turn && key !== s.replyId && !awaited(s)) return drop(s, key);
  /** The state once this reply is the answer under way. */
  const answered: VoiceState = {
    ...s,
    question: s.question ?? "asked",
    replyId: key,
    hearing: false,
    partial: null,
  };

  switch (e.type) {
    case "listening":
      if (s.phase === "asking") return rest({ ...s, open: true });
      // "Go ahead." stays until words are heard, and push-to-talk listens only to a press.
      return !pushed && s.phase === "thinking" ? rest(s) : s;

    case "heard": {
      // Nobody pressed for these: late words of a discarded turn, whose id the session had not seen yet.
      if (pushed && !s.talking && !s.question && s.phase !== "interrupted")
        return drop(s, key);
      const own = s.phraseId === null || s.phraseId === key;
      if (!e.final) {
        // Talking over a reply counts once the engine says `interrupted`; until then it may be an echo.
        if (s.muted || s.replyId || (pushed && s.phase === "interrupted"))
          return s;
        return {
          ...s,
          // Words may lag behind their question, so they never take it out of "Thinking", where it can be stopped.
          phase: pushed || s.phase === "thinking" ? s.phase : "listening",
          hearing: true,
          partial: e.text,
          phraseId: key,
        };
      }
      const text = e.text.trim();
      const next = own
        ? { ...s, hearing: false, partial: null, phraseId: key }
        : s;
      if (!text)
        return pushed && s.phase === "thinking" && !s.replyId
          ? { ...rest(next), note: "nothing-heard" }
          : next;
      const said = turnFor(key, "user", text, "done", false);
      // A transcript that lags behind its answer still goes above it.
      const answer = s.turns.findIndex((t) => t.id === s.replyId);
      const at = answer < 0 ? s.turns.length : answer;
      return {
        ...next,
        phase: !pushed && s.phase === "interrupted" ? "listening" : s.phase,
        question: s.question ?? (pushed ? null : "asked"),
        turns: turn
          ? patch({ text })
          : [...s.turns.slice(0, at), said, ...s.turns.slice(at)],
      };
    }

    case "thinking":
      if (!s.open || s.replyId) return s;
      if (pushed) return s.question ? { ...s, question: "thinking" } : s;
      return s.question === "dropped"
        ? s
        : { ...s, question: "thinking", phase: "thinking", hearing: false };

    case "reply": {
      // Cut off, or over: keep its whole text, change nothing else.
      if (
        turn?.status === "interrupted" ||
        (turn?.status === "done" && key !== s.replyId)
      )
        return { ...s, turns: patch({ text: e.text }) };
      const aloud = turn?.aloud ?? s.speakReplies;
      const status = e.final ? "done" : "streaming";
      const turns: VoiceTurn[] = turn
        ? patch({ text: e.text, status })
        : [...s.turns, turnFor(key, "assistant", e.text, status, aloud)];
      const next: VoiceState = {
        ...answered,
        turns,
        phase: s.phase === "speaking" ? s.phase : "thinking",
      };
      return e.final && (!aloud || s.spokenId === key) ? rest(next) : next;
    }

    case "speaking": {
      if (s.spokenId === key) return s;
      const spokenChars = e.heardChars ?? null;
      if (s.speakingId === key)
        return spokenChars === null || spokenChars === s.spokenChars
          ? s
          : { ...s, spokenChars };
      if (turn ? !turn.aloud || key !== s.replyId : !s.speakReplies) return s;
      return { ...answered, phase: "speaking", speakingId: key, spokenChars };
    }

    case "spoken":
      if (key !== s.replyId) return s;
      return turn?.status === "done"
        ? rest({ ...s, spokenId: key })
        : { ...s, phase: "thinking", speakingId: null, spokenId: key };

    case "interrupted": {
      if (key === s.replyId) return halt(cutReply(s, e.heardChars));
      // An answer to stop() or press(), which already changed the turn, or news that the person talked over it.
      return turn?.status === "interrupted"
        ? { ...s, turns: patch({ heardChars: e.heardChars ?? null }) }
        : s;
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
export function reduceVoice(
  state: VoiceState,
  action: VoiceAction,
): VoiceState {
  const next = step(state, action);
  if (next === state) return state;
  const announcement = announcementFor(state, next);
  return announcement === next.announcement ? next : { ...next, announcement };
}

/** Ends the session that is running on this page. There is one microphone and one person, so there is one session. */
let endRunning: (() => void) | null = null;

/** What an open engine can be asked for. */
type VoiceCommand = Exclude<
  keyof VoiceEngine,
  "needsNetwork" | "open" | "close" | "subscribe" | "level"
>;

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
  // Every component it was attached to is gone, so nobody could see or end a session. StrictMode brings one back.
  let detached = false;
  const attached = new Set<object>();

  /** Returns false when the action means nothing in this state, and then the engine is not asked either. */
  const set = (action: VoiceAction) => {
    const next = reduceVoice(state, action);
    if (next === state) return false;
    state = next;
    for (const listener of [...listeners])
      try {
        listener();
      } catch (error) {
        // Reported as uncaught, but it must not stop the microphone from being let go.
        queueMicrotask(() => {
          throw error;
        });
      }
    return true;
  };
  const shutEngine = () => {
    if (!opening) return;
    const current = opening;
    opening = null;
    if (endRunning === end) endRunning = null;
    current.abort();
    try {
      engine.close();
    } catch {
      // The session is over all the same: End always ends, and another can start.
    }
  };
  const end = () => {
    shutEngine();
    set({ type: "end" });
  };
  const receive = (event: VoiceEvent) => {
    if (!opening) return;
    // Closed before anyone hears of it, so a listener can start again at once.
    if (event.type === "problem" || event.type === "closed") shutEngine();
    set({ type: "engine", event });
    // A refused reply is being spoken all the same. With nothing else under way there is no Stop to press.
    if (
      event.type === "speaking" &&
      state.dropped.includes(keyOf(state, event)) &&
      !canStop(state) &&
      !state.talking &&
      state.partial === null
    )
      ask("interrupt");
  };
  const fail = () => receive({ type: "problem", problem: "engine" });
  /** Asks the open engine for something. One that throws has stopped working, like one that rejects in open(). */
  const ask = <C extends VoiceCommand>(
    command: C,
    ...value: Parameters<VoiceEngine[C]>
  ) => {
    if (!opening) return;
    try {
      (engine[command] as (...value: unknown[]) => void)(...value);
    } catch {
      fail();
    }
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
      if (opening === current) fail();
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
      const self = {};
      attached.add(self);
      detached = false;
      const off = engine.subscribe(receive);
      return () => {
        attached.delete(self);
        detached = attached.size === 0;
        end();
        off();
      };
    },
    /** Opens the microphone, and ends any other session on the page. Call it only from a press. */
    start() {
      if (detached) return;
      set({ type: "start" });
      if (state.phase !== "asking" || opening) return;
      endRunning?.();
      endRunning = end;
      opening = new AbortController();
      void openEngine(opening);
    },
    end,
    press() {
      const replying = canStop(state);
      if (!set({ type: "press" })) return;
      if (replying) ask("interrupt");
      ask("press");
    },
    release() {
      if (set({ type: "release" })) ask("release");
    },
    discard() {
      if (set({ type: "discard" })) ask("discard");
    },
    /** Stops the reply. The state leaves speaking before the engine is asked, so the interface never waits for it. */
    stop() {
      if (set({ type: "stop" })) ask("interrupt");
    },
    setMuted(on: boolean) {
      if (set({ type: "mute", on })) ask("setMuted", on);
    },
    setMode(mode: VoiceMode) {
      const { muted, open, talking } = state;
      if (!set({ type: "mode", mode }) || !open) return;
      if (talking) ask("discard");
      if (muted) ask("setMuted", false);
      ask("setMode", mode);
    },
    setSpeakReplies(on: boolean) {
      if (set({ type: "speak", on }) && state.open) ask("setSpeakReplies", on);
    },
    setOnline(online: boolean) {
      set({ type: "online", online });
      if (cutOff(state)) shutEngine();
    },
    level: (who: "person" | "assistant") => (opening ? engine.level(who) : 0),
  };
}
