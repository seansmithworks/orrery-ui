"use client";
import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button, Composer, Heading, Message, Text, Thread } from "../../kit";
import { useDrawn } from "./drawn";
import { Markdown } from "./Markdown";
import { CUT_OFF, FAILED, type ChatProps, type ChatTurn } from "./source";

const WRITING = "Writing a reply";
/** Holds the reply's place until its first words. */
const AWAITED: ChatTurn = { id: "awaited", role: "assistant", text: "", streaming: true };

type ReplyProps = Omit<ChatTurn, "id" | "role"> &
  Pick<ChatProps, "author" | "draw"> & { busy: boolean; send: (text: string) => void; onRetry?: () => void };

/** Drawn again only when something in it changes: each word that arrives redraws the screen. */
const Reply = memo(function Reply({ text, end: ended, streaming, body, draw, busy, send, error, ...rest }: ReplyProps) {
  const { words, below, copy, empty } = useDrawn({ text, end: ended, streaming }, draw, { busy, send });
  const nothing = empty && !body;
  const end = nothing ? "failed" : ended;
  return (
    <Message
      {...rest}
      error={nothing ? FAILED : error}
      status={streaming ? "streaming" : (end ?? "done")}
      copyText={copy || false}
      // The status line says how it ended, so the log doesn't say it too.
      aria-live={end ? "off" : undefined}
    >
      {body ??
        (words || below ? (
          <>
            {words && <Markdown text={words} streaming={streaming} />}
            {below}
          </>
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

const px = (value: string) => parseFloat(value) || 0;

/**
 * What the page around the chat takes from the window's height: all that is above it, and the paddings and margins under
 * it. Read from the layout, so where a scroll or a sliding sheet has it now makes no difference. Only a chat in a parent
 * with no height uses it (chat.css).
 */
function useTaken(chat: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = chat.current!;
    const measure = () => {
      if (!el.offsetWidth) return;
      let taken = 0;
      for (let at: Element | null = el; at instanceof HTMLElement; at = at.offsetParent) taken += at.offsetTop + (at === el ? 0 : at.clientTop);
      let margin = px(getComputedStyle(el).marginBottom);
      for (let box = el.parentElement; box; box = box.parentElement) {
        const { paddingBottom, borderBottomWidth, marginBottom, position, overflowY, display } = getComputedStyle(box);
        const edge = px(paddingBottom) + px(borderBottomWidth);
        // Two bottom margins with nothing between them are one, the larger.
        const joined = !edge && display === "block" && overflowY === "visible" && box !== document.documentElement;
        taken += joined ? 0 : margin + edge;
        margin = joined ? Math.max(margin, px(marginBottom)) : px(marginBottom);
        if (position === "fixed" || overflowY !== "visible") break;
      }
      el.style.setProperty("--orr-chat-taken", `${taken}px`);
    };
    measure();
    // A header that grows moves the chat and changes the page's height.
    let frame = 0;
    const moved = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    moved.observe(el);
    moved.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      moved.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [chat]);
}

/** How much room a scroll bar takes from the column, in the log or in the empty screen's words. None where it floats. */
function useScrollbar(chat: RefObject<HTMLDivElement | null>, empty: boolean) {
  useLayoutEffect(() => {
    const el = chat.current!;
    const scrolls = el.querySelectorAll<HTMLElement>(".orr-chat__log, .orr-chat__start");
    const measure = () => {
      const room = Math.max(0, ...Array.from(scrolls, (box) => box.offsetWidth - box.clientWidth));
      el.style.setProperty("--orr-chat-scrollbar", `${room}px`);
    };
    measure();
    // A scroll bar that comes or goes changes the width inside its box.
    let frame = 0;
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    scrolls.forEach((box) => resized.observe(box));
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  }, [chat, empty]);
}

/**
 * A phone's keyboard covers the page, and may push it up, but leaves its height as it was. While someone writes in the
 * chat, this says how much of it is out of sight at each end, wherever its box moves, and marks it data-keyboard.
 */
function useKeyboard(chat: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = chat.current!;
    const view = window.visualViewport;
    if (!view) return;
    let frame = 0;
    let was = "";
    const set = (above: number, below: number) => {
      if (was === (was = `${above} ${below}`)) return;
      el.style.setProperty("--orr-chat-above", `${Math.max(0, above)}px`);
      el.style.setProperty("--orr-chat-below", `${Math.max(0, below)}px`);
    };
    const look = () => {
      cancelAnimationFrame(frame);
      // Zoomed in with two fingers shows less of the page too, and is no reason to change it.
      if (view.scale > 1.01) return;
      const up = document.documentElement.clientHeight - view.height > 1 && el.matches(":focus-within");
      el.toggleAttribute("data-keyboard", up);
      if (!up) return set(0, 0);
      const { top, bottom } = el.getBoundingClientRect();
      set(view.offsetTop - top, bottom - view.offsetTop - view.height);
      // A sheet can still be on its way, and tells no one when it arrives.
      frame = requestAnimationFrame(look);
    };
    look();
    view.addEventListener("resize", look);
    view.addEventListener("scroll", look);
    el.addEventListener("focusin", look);
    return () => {
      cancelAnimationFrame(frame);
      view.removeEventListener("resize", look);
      view.removeEventListener("scroll", look);
      el.removeEventListener("focusin", look);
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
export function Chat({ source, title, description, suggestions, author, note, draw }: ChatProps) {
  const { turns, status, error, canRetry, canSend, retry } = source;
  const chat = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // Where the Thread draws its arrow: under the log, so it is never over the words.
  const [below, setBelow] = useState<HTMLDivElement | null>(null);
  useTaken(chat);
  useKeyboard(chat);

  const waiting = status === "waiting";
  const busy = waiting || status === "streaming";
  const empty = turns.length === 0;
  useScrollbar(chat, empty);
  const last = turns.at(-1);
  const shown = waiting ? [...turns, AWAITED] : turns;

  // Says how the last reply ended in the words it shows, and names what is drawn in it. The log reads its words, whole.
  useEffect(() => {
    const newest = [...log.current!.querySelectorAll(".orr-message")].at(-1);
    const says = [
      newest?.querySelector(".orr-message__note, .orr-message__error > p")?.textContent,
      newest?.querySelector<HTMLElement>(".orr-chat__parts")?.dataset.names,
      newest?.querySelector(".orr-chat__undrawn")?.textContent,
    ];
    line.current!.textContent = busy ? WRITING : says.filter(Boolean).join(" ");
  }, [busy, last?.end, error]);

  // The button goes with its press. On a touch screen the text box would open the keyboard over the answer, unless it
  // is open already.
  const keepFocus = (fromKeyboard: boolean) => {
    if (document.activeElement === box.current) return;
    if (!fromKeyboard && window.matchMedia?.("(pointer: coarse)").matches) log.current!.focus({ preventScroll: true });
    else box.current!.focus();
  };
  const suggest = (text: string, fromKeyboard: boolean) => {
    keepFocus(fromKeyboard);
    source.send(text);
  };
  // A button in a reply. The same function all along, so the replies aren't drawn again for each word.
  const latest = useRef(suggest);
  latest.current = suggest;
  const [ask] = useState(() => (text: string) => latest.current(text, !!document.activeElement?.matches(":focus-visible")));
  const stop = () => {
    source.stop();
    keepFocus(false);
  };

  const clear = (fromKeyboard: boolean) => {
    keepFocus(fromKeyboard);
    source.clear();
  };

  return (
    <div ref={chat} className="orr-chat">
      <div className="orr-chat__in">
        {!empty && (
          <div className="orr-chat__head">
            <div className="orr-chat__bar">
              {title && <Heading level={2}>{title}</Heading>}
              <Button size="s" onClick={(event) => clear(event.currentTarget.matches(":focus-visible"))}>
                New chat
              </Button>
            </div>
          </div>
        )}
        {/* Here from the start: it finds the question that was sent by what it held before. */}
        <Thread.Root ref={log} follow="question" endIn={below} className="orr-chat__log" tabIndex={empty ? -1 : 0}>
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
                draw={draw}
                busy={!!draw && !canSend}
                send={ask}
                // A saved reply may not carry its words.
                error={(newest && error) || turn.error || (turn.text.trim() ? CUT_OFF : FAILED)}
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
                      disabled={!canSend}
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
        <div ref={setBelow} className="orr-chat__end" hidden={empty} />
        <div className="orr-chat__box">
          {/* With nothing to stop and no way to send, Send is off and the words stay. */}
          <Composer
            compact
            inputRef={box}
            hint={note}
            streaming={busy || !canSend}
            onSend={source.send}
            onStop={busy ? stop : undefined}
          />
        </div>
        <p ref={line} role="status" className="orr-chat__status" />
      </div>
    </div>
  );
}

/** A reply keeps its element from the wait to its last word, and when it is asked for again: it goes by its question. */
function keyOf(turns: readonly ChatTurn[], i: number) {
  const before = turns[i - 1];
  return before?.role === "user" ? `${before.id} reply` : turns[i].id;
}
