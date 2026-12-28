"use client";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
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
  /**
   * With follow="question": an element the arrow is drawn in, outside the log, so it is never over the words. null draws
   * none until there is one. Without it the arrow sits over the log's last line.
   */
  endIn?: HTMLElement | null;
};

const messagesIn = (list: Element) =>
  [...list.children].filter((n) => n.matches(".orr-message"));
const isOwn = (message: Element) => message.matches('[data-role="user"]');
/** Whether a reply after this message is finished. */
const answered = (messages: Element[], message: Element) =>
  messages
    .slice(messages.indexOf(message) + 1)
    .some((m) => !m.matches('[data-status="streaming"]'));

/** What a change of the messages means for the one that was asked, and for the person who reads. */
type Change =
  | { sent: Element }
  /** Another conversation, or the first messages of one. */
  | { opened: true }
  /** Ids swapped, older messages above, a reply: nobody moves. `asked` as it is now, if it is still there. */
  | { asked: Element | null };

/** A message's own words, without its author, time and buttons. */
const wordsOf = (message: Element) =>
  (message.querySelector(".orr-message__body") ?? message)
    .textContent!.replace(/\s+/g, " ")
    .trim();

/**
 * After the last question that stayed, the questions there were and the questions there are. The same words in the same
 * order are the same questions, whatever their ids; one may be gone from the end. Anything else was sent. When no
 * message stayed at all, only one question more, with no answer yet, was sent; the rest is another conversation.
 */
function changeOf(
  before: Element[],
  now: Element[],
  asked: Element | null,
): Change {
  const were = new Set(before);
  const stays = new Set(now.filter((m) => were.has(m)));
  const last = [...stays].filter(isOwn).at(-1);
  const after = (messages: Element[]) =>
    messages.slice(last ? messages.indexOf(last) + 1 : 0).filter(isOwn);
  const old = after(before).map(wordsOf);
  const questions = after(now);
  const same = (some: Element[]) =>
    some.every((q, i) => wordsOf(q) === old[i]);
  const newest = questions.at(-1);
  // Older ones, added over a first message that nobody asked for.
  const above =
    !old.length &&
    !!newest &&
    now.slice(now.indexOf(newest)).some((m) => stays.has(m));
  const swapped =
    same(questions) && (stays.size > 0 || questions.length === old.length);
  if (newest && !above && !swapped)
    return stays.size || (same(questions.slice(0, -1)) && !answered(now, newest))
      ? { sent: newest }
      : { opened: true };
  // A conversation with no question yet; one reply for another is only its id.
  if (!stays.size && !newest && now.length && (!before.length || old.length))
    return { opened: true };
  if (!asked || stays.has(asked)) return { asked };
  // The one that took its place, counted from the nearest message that stayed.
  const at = before.indexOf(asked);
  const from = before
    .map((m, i) => [m, i] as const)
    .filter(([m]) => stays.has(m))
    .sort(([, a], [, b]) => Math.abs(a - at) - Math.abs(b - at) || b - a)[0];
  const heir = now[from ? now.indexOf(from[0]) + at - from[1] : at];
  return { asked: heir && isOwn(heir) && !stays.has(heir) ? heir : null };
}

/** What an arrow key moves a log by, about two lines. */
const LINE = 40;

// Within this many pixels of the end counts as reading the latest message, so the thread keeps following it.
const PINNED_WITHIN = 32;

/**
 * The conversation: a scrolling log of Messages and Days. It opens at the latest message and follows new content
 * while the person is at the end; once they scroll up to read, what they read stays where it is, also when older
 * messages arrive above it, until they send a message of their own: a new user message at the end. With follow="question" that message moves near the top, and the answer fills in below it without moving.
 * New messages are announced politely (role="log"). When a button in it goes away with its own press (Retry), the log
 * takes the focus.
 */
