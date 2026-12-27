"use client";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { Button, IconButton } from "../button/Button";
import { BadGlyph, CopyButton, GoodGlyph, RetryGlyph } from "../copy";
import { cx } from "../cx";

export type MessageRole = "user" | "assistant";
export type MessageStatus =
  | "done"
  | "streaming"
  | "stopped"
  | "failed"
  | "error";
export type MessageFeedback = "good" | "bad";

export type MessageProps = Omit<
  ComponentProps<"article">,
  "className" | "children" | "role"
> & {
  /** Who wrote it: the person ("user") or the model ("assistant"). Takes a chat SDK's message.role as it is. */
  role?: MessageRole;
  /** The author's name. Defaults to You or Assistant. Whether it shows is the brand's call (kit.message-label-width). */
  author?: ReactNode;
  /** When it was sent: an ISO string or a millisecond timestamp. Shown as the hour and minute in a <time>. */
  time?: string | number;
  /**
   * done, streaming (a caret at the end, actions hidden), stopped (the person ended it: a quiet word beside its actions)
   * or failed (the error line, and Try again with onRetry). It keeps its words in each. error is failed's older name.
   */
  status?: MessageStatus;
  /** The error line's words while status is failed. */
  error?: string;
  /** The words beside the actions while status is stopped. */
  stopped?: string;
  /** Adds Retry to an assistant message's actions, and Try again to its error line. */
  onRetry?: () => void;
  /** Adds Good reply and Bad reply to an assistant message's actions; called with the pick, or null when taken back. */
  onFeedback?: (feedback: MessageFeedback | null) => void;
  /** What Copy copies. Defaults to the body's text at the moment of the press; false leaves Copy out, for a reply that is a control. */
  copyText?: string | false;
  /** More buttons after the kit's own: size s quiet IconButtons, each with an aria-label. */
  actions?: ReactNode;
  /** The body: text, or blocks such as p, ul, ol, table and CodeBlock. */
  children?: ReactNode;
  className?: string;
};

const AUTHOR: Record<MessageRole, string> = {
  user: "You",
  assistant: "Assistant",
};

