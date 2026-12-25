"use client";
import { MotionConfig } from "motion/react";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPlaces, type Places } from "./places.ts";
import { usePresses } from "./press.ts";
import { ROLES, type Roles } from "./roles.ts";

export type ReducedMotion = "user" | "always" | "never";

type Move = { roles: Roles; reducedMotion: ReducedMotion; places: Places };

export const MoveContext = createContext<Move>({
  roles: ROLES,
  reducedMotion: "user",
  places: createPlaces(),
});

export type MoveRootProps = {
  /** Another spring for a job. Default: ROLES. */
  roles?: Partial<Roles>;
  /** "user" follows the system setting, live. The other two are for tools and tests. */
  reducedMotion?: ReducedMotion;
  children: ReactNode;
};

/** Without the jobs passed as undefined, which would take ROLES' own away. */
const given = (roles?: Partial<Roles>): Partial<Roles> =>
  Object.fromEntries(Object.entries(roles ?? {}).filter(([, role]) => role));

/** Hands the roles to every piece inside, and Motion's own components the same reduced motion setting. */
export function MoveRoot({
  roles,
  reducedMotion = "user",
  children,
}: MoveRootProps) {
  const [places] = useState(createPlaces);
  const move = useMemo(
    () => ({ roles: { ...ROLES, ...given(roles) }, reducedMotion, places }),
    [roles, reducedMotion, places],
  );
  return (
    <MotionConfig reducedMotion={reducedMotion}>
      <MoveContext value={move}>{children}</MoveContext>
    </MotionConfig>
  );
}

const QUERY = "(prefers-reduced-motion: reduce)";
const media = () =>
  typeof matchMedia === "undefined" ? null : matchMedia(QUERY);
const subscribe = (changed: () => void) => {
  const list = media();
  // Older browsers answer the question but cannot be listened to this way. There the setting is read, not followed.
  list?.addEventListener?.("change", changed);
  return () => list?.removeEventListener?.("change", changed);
};

/**
 * The roles, the places and whether to reduce. Motion's own useReducedMotion reads the setting once per mount; this
 * one follows it, so turning Reduce Motion on takes effect on the next move.
 */
export function useMove() {
  const { roles, reducedMotion, places } = useContext(MoveContext);
  usePresses();
  const asked = useSyncExternalStore(
    subscribe,
    () => media()?.matches ?? false,
    () => false,
  );
  const reduced =
    reducedMotion === "always" || (reducedMotion === "user" && asked);
  return { roles, places, reduced };
}
