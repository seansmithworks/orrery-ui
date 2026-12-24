"use client";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { IconButton } from "../button/Button";
import { SendGlyph, StopGlyph } from "../copy";
import { Textarea } from "../textarea/Textarea";
import { cx } from "../cx";

export type ComposerProps = Omit<
  ComponentProps<"form">,
  "className" | "children" | "onSubmit" | "defaultValue"
> & {
  /** The draft, when you control it; pair with onValueChange, and clear it in onSend. */
  value?: string;
  /** The draft it starts with, when it manages its own; it clears itself after a send. */
  defaultValue?: string;
  /** Called with the draft on each edit. */
  onValueChange?: (value: string) => void;
  /** Called with the draft when the person presses Send or Enter. Never called with an empty draft or while streaming. */
  onSend?: (value: string) => void;
  /** A reply is being written: Send turns into Stop (with onStop), and Enter sends nothing. */
  streaming?: boolean;
  /** Called when the person presses Stop while streaming. */
  onStop?: () => void;
  /** The text box's accessible name. */
  label?: string;
  /** The hint in the empty box. */
  placeholder?: string;
  /** The line under the box, read as the box's description. An empty string removes it. */
  hint?: string;
  /** Buttons at the start of the bar, such as attach: size s IconButtons, each with an aria-label. */
  tools?: ReactNode;
  /** The text and Send on one line, for a chat in a narrow column or on a phone. The box still grows with its text. */
  compact?: boolean;
  /** Blocks typing and sending. */
  disabled?: boolean;
  className?: string;
};

/**
 * Where the person writes a message: a text box that grows with its text (up to eight lines, then it scrolls),
 * a bar with tools at the start and Send at the end, and a hint line under it. Enter sends, Shift+Enter starts a
 * new line, and an input method's Enter is left alone. Send is disabled while the draft is empty; while streaming
 * it becomes Stop. Either one, pressed from the keyboard, puts focus back in the text box. Styles: kit.css
 * (.orr-composer).
 *
 * ```tsx
 * <Composer onSend={(text) => send(text)} streaming={busy} onStop={stop} />
 * ```
 */
export function Composer({
  value,
  defaultValue = "",
  onValueChange,
  onSend,
  streaming = false,
  onStop,
  label = "Message",
  placeholder = "Write a message",
  hint = "Enter sends. Shift+Enter starts a new line.",
  tools,
  compact = false,
  disabled = false,
  className,
  ...rest
}: ComposerProps) {
  const hintId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const draft = value ?? own;
  const empty = draft.trim() === "";

  const change = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };
  const send = () => {
    if (empty || streaming || disabled) return;
    onSend?.(draft);
    if (value === undefined) change("");
  };
  // Send turns off and Stop goes away once pressed, which would drop a keyboard's focus at the top of the page. Only
  // where the button shows its ring: after a pointer, the box would draw one, and a phone would open its keyboard.
  const toBox = (event: MouseEvent<HTMLElement>) => {
    if (event.currentTarget.matches(":focus-visible")) box.current?.focus();
  };

  return (
    <form
      {...rest}
      className={cx("orr-composer", className)}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div
        className="orr-composer__box"
        data-compact={compact ? "" : undefined}
        data-disabled={disabled ? "" : undefined}
      >
        <Textarea
          ref={box}
          bare
          rows={1}
          autoResize
          submitShortcut="enter"
          onSubmit={send}
          value={draft}
          onValueChange={change}
          aria-label={label}
          aria-describedby={hint ? hintId : undefined}
          placeholder={placeholder}
          disabled={disabled}
        />
        <div className="orr-composer__bar">
          <div className="orr-composer__tools">{tools}</div>
          {streaming && onStop ? (
            // Keyed apart from Send: one reused <button> would turn type="submit" mid-click and send the draft.
            <IconButton
              key="stop"
              type="button"
              size={compact ? "m" : "s"}
              aria-label="Stop"
              onClick={(event) => {
                toBox(event);
                onStop();
              }}
            >
              <StopGlyph />
            </IconButton>
          ) : (
            <IconButton
              key="send"
              type="submit"
              size={compact ? "m" : "s"}
              variant="primary"
              aria-label="Send"
              disabled={empty || streaming || disabled}
              onClick={toBox}
            >
              <SendGlyph />
            </IconButton>
          )}
        </div>
      </div>
      {hint && (
        <p id={hintId} className="orr-composer__hint">
          {hint}
        </p>
      )}
    </form>
  );
}