function Root({
  className,
  children,
  "aria-label": ariaLabel = "Conversation",
  follow = "end",
  endIn,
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

  // Where the log was last put from here, so its own scroll events are told from the person's.
  const put = useRef<number | null>(null);
  // While the person reads: the first thing in view and where it stands in the content, so what changes above it moves
  // nothing. The browser's own anchoring does less: not at the very top, and in Safari not at all.
  const reading = useRef<{ el: Element; top: number } | null>(null);

  // follow="question" only: the message last sent, where the log stands with it near the top, and the empty room under
  // the answer that lets it stand there while the answer is short.
  const asked = useRef<Element | null>(null);
  const mark = useRef<number | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const grows = useRef(false);
  const arrow = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const endInView = useRef(true);
  const heights = useRef({ box: 0, list: 0 });

  const moveTo = (top: number) => {
    const el = scroller.current!;
    el.scrollTop = top;
    put.current = el.scrollTop;
  };
  const toEnd = () => moveTo(scroller.current!.scrollHeight);

  /** Where the content's top is on the screen: from it, a place doesn't change with a scroll. */
  const contentTop = () => {
    const el = scroller.current!;
    return el.getBoundingClientRect().top + el.clientTop - el.scrollTop;
  };

  /** Finds the first thing in view: an element that starts there, or the smallest one that runs in from above. */
  const readFrom = () => {
    const from = contentTop();
    const edge = from + scroller.current!.scrollTop;
    let el: Element = list.current!;
    for (let next: Element | undefined = el; next; ) {
      el = next;
      if (el !== list.current && el.getBoundingClientRect().top >= edge) break;
      next = [...el.children].find(
        (n) => n.getBoundingClientRect().bottom > edge + 1,
      );
    }
    reading.current = { el, top: el.getBoundingClientRect().top - from };
  };
  /** Scrolls by as much as what the person reads has moved. */
  const keepReading = () => {
    const { el, top } = reading.current ?? {};
    if (el?.isConnected) {
      const by = el.getBoundingClientRect().top - contentTop() - top!;
      if (Math.abs(by) >= 1) moveTo(scroller.current!.scrollTop + by);
    }
    readFrom();
  };

  /** The focused button went with its press, so focus fell to the top of the page. Anything else means the caller moved it. */
  const catchFocus = () => {
    if (!held.current || held.current.isConnected) return;
    held.current = null;
    const { activeElement, body } = scroller.current!.ownerDocument;
    if (activeElement === null || activeElement === body)
      scroller.current!.focus({ preventScroll: true });
  };

  /**
   * Measures the question's place, and makes the room it needs: less with each word, then none. The room hangs out of a
   * box with no height, so it can be scrolled to and never makes the log taller. A log that is as tall as its messages
   * has nothing to hold the question in, and gets none.
   */
  const makeRoom = () => {
    const el = scroller.current!;
    if (!room.current || !asked.current?.isConnected) {
      mark.current = null;
      if (room.current) room.current.style.height = "";
      return;
    }
    const top = contentTop();
    const question = asked.current.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(list.current!).paddingTop) || 0;
    // One taller than half the log ends at its middle instead, so the answer's start is in view.
    mark.current = Math.max(
      0,
      question.top - top - gap,
      question.bottom - top - el.clientHeight / 2,
    );
    const end = list.current!.getBoundingClientRect().bottom - top;
    const needs = Math.max(0, mark.current + el.clientHeight - end);
    if (needs && !grows.current) {
      const outer = room.current.parentElement!;
      const [height, at] = [el.clientHeight, el.scrollTop];
      outer.style.height = "100000px";
      grows.current = el.clientHeight > height;
      outer.style.height = "";
      if (grows.current) el.scrollTop = at;
    }
    room.current.style.height = `${grows.current ? 0 : needs}px`;
  };

  /** Reads whether the last words are in view. */
  const look = () => {
    const el = scroller.current!;
    const empty = room.current?.offsetHeight ?? 0;
    endInView.current =
      el.scrollHeight - empty - el.scrollTop - el.clientHeight <= PINNED_WITHIN;
    if (!room.current) return;
    setAway(!endInView.current);
    if (endInView.current && arrow.current?.contains(el.ownerDocument.activeElement))
      el.focus({ preventScroll: true });
  };

  /** Shorter content, or a taller box, since it was last measured moves the log to meet the end: not the person's scroll. */
  const pushed = () => {
    const el = scroller.current!;
    const { box, list: tall } = heights.current;
    return (
      (list.current!.offsetHeight < tall || el.clientHeight > box) &&
      el.scrollHeight - el.scrollTop - el.clientHeight <= 1
    );
  };

  /** Where the log came to rest is what it holds from here. */
  const settle = () => {
    look();
    const { scrollTop } = scroller.current!;
    if (mark.current !== null && Math.abs(scrollTop - mark.current) <= 1)
      hold.current = "question";
    // Off the question while there is still room under it is neither place: the person scrolled away.
    else if (endInView.current && !room.current?.offsetHeight)
      hold.current = "end";
    else hold.current = null;
    if (!hold.current) readFrom();
  };

  const ask = (question: Element) => {
    asked.current = question;
    grows.current = false;
    makeRoom();
    hold.current = "question";
    moveTo(mark.current!);
    look();
  };

  // The thread opens at its end, or at the question being answered. follow can change while it is there: the arrow goes
  // with "question", and focus with it.
  useLayoutEffect(() => {
    const now = messagesIn(list.current!);
    const last = now.filter(isOwn).at(-1);
    if (follow === "end") {
      asked.current = null;
      makeRoom();
      if (hold.current === "question") hold.current = "end";
    } else if (hold.current && last && last !== now.at(-1) && !answered(now, last))
      ask(last);
    if (hold.current === "end") toEnd();
    look();
    catchFocus();
  }, [follow]);

  useEffect(() => {
    const el = list.current;
    const box = scroller.current;
    if (!el || !box) return;
    // Content grows (a streamed word, a new message, an image loading), or the box does or shrinks (a phone's keyboard,
    // the composer over it): what is held stays in place, and someone at the end stays there.
    const resize = new ResizeObserver(() => {
      const was = heights.current;
      // The scroll event for it comes after this in Chrome, and before it in Safari.
      if (pushed()) put.current = box.scrollTop;
      heights.current = { box: box.clientHeight, list: el.offsetHeight };
      makeRoom();
      if (
        hold.current === "question" &&
        endInView.current &&
        !room.current?.offsetHeight &&
        box.clientHeight < was.box &&
        el.offsetHeight >= was.list
      )
        hold.current = "end";
      if (hold.current === "end") {
        toEnd();
        // With room under the answer again, the end is the question's place.
        if (room.current?.offsetHeight) hold.current = "question";
      } else if (hold.current) moveTo(mark.current!);
      else keepReading();
      look();
    });
    resize.observe(el);
    resize.observe(box);
    let known = messagesIn(el);
    const changed = new MutationObserver(() => {
      const before = known;
      known = messagesIn(el);
      if (before.length !== known.length || before.some((m, i) => m !== known[i])) {
        const change = changeOf(before, known, asked.current);
        if ("sent" in change && room.current) ask(change.sent);
        else if ("asked" in change) {
          asked.current = change.asked;
          makeRoom();
          if (hold.current === "question" && !change.asked) settle();
        } else {
          asked.current = null;
          makeRoom();
          hold.current = "end";
          toEnd();
        }
      }
      catchFocus();
    });
    changed.observe(el, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      changed.disconnect();
    };
  }, []);

  // A place of the caller's (endIn) is outside the log, so the browser would scroll nothing for the wheel over it or
  // for the keys on the arrow: they are handed to the log. A finger dragging there still scrolls nothing.
  useEffect(() => {
    if (!endIn) return;
    const wheel = (event: WheelEvent) => {
      const el = scroller.current!;
      const was = el.scrollTop;
      // With Ctrl it is a pinch, to zoom.
      if (!event.ctrlKey) el.scrollTop += event.deltaY * (event.deltaMode === 1 ? LINE : 1);
      if (el.scrollTop !== was) event.preventDefault();
    };
    endIn.addEventListener("wheel", wheel, { passive: false });
    return () => endIn.removeEventListener("wheel", wheel);
  }, [endIn]);
  const scrollKey = (event: KeyboardEvent) => {
    const el = scroller.current!;
    const page = el.clientHeight - LINE;
    const by = (
      { ArrowUp: -LINE, ArrowDown: LINE, PageUp: -page, PageDown: page, Home: -el.scrollHeight, End: el.scrollHeight } as Record<string, number>
    )[event.key];
    if (by === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    el.scrollTop += by;
  };

  // In the log it stays over the last lines; aria-live off, so the log never announces it.
  const end = (
    <div
      ref={arrow}
      className="orr-thread__end"
      data-apart={endIn === undefined ? undefined : ""}
      data-shown={away ? "" : undefined}
      aria-live="off"
      onKeyDown={endIn === undefined ? undefined : scrollKey}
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
  );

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
        const el = scroller.current!;
        if (el.scrollTop === put.current || pushed()) look();
        else {
          put.current = null;
          if (!hold.current) keepReading();
          settle();
        }
        onScroll?.(event);
      }}
    >
      <div ref={list} className="orr-thread__list">
        {children}
      </div>
      {follow === "question" && (
        <>
          <div className="orr-thread__room">
            <div ref={room} />
          </div>
          {endIn === undefined ? end : endIn && createPortal(end, endIn)}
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
