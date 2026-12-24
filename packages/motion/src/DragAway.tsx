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
import { beside, focusFirst } from "./focus.ts";
import { createGlide } from "./glide.ts";
import { RowLifeContext } from "./MoveList.tsx";
import { useMove } from "./MoveRoot.tsx";
import { byKey } from "./press.ts";
import { REDUCED_DRAG_OPACITY } from "./roles.ts";

type Kept = false | void;

export type DragAwayProps = {
  /** x: swipe sideways. y: swipe up or down. */
  axis?: "x" | "y";
  /** The one way it may go, start or end of the axis. The other way resists. Default: both. */
  only?: "start" | "end";
  /** The words on the button that does the same job, such as Remove. Dragging is never the only way. */
  actionLabel: string;
  /** What the button acts on, added for screen readers: Remove, Orcas Island. */
  actionTarget?: string;
  /**
   * Take it away. Called once: from then on it is out of sight and out of reach, however long you take, whether it was
   * thrown or its button was pressed. To keep it, return false, or a promise of false (a promise that fails keeps it
   * too), and it comes back.
   */
  onAway: (() => void) | (() => Kept | Promise<Kept>);
  children: ReactNode;
  className?: string;
};

/**
 * Whether a press is on the thing itself. A menu or dialog opened from inside it sends its presses here too: through
 * React when it is mounted elsewhere in the page, and through the page when it is drawn above it from right here.
 */
function isOn(element: Element, target: EventTarget) {
  if (!element.contains(target as Node)) return false;
  const above = (target as Element).closest("[popover], dialog");
  return !above || above.contains(element);
}

