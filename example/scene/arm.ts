// An arm that turns with its wheel, except in a pose that wants it to wait somewhere.

const TURN = Math.PI * 2;
/** The same turn, the short way round. */
const shortest = (angle: number) => angle - TURN * Math.round(angle / TURN);

/**
 * `waits` is where the arm waits, in radians, by the name of the pose. Returns its angle for the wheel's angle and the
 * camera's share of each pose.
 *
 * The way round is chosen once, when the camera sets off, and kept until it arrives. Choosing it afresh each frame would
 * throw the arm to the other side the moment the wheel passes opposite the waiting place.
 */
export function createArm(waits: Record<string, number>) {
  const goals = new Map<string, number>();
  let angle = 0;
  return (wheel: number, share: (pose: string) => number): number => {
    const poses = Object.keys(waits);
    // Fully in a pose, or in none: any number of whole turns looks the same, so take the ones nearest the wheel.
    const settled = poses.every((pose) => [0, 1].includes(share(pose)));
    let next = wheel;
    for (const pose of poses) {
      const part = share(pose);
      if (part === 0) {
        goals.delete(pose);
        continue;
      }
      const from = settled ? wheel : angle;
      if (settled || !goals.has(pose))
        goals.set(pose, from + shortest(waits[pose] - from));
      next += (goals.get(pose)! - wheel) * part;
    }
    angle = next;
    return angle;
  };
}
