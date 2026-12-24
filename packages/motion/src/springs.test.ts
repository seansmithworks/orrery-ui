/// <reference types="node" />
import { readFileSync } from "node:fs";
import { spring } from "motion";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- generated, with no types
import * as tokens from "../../../tokens/generated/js/orrery.motion.mjs";
import * as dialed from "../../../src/motion.ts";
import { check, OUT, render, TOLERANCE } from "../build-springs.mjs";
import {
  PAGE_DISSOLVE_EASE,
  REDUCED_FADE_MS,
  ROLES,
  SPRINGS,
  type SpringName,
} from "./roles.ts";

const read = (path: string) =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

describe("roles", () => {
  it("every role names a dialed spring, and every spring is the dialed object itself, not a copy", () => {
    const dialedOnes: unknown[] = [
      dialed.DEFAULT_OPEN_SPRING,
      dialed.DEFAULT_CLOSE_SPRING,
      dialed.DEFAULT_SHARED_SPRING,
      dialed.DEFAULT_SHARED_CLOSE_SPRING,
      dialed.SNAP_SPRING,
    ];
    for (const role of Object.values(ROLES))
      expect(dialedOnes.some((s) => s === SPRINGS[role.spring])).toBe(true);
    // A spring number typed anywhere in the package would be a second source.
    expect(read("packages/motion/src/roles.ts")).not.toMatch(
      /(stiffness|damping|mass)\s*:/,
    );
  });

  it("the names match the token names", () => {
    const camel = (name: string) =>
      name.replace(/-(.)/g, (_, c: string) => c.toUpperCase());
    for (const [name, numbers] of Object.entries(SPRINGS))
      expect((tokens as Record<string, unknown>)[camel(name)]).toEqual({
        type: "spring",
        ...numbers,
      });
  });

  it("the borrowed numbers still match where they came from", () => {
    expect(read("kit/kit.css")).toContain(
      `--orr-ease: cubic-bezier(${PAGE_DISSOLVE_EASE.join(", ")});`,
    );
    expect(read("src/Sheet.tsx")).toContain(
      `duration: ${REDUCED_FADE_MS / 1000}`,
    );
  });
});

it("nothing bounces on a close, and neighbors keep up with the row that leaves", () => {
  const { shareClose, shift, exit } = ROLES;
  expect(shift.spring).toBe(exit.spring);
  const { stiffness, damping, mass } = SPRINGS[shareClose.spring] as {
    stiffness: number;
    damping: number;
    mass: number;
  };
  // At or past critical damping it cannot overshoot by more than a hair.
  expect(damping / (2 * Math.sqrt(stiffness * mass))).toBeGreaterThan(0.98);
});

describe("springs.css", () => {
  it("is what the springs give today", () => {
    expect(check()).toBeNull();
  });

  it("changes when a spring or a pairing changes, so the check above would fail", () => {
    const before = render();
    const { spring: was } = ROLES.enter;
    ROLES.enter.spring = "iris-open";
    expect(render()).not.toBe(before);
    ROLES.enter.spring = was;
    expect(render()).toBe(before);
  });

  const css = readFileSync(OUT, "utf8");
  it.each(Object.keys(SPRINGS) as SpringName[])(
    "%s: the CSS curve is the spring, every millisecond",
    (name) => {
      const ms = Number(
        new RegExp(`--orr-spring-${name}-dur: (\\d+)ms`).exec(css)![1],
      );
      const list = new RegExp(`--orr-spring-${name}-ease: linear\\((.*)\\);`)
        .exec(css)![1]
        .split(", ")
        .map((stop) => stop.split(" "));
      const stops = list.map(([value, at], i) => ({
        value: Number(value),
        at: at ? parseFloat(at) / 100 : i / (list.length - 1),
      }));
      const curve = (p: number) => {
        const i = Math.max(
          1,
          stops.findIndex((s) => s.at >= p),
        );
        const [a, b] = [stops[i - 1], stops[i]];
        return a.value + ((b.value - a.value) * (p - a.at)) / (b.at - a.at);
      };
      const real = spring({ ...SPRINGS[name], keyframes: [0, 1] });
      let worst = 0;
      for (let t = 0; t < ms; t++)
        worst = Math.max(worst, Math.abs(curve(t / ms) - real.next(t).value));
      console.log(`${name}: ${ms}ms, worst difference ${worst.toFixed(5)}`);
      expect(worst).toBeLessThanOrEqual(TOLERANCE);
      expect(curve(1)).toBe(1);
      expect(Math.abs(1 - real.next(ms).value)).toBeLessThan(0.005);
    },
  );
});