/**
 * Something you can throw away. It follows the finger, keeps the finger's speed when let go, and leaves past Iris's
 * own swipe distance or speed; short of that it springs back. Inside a MoveList it calls onAway as it leaves, so the
 * gap closes at once, and if the row is put back later it comes in from the side it left by; anywhere else it calls
 * onAway once it is out of sight, and catching it before then keeps it. By keyboard it goes, or returns, at once.
 *
 * Focus inside it moves on when onAway is called: in a MoveList as if the row were removed, anywhere else to the next
 * control on the page, then the previous. If it comes back and focus has not moved since, it gets it back.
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
  const row = useContext(RowLifeContext);
  const present = row?.staying ?? true;
  const element = useRef<HTMLDivElement>(null);
  const [at] = useState(() => createGlide(0));
  const [fade] = useState(() => createGlide(1));
  const press = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  const leaving = useRef(false);
  /** The call to onAway that took it away. Null while it is here. An answer to any other call is too late to count. */
  const call = useRef<object | null>(null);
  /** The same, for drawing. */
  const [gone, setGone] = useState(false);
  /** Where focus was inside it, and where it went. */
  const lent = useRef<{ from: HTMLElement; to: Element } | null>(null);
  const [side] = useState(() =>
    axis === "x" && !reduced && !byKey() ? (row?.thrown() ?? 0) : 0,
  );
  const placed = useRef(false);
  // A drag, and the wait for onAway's answer, outlive many renders; they read these from the newest one.
  const latest = useRef({ present, onAway, reduced });
  useLayoutEffect(() => {
    latest.current = { present, onAway, reduced };
  });

  const appear = () =>
    fade.go(1, latest.current.reduced ? "fade" : roles.enter);
  /** Back in its place, at full strength. */
  const settle = (velocity?: number) => {
    if (byKey()) {
      at.put(0);
      fade.put(1);
      return;
    }
    if (latest.current.reduced) at.put(0);
    else at.go(0, roles.release, { velocity });
    appear();
  };
  const comeBack = () => {
    leaving.current = false;
    call.current = null;
    setGone(false);
    row?.setThrown(0);
    settle();
  };

  // Back in the list after it was gone: in from the side it was thrown off.
  useLayoutEffect(() => {
    row?.setThrown(0);
    if (!side) return;
    if (!placed.current) at.put(side * element.current!.offsetWidth);
    placed.current = true;
    at.go(0, roles.enter);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it arrives once
  }, []);

  // Put back while it was still on its way out: return from wherever it is, at the speed it has.
  useLayoutEffect(() => {
    if (!present) {
      leaving.current = true;
      press.current?.();
    } else if (leaving.current) comeBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the row's own coming and going
  }, [present]);

  useLayoutEffect(() => {
    if (!gone) {
      if (lent.current && document.activeElement === lent.current.to)
        lent.current.from.focus();
      lent.current = null;
      return;
    }
    // Still here after onAway, so it is not leaving with its row. Hide it until the answer, or until it is removed.
    if (!latest.current.present) return;
    if (byKey()) fade.put(0);
    else fade.go(0, reduced ? "fade" : roles.exit);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a role dialed mid-move applies to the next one
  }, [gone]);

  useEffect(
    () => () => {
      call.current = null;
      press.current?.();
      at.stop();
      fade.stop();
    },
    [at, fade],
  );

  /** Read before onAway, which may take this off the page there and then. Returns what to do about focus after it. */
  const readyFocus = (el: HTMLElement) => {
    const had = document.activeElement;
    const others = !row && el.contains(had) ? beside(el) : [];
    return () => {
      const lost = !el.isConnected && document.activeElement === document.body;
      const from = lost ? had : document.activeElement;
      if (!(from instanceof HTMLElement) || !el.contains(from)) return;
      const to = row
        ? row.heir(from)
        : focusFirst(el.isConnected ? beside(el) : others);
      if (row) to?.focus();
      lent.current = { from, to: to ?? document.body };
    };
  };

  /** direction 0 is the button: it leaves by fading where it is. */
  const goAway = (direction: number, velocity: number) => {
    if (leaving.current) return;
    leaving.current = true;
    // Its button was pressed while a finger still had it.
    press.current?.();
    const el = element.current!;
    const size = axis === "x" ? el.offsetWidth : el.offsetHeight;
    const { reduced } = latest.current;
    if (direction && !reduced)
      at.go(direction * size, roles.release, { velocity });
    const tell = async () => {
      const mine = (call.current = {});
      const passFocus = readyFocus(el);
      const keep = () => {
        // Undone, called again or taken off the page since: this answer is about something that is over.
        if (call.current === mine && latest.current.present) comeBack();
      };
      try {
        const answer = latest.current.onAway();
        if (answer !== false) {
          passFocus();
          setGone(true);
        }
        if ((await answer) === false) keep();
      } catch (error) {
        keep();
        throw error;
      }
    };
    if (row) {
      // The row fades itself, and is told at once so its neighbors can start to move.
      row.setThrown(axis === "x" && !reduced ? direction : 0);
      void tell();
    } else if (byKey()) {
      fade.put(0);
      void tell();
    } else
      fade.go(0, reduced ? "fade" : roles.exit, { onRest: () => void tell() });
  };

  const onPointerDown = (down: ReactPointerEvent<HTMLDivElement>) => {
    if (!isOn(element.current!, down.target)) return;
    if (down.button !== 0 || !down.isPrimary || press.current || !present)
      return;
    if (call.current) return;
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
    /** Reduce Motion made it faint in place of moving it. */
    let faint = false;

    press.current = followFinger(
      down.nativeEvent,
      axis,
      {
        onDone() {
          press.current = null;
        },
        onStart(event) {
          dragged.current = true;
          // Caught before it was gone: it stays, unless it is thrown again.
          if (leaving.current) {
            leaving.current = false;
            appear();
          }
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
          const { reduced } = latest.current;
          at.put(reduced ? 0 : offset);
          if (reduced) {
            const near = allowed(direction)
              ? Math.min(1, Math.abs(offset) / SWIPE_OFFSET_PX)
              : 0;
            fade.put(1 - near * (1 - REDUCED_DRAG_OPACITY));
          } else if (faint) appear();
          faint = reduced;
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
          else settle(velocity);
        },
        onCancel: () => settle(),
      },
      // Pressed while it is still moving: it stops under the finger.
      { catching: Math.abs(at.velocity()) > 0 },
    );
  };

  return (
    <div
      ref={element}
      data-axis={axis}
      inert={gone}
      className={["orr-drag-away", className].filter(Boolean).join(" ")}
      onPointerDownCapture={(event) => {
        // On the way in, because a MoveHandle inside keeps its press to itself. Its click still comes through here.
        // A second finger makes no click, so it does not speak for the first one's.
        if (event.isPrimary && isOn(element.current!, event.target))
          dragged.current = false;
      }}
      onPointerDown={onPointerDown}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        // A drag that ends over a link or button inside is not a press on it.
        if (
          !dragged.current ||
          event.detail === 0 ||
          !isOn(element.current!, event.target)
        )
          return;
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
