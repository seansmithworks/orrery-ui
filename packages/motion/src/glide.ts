import {
  JSAnimation,
  motionValue,
  spring,
  type MotionValue,
} from "motion/react";
import { REDUCED_FADE_MS, SPRINGS, type Role } from "./roles.ts";

/** How a glide travels: on a role's spring, or the plain fade reduced motion gets. */
export type Travel = Role | "fade";

export type GoOptions = {
  /** Units per second. Default: whatever speed the glide has now. */
  velocity?: number;
  /** Runs once if the glide arrives, never if it is sent somewhere else first. */
  onRest?: () => void;
};

/** One number that can be sent somewhere at any moment and never jumps or loses its speed on the way. */
export type Glide = {
  readonly value: MotionValue<number>;
  /** Units per second, read from the spring itself, not guessed from the last two frames. */
  velocity(): number;
  go(target: number, travel: Travel, options?: GoOptions): void;
  /** The same motion measured from a new origin: the number changes by `by`, the speed and the picture do not. */
  rebase(
    by: number,
    target: number,
    travel: Travel,
    options?: Pick<GoOptions, "onRest">,
  ): void;
  /** Follow something else (a finger): stop and sit at this number. */
  put(value: number): void;
  stop(): void;
};

export function createGlide(initial: number): Glide {
  const value = motionValue(initial);
  let run: JSAnimation<number> | null = null;

  const velocity = () => run?.getGeneratorVelocity() ?? 0;
  const stop = () => {
    run?.stop();
    run = null;
  };
  const put = (next: number) => {
    stop();
    value.set(next);
  };
  const go: Glide["go"] = (target, travel, options = {}) => {
    const from = value.get();
    const speed = options.velocity ?? velocity();
    stop();
    if (from === target && speed === 0 && !options.onRest) return;
    const next: JSAnimation<number> = new JSAnimation<number>({
      keyframes: [from, target],
      ...(travel === "fade"
        ? { duration: REDUCED_FADE_MS, ease: "linear" }
        : { ...SPRINGS[travel.spring], type: spring, velocity: speed }),
      onUpdate: (latest) => value.set(latest),
      onComplete: () => {
        // Something watching the value may have sent it elsewhere on this very frame: then it did not arrive.
        if (run !== next) return;
        run = null;
        options.onRest?.();
      },
    });
    run = next;
  };

  return {
    value,
    velocity,
    go,
    rebase(by, target, travel, options) {
      const speed = velocity();
      put(value.get() + by);
      go(target, travel, { ...options, velocity: speed });
    },
    put,
    stop,
  };
}
