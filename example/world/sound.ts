// Sound with no files: a low drone and a chime per glimmer, made with Web Audio. The context is
// created on the first press of Begin, since browsers only start audio after a gesture.
export type SoundLevel = "on" | "quiet" | "off";

const LEVEL: Record<SoundLevel, number> = { on: 1, quiet: 0.35, off: 0 };

export function createSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let level: SoundLevel = "on";

  function start() {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = LEVEL[level];
    master.connect(ctx.destination);
    // Drone: two detuned low sines through a lowpass.
    const drone = ctx.createGain();
    drone.gain.value = 0.035;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    drone.connect(lp).connect(master);
    for (const hz of [55, 82.6]) {
      const o = ctx.createOscillator();
      o.frequency.value = hz;
      o.connect(drone);
      o.start();
    }
  }

  function tone(hz: number, at: number, length: number, gain: number) {
    if (!ctx || !master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = hz;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + length + 0.05);
  }

  return {
    start,
    setLevel(next: SoundLevel) {
      level = next;
      if (ctx && master)
        master.gain.setTargetAtTime(LEVEL[next], ctx.currentTime, 0.05);
    },
    setPaused(paused: boolean) {
      if (!ctx) return;
      void (paused ? ctx.suspend() : ctx.resume());
    },
    /** Rises with each glimmer found, so the sixth sounds like an arrival. */
    chime(found: number) {
      if (!ctx) return;
      const now = ctx.currentTime;
      const base = 523.25 * Math.pow(2, (found - 1) / 6);
      tone(base, now, 1.4, 0.18);
      tone(base * 1.5, now + 0.08, 1.2, 0.09);
    },
    win() {
      if (!ctx) return;
      const now = ctx.currentTime;
      [392, 493.88, 587.33, 783.99].forEach((hz, i) =>
        tone(hz, now + i * 0.12, 2.6, 0.12),
      );
    },
  };
}
