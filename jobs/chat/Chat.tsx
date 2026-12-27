"use client";
import { memo, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { Button, Composer, Heading, Message, Text, Thread } from "../../kit";
import { Markdown } from "./Markdown";
import type { ChatProps, ChatTurn } from "./source";

const WRITING = "Writing a reply";
/** Holds the reply's place until its first words. */
const AWAITED: ChatTurn = { id: "awaited", role: "assistant", text: "", streaming: true };

type ReplyProps = Omit<ChatTurn, "id" | "role"> & { author?: string; error?: string; onRetry?: () => void };

/** Drawn again only when something in it changes: each word that arrives redraws the screen. */
const Reply = memo(function Reply({ text, end, streaming, body, ...rest }: ReplyProps) {
  return (
    <Message
      {...rest}
      status={streaming ? "streaming" : (end ?? "done")}
      copyText={text || false}
      // The status line says how it ended, so the log doesn't say it too.
      aria-live={end ? "off" : undefined}
    >
      {body ??
        (text ? (
          <Markdown text={text} streaming={streaming} />
        ) : (
          streaming && (
            <p className="orr-chat__waiting" aria-hidden="true">
              {WRITING}
            </p>
          )
        ))}
    </Message>
  );
});

/**
 * Keeps the chat inside what can be seen of the window. A parent with a height still caps it (chat.css); this is for one
 * without, and for an iPhone, whose keyboard covers the page, and pushes it up, but leaves its height as it was.
 */
function useVisibleHeight(chat: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = chat.current!;
    const view = window.visualViewport;
    const fit = () => {
      // Hidden, or zoomed in with two fingers, which shows less of the page and is no reason to change it.
      if (!el.offsetWidth || (view && view.scale > 1.01)) return;
      const [from, tall] = view ? [view.offsetTop, view.height] : [0, window.innerHeight];
      const top = Math.max(0, el.getBoundingClientRect().top);
      let under = 0;
      for (let box = el.parentElement; box; box = box.parentElement) {
        const { paddingBottom, borderBottomWidth, position, overflowY } = getComputedStyle(box);
        under += parseFloat(paddingBottom) + parseFloat(borderBottomWidth);
        if (position === "fixed" || overflowY !== "visible") break;
      }
      const hidden = Math.max(0, from - top);
      // Far down a page there is no room left to fill: it takes half the window.
      const room = Math.max(from + tall - top - under, hidden + tall / 2);
      el.style.setProperty("--orr-chat-room", `${room}px`);
      el.style.setProperty("--orr-chat-hidden", `${hidden}px`);
    };
    fit();
    // A header that grows moves the chat and changes the page's height.
    let frame = 0;
    const moved = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    moved.observe(el);
    moved.observe(document.body);
    window.addEventListener("resize", fit);
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => {
      cancelAnimationFrame(frame);
      moved.disconnect();
      window.removeEventListener("resize", fit);
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
    };
  }, [chat]);
}

/**
 * A finished chat screen over a ChatSource (useReply or useAiSdk). It fills its box, a page or a side panel, and in a
 * parent with no height the window. Colors, type and spacing are the brand's. Styles: chat.css, which the page loads after
 * kit.css.
 *
 * ```tsx
 * <Chat source={useReply(standIn)} title="Ask about your order" suggestions={["Where is it?", "Start a return"]} />
 * ```
 */
export function Chat({ source, title, description, suggestions, author, note }: ChatProps) {
  const { turns, status, error, canRetry, retry } = source;
  const chat = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useVisibleHeight(chat);

  const waiting = status === "waiting";
  const busy = waiting || status === "streaming";
  const empty = turns.length === 0;
  const last = turns.at(-1);
  const shown = waiting ? [...turns, AWAITED] : turns;

  // Says how the last reply ended in the words it shows. One that finished is read by the log, whole.
  useEffect(() => {
    const ends = last?.end ? log.current!.querySelectorAll(".orr-message__note, .orr-message__error > p") : [];
    line.current!.textContent = busy ? WRITING : ([...ends].at(-1)?.textContent ?? "");
  }, [busy, last?.end, error]);

  const suggest = (text: string, fromKeyboard: boolean) => {
    // The button goes with its press. On a touch screen the text box would open the keyboard over the answer.
    if (!fromKeyboard && window.matchMedia?.("(pointer: coarse)").matches) log.current!.focus({ preventScroll: true });
    else box.current!.focus();
    source.send(text);
  };

  return (
    <div ref={chat} className="orr-chat">
      {/* Here from the start: it finds the question that was sent by what it held before. */}
      <Thread.Root ref={log} follow="question" className="orr-chat__log" tabIndex={empty ? -1 : 0}>
        {shown.map((turn, i) => {
          if (turn.role === "user")
            return (
              <Message key={turn.id} role="user">
                {turn.body ?? <p className="orr-chat__question">{turn.text}</p>}
              </Message>
            );
          const newest = turn === last;
          const { id, role, ...reply } = turn;
          return (
            <Reply
              key={keyOf(shown, i)}
              {...reply}
              author={author}
              error={newest ? error : undefined}
              onRetry={newest && canRetry ? retry : undefined}
            />
          );
        })}
      </Thread.Root>
      {empty && (
        <div className="orr-chat__start">
          <div className="orr-chat__words">
            <Heading level={2}>{title}</Heading>
            {description && (
              <Text size="l" tone="muted">
                {description}
              </Text>
            )}
            {suggestions.length > 0 && (
              <div role="group" aria-label="Suggested messages" className="orr-chat__suggestions">
                {suggestions.map((text) => (
                  <Button
                    key={text}
                    className="orr-chat__suggestion"
                    onClick={(event) => suggest(text, event.currentTarget.matches(":focus-visible"))}
                  >
                    {text}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="orr-chat__box">
        <Composer compact inputRef={box} hint={note} streaming={busy} onSend={source.send} onStop={source.stop} />
      </div>
      <p ref={line} role="status" className="orr-chat__status" />
    </div>
  );
}

/** A reply keeps its element from the wait to its last word, and when it is asked for again: it goes by its question. */
function keyOf(turns: readonly ChatTurn[], i: number) {
  const before = turns[i - 1];
  return before?.role === "user" ? `${before.id} reply` : turns[i].id;
}
