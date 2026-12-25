// The microphone, for engines that run in the page and for showing a real level. Asks the browser, measures how loud
// the person is, and lets go. The audio never leaves the page: nothing here records or sends it.
import type { VoiceProblem } from "./engine";

export type Mic = {
  /** The stream, for an engine to listen to. */
  stream: MediaStream;
  /** How loud it is now, 0 to 1. */
  level(): number;
  /** Off, the browser delivers silence. */
  setOn(on: boolean): void;
  /** Lets go of the microphone; the browser's own indicator turns off. */
  close(): void;
};

/** What openMic rejects with. */
export class MicError extends Error {
  readonly problem: VoiceProblem;
  constructor(problem: VoiceProblem) {
    super(`The microphone did not open: ${problem}`);
    this.problem = problem;
  }
}

/** The browser's error, as one of the problems the interface has words for. */
export function problemOf(error: unknown): VoiceProblem {
  if (error instanceof MicError) return error.problem;
  switch ((error as { name?: string } | null)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-device";
    case "NotReadableError":
    case "AbortError":
      return "device-busy";
    default:
      return "engine";
  }
}

/** UN-DIALED: speech sits near a tenth of full scale, so the meter multiplies it to fill its range. */
const GAIN = 5;

/**
 * Opens the microphone. Call it only from a press. Rejects with a MicError. `onLost` runs when the microphone goes
 * away later: unplugged, or its permission taken back.
 */
export async function openMic({
  signal,
  onLost,
}: { signal?: AbortSignal; onLost?: () => void } = {}): Promise<Mic> {
  if (!window.isSecureContext || !navigator.mediaDevices)
    throw new MicError("insecure");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    throw new MicError(problemOf(error));
  }
  const tracks = stream.getTracks();
  const letGo = () => tracks.forEach((track) => track.stop());
  // The browser's prompt cannot be taken back, so a cancel lands here: the microphone opened after it.
  if (signal?.aborted) {
    letGo();
    throw new DOMException("Canceled", "AbortError");
  }

  let context: AudioContext | undefined;
  let analyser: AnalyserNode;
  let closed = false;
  const close = () => {
    closed = true;
    letGo();
    // It rejects when it is closing already, which is no news.
    if (context && context.state !== "closed") context.close().catch(() => {});
  };
  // The person said yes, so from here every failure has to let go of the microphone.
  try {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    // It rejects when the microphone is closed before the context has started, which is no news.
    context.resume().catch(() => {});
  } catch {
    close();
    throw new MicError("engine");
  }
  const samples = new Float32Array(analyser.fftSize);
  tracks.forEach((track) =>
    track.addEventListener("ended", () => closed || onLost?.(), { once: true }),
  );

  return {
    stream,
    level() {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      return Math.min(1, Math.sqrt(sum / samples.length) * GAIN);
    },
    setOn(on) {
      tracks.forEach((track) => (track.enabled = on));
    },
    close,
  };
}
