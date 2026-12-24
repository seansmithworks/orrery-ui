// A damped spring for numbers that move in the scene's own frame. It takes the dialed springs as
// they are and keeps its speed when the target changes, so a move can be redirected midway.

export type SpringShape = { stiffness: number; damping: number; mass?: number };

const STEP = 1 / 240;
const REST = 0.0005;

export function createSpring(shape: SpringShape, start: readonly number[]) {
  const { stiffness, damping, mass = 1 } = shape;
  const value = [...start];
  const speed = start.map(() => 0);
  let target = [...start];
  return {
    value: value as readonly number[],
    get moving() {
      return value.some(
        (v, i) => Math.abs(target[i] - v) > REST || Math.abs(speed[i]) > REST,
      );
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
    advance(seconds: number) {
      for (let left = seconds; left > 1e-9; left -= STEP) {
        const dt = Math.min(STEP, left);
        for (let i = 0; i < value.length; i++) {
          const force = stiffness * (target[i] - value[i]) - damping * speed[i];
          speed[i] += (force / mass) * dt;
          value[i] += speed[i] * dt;
        }
      }
      if (!this.moving) this.jump(target);
    },
  };
}
