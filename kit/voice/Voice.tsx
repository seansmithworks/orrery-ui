"use client";
import {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  Button as KitButton,
  IconButton,
  type IconButtonProps,
} from "../button/Button";
import { cx } from "../cx";
import { Field } from "../field/Field";
import { Switch } from "../switch/Switch";
import { CautionGlyph, MicGlyph, MicOffGlyph } from "./glyphs";
import { BAR_REACH, BAR_REST, moveBars, settleBars, stepOf } from "./level";
import type { VoiceTurn } from "./session";
import { useVoice, type VoiceSession } from "./useVoice";
import { captionOf, splitHeard, statusWords } from "./words";

export type { VoiceEngine } from "./engine";

type WithClass<P> = Omit<P, "className"> & { className?: string };

/** UN-DIALED: a press shorter than this is a tap, which keeps the turn open until the next press. */
export const HOLD_MS = 250;
/** UN-DIALED: reduced motion: how often the level may change its step. At most twice a second, so it never flickers. */
const STEP_MS = 500;

const VoiceContext = createContext<{
  session: VoiceSession;
  typeInstead: () => void;
} | null>(null);

function useVoiceContext(part: string) {
  const context = useContext(VoiceContext);
  if (!context)
    throw new Error(
      `Voice.${part} must be inside Voice.Root, which holds the session.`,
    );
  return context;
}

/** An open popup, or the control that opened it. An open disclosure floats nothing, so Escape is not for it. */
const FLOATS =
  '[aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"], [popover], dialog, [role="dialog"]';

const isPressKey = (event: KeyboardEvent) =>
  event.key === " " || event.key === "Enter";

export type VoiceRootProps = WithClass<ComponentProps<"div">> & {
  /** The session, from useVoice. */
  session: VoiceSession;
};

/**
 * Holds one voice session: it announces the state politely, keeps focus when parts swap, and lets Escape stop the
 * microphone. Put the Composer and the Voice.Bar that replaces it inside, and the Thread too, so Escape works there.
 */
function Root({
  session,
  ref,
  className,
  children,
  onFocus,
  onBlur,
  onKeyDown,
  onKeyDownCapture,
  onClickCapture,
  ...props
}: VoiceRootProps) {
  const root = useRef<HTMLDivElement>(null);
  const last = useRef<Element | null>(null);
  const wantsText = useRef(false);
  /** Where the last key went down. */
  const keyed = useRef<Element | null>(null);
  const { end } = session;
  useImperativeHandle(ref, () => root.current!, []);

  // A pressed or focused control that this change removed (the Composer's microphone, Stop, End) must not drop focus
  // on the page: it goes to the control that took over. Someone who has left the part is left where they are. Child effects have run, so the new parts are in place.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !last.current || last.current.isConnected) return;
    last.current = null;
    const toText = wantsText.current;
    wantsText.current = false;
    const doc = el.ownerDocument;
    if (doc.activeElement && doc.activeElement !== doc.body) return;
    const text = () => el.querySelector<HTMLElement>("textarea:enabled");
    const voice = () => el.querySelector<HTMLElement>("[data-voice-focus]");
    (toText ? (text() ?? voice()) : (voice() ?? text()))?.focus();
  });

  // Safari does not focus a pressed button, so leaving it with a press elsewhere fires no blur.
  useEffect(() => {
    const doc = root.current!.ownerDocument;
    const leave = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) last.current = null;
    };
    doc.addEventListener("pointerdown", leave, true);
    return () => doc.removeEventListener("pointerdown", leave, true);
  }, []);

  const value = useMemo(
    () => ({
      session,
      typeInstead: () => {
        wantsText.current = true;
        end();
      },
    }),
    [session, end],
  );

  return (
    <VoiceContext value={value}>
      <div
        {...props}
        ref={root}
        className={cx("orr-voice", className)}
        onFocus={(event) => {
          last.current = event.target;
          onFocus?.(event);
        }}
        onBlur={(event) => {
          onBlur?.(event);
          // Still the active element: only the window lost focus. React sends no blur for a control it removes.
          if (event.target !== event.target.ownerDocument.activeElement)
            last.current = null;
        }}
        // Safari does not focus a pressed button, so a press counts as well.
        onClickCapture={(event) => {
          // A switch is no button, but it has the focus. A press on plain text means neither.
          const { activeElement } = event.currentTarget.ownerDocument;
          last.current =
            (event.target as Element).closest("button") ??
            (event.currentTarget.contains(activeElement)
              ? activeElement
              : null);
          onClickCapture?.(event);
        }}
        // A key still held from a control that this very press removed must not also press the one that took over:
        // End would open the microphone again, and Type instead would send the draft.
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          if (!event.repeat) keyed.current = event.target as Element;
          else if (isPressKey(event) && keyed.current?.isConnected === false) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (
            event.key !== "Escape" ||
            event.defaultPrevented ||
            // It cancels the word an input method is composing. Safari says so only with this key code.
            event.nativeEvent.isComposing ||
            event.keyCode === 229 ||
            !session.active
          )
            return;
          const act = (key: { preventDefault(): void }) => {
            key.preventDefault();
            // Held down it is one press: it drops the turn and does not go on to end the session.
            if (event.repeat) return;
            if (session.talking) session.discard();
            else end();
          };
          const box = event.currentTarget;
          const target = event.target as Element;
          const floats = target.closest(FLOATS);
          if (box.contains(target) && !(floats && box.contains(floats))) {
            act(event);
            return;
          }
          // Something that floats is open inside, and Escape is for that first. It listens on the document, after
          // React, so what it leaves over is known at the window.
          const native = event.nativeEvent;
          const view = box.ownerDocument.defaultView!;
          const left = (later: globalThis.KeyboardEvent) => {
            if (later === native && !later.defaultPrevented) act(later);
          };
          view.addEventListener("keydown", left, { once: true });
        }}
      >
        {children}
        <div role="status" className="orr-voice__announcement">
          {session.announcement}
        </div>
      </div>
    </VoiceContext>
  );
}

