// A damped spring for numbers that move in the scene's own frame. It takes the dialed springs as
// they are and keeps its speed when the target changes, so a move can be redirected midway.

export type SpringShape = { stiffness: number; damping: number; mass?: number };

const STEP = 1 / 240;
const REST = 0.0005;

/** One number on a spring, `seconds` later: where it is and how fast it goes. */
export function pull(
  { stiffness, damping, mass = 1 }: SpringShape,
  value: number,
  speed: number,
  target: number,
  seconds: number,
): [value: number, speed: number] {
  for (let left = seconds; left > 1e-9; left -= STEP) {
    const dt = Math.min(STEP, left);
    speed += ((stiffness * (target - value) - damping * speed) / mass) * dt;
    value += speed * dt;
  }
  const rests = Math.abs(target - value) <= REST && Math.abs(speed) <= REST;
  return rests ? [target, 0] : [value, speed];
}

export function createSpring(shape: SpringShape, start: readonly number[]) {
  const value = [...start];
  const speed = start.map(() => 0);
  let target = [...start];
  return {
    value: value as readonly number[],
    get moving() {
      return value.some((v, i) => v !== target[i] || speed[i] !== 0);
    },
    to(next: readonly number[]) {
      target = [...next];
    },
    /** Be there now, at rest. */
    jump(next: readonly number[]) {
      target = [...next];
      target.forEach((v, i) => {
        value[i] = v;
        speed[i] = 0;
      });
    },
    /** Be at the target now, wherever that is. */
    settle() {
      this.jump(target);
    },
    advance(seconds: number) {
      target.forEach((to, i) => {
        [value[i], speed[i]] = pull(shape, value[i], speed[i], to, seconds);
      });
    },
  };
}
