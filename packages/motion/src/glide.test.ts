// @vitest-environment jsdom
import { beforeAll, expect, it } from "vitest";
import { stage, biggestStep } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let createGlide: typeof import("./glide.ts").createGlide;
let ROLES: typeof import("./roles.ts").ROLES;
let SPRINGS: typeof import("./roles.ts").SPRINGS;
let spring: typeof import("motion").spring;
beforeAll(async () => {
  at = await stage();
  ({ createGlide } = await import("./glide.ts"));
  ({ ROLES, SPRINGS } = await import("./roles.ts"));
  ({ spring } = await import("motion"));
});

it("sent somewhere else mid-way, it keeps its place and its speed", async () => {
  const glide = createGlide(0);
  glide.go(100, ROLES.shift);
  await at.run(80);
  const [place, speed] = [glide.value.get(), glide.velocity()];
  expect(place).toBeGreaterThan(20);
  expect(speed).toBeGreaterThan(300);

  glide.go(-50, ROLES.release);
  expect(glide.value.get()).toBe(place);
  expect(glide.velocity()).toBe(speed);
  // The next frame is exactly where a spring that started here, at this speed, would be.
  await at.run(16);
  const from = (velocity: number) =>
    spring({
      ...SPRINGS[ROLES.release.spring],
      keyframes: [place, -50],
      velocity,
    }).next(16).value;
  expect(glide.value.get()).toBeCloseTo(from(speed), 1);
  expect(Math.abs(from(speed) - from(0))).toBeGreaterThan(5);
  await at.run(800);
  expect(glide.value.get()).toBe(-50);
});

it("two changes inside one frame lose no speed", async () => {
  const glide = createGlide(0);
  glide.go(100, ROLES.shift);
  await at.run(80);
  const speed = glide.velocity();
  glide.rebase(50, 0, ROLES.shift);
  glide.rebase(50, 0, ROLES.shift);
  expect(glide.velocity()).toBe(speed);
  glide.stop();
});

it("arrives once, and not at all if it was sent elsewhere first", async () => {
  const glide = createGlide(0);
  const arrived: string[] = [];
  glide.go(10, ROLES.enter, { onRest: () => arrived.push("first") });
  await at.run(50);
  glide.go(0, "fade", { onRest: () => arrived.push("second") });
  await at.run(600);
  expect(arrived).toEqual(["second"]);
});

it("the fade is even and takes 200ms", async () => {
  const glide = createGlide(0);
  const seen: number[] = [];
  glide.go(1, "fade");
  await at.run(240, () => seen.push(glide.value.get()));
  expect(biggestStep(seen)).toBeLessThan(0.09);
  expect(seen[5]).toBeGreaterThan(0.4);
  expect(seen[5]).toBeLessThan(0.6);
  expect(seen.at(-1)).toBe(1);
});
