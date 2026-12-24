// The jobs, and which dialed spring does each. No spring number is written here: every one is imported from the
// one file that holds them (DESIGN.md, Motion Principles, 4).
import {
  DEFAULT_CLOSE_SPRING,
  DEFAULT_OPEN_SPRING,
  DEFAULT_SHARED_CLOSE_SPRING,
  DEFAULT_SHARED_SPRING,
  SNAP_SPRING,
} from "../../../src/motion.ts";

/** The five dialed springs, by their token names (tokens/base/motion.tokens.json). */
export const SPRINGS = {
  "iris-open": DEFAULT_OPEN_SPRING,
  "iris-close": DEFAULT_CLOSE_SPRING,
  "iris-shared-open": DEFAULT_SHARED_SPRING,
  "iris-shared-close": DEFAULT_SHARED_CLOSE_SPRING,
  "iris-snap": SNAP_SPRING,
} as const;

export type SpringName = keyof typeof SPRINGS;
/** What a job does when the person asks for less motion: a short fade, or no motion at all. */
export type Reduced = "fade" | "instant";
export type Role = { spring: SpringName; reduced: Reduced };
export type RoleName =
  "enter" | "exit" | "shift" | "release" | "count" | "shareOpen" | "shareClose";
export type Roles = Record<RoleName, Role>;

/**
 * UN-DIALED: every pairing below. The springs are dialed; which one does which job is a first guess, waiting for a
 * session on example/motion.html?tune=1.
 */
export const ROLES: Roles = {
  /** Something arrives. */
  enter: { spring: "iris-shared-open", reduced: "fade" },
  /** Something leaves. Faster than enter (Motion Principles, 6). */
  exit: { spring: "iris-snap", reduced: "fade" },
  /** Neighbors move over, as fast as the row they make way for or close over. */
  shift: { spring: "iris-snap", reduced: "instant" },
  /** A finger lets go. */
  release: { spring: "iris-snap", reduced: "instant" },
  /** A number changes. */
  count: { spring: "iris-snap", reduced: "instant" },
  /** One object goes to its other place, and comes back without a bounce. */
  shareOpen: { spring: "iris-shared-open", reduced: "fade" },
  shareClose: { spring: "iris-snap", reduced: "fade" },
};

/** The reduced form of every fade: the crossfade of Motion Principles, 7, a literal in src/Sheet.tsx. */
export const REDUCED_FADE_MS = 200;

/** UN-DIALED: how faint a row gets when a swipe would take it, under reduced motion, where it cannot follow. */
export const REDUCED_DRAG_OPACITY = 0.5;

/**
 * UN-DIALED: the page dissolve, inside the 300ms limit for interface motion, on the kit's own ease-out (--orr-ease in
 * kit/kit.css; a test holds them together). To put back what the portfolio ships (seansmithdesign.com,
 * --page-crossfade): 400 and [0.4, 0, 0.2, 1], then run build-springs.mjs.
 */
export const PAGE_DISSOLVE_MS = 200;
export const PAGE_DISSOLVE_EASE = [0.23, 1, 0.32, 1] as const;
