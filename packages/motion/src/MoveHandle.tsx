"use client";
import { rubberBand } from "@ui-sdk/react/gesture";
import { useIsPresent } from "motion/react";
import {
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { IconButton } from "../../../kit/button/Button";
import { Menu } from "../../../kit/menu/Menu";
import { followFinger } from "./finger.ts";
import { RowContext, type RowSeat } from "./MoveList.tsx";
import { useMove } from "./MoveRoot.tsx";

function GripGlyph() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      {[5, 10, 15].flatMap((cy) =>
        [7.5, 12.5].map((cx) => (
          <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r="1.25" />
        )),
      )}
    </svg>
  );
}

/**
 * The handle that reorders a row of a MoveList. Drag it, press the arrow keys on it, or press it for a menu, so
 * dragging is never the only way. Each way announces where the row went.
 */
export function MoveHandle() {
  const seat = use(RowContext);
  if (!seat)
    throw new Error("MoveHandle goes in a row of a MoveList with onMove.");
  return <Handle seat={seat} />;
}

function Handle({ seat }: { seat: RowSeat }) {
  const { roles, reduced } = useMove();
  const present = useIsPresent();
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const letGo = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  // The drag outlives many renders; it reads the row's place from the newest one.
  const now = useRef(seat);
  useLayoutEffect(() => {
    now.current = seat;
  });
  useEffect(() => {
    if (!present) letGo.current?.();
  }, [present]);
  useEffect(() => () => letGo.current?.(), []);

  const step = (to: number, options?: { follow: boolean }) => {
    const { name, index, count, move, announce } = now.current;
    const at = Math.max(0, Math.min(count - 1, to));
    if (at === index) return;
    move(at, options);
    announce(`${name} moved to ${at + 1} of ${count}.`);
  };

  const press = (down: ReactPointerEvent) => {
    // The row may also be a DragAway; this press is not for it.
    down.stopPropagation();
    dragged.current = false;
    if (down.button !== 0 || !down.isPrimary || letGo.current) return;
    const row = now.current.row();
    if (!row) return;
    const origin = now.current.index;
    let asked = origin;
    let grip = 0;

    letGo.current = followFinger(down.nativeEvent, "y", {
      onStart(event) {
        const top = row.li.getBoundingClientRect().top + row.y.value.get();
        grip = event.clientY - top;
        row.held = true;
        row.li.dataset.lifted = "";
        row.y.put(row.y.value.get());
        dragged.current = true;
        setHeld(true);
      },
      onMove({ y }) {
        const seatBox = row.li.getBoundingClientRect();
        const listBox = now.current.list.current!.getBoundingClientRect();
        const floor = listBox.bottom - seatBox.height;
        let top = y - grip;
        if (top < listBox.top)
          top = listBox.top - rubberBand(listBox.top - top, seatBox.height);
        else if (top > floor)
          top = floor + rubberBand(top - floor, seatBox.height);
        // Under reduced motion the row does not follow: it steps from place to place as the finger passes them.
        if (!reduced) row.y.put(top - seatBox.top);

        // A neighbor gives way once the row's leading edge is past its middle: half a row, however tall each one is.
        const others = [...now.current.list.current!.children].filter(
          (li) => li !== row.li && !li.matches("[inert]"),
        );
        const to = others.filter((li, at) => {
          const box = li.getBoundingClientRect();
          const edge = at < now.current.index ? top : top + seatBox.height;
          return box.top + box.height / 2 < edge;
        }).length;
        if (to !== now.current.index && to !== asked) now.current.move(to);
        asked = to;
        return top;
      },
      onDone() {
        letGo.current = null;
        row.held = false;
        setHeld(false);
      },
      onEnd(velocity) {
        if (reduced) row.land();
        else row.y.go(0, roles.release, { velocity, onRest: row.land });
        const { name, index, count, announce } = now.current;
        if (index !== origin)
          announce(`${name} moved to ${index + 1} of ${count}.`);
      },
      onCancel() {
        if (reduced) row.land();
        else row.y.go(0, roles.shift, { onRest: row.land });
        const { name, index, move, announce } = now.current;
        if (index === origin) return;
        move(origin);
        announce(`${name} is back where it was.`);
      },
    });
  };

  const arrow = (event: KeyboardEvent) => {
    const to = {
      ArrowUp: seat.index - 1,
      ArrowDown: seat.index + 1,
      Home: 0,
      End: seat.count - 1,
    }[event.key];
    if (to === undefined || event.altKey || event.ctrlKey || event.metaKey)
      return;
    event.preventDefault();
    step(to, { follow: true });
  };

  const choices: Array<[string, number]> = [
    ["Move up", seat.index - 1],
    ["Move down", seat.index + 1],
    ["Move to the top", 0],
    ["Move to the bottom", seat.count - 1],
  ];

  return (
    <>
      <IconButton
        ref={setButton}
        size="s"
        variant="quiet"
        className="orr-move-handle"
        data-held={held ? "" : undefined}
        aria-label={`Move ${seat.name}`}
        aria-describedby={seat.hintId}
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={press}
        onKeyDown={arrow}
        onClick={() => {
          if (!dragged.current) setOpen(true);
        }}
      >
        <GripGlyph />
      </IconButton>
      <Menu.Root open={open} onOpenChange={setOpen}>
        <Menu.Popup anchor={button} finalFocus={() => button}>
          {choices.map(([label, to]) => (
            <Menu.Item
              key={label}
              disabled={to < 0 || to >= seat.count || to === seat.index}
              onSelect={() => step(to, { follow: true })}
            >
              {label}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu.Root>
    </>
  );
}
