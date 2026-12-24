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
import { flushSync } from "react-dom";
import { IconButton } from "../../../kit/button/Button";
import { Menu } from "../../../kit/menu/Menu";
import { followFinger } from "./finger.ts";
import { RowContext, type RowSeat } from "./MoveList.tsx";
import { useMove } from "./MoveRoot.tsx";
import { byKey } from "./press.ts";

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
 * Where to put a row back: next to a neighbor it had when `before` was read, among the rows that are here now. The
 * list may have gained and lost rows since, so a remembered index would be some other place.
 */
function home(id: string, before: readonly string[], now: readonly string[]) {
  const others = now.filter((key) => key !== id);
  const was = before.indexOf(id);
  for (let i = was - 1; i >= 0; i--) {
    const at = others.indexOf(before[i]);
    if (at >= 0) return at + 1;
  }
  for (const key of before.slice(was + 1)) {
    const at = others.indexOf(key);
    if (at >= 0) return at;
  }
  return now.indexOf(id);
}

/**
 * The handle that reorders a row of a MoveList. Drag it, press the arrow keys on it, or press it for a menu, so
 * dragging is never the only way. Each way announces where the row went. Moved with the keyboard, the row is there at
 * once and keeps the lifted look while its handle has focus.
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
  const [carried, setCarried] = useState(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const letGo = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  // The drag outlives many renders; it reads the row's place, and whether to reduce motion, from the newest one.
  const now = useRef({ ...seat, reduced });
  useLayoutEffect(() => {
    now.current = { ...seat, reduced };
  });
  useEffect(() => {
    if (!present) letGo.current?.();
  }, [present]);
  useEffect(() => () => letGo.current?.(), []);

  const step = (to: number, options?: { follow: boolean }) => {
    const { name, index, order, move, announce } = now.current;
    const at = Math.max(0, Math.min(order.length - 1, to));
    if (at === index) return;
    setCarried(byKey());
    move(at, options);
    announce(`${name} moved to ${at + 1} of ${order.length}.`);
  };

  const press = (down: ReactPointerEvent) => {
    // The row may also be a DragAway; this press is not for it.
    down.stopPropagation();
    dragged.current = false;
    setCarried(false);
    if (down.button !== 0 || !down.isPrimary || letGo.current) return;
    const row = now.current.row();
    if (!row) return;
    const before = now.current.order;
    let asked = "";
    let grip = 0;
    const goBack = () => {
      if (now.current.reduced || byKey()) row.settle();
      else row.y.go(0, roles.shift, { onRest: row.land });
    };

    const drop = followFinger(down.nativeEvent, "y", {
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
        row.y.put(now.current.reduced ? 0 : top - seatBox.top);

        // A neighbor gives way once the row's leading edge is past its middle: half a row, however tall each one is.
        const others = [...now.current.list.current!.children].filter(
          (li) => li !== row.li && !li.matches("[inert]"),
        );
        const to = others.filter((li, at) => {
          const box = li.getBoundingClientRect();
          const edge = at < now.current.index ? top : top + seatBox.height;
          return box.top + box.height / 2 < edge;
        }).length;
        // Asked once per place, so a list that refuses is not asked again on every move of the finger.
        const { index, order, move } = now.current;
        const ask = to === index ? "" : JSON.stringify([to, order]);
        // Drawn now: the browser can send the last move and the release together, and the release reads the new place.
        if (ask && ask !== asked) flushSync(() => move(to));
        asked = ask;
        return top;
      },
      onDone() {
        letGo.current = null;
        row.held = false;
        setHeld(false);
      },
      onEnd(velocity) {
        if (now.current.reduced) row.settle();
        else row.y.go(0, roles.release, { velocity, onRest: row.land });
        const { id, name, index, order, announce } = now.current;
        if (index !== home(id, before, order))
          announce(`${name} moved to ${index + 1} of ${order.length}.`);
      },
      onCancel() {
        goBack();
        const { id, name, index, order, move, announce } = now.current;
        const to = home(id, before, order);
        if (index === to) return;
        move(to);
        announce(`${name} is back where it was.`);
      },
    });
    letGo.current = () => {
      const { held, li } = row;
      drop();
      // Only the handle went. A row that is going too goes from where it is.
      if (held && li.isConnected && !li.matches("[inert]")) goBack();
    };
  };

  const arrow = (event: KeyboardEvent) => {
    const to = {
      ArrowUp: seat.index - 1,
      ArrowDown: seat.index + 1,
      Home: 0,
      End: seat.order.length - 1,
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
    ["Move to the bottom", seat.order.length - 1],
  ];

  return (
    <>
      <IconButton
        ref={setButton}
        size="s"
        variant="quiet"
        className="orr-move-handle"
        data-held={held ? "" : undefined}
        data-carried={carried ? "" : undefined}
        aria-label={`Move ${seat.name}`}
        aria-describedby={seat.hintId}
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={press}
        onKeyDown={arrow}
        onBlur={() => setCarried(false)}
        onClick={(event) => {
          // The click that ends a drag is not a press. One with no pointer behind it (detail 0) always is.
          if (!dragged.current || event.detail === 0) setOpen(true);
        }}
      >
        <GripGlyph />
      </IconButton>
      <Menu.Root open={open} onOpenChange={setOpen}>
        <Menu.Popup anchor={button} finalFocus={() => button}>
          {choices.map(([label, to]) => (
            <Menu.Item
              key={label}
              disabled={to < 0 || to >= seat.order.length || to === seat.index}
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
