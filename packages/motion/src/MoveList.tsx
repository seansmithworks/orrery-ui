"use client";
import {
  AnimatePresence,
  motion,
  usePresence,
  useTransform,
} from "motion/react";
import {
  Component,
  createContext,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { focusables } from "./focus.ts";
import { createGlide, type Glide } from "./glide.ts";
import { useMove } from "./MoveRoot.tsx";
import { byKey, onNextPress } from "./press.ts";

/** One mounted row. The li is never transformed, so its box is always the row's true place in the list. */
type RowHandle = {
  li: HTMLLIElement;
  y: Glide;
  /** A finger has it: neighbors move, it stays under the finger. */
  held: boolean;
  /** It has come to rest: drop it back level with its neighbors. */
  land(): void;
  /** Put it to rest in its place now. */
  settle(): void;
};

export type RowSeat = {
  id: string;
  name: string;
  index: number;
  /** Every row's id, in order. */
  order: readonly string[];
  hintId: string;
  row(): RowHandle | undefined;
  list: RefObject<HTMLUListElement | null>;
  /** follow: scroll to it once it has moved. */
  move(to: number, options?: { follow?: boolean }): void;
  announce(message: string): void;
};
/** What a MoveHandle needs to know about the row it sits in. Null outside a list that can be reordered. */
export const RowContext = createContext<RowSeat | null>(null);

/** What a DragAway needs to know about the row it is. Null outside a MoveList. */
export type RowLife = {
  /** False while the row is on its way out. */
  staying: boolean;
  /** The side it was thrown off, -1 or 1, kept while it is gone so that it can come back the same way. */
  thrown(): number;
  setThrown(side: number): void;
  /** The row is still in the list but out of sight: where focus goes from `element`, as if the row had been removed. */
  heir(element: Element): HTMLElement | null;
};
export const RowLifeContext = createContext<RowLife | null>(null);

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
 * A row added, moved or removed with the keyboard is in its new place at once, and one that was added carries a still
 * mark (data-landed) until the next press. With a pointer, a row shows only once the gap for it is half open, and is
 * gone by the time the gap is half closed, so no row is ever seen cut in half by its neighbor.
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
  const [thrown] = useState(() => new Map<string, number>());
  const following = useRef<string | null>(null);
  // Counted, so that the same words twice running are new words in the page and are read out twice.
  const [message, setMessage] = useState({ words: "", nth: 0 });
  const announce = useCallback(
    (words: string) => setMessage(({ nth }) => ({ words, nth: nth + 1 })),
    [],
  );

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
    const still = byKey();
    for (const [key, { li }] of rows.current) {
      // A leaving row steps out of the flow so the gap can close under it. Under reduced motion it keeps its place
      // until it has faded: the gap closes in one step, and must not close on top of words still on screen.
      const out = !here.has(key) && (!reduced || still);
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
      if (row.held && !reduced) row.y.put(row.y.value.get() + by);
      else if (row.held) row.y.put(0);
      else if (reduced || still) row.settle();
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
    heirOf(key, nth, (other) => here.has(other))?.focus();
  };

  /** The same control in the next row that has any, then in the previous one, then the list. */
  const heirOf = useCallback(
    (key: string, nth: number, here: (other: string) => boolean) => {
      const at = order.current.indexOf(key);
      for (const other of [
        ...order.current.slice(at + 1),
        ...order.current.slice(0, Math.max(at, 0)).reverse(),
      ]) {
        const li = here(other) ? rows.current.get(other)?.li : undefined;
        const controls = li ? focusables(li) : [];
        if (controls.length)
          // -1 is something Tab does not stop at, such as an item of an open menu.
          return controls[Math.min(Math.max(nth, 0), controls.length - 1)];
      }
      return list.current;
    },
    [],
  );
  const heir = useCallback(
    (key: string, element: Element) => {
      const li = rows.current.get(key)?.li;
      // The whole list went with it.
      if (!li) return null;
      const nth = focusables(li).indexOf(element as HTMLElement);
      return heirOf(key, nth, (other) => other !== key);
    },
    [heirOf],
  );

  const seat = (item: T, index: number): RowSeat | null => {
    if (!onMove) return null;
    const id = keys[index];
    return {
      id,
      name: getName?.(item) ?? id,
      index,
      order: keys,
      hintId,
      row: () => rows.current.get(id),
      list,
      move(to, options) {
        if (options?.follow) following.current = id;
        onMove(id, to);
      },
      announce,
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
                thrown={thrown}
                heir={heir}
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
            <span key={message.nth}>{message.words}</span>
          </span>
        </>
      )}
    </>
  );
}

