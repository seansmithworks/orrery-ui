"use client";
import { AnimatePresence, motion, usePresence } from "motion/react";
import {
  Component,
  createContext,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createGlide, type Glide } from "./glide.ts";
import { useMove } from "./MoveRoot.tsx";
import { ENTER_TRAVEL_PX } from "./roles.ts";

/** One mounted row. The li is never transformed, so its box is always the row's true place in the list. */
type RowHandle = {
  li: HTMLLIElement;
  y: Glide;
  /** A finger has it: neighbors move, it stays under the finger. */
  held: boolean;
  /** It has come to rest: drop it back level with its neighbors. */
  land(): void;
};

export type RowSeat = {
  id: string;
  name: string;
  index: number;
  count: number;
  hintId: string;
  row(): RowHandle | undefined;
  list: RefObject<HTMLUListElement | null>;
  move(to: number, options?: { follow?: boolean }): void;
  announce(message: string): void;
};
/** What a MoveHandle needs to know about the row it sits in. Null outside a list that can be reordered. */
export const RowContext = createContext<RowSeat | null>(null);

/** Whether the row around is staying (true) or on its way out (false). Null outside a MoveList. */
export const StayingContext = createContext<boolean | null>(null);

export type MoveListProps<T> = {
  items: readonly T[];
  getKey: (item: T) => string;
  /** What the list is, for screen readers. */
  label: string;
  children: (item: T) => ReactNode;
  /**
   * Makes the list reorderable: put a MoveHandle in each row. Called with the row's key and its new index, during a
   * drag as well as at the end, so reorder `items` right away.
   */
  onMove?: (key: string, to: number) => void;
  /** What a row is called when a move is announced. Needed with onMove. */
  getName?: (item: T) => string;
  className?: string;
};

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const focusables = (el: Element) => [
  ...el.querySelectorAll<HTMLElement>(FOCUSABLE),
];

type Before = {
  tops: Map<string, number>;
  focus: { key: string; nth: number; element: HTMLElement } | null;
};

/** Reads the rows just before React changes the page and again just after, which only a class component can do. */
class Watch extends Component<{
  before: () => Before;
  after: (before: Before) => void;
  children: ReactNode;
}> {
  getSnapshotBeforeUpdate() {
    return this.props.before();
  }
  componentDidUpdate(_props: unknown, _state: unknown, before: Before) {
    this.props.after(before);
  }
  render() {
    return this.props.children;
  }
}

/**
 * A list whose rows arrive, leave and change places. Nothing moves on first load. A leaving row is out of the tab
 * order at once, and if it held focus the same control in the next row takes it, then the previous row, then the list.
 *
 * Rows move by transform on the shift spring and keep their speed when interrupted. Motion's own `layout` prop is not
 * used because it restarts an interrupted move from zero speed.
 *
 * Style the row on `li > div`, the part that moves. Give it the page's fill, so it covers a leaving row as it closes the
 * gap, and draw any line on its end edge, not with `li + li`: a leaving row is still in the page.
 */
