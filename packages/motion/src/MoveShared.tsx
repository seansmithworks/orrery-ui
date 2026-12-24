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
  // A copy with no height was not drawn (hidden by CSS, a picture that never loaded), so there is nowhere to start.
  const [from] = useState(() => {
    const place = byKey() ? null : places.read(id);
    return place?.height ? place : null;
  });
  const [glides] = useState(() => ({
    x: createGlide(0),
    y: createGlide(0),
    scale: createGlide(1),
    fade: createGlide(from && reduced ? 0 : 1),
  }));
  const started = useRef(false);
  const arrived = useRef(false);

  useLayoutEffect(() => {
    const el = element.current!;
    const { x, y, scale, fade } = glides;
    const spring = home ? roles.shareClose : roles.shareOpen;
    const land = () => {
      arrived.current = true;
      el.style.removeProperty("z-index");
    };
    // This runs again when the page around it is hidden and shown (Suspense, Activity). It only arrives once.
    if (!from || arrived.current || reduced) {
      x.put(0);
      y.put(0);
      scale.put(1);
      if (from && !arrived.current) fade.go(1, "fade", { onRest: land });
      else fade.put(1);
    } else {
      fade.put(1);
      const box = el.getBoundingClientRect();
      // No height yet, such as a picture still loading: nothing to match, so it flies at its own size.
      const size = box.height ? from.height / box.height : 1;
      if (!started.current) {
        x.put(from.left - box.left);
        y.put(from.top - box.top);
        scale.put(size);
      }
      const { velocity } = from;
      el.style.zIndex = "1";
      x.go(0, spring, { velocity: velocity.x });
      y.go(0, spring, { velocity: velocity.y, onRest: land });
      scale.go(1, spring, {
        velocity: velocity.scale * size,
      });
    }
    started.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it arrives once
  }, []);
  // The object shown here can change (Next, in a detail view). The next copy starts from the one shown last.
  useLayoutEffect(() => {
    const el = element.current!;
    const { x, y, scale } = glides;
    return places.add(id, () => {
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
  }, [id, places, glides]);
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