function Row({
  id,
  loaded,
  thrown,
  heir,
  register,
  children,
}: {
  id: string;
  loaded: RefObject<boolean>;
  thrown: Map<string, number>;
  heir: (key: string, element: Element) => HTMLElement | null;
  register: (key: string, row: RowHandle) => () => void;
  children: ReactNode;
}) {
  const { roles, reduced } = useMove();
  const [present, remove] = usePresence();
  const li = useRef<HTMLLIElement>(null);
  const [arriving] = useState(() => loaded.current);
  // One that was thrown off sideways comes back sideways, and only that way.
  const [rises] = useState(() => arriving && !reduced && !thrown.has(id));
  const placed = useRef(false);
  const leaving = useRef(false);
  const [fade] = useState(() => createGlide(arriving ? 0 : 1));
  const [y] = useState(() => createGlide(0));
  // The first half of the glide is the gap opening, so the row is not drawn yet. With no gap to wait for, it is.
  const waits = useRef(!reduced);
  const opacity = useTransform(fade.value, (at) =>
    waits.current ? Math.max(0, 2 * at - 1) : at,
  );

  useLayoutEffect(() => {
    const el = li.current!;
    const land = () => delete el.dataset.lifted;
    const settle = () => {
      y.put(0);
      land();
    };
    return register(id, { li: el, y, held: false, land, settle });
  }, [register, id, y]);
  useLayoutEffect(() => {
    const el = li.current!;
    const wasLeaving = leaving.current;
    leaving.current = !present;
    // Taken away under a finger, then put back: nothing has it now.
    if (present && wasLeaving) delete el.dataset.lifted;
    if (byKey()) {
      fade.put(present ? 1 : 0);
      y.put(0);
      placed.current = true;
      if (!present) {
        // AnimatePresence only knows the row is leaving once this commit is over. This is still before it is painted.
        queueMicrotask(() => leaving.current && remove());
        return undefined;
      }
      // Not the rows a list opens with.
      if (!arriving && !wasLeaving) return undefined;
      el.dataset.landed = "";
      return onNextPress(() => delete el.dataset.landed);
    }
    waits.current = !reduced;
    if (present) {
      if (rises && !placed.current)
        y.put(
          parseFloat(
            getComputedStyle(el).getPropertyValue("--orr-move-enter-travel"),
          ) || 0,
        );
      placed.current = true;
      fade.go(1, reduced ? "fade" : roles.enter);
      y.go(0, roles.enter);
    } else fade.go(0, reduced ? "fade" : roles.exit, { onRest: remove });
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a role dialed mid-move applies to the next one
  }, [present]);
  useLayoutEffect(
    () => () => {
      fade.stop();
      y.stop();
    },
    [fade, y],
  );

  const life = useMemo<RowLife>(
    () => ({
      staying: present,
      thrown: () => thrown.get(id) ?? 0,
      setThrown: (side) =>
        side ? void thrown.set(id, side) : void thrown.delete(id),
      heir: (element) => heir(id, element),
    }),
    [present, thrown, heir, id],
  );
  return (
    <li ref={li} inert={!present}>
      <motion.div style={{ y: y.value, opacity }}>
        <RowLifeContext value={life}>{children}</RowLifeContext>
      </motion.div>
    </li>
  );
}