export function MoveList<T>({
  items,
  getKey,
  getName,
  label,
  children,
  onMove,
  className,
}: MoveListProps<T>) {
  const { roles, reduced } = useMove();
  const hintId = useId();
  const list = useRef<HTMLUListElement>(null);
  const rows = useRef(new Map<string, RowHandle>());
  const loaded = useRef(false);
  const following = useRef<string | null>(null);
  const [message, setMessage] = useState("");

  const keys = items.map(getKey);
  const order = useRef(keys);
  useLayoutEffect(() => {
    loaded.current = true;
  }, []);

  const tops = (only: (key: string) => boolean) => {
    const at = new Map<string, number>();
    const origin = list.current?.getBoundingClientRect().top ?? 0;
    for (const [key, { li }] of rows.current)
      if (only(key)) at.set(key, li.getBoundingClientRect().top - origin);
    return at;
  };

  const before = (): Before => {
    const element = document.activeElement as HTMLElement | null;
    let focus: Before["focus"] = null;
    if (element && list.current?.contains(element))
      for (const [key, { li }] of rows.current)
        if (li.contains(element))
          focus = { key, nth: focusables(li).indexOf(element), element };
    return { tops: tops(() => true), focus };
  };

  const after = (was: Before) => {
    const here = new Set(keys);
    for (const [key, { li }] of rows.current) {
      // A leaving row steps out of the flow so the gap can close under it. Under reduced motion it keeps its place
      // until it has faded: the gap closes in one step, and must not close on top of words still on screen.
      const out = !here.has(key) && !reduced;
      if (out && li.style.position !== "absolute")
        Object.assign(li.style, {
          position: "absolute",
          insetInline: "0",
          top: `${was.tops.get(key) ?? 0}px`,
          zIndex: "-1",
        });
      else if (!out && li.style.position)
        for (const prop of ["position", "inset-inline", "top", "z-index"])
          li.style.removeProperty(prop);
    }
    const now = tops((key) => here.has(key));
    for (const [key, top] of now) {
      const row = rows.current.get(key)!;
      const by = (was.tops.get(key) ?? top) - top;
      if (Math.abs(by) < 0.01) continue;
      if (reduced) row.y.put(0);
      else if (row.held) row.y.put(row.y.value.get() + by);
      else row.y.rebase(by, 0, roles.shift, { onRest: row.land });
    }
    if (was.focus) keepFocus(was.focus, here);
    if (following.current) {
      rows.current
        .get(following.current)
        ?.li.scrollIntoView({ block: "nearest" });
      following.current = null;
    }
    order.current = keys;
  };

  const keepFocus = (
    { key, nth, element }: NonNullable<Before["focus"]>,
    here: Set<string>,
  ) => {
    const active = document.activeElement;
    // Something else already took it, such as a dialog the same click opened.
    if (active && active !== document.body && active !== element) return;
    if (here.has(key)) {
      // React moves a reordered row by taking it out of the page and putting it back, which can drop focus.
      if (active !== element && element.isConnected)
        element.focus({ preventScroll: true });
      return;
    }
    const at = order.current.indexOf(key);
    const heir =
      order.current.slice(at + 1).find((k) => here.has(k)) ??
      order.current
        .slice(0, Math.max(at, 0))
        .reverse()
        .find((k) => here.has(k));
    const li = heir === undefined ? null : rows.current.get(heir)?.li;
    const controls = li ? focusables(li) : [];
    (controls[Math.min(nth, controls.length - 1)] ?? list.current)?.focus();
  };

  const seat = (item: T, index: number): RowSeat | null => {
    if (!onMove) return null;
    const id = keys[index];
    return {
      id,
      name: getName?.(item) ?? id,
      index,
      count: keys.length,
      hintId,
      row: () => rows.current.get(id),
      list,
      move(to, options) {
        if (options?.follow) following.current = id;
        onMove(id, to);
      },
      announce: setMessage,
    };
  };

  const register = useCallback((key: string, row: RowHandle) => {
    rows.current.set(key, row);
    return () => {
      if (rows.current.get(key) === row) rows.current.delete(key);
    };
  }, []);

  return (
    <>
      <Watch before={before} after={after}>
        <ul
          ref={list}
          aria-label={label}
          tabIndex={-1}
          className={["orr-move-list", className].filter(Boolean).join(" ")}
        >
          <AnimatePresence initial={false}>
            {items.map((item, index) => (
              <Row
                key={keys[index]}
                id={keys[index]}
                loaded={loaded}
                register={register}
              >
                <RowContext value={seat(item, index)}>
                  {children(item)}
                </RowContext>
              </Row>
            ))}
          </AnimatePresence>
        </ul>
      </Watch>
      {onMove && (
        <>
          <span id={hintId} hidden>
            Press the up and down arrow keys to move it, or Enter for a menu.
          </span>
          <span role="status" className="orr-move-status">
            {message}
          </span>
        </>
      )}
    </>
  );
}

function Row({
  id,
  loaded,
  register,
  children,
}: {
  id: string;
  loaded: RefObject<boolean>;
  register: (key: string, row: RowHandle) => () => void;
  children: ReactNode;
}) {
  const { roles, reduced } = useMove();
  const [present, remove] = usePresence();
  const li = useRef<HTMLLIElement>(null);
  const [fade] = useState(() => createGlide(loaded.current ? 0 : 1));
  const [y] = useState(() =>
    createGlide(loaded.current && !reduced ? ENTER_TRAVEL_PX : 0),
  );

  useLayoutEffect(() => {
    const el = li.current!;
    const land = () => delete el.dataset.lifted;
    return register(id, { li: el, y, held: false, land });
  }, [register, id, y]);
  useLayoutEffect(() => {
    if (present) {
      fade.go(1, reduced ? "fade" : roles.enter);
      y.go(0, roles.enter);
    } else fade.go(0, reduced ? "fade" : roles.exit, { onRest: remove });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a role dialed mid-move applies to the next one
  }, [present]);
  useLayoutEffect(
    () => () => {
      fade.stop();
      y.stop();
    },
    [fade, y],
  );

  return (
    <li ref={li} inert={!present}>
      <motion.div style={{ y: y.value, opacity: fade.value }}>
        <StayingContext value={present}>{children}</StayingContext>
      </motion.div>
    </li>
  );
}
