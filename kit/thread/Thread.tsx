"use client";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { IconButton } from "../button/Button";
import { cx } from "../cx";

type WithClass<P> = Omit<P, "className"> & { className?: string };

export type ThreadRootProps = WithClass<
  Omit<ComponentProps<"div">, "aria-label">
> & {
  /** Names the log. */
  "aria-label"?: string;
  /**
   * What stays in view after the person sends. end: the newest words. question: their message moves near the top and the
   * answer fills in below it, so a long one is read from its start; an arrow shows while the end is out of view.
   */
  follow?: "end" | "question";
};

// Within this many pixels of the end counts as reading the latest message, so the thread keeps following it.
const PINNED_WITHIN = 32;

/**
 * The conversation: a scrolling log of Messages and Days. It opens at the latest message and follows new content
 * while the person is at the end; once they scroll up to read, it stays where they are, until they send a message
 * of their own. With follow="question" that message moves near the top, and the answer fills in below it without moving.
 * New messages are announced politely (role="log"). When a button in it goes away with its own press (Retry), the log
 * takes the focus.
 */
function Root({
  className,
  children,
  "aria-label": ariaLabel = "Conversation",
  follow = "end",
  onScroll,
  onFocus,
  onBlur,
  ref,
  ...props
}: ThreadRootProps) {
  const scroller = useRef<HTMLDivElement>(null);
  // The log itself, for a caller that scrolls it. Attached once: a ref that scrolls would do so on every render.
  useImperativeHandle(ref, () => scroller.current!, []);
  const list = useRef<HTMLDivElement>(null);
  // What the thread keeps in place as its content or its box changes. null: the person scrolled away, so nothing.
  const hold = useRef<"end" | "question" | null>("end");
  // What in the thread holds focus. React sends no blur for an element it removes, so it stays here once it is gone.
  const held = useRef<Element | null>(null);

  // follow="question" only: the message last sent, where the log stands with it near the top, and the empty room under
  // the answer that lets it stand there while the answer is short.
  const asked = useRef<Element | null>(null);
  const mark = useRef<number | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const endInView = useRef(true);
  const boxHeight = useRef(0);

  const toEnd = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const showArrow = (show: boolean) => {
    setAway(show);
    if (!show && arrow.current?.contains(document.activeElement))
      scroller.current?.focus({ preventScroll: true });
  };

  /** Measures the question's place, and makes the room it needs: less with each word, then none. */
  const makeRoom = () => {
    const el = scroller.current!;
    if (!room.current || !asked.current?.isConnected) {
      mark.current = null;
      if (room.current) room.current.style.height = "";
      return;
    }
    const top = el.getBoundingClientRect().top + el.clientTop - el.scrollTop;
    const question = asked.current.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(list.current!).paddingTop) || 0;
    // One taller than half the log ends at its middle instead, so the answer's start is in view.
    mark.current = Math.max(
      0,
      question.top - top - gap,
      question.bottom - top - el.clientHeight / 2,
    );
    const end = list.current!.getBoundingClientRect().bottom - top;
    room.current.style.height = `${Math.max(0, mark.current + el.clientHeight - end)}px`;
  };

  /** Reads whether the last words are in view. */
  const look = () => {
    const el = scroller.current!;
    const empty = room.current?.offsetHeight ?? 0;
    endInView.current =
      el.scrollHeight - empty - el.scrollTop - el.clientHeight <= PINNED_WITHIN;
    if (room.current) showArrow(!endInView.current);
  };

  /** After a scroll: what the log came to rest on is held from here. */
  const settle = () => {
    const el = scroller.current!;
    look();
    if (mark.current !== null && Math.abs(el.scrollTop - mark.current) <= 1)
      hold.current = "question";
    // Off the question while there is still room under it is neither place: the person scrolled away.
    else if (endInView.current && !room.current?.offsetHeight)
      hold.current = "end";
    else hold.current = null;
  };

  useLayoutEffect(toEnd, []);

  useEffect(() => {
    const el = list.current;
    const box = scroller.current;
    if (!el || !box) return;
    // Content grows (a streamed word, a new message, an image loading), or the box does or shrinks (a phone's keyboard,
    // the composer over it): what is held stays in place, and someone at the end stays there.
    const resize = new ResizeObserver(() => {
      const shrank = box.clientHeight < boxHeight.current;
      boxHeight.current = box.clientHeight;
      makeRoom();
      if (hold.current === "end" || (shrank && endInView.current)) toEnd();
      else if (hold.current === "question" && mark.current !== null)
        box.scrollTop = mark.current;
      look();
    });
    resize.observe(el);
    resize.observe(box);
    const added = new MutationObserver((records) => {
      const sent = records
        .filter((r) => r.target === el)
        .flatMap((r) => [...r.addedNodes])
        .filter(
          (n): n is HTMLElement =>
            n instanceof HTMLElement &&
            n.matches('.orr-message[data-role="user"]'),
        );
      // The person sent a message: to it, or back to the end, whatever they were reading.
      if (sent.length && room.current) {
        asked.current = sent.at(-1)!;
        makeRoom();
        box.scrollTop = mark.current ?? box.scrollHeight;
        settle();
      } else if (sent.length) {
        hold.current = "end";
        toEnd();
      }
      // The focused button went with its press, so focus fell to the top of the page. Anything else means the caller
      // already moved it.
      if (held.current && !held.current.isConnected) {
        held.current = null;
        const active = el.ownerDocument.activeElement;
        if (active === null || active === el.ownerDocument.body)
          scroller.current?.focus({ preventScroll: true });
      }
    });
    added.observe(el, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      added.disconnect();
    };
  }, []);

  return (
    // Component class first: the kit baseline keys each element by its first orr- class.
    // Focusable, so the log scrolls from the keyboard even when it holds no button.
    <div
      tabIndex={0}
      {...props}
      ref={scroller}
      role="log"
      aria-live="polite"
      aria-label={props["aria-labelledby"] ? undefined : ariaLabel}
      className={cx("orr-thread", className)}
      onFocus={(event) => {
        held.current = event.target;
        onFocus?.(event);
      }}
      onBlur={(event) => {
        held.current = null;
        onBlur?.(event);
      }}
      onScroll={(event) => {
        settle();
        onScroll?.(event);
      }}
    >
      <div ref={list} className="orr-thread__list">
        {children}
      </div>
      {follow === "question" && (
        <>
          <div ref={room} />
          {/* In the log, so it stays over its last lines; aria-live off, so the log never announces it. */}
          <div
            ref={arrow}
            className="orr-thread__end"
            data-shown={away ? "" : undefined}
            aria-live="off"
          >
            <IconButton
              size="s"
              icon="arrow-down"
              aria-label="Go to the end"
              onClick={() => {
                toEnd();
                settle();
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}

export type ThreadDayProps = WithClass<
  Omit<ComponentProps<"div">, "children">
> & {
  /** The day in words: Today, Yesterday, Monday 14 December. */
  children: string;
  /** The day as a machine date, 2026-12-14, for the <time> it renders. */
  dateTime?: string;
};

/** A day between messages: its name, centered on a hairline. */
function Day({ children, dateTime, className, ...props }: ThreadDayProps) {
  return (
    <div {...props} className={cx("orr-thread__day", className)}>
      <time dateTime={dateTime}>{children}</time>
    </div>
  );
}

/**
 * Thread: the scrolling conversation Messages sit in, with Days between them. Styles: kit.css (.orr-thread).
 *
 * ```tsx
 * <Thread.Root>
 *   <Thread.Day dateTime="2026-12-19">Today</Thread.Day>
 *   {messages.map((m) => <Message key={m.id} role={m.role}>{m.text}</Message>)}
 * </Thread.Root>
 * ```
 */
export const Thread = { Root, Day };
