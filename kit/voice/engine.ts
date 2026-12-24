// The adapter between Orrery's voice interface and whatever listens and speaks: a hosted model, an on-device one, or
// the scripted fake in scripted.ts. Types only. An engine sends events; the session (session.ts) turns them into states.

/** Why voice cannot go on. Each has its own words and a way forward (words.ts). */
export type VoiceProblem =
  | "denied"
  | "no-device"
  | "device-busy"
  | "insecure"
  | "engine";

/** push-to-talk hears the person only between press and release; hands-free hears them until muted. */
export type VoiceMode = "hands-free" | "push-to-talk";

/**
 * What an engine sends, and in which order. The session decides from this order alone, so an engine has to keep it.
 *
 * A question is what the person said: from press() to release(), or hands-free a phrase ended by a pause. A question
 * has one answer, and questions are answered one at a time.
 *
 * 1. An answer is `thinking`, `reply` (many, the last one final), and when replies are spoken `speaking` and `spoken`.
 *    `thinking` comes first or not at all, and an engine sends it for every question or for none. `speaking` and the
 *    first `reply` come in either order, and so do `spoken` and the final `reply`.
 * 2. `heard` is optional and may lag: its words come at any time from the question to the end of its answer,
 *    or once it is stopped, to the start of the next question. If the transcript can come later than that, hold the
 *    answer's last event until it has: after it, the words land below the answer, or in push-to-talk are lost.
 * 3. interrupt() stops a question. If its answer has begun, the rest of its text may still come, under the same id. If
 *    it has not, it must not begin. The session ignores one that does until the person asks something new.
 * 4. discard(), and muting or a change of mode in the middle of a phrase, drop a question. It is never answered. Its
 *    words may still come under an id already sent, and are ignored. If no words had been sent, none may follow: the
 *    session ignores them only until the next press(), since after that nothing tells them from the new question's.
 * 5. An id is never used again for another phrase or reply until the engine is opened again.
 * 6. Several replies to one question, such as one before and one after looking something up, go out as one: one id,
 *    `text` with all of it so far, `final` and `spoken` once, at the end.
 * 7. In push-to-talk an engine speaks only when asked. The session refuses a reply nobody asked for and, if it is
 *    spoken with nothing else under way, calls interrupt().
 */
export type VoiceEvent =
  /** The microphone is open to the person (hands-free: after opening, and after each reply). */
  | { type: "listening" }
  /**
   * The person's words, in full so far. `final` ends the phrase. A final phrase with no text says that nothing was
   * heard, and is the answer an engine owes to a release() with no words in it.
   */
  | { type: "heard"; id: string; text: string; final: boolean }
  | { type: "thinking" }
  /** The reply's words, in full so far. */
  | { type: "reply"; id: string; text: string; final: boolean }
  /**
   * Playback of this reply began. Optional: send it again as playback goes on, with `heardChars`, the characters
   * spoken so far counting the word being said, in JavaScript string units (what text.length counts). The caption
   * then follows the voice. Without it the caption shows the newest two lines of the text, which may run ahead.
   */
  | { type: "speaking"; id: string; heardChars?: number }
  /** Playback of this reply finished. */
  | { type: "spoken"; id: string }
  /**
   * The reply was cut off, by interrupt() or by the person talking over it. `heardChars` is how many string units of
   * it were heard. Leave it out when only the audio's time is known: no words are then marked as unheard.
   */
  | { type: "interrupted"; id: string; heardChars?: number }
  | { type: "problem"; problem: VoiceProblem; message?: string }
  /** The engine ended the session itself. Not sent in answer to close(). */
  | { type: "closed" };

export interface VoiceOpenOptions {
  mode: VoiceMode;
  speakReplies: boolean;
  /** Aborted when the person cancels. An engine whose microphone opens after that must let it go at once. */
  signal: AbortSignal;
}

/** A command that throws ends the session as the `engine` problem, except close(): the session is over by then. */
export interface VoiceEngine {
  /** True when it cannot work offline; the interface then shows the offline state by itself. */
  needsNetwork: boolean;
  /**
   * Asks for the microphone and gets ready. Called only from a press. Resolves once the engine can hear; when it
   * cannot, sends a `problem`, or rejects, which reads as the `engine` problem.
   */
  open(options: VoiceOpenOptions): Promise<void>;
  /** Lets go of the microphone and stops any reply. Safe to call at any time, more than once. */
  close(): void;
  /** Switching to push-to-talk stops hearing until the next press(). */
  setMode(mode: VoiceMode): void;
  /** Hands-free only. Muting drops the phrase being spoken; a reply goes on. */
  setMuted(muted: boolean): void;
  /** From the next reply on; turning it off also silences the one being spoken, which keeps its text. */
  setSpeakReplies(on: boolean): void;
  /** Push-to-talk: the person starts talking. */
  press(): void;
  /** Push-to-talk: the person is done, and the turn is sent. */
  release(): void;
  /** Push-to-talk: drops the turn being spoken. Nothing is sent. */
  discard(): void;
  /** Stops the reply now, or the voice of one the session refused. */
  interrupt(): void;
  subscribe(listener: (event: VoiceEvent) => void): () => void;
  /** 0 to 1. Read once per frame, never sent as an event, so the level never re-renders React. */
  level(who: "person" | "assistant"): number;
}
