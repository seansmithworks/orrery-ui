"use client";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ComponentProps,
} from "react";
import { cx } from "../cx";

type WithClass<P> = Omit<P, "className"> & { className?: string };

export type ThreadRootProps = WithClass<
  Omit<ComponentProps<"div">, "aria-label">
> & {
  /** Names the log. */
  "aria-label"?: string;
};

// Within this many pixels of the end counts as reading the latest message, so the thread keeps following it.
const PINNED_WITHIN = 32;

/**
 * The conversation: a scrolling log of Messages and Days. It opens at the latest message and follows new content
 * while the person is at the end; once they scroll up to read, it stays where they are, until they send a message
 * of their own. New messages are announced politely (role="log"). When a button in it goes away with its own press
 * (Retry), the log takes the focus.
 */
function Root({
  className,
  children,
  "aria-label": ariaLabel = "Conversation",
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
  const pinned = useRef(true);
  // What in the thread holds focus. React sends no blur for an element it removes, so it stays here once it is gone.
  const held = useRef<Element | null>(null);

  const toEnd = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  useLayoutEffect(toEnd, []);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    // Content grows (a streamed word, a new message, an image loading): follow it while pinned.
    const resize = new ResizeObserver(() => {
      if (pinned.current) toEnd();
    });
    resize.observe(el);
    // The person sent a message: back to the end, whatever they were reading.
    const added = new MutationObserver((records) => {
      const sent = records.some(
        (r) =>
          r.target === el &&
          [...r.addedNodes].some(
            (n) =>
              n instanceof HTMLElement &&
              n.matches('.orr-message[data-role="user"]'),
          ),
      );
      if (sent) {
        pinned.current = true;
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
        const el = event.currentTarget;
        pinned.current =
          el.scrollHeight - el.scrollTop - el.clientHeight <= PINNED_WITHIN;
        onScroll?.(event);
      }}
    >
      <div ref={list} className="orr-thread__list">
        {children}
      </div>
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