export type VoiceButtonProps = Omit<
  IconButtonProps,
  "aria-label" | "aria-labelledby" | "children" | "icon" | "loading"
> & {
  /** Its name while no session is running. During one it is Talk or Mute. */
  label?: string;
};

/**
 * The microphone. Before a session a press starts one. In push-to-talk, hold it to talk and let go to send, or press
 * once to start and again to send; Space and Enter do the same. Hands-free, it is Mute.
 */
function Button({
  label = "Talk",
  size = "s",
  variant = "quiet",
  disabled,
  className,
  onClick,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onContextMenu,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...props
}: VoiceButtonProps) {
  const { session } = useVoiceContext("Button");
  const { status, active, open, talking } = session;
  const pushed = active && open && session.mode === "push-to-talk";
  const muting = active && open && session.mode === "hands-free";
  // The press under way: the pointer's id or the key that holds it, when it began, and whether it is the second press
  // of a tap, which sends.
  const down = useRef<{
    by: number | string;
    at: number;
    sends: boolean;
  } | null>(null);
  // The pointer went down to talk, so the click it ends in is not another press, whatever the state is by then.
  const pointed = useRef(false);
  const latest = useRef(session);
  useLayoutEffect(() => {
    latest.current = session;
  });

  const begin = (by: number | string) => {
    down.current = { by, at: performance.now(), sends: talking };
    if (!talking) session.press();
  };
  const finish = (by: number | string) => {
    const press = down.current;
    if (!press || press.by !== by) return;
    down.current = null;
    if (press.sends || performance.now() - press.at >= HOLD_MS)
      session.release();
  };
  // The hold was lost, not let go: never send what the person did not mean to.
  const lose = () => {
    const press = down.current;
    down.current = null;
    if (press && !press.sends) latest.current.discard();
  };

  // A button that goes away in the middle of a hold gets no pointerup, keyup or blur.
  useEffect(() => lose, []);

  // Muted shows during a reply too, when the state in words is Speaking.
  const off = session.muted || status === "offline" || status === "error";

  return (
    <IconButton
      {...props}
      size={size}
      variant={variant}
      aria-label={muting ? "Mute" : active ? "Talk" : label}
      aria-pressed={muting ? session.muted : pushed ? talking : undefined}
      disabled={disabled || status === "asking"}
      focusableWhenDisabled
      data-voice-focus=""
      data-hold={pushed ? "" : undefined}
      className={cx("orr-voice-button", className)}
      onClick={(event, details) => {
        onClick?.(event, details);
        const talked = pointed.current && event.nativeEvent.detail !== 0;
        pointed.current = false;
        if (event.defaultPrevented || talked) return;
        if (muting) session.setMuted(!session.muted);
        else if (!pushed) session.start();
        // Pointers and keys were handled as they went down and up. What is left is a click with neither, from a
        // screen reader or voice control: a tap.
        else if (event.nativeEvent.detail === 0) {
          if (talking) session.release();
          else session.press();
        }
      }}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerDown?.(event);
        if (event.button !== 0) return;
        // A second finger is not a press of its own. A new first one is: the hold before it was lost.
        if (typeof down.current?.by === "number" && !event.isPrimary) return;
        pointed.current = pushed;
        if (!pushed || disabled) return;
        // Keeps the hold when the pointer slides off the button.
        event.currentTarget.setPointerCapture?.(event.pointerId);
        begin(event.pointerId);
      }}
      onPointerUp={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerUp?.(event);
        finish(event.pointerId);
      }}
      onPointerCancel={(event: PointerEvent<HTMLButtonElement>) => {
        onPointerCancel?.(event);
        if (down.current?.by !== event.pointerId) return;
        // No click follows it.
        pointed.current = false;
        lose();
      }}
      onContextMenu={(event) => {
        onContextMenu?.(event);
        // A long touch opens the menu on some phones and would end the hold.
        if (down.current) event.preventDefault();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!isPressKey(event) || event.defaultPrevented) return;
        // A button clicks again for as long as Enter is held, which would mute and unmute by turns.
        if (pushed || (event.repeat && event.key === "Enter"))
          event.preventDefault();
        if (!pushed) return;
        // While a pointer holds, a key changes nothing. A key takes over from a key, whose keyup can be lost.
        if (!event.repeat && typeof down.current?.by !== "number")
          begin(event.key);
      }}
      onKeyUp={(event) => {
        onKeyUp?.(event);
        const held = down.current?.by === event.key;
        if (!isPressKey(event) || !(pushed || held)) return;
        event.preventDefault();
        finish(event.key);
      }}
      onBlur={(event) => {
        onBlur?.(event);
        lose();
      }}
    >
      {off ? <MicOffGlyph /> : <MicGlyph />}
    </IconButton>
  );
}