function toDate(time: string | number) {
  const d = new Date(time);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The code and tables written as plain elements; the kit's own (CodeBlock, Table) see to themselves. */
const PLAIN = ':is(pre, table):not([class*="orr-"])';
/** The box of a task list. */
const TASK = 'li input[type="checkbox"]:disabled';
/** What already names a box, besides a label. */
const NAMED = "[aria-label], [aria-labelledby], [title]";

/**
 * What CSS can't do for the plain elements in a message. A task's box says whether it is done. Code and tables wider than
 * the message scroll sideways, and while they do they are tab stops, as CodeBlock's code is. And a renderer ends code with
 * a line break, which would put the writing caret on a line of its own, so its place after the last character is measured.
 */
function usePlainBlocks(body: RefObject<HTMLDivElement | null>) {
  const measured = useRef<() => void>(undefined);
  // The attributes given here, and only these are changed or taken back: any other is the caller's.
  const given = useRef(new WeakMap<Element, Map<string, string>>());
  useLayoutEffect(() => {
    const el = body.current!;
    /** Gives an element an attribute it doesn't have, or with null takes it back. */
    const give = (to: Element, name: string, value: string | null) => {
      const ours = given.current.get(to) ?? new Map<string, string>();
      given.current.set(to, ours);
      const has = to.getAttribute(name);
      if (has !== null && has !== ours.get(name)) return;
      if (value === null) {
        if (has !== null) to.removeAttribute(name);
        ours.delete(name);
      } else if (has !== value) {
        to.setAttribute(name, value);
        ours.set(name, value);
      }
    };
    let resize: ResizeObserver | undefined;
    const measure = () => {
      for (const task of el.querySelectorAll<HTMLInputElement>(TASK))
        if (
          given.current.has(task) ||
          !(task.matches(NAMED) || task.labels?.length)
        )
          give(task, "aria-label", task.checked ? "Done" : "Not done");
      if (!el.querySelector("pre, table")) return;
      if (!resize) {
        resize = new ResizeObserver(measure);
        resize.observe(el);
      }
      for (const box of el.querySelectorAll<HTMLElement>(PLAIN)) {
        const scrolls = box.scrollWidth > box.clientWidth;
        give(box, "tabindex", scrolls ? "0" : null);
        // A table has a role and says its size; code needs both.
        if (box.localName !== "pre") continue;
        give(box, "role", scrolls ? "group" : null);
        if (!box.hasAttribute("aria-labelledby"))
          give(box, "aria-label", scrolls ? "Code" : null);
      }
      if (el.closest('.orr-message[data-status="streaming"]'))
        placeCaret([...el.querySelectorAll("pre")].at(-1));
    };
    measured.current = measure;
    // A renderer inside may draw new words without this message being drawn again.
    const words = new MutationObserver(measure);
    words.observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => {
      words.disconnect();
      resize?.disconnect();
    };
  }, [body]);
  // A box that is ticked, say, changes no words.
  useLayoutEffect(() => measured.current?.());
}

/** Tells the caret's rule in message.css where it goes: past the code's last character, measured from the corner of what scrolls. */
function placeCaret(pre?: HTMLElement) {
  if (!pre) return;
  const texts = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
  let last: Text | undefined;
  for (let n = texts.nextNode(); n; n = texts.nextNode())
    if ((n as Text).data.trim()) last = n as Text;
  const range = document.createRange();
  // jsdom has no layout, and no boxes for a range.
  if (!last || !range.getBoundingClientRect) return;
  const end = last.data.trimEnd().length;
  range.setStart(last, end - 1);
  range.setEnd(last, end);
  const word = range.getBoundingClientRect();
  const box = pre.getBoundingClientRect();
  const x = word.right - box.left - pre.clientLeft + pre.scrollLeft;
  const half = parseFloat(getComputedStyle(last.parentElement!).fontSize) / 2;
  const y =
    word.top + word.height / 2 - half - box.top - pre.clientTop + pre.scrollTop;
  pre.style.setProperty("--orr-caret-x", `${x}px`);
  pre.style.setProperty("--orr-caret-y", `${y}px`);
}

/**
 * One message of a chat. Styles: kit.css (.orr-message).
 * How the person's messages differ from the model's (a bubble, plain text at the end of the line, or a labeled
 * column) is the brand's, set by the kit.message-* tokens, never a prop. An assistant message carries Copy when it
 * is done or stopped, Retry with onRetry and the two feedback buttons with onFeedback. The body takes the plain elements
 * a markdown renderer writes (headings, lists, tables, code, quotes, links, task lists) and styles them. While
 * streaming it is aria-busy, so a screen reader reads it once it is finished, not word by word.
 *
 * ```tsx
 * <Message role="assistant" time={m.createdAt} status={m.streaming ? "streaming" : "done"} onRetry={retry}>
 *   <p>{m.text}</p>
 * </Message>
 * ```
 */
export function Message({
  role = "assistant",
  author,
  time,
  status = "done",
  error,
  stopped = "Stopped.",
  onRetry,
  onFeedback,
  copyText,
  actions,
  children,
  className,
  ...rest
}: MessageProps) {
  const authorId = useId();
  const body = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState<MessageFeedback | null>(null);
  const when = time === undefined ? null : toDate(time);
  const assistant = role === "assistant";
  const failed = status === "failed" || status === "error";
  const ended = status === "done" || status === "stopped";
  usePlainBlocks(body);

  const pick = (value: MessageFeedback) => {
    const next = feedback === value ? null : value;
    setFeedback(next);
    onFeedback?.(next);
  };

  const kitActions = assistant && ended && (
    <>
      {copyText !== false && (
        <CopyButton
          label="Copy"
          text={() => copyText ?? body.current?.innerText ?? ""}
        />
      )}
      {onRetry && (
        <IconButton
          size="s"
          variant="quiet"
          aria-label="Retry"
          onClick={onRetry}
        >
          <RetryGlyph />
        </IconButton>
      )}
      {onFeedback && (
        <>
          <IconButton
            size="s"
            variant="quiet"
            aria-label="Good reply"
            aria-pressed={feedback === "good"}
            onClick={() => pick("good")}
          >
            <GoodGlyph />
          </IconButton>
          <IconButton
            size="s"
            variant="quiet"
            aria-label="Bad reply"
            aria-pressed={feedback === "bad"}
            onClick={() => pick("bad")}
          >
            <BadGlyph />
          </IconButton>
        </>
      )}
    </>
  );
  const hasActions =
    ended &&
    (Boolean(actions) ||
      (assistant &&
        (copyText !== false || Boolean(onRetry) || Boolean(onFeedback))));

  return (
    <article
      {...rest}
      aria-labelledby={
        rest["aria-labelledby"] ?? (rest["aria-label"] ? undefined : authorId)
      }
      aria-busy={status === "streaming" || undefined}
      data-role={role}
      data-status={status}
      className={cx("orr-message", className)}
    >
      <div id={authorId} className="orr-message__author">
        {author ?? AUTHOR[role]}
      </div>
      <div className="orr-message__main">
        <div className="orr-message__row">
          <div ref={body} className="orr-message__body">
            {children}
          </div>
        </div>
        {failed && (
          <div className="orr-message__row">
            <div className="orr-message__error">
              <p>
                {error ??
                  (status === "error"
                    ? "This reply stopped before it finished."
                    : "The reply didn't finish.")}
              </p>
              {onRetry && (
                <Button size="s" onClick={onRetry}>
                  Try again
                </Button>
              )}
            </div>
          </div>
        )}
        {(when || hasActions || status === "stopped") && (
          <div className="orr-message__row">
            <div className="orr-message__meta">
              {when && (
                <time
                  dateTime={when.toISOString()}
                  className="orr-message__time"
                >
                  {when.toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              )}
              {status === "stopped" && (
                <span className="orr-message__note">{stopped}</span>
              )}
              {hasActions && (
                <div className="orr-message__actions">
                  {kitActions}
                  {actions}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
