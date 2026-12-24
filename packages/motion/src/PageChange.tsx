"use client";
import {
  addTransitionType,
  Component,
  createRef,
  startTransition,
  useContext,
  useId,
  useMemo,
  ViewTransition,
  type ReactNode,
} from "react";
import { MoveContext } from "./MoveRoot.tsx";
import { createPlaces } from "./places.ts";
import { byKey, usePresses } from "./press.ts";

export type PageChangeProps = {
  /** Which page this is, such as the route. A new id is a new page. */
  id: string;
  children: ReactNode;
  className?: string;
};

/**
 * Changes the page with the dissolve. From the keyboard, or without view transitions, the page changes at once. Either
 * way the old page stays until the new one has loaded, if the Suspense around both is outside the PageChange.
 */
export function changePage(update: () => void) {
  const still = byKey();
  // React holds the next page back until the dissolve that is running ends. A key press does not wait for it.
  if (still) document.activeViewTransition?.skipTransition();
  startTransition(() => {
    // page.css draws nothing for the still one.
    addTransitionType(still ? "orr-page-still" : "orr-page");
    update();
  });
}

/**
 * Where a product's pages go. Between two ids the old page dissolves into the new one, in place; nothing slides. A
 * second change during a dissolve waits for it, then dissolves in turn: a fade has no speed to carry, and cutting it
 * short would jump. Presses reach the new page from the first frame.
 *
 * If focus was in the old page it moves to the new one, unless the new page already placed it. Needs page.css.
 */
export function PageChange({ id, children, className }: PageChangeProps) {
  const name = `orr-page${useId()}`;
  const move = useContext(MoveContext);
  usePresses();
  // A shared object does not fly from one page to the next: each page has its own places.
  // They last as long as the page does, however often the root is drawn again.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new page, new places
  const places = useMemo(createPlaces, [id]);
  const own = useMemo(() => ({ ...move, places }), [move, places]);
  return (
    <Turn id={id} name={name} className={className}>
      <MoveContext value={own}>{children}</MoveContext>
    </Turn>
  );
}

type Leaving = { top: number; focused: boolean } | null;

class Turn extends Component<PageChangeProps & { name: string }> {
  page = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(was: PageChangeProps): Leaving {
    const page = this.page.current;
    if (was.id === this.props.id || !page) return null;
    return {
      top: page.getBoundingClientRect().top,
      focused: page.contains(document.activeElement),
    };
  }

  componentDidUpdate(_props: unknown, _state: unknown, old: Leaving) {
    const page = this.page.current;
    if (!old || !page) return;
    // The new page may start at another scroll position. The old picture is held where it was, so it only fades.
    const shift = old.top - page.getBoundingClientRect().top;
    document.documentElement.style.setProperty("--orr-page-from", `${shift}px`);
    const active = document.activeElement;
    if (old.focused && (!active || active === document.body))
      page.focus({ preventScroll: true });
  }

  componentWillUnmount() {
    document.documentElement.style.removeProperty("--orr-page-from");
  }

  render() {
    const { id, name, className, children } = this.props;
    return (
      <ViewTransition key={id} name={name} default="none" share="orr-page">
        <div
          ref={this.page}
          tabIndex={-1}
          className={["orr-page-change", className].filter(Boolean).join(" ")}
        >
          {children}
        </div>
      </ViewTransition>
    );
  }
}
