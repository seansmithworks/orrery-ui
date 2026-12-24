"use client";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Button, IconButton } from "../button/Button";
import { BadGlyph, CopyButton, GoodGlyph, RetryGlyph } from "../copy";
import { cx } from "../cx";

export type MessageRole = "user" | "assistant";
export type MessageStatus = "done" | "streaming" | "error";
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
  /** done, streaming (a caret at the end, actions hidden) or error (the error line, and Try again with onRetry). */
  status?: MessageStatus;
  /** The error line's words while status is error. */
  error?: string;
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

/**
 * One message of a chat. Styles: kit.css (.orr-message).
 * How the person's messages differ from the model's (a bubble, plain text at the end of the line, or a labeled
 * column) is the brand's, set by the kit.message-* tokens, never a prop. An assistant message carries Copy when it
 * is done, Retry with onRetry and the two feedback buttons with onFeedback. While streaming it is aria-busy, so a
 * screen reader reads it once it is finished, not word by word.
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
  error = "This reply stopped before it finished.",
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
  const done = status === "done";

  const pick = (value: MessageFeedback) => {
    const next = feedback === value ? null : value;
    setFeedback(next);
    onFeedback?.(next);
  };

  const kitActions = assistant && done && (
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
    done &&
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
        {status === "error" && (
          <div className="orr-message__row">
            <div className="orr-message__error">
              <p>{error}</p>
              {onRetry && (
                <Button size="s" onClick={onRetry}>
                  Try again
                </Button>
              )}
            </div>
          </div>
        )}
        {(when || hasActions) && (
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
              {hasActions && (
                <div className="orr-message__actions">
                  {kitActions}
                  {done && actions}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
