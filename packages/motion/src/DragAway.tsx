"use client";
import { rubberBand } from "@ui-sdk/react/gesture";
import { motion } from "motion/react";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Button } from "../../../kit/button/Button";
import { SWIPE_OFFSET_PX, SWIPE_VELOCITY_PX_S } from "../../../src/motion.ts";
import { followFinger } from "./finger.ts";
import { createGlide } from "./glide.ts";
import { StayingContext } from "./MoveList.tsx";
import { useMove } from "./MoveRoot.tsx";
import { REDUCED_DRAG_OPACITY } from "./roles.ts";

export type DragAwayProps = {
  /** x: swipe sideways. y: swipe up or down. */
  axis?: "x" | "y";
  /** The one way it may go, start or end of the axis. The other way resists. Default: both. */
  only?: "start" | "end";
  /** The words on the button that does the same job, such as Remove. Dragging is never the only way. */
  actionLabel: string;
  /** What the button acts on, added for screen readers: Remove, Orcas Island. */
  actionTarget?: string;
  onAway: () => void;
  children: ReactNode;
  className?: string;
};

/**
 * Something you can throw away. It follows the finger, keeps the finger's speed when let go, and leaves past Iris's
 * own swipe distance or speed; short of that it springs back. Inside a MoveList it calls onAway as it leaves, so the
 * gap closes at once; anywhere else it calls onAway once it is out of sight. If onAway leaves it in place, it returns.
 */
export function DragAway({
  axis = "x",
  only,
  actionLabel,
  actionTarget,
  onAway,
  children,
  className,
}: DragAwayProps) {
  const { roles, reduced } = useMove();
  const staying = useContext(StayingContext);
  const present = staying ?? true;
  const element = useRef<HTMLDivElement>(null);
  const [at] = useState(() => createGlide(0));
  const [fade] = useState(() => createGlide(1));
  const press = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  const leaving = useRef(false);
  const kept = useRef<number | undefined>(undefined);
  const latest = useRef({ present, onAway });
  useLayoutEffect(() => {
    latest.current = { present, onAway };
  });

  const comeBack = () => {
    if (!latest.current.present) return;
    leaving.current = false;
    at.go(0, roles.release);
    fade.go(1, reduced ? "fade" : roles.enter);
  };

  // Put back while it was still on its way out: return from wherever it is, at the speed it has.
  useLayoutEffect(() => {
    if (!present) {
      leaving.current = true;
      press.current?.();
    } else if (leaving.current) comeBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the row's own coming and going
  }, [present]);

  useEffect(
    () => () => {
      clearTimeout(kept.current);
      press.current?.();
      at.stop();
      fade.stop();
    },
    [at, fade],
  );

  /** direction 0 is the button: it leaves by fading where it is. */
  const goAway = (direction: number, velocity: number) => {
    leaving.current = true;
    const el = element.current!;
    const size = axis === "x" ? el.offsetWidth : el.offsetHeight;
    if (direction && !reduced)
      at.go(direction * size, roles.release, { velocity });
    const tell = () => {
      latest.current.onAway();
      // Still here once React has caught up: the product kept it.
      kept.current = window.setTimeout(comeBack);
    };
    // In a MoveList the row fades itself, and is told at once so its neighbors can start to move.
    if (staying !== null) tell();
    else fade.go(0, reduced ? "fade" : roles.exit, { onRest: tell });
  };

  const onPointerDown = (down: ReactPointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (down.button !== 0 || !down.isPrimary || press.current || !present)
      return;
    const from = down.target as Element;
    if (from.closest("input, textarea, select, [contenteditable]")) return;
    const el = element.current!;
    const size = axis === "x" ? el.offsetWidth : el.offsetHeight;
    const forward =
      axis === "x" && getComputedStyle(el).direction === "rtl" ? -1 : 1;
    const allowed = (direction: number) =>
      only === undefined || direction === (only === "end" ? forward : -forward);
    let grip = 0;
    let offset = 0;

    press.current = followFinger(
      down.nativeEvent,
      axis,
      {
        onDone() {
          press.current = null;
        },
        onStart(event) {
          dragged.current = true;
          at.put(at.value.get());
          grip =
            (axis === "x" ? event.clientX : event.clientY) - at.value.get();
        },
        onMove(point) {
          const raw = point[axis] - grip;
          const direction = Math.sign(raw);
          const free = allowed(direction) ? size : 0;
          const past = Math.max(0, Math.abs(raw) - free);
          offset =
            direction *
            (Math.min(Math.abs(raw), free) + rubberBand(past, size));
          if (!reduced) at.put(offset);
          else {
            const near = allowed(direction)
              ? Math.min(1, Math.abs(offset) / SWIPE_OFFSET_PX)
              : 0;
            fade.put(1 - near * (1 - REDUCED_DRAG_OPACITY));
          }
          return offset;
        },
        onEnd(velocity) {
          const direction = Math.sign(offset);
          const outward = velocity * direction;
          const thrown = outward >= SWIPE_VELOCITY_PX_S;
          const far =
            Math.abs(offset) >= SWIPE_OFFSET_PX &&
            outward > -SWIPE_VELOCITY_PX_S;
          if (direction && allowed(direction) && (thrown || far))
            goAway(direction, velocity);
          else if (reduced) fade.go(1, "fade");
          else at.go(0, roles.release, { velocity });
        },
        onCancel() {
          if (reduced) fade.go(1, "fade");
          else at.go(0, roles.release);
        },
      },
      // Pressed while it is still moving: it stops under the finger.
      { catching: Math.abs(at.velocity()) > 0 },
    );
  };

  return (
    <div
      ref={element}
      data-axis={axis}
      className={["orr-drag-away", className].filter(Boolean).join(" ")}
      onPointerDown={onPointerDown}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        // A drag that ends over a link or button inside is not a press on it.
        if (!dragged.current || event.detail === 0) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <motion.div
        className="orr-drag-away__body"
        style={{ [axis]: at.value, opacity: fade.value }}
      >
        <div className="orr-drag-away__content">{children}</div>
        <Button size="s" variant="quiet" onClick={() => goAway(0, 0)}>
          {actionLabel}
          {actionTarget !== undefined && (
            <span className="orr-move-status"> {actionTarget}</span>
          )}
        </Button>
      </motion.div>
    </div>
  );
}
