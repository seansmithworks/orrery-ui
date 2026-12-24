"use client";
import { motion } from "motion/react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createGlide } from "./glide.ts";
import { useMove } from "./MoveRoot.tsx";
import { byKey } from "./press.ts";

export type MoveSharedProps = {
  /** The same id in both places, one mounted at a time. */
  id: string;
  /** Set on the place it returns to: it arrives there on the shareClose spring. */
  home?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * One object with two places on a page. When one copy is replaced by the other, the new one starts exactly where the
 * old one was drawn, at the speed it had, and goes to its own place. Draw both copies in the same proportions: a
 * different size is scaled by height, never squashed. Moved with the keyboard, it is simply in its new place.
 */
export function MoveShared({
  id,
  home = false,
  children,
  className,
}: MoveSharedProps) {
  const { roles, places, reduced } = useMove();
  const element = useRef<HTMLDivElement>(null);
  // Read while rendering, the last moment the other copy is certain to be on the page and in its place.
  const [from] = useState(() => (byKey() ? null : places.read(id)));
  const [glides] = useState(() => ({
    x: createGlide(0),
    y: createGlide(0),
    scale: createGlide(1),
    fade: createGlide(from && reduced ? 0 : 1),
  }));
  const started = useRef(false);

  useLayoutEffect(() => {
    const el = element.current!;
    const { x, y, scale, fade } = glides;
    const spring = home ? roles.shareClose : roles.shareOpen;
    if (from && reduced) {
      fade.go(1, "fade");
    } else if (from) {
      const box = el.getBoundingClientRect();
      if (!started.current) {
        x.put(from.left - box.left);
        y.put(from.top - box.top);
        scale.put(from.height / box.height);
      }
      const { velocity } = from;
      const land = () => el.style.removeProperty("z-index");
      el.style.zIndex = "1";
      x.go(0, spring, { velocity: velocity.x });
      y.go(0, spring, { velocity: velocity.y, onRest: land });
      scale.go(1, spring, {
        velocity: (velocity.scale * from.height) / box.height,
      });
    }
    started.current = true;
    const leave = places.add(id, () => {
      const { left, top, height } = el.getBoundingClientRect();
      return {
        left,
        top,
        height,
        velocity: {
          x: x.velocity(),
          y: y.velocity(),
          scale: scale.velocity(),
        },
      };
    });
    return leave;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it arrives once
  }, []);
  useEffect(
    () => () => {
      for (const glide of Object.values(glides)) glide.stop();
    },
    [glides],
  );

  return (
    <motion.div
      ref={element}
      className={["orr-move-shared", className].filter(Boolean).join(" ")}
      style={{
        x: glides.x.value,
        y: glides.y.value,
        scale: glides.scale.value,
        opacity: glides.fade.value,
        originX: 0,
        originY: 0,
      }}
    >
      {children}
    </motion.div>
  );
}