export type VoiceLevelProps = WithClass<
  Omit<ComponentProps<"span">, "children">
>;

/**
 * Five bars that follow the voice being heard or spoken, in the text color. Decoration for the state's words, so it
 * is hidden from screen readers. It reads the level once a frame and never re-renders. A change of state carries on
 * from where the bars are, and the loop ends once they are at rest. Under reduced motion the bars hold still and fade
 * between three opacities.
 */
function Level({ ref, className, ...props }: VoiceLevelProps) {
  const { session } = useVoiceContext("Level");
  const { status, level } = session;
  const root = useRef<HTMLSpanElement>(null);
  useImperativeHandle(ref, () => root.current!, []);
  const bars = useRef<number[]>(BAR_REACH.map(() => 0));
  const who =
    status === "speaking"
      ? "assistant"
      : status === "listening"
        ? "person"
        : null;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let timer = 0;

    // Written on each bar and not as a variable on their parent, which would restyle all five for every change.
    const draw = (shape: (bar: number, i: number) => string) =>
      bars.current.forEach((bar, i) => {
        (el.children[i] as HTMLElement).style.transform = shape(bar, i);
      });
    const still = () => {
      bars.current = bars.current.map(() => 0);
      // Back to the one shape voice.css gives them.
      draw(() => "");
      const step = () => {
        el.dataset.step = String(who ? stepOf(level(who)) : 0);
      };
      step();
      if (who) timer = window.setInterval(step, STEP_MS);
    };
    const move = () => {
      delete el.dataset.step;
      let then = performance.now();
      const tick = (now: number) => {
        const elapsed = Math.max(0, now - then);
        then = now;
        bars.current = who
          ? moveBars(bars.current, level(who), elapsed)
          : settleBars(bars.current, elapsed);
        draw((bar, i) => {
          const tall = BAR_REST + (1 - BAR_REST) * bar * BAR_REACH[i];
          return `scaleY(${tall.toFixed(3)})`;
        });
        // At rest the loop ends; a new state starts it again.
        if (who || bars.current.some((bar) => bar > 0))
          frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    const halt = () => {
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
    const run = () => {
      halt();
      if (reduced?.matches) still();
      else move();
    };

    run();
    reduced?.addEventListener("change", run);
    return () => {
      halt();
      reduced?.removeEventListener("change", run);
    };
  }, [who, level]);

  return (
    <span
      {...props}
      ref={root}
      aria-hidden="true"
      data-live={who ? "" : undefined}
      className={cx("orr-voice-level", className)}
    >
      {BAR_REACH.map((_, i) => (
        <span key={i} className="orr-voice-level__bar" />
      ))}
    </span>
  );
}

export type VoiceCaptionProps = WithClass<
  Omit<ComponentProps<"div">, "children">
>;

/**
 * The words being heard or spoken now, at most two lines, or what to do next, or what went wrong. Always visible. It
 * is not a live region, so a screen reader never hears each partial word: finished turns belong in a Thread, which
 * reads each once. A spoken reply is followed word by word when the engine reports how far its voice has got;
 * otherwise the newest two lines of its text show.
 */
function Caption({ className, ...props }: VoiceCaptionProps) {
  const { session } = useVoiceContext("Caption");
  const caption = captionOf(session);
  return (
    <div
      {...props}
      data-kind={caption.kind}
      data-who={caption.kind === "speech" ? caption.who : undefined}
      className={cx("orr-voice-caption", className)}
    >
      {caption.kind === "problem" ? (
        <>
          {session.status === "offline" ? <MicOffGlyph /> : <CautionGlyph />}
          <div className="orr-voice-caption__problem">
            <p className="orr-voice-caption__title">{caption.title}</p>
            <p>{caption.detail}</p>
          </div>
        </>
      ) : caption.kind === "hint" ? (
        <p>{caption.text}</p>
      ) : (
        <span className="orr-voice-caption__speech">{caption.text}</span>
      )}
    </div>
  );
}

export type VoiceBarProps = WithClass<
  Omit<ComponentProps<"div">, "children" | "aria-label">
> & {
  /** Names the group of controls. */
  "aria-label"?: string;
};

/**
 * The whole voice control, in the Composer's shape and place while a session runs: the caption, the microphone, the
 * level, the state in words, Stop, End, and the switches for hands-free and spoken replies.
 */
function Bar({
  className,
  "aria-label": ariaLabel = "Voice",
  ...props
}: VoiceBarProps) {
  const { session, typeInstead } = useVoiceContext("Bar");
  const { status } = session;

  return (
    <div
      {...props}
      role="group"
      aria-label={ariaLabel}
      data-status={status}
      className={cx("orr-voice-bar", className)}
    >
      <div className="orr-voice-bar__box">
        <Caption />
        {status === "error" || status === "offline" ? (
          <div className="orr-voice-bar__row">
            {status === "error" && (
              <KitButton
                size="s"
                variant="primary"
                data-voice-focus=""
                onClick={session.start}
              >
                Try again
              </KitButton>
            )}
            <KitButton
              size="s"
              data-voice-focus={status === "offline" ? "" : undefined}
              onClick={typeInstead}
            >
              Type instead
            </KitButton>
          </div>
        ) : (
          <div className="orr-voice-bar__row">
            <Button
              size="m"
              variant={
                status === "idle" || session.talking ? "primary" : "secondary"
              }
            />
            <Level />
            <span className="orr-voice-bar__status">
              {statusWords(session)}
            </span>
            <div className="orr-voice-bar__end">
              {session.canStop && (
                <KitButton size="s" onClick={session.stop}>
                  Stop
                </KitButton>
              )}
              <KitButton
                size="s"
                variant="quiet"
                aria-keyshortcuts="Escape"
                onClick={session.end}
              >
                {status === "asking" ? "Cancel" : "End"}
              </KitButton>
            </div>
          </div>
        )}
      </div>
      <div className="orr-voice-bar__settings">
        <Field.Root>
          <Field.Label>
            <Switch
              checked={session.mode === "hands-free"}
              onCheckedChange={(on) =>
                session.setMode(on ? "hands-free" : "push-to-talk")
              }
            />
            Hands-free
          </Field.Label>
        </Field.Root>
        <Field.Root>
          <Field.Label>
            <Switch
              checked={session.speakReplies}
              onCheckedChange={(on) => session.setSpeakReplies(on)}
            />
            Speak replies
          </Field.Label>
        </Field.Root>
      </div>
    </div>
  );
}

export type VoiceTextProps = WithClass<
  Omit<ComponentProps<"p">, "children">
> & {
  /** One of session.turns. */
  turn: VoiceTurn;
};

/**
 * A turn's words, for the body of its Message. A reply that was cut off keeps its whole text: the part nobody heard
 * is muted, and the word Interrupted follows it.
 */
function Text({ turn, className, ...props }: VoiceTextProps) {
  const [heard, unheard] = splitHeard(turn);
  return (
    <p {...props} className={cx("orr-voice-text", className)}>
      {heard}
      {unheard && <span className="orr-voice-text__unheard">{unheard}</span>}
      {turn.status === "interrupted" && (
        <span className="orr-voice-text__note"> Interrupted</span>
      )}
    </p>
  );
}

/**
 * Voice: talk to an app, with captions always on. One session, nine states, any engine (kit/voice/engine.ts).
 * Styles: kit.css (.orr-voice).
 *
 * ```tsx
 * const [engine] = useState(() => createEngine());
 * const session = Voice.useVoice({ engine });
 *
 * <Voice.Root session={session}>
 *   {session.turns.map((turn) => (
 *     <Message key={turn.id} {...session.messageProps(turn)}><Voice.Text turn={turn} /></Message>
 *   ))}
 *   {session.active ? <Voice.Bar /> : <Composer tools={<Voice.Button />} onSend={send} />}
 * </Voice.Root>
 * ```
 */
export const Voice = { Root, Button, Level, Caption, Bar, Text, useVoice };
