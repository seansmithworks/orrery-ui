"use client";
import { Component, useMemo, useState, type ReactNode } from "react";
import { splitReply } from "./blocks";
import type { ChatTurn, DrawPart } from "./source";

const UNDRAWN = "Part of this reply couldn't be drawn.";
const NONE: ReadonlySet<string> = new Set();

/** A part can pass its check and still break while it is drawn. Then it goes, and the chat stays. */
class Guard extends Component<{ children: ReactNode; onBreak: () => void }, { broke: boolean }> {
  state = { broke: false };
  static getDerivedStateFromError() {
    return { broke: true };
  }
  componentDidCatch() {
    this.props.onBreak();
  }
  render() {
    return this.state.broke ? null : this.props.children;
  }
}

/** What a model wrote can break the drawing of it too. */
function attempt(draw: DrawPart, ...given: Parameters<DrawPart>) {
  try {
    return draw(...given);
  } catch (error) {
    console.error(error);
    return null;
  }
}

type Drawn = {
  /** Markdown. */
  words: string;
  /** The parts, and the one quiet line under them. */
  below?: ReactNode;
  copy: string;
  /** It finished, with nothing in it to show. */
  empty?: boolean;
};

/** A reply's words, and its drawn parts when there is a `draw`. Without one, its text is its words. */
export function useDrawn(
  { text, end, streaming }: Pick<ChatTurn, "text" | "end" | "streaming">,
  draw: DrawPart | undefined,
  { busy, send }: Parameters<DrawPart>[1],
): Drawn {
  const [broken, setBroken] = useState(NONE);
  const { words, parts, coming } = useMemo(
    () => (draw ? splitReply(text, streaming ? "arriving" : end ? "cut" : "whole") : { words: text, parts: [] }),
    [text, streaming, end, draw],
  );
  // The parts change when a line ends, not with each word.
  const lines = parts.map(({ line }) => line).join("\n");
  const drawn = useMemo(
    () =>
      parts.map(({ line, node }) => {
        const part = node === undefined || broken.has(line) ? null : attempt(draw!, node, { busy, send });
        return part && { ...part, line };
      }),
    [lines, draw, busy, send, broken],
  );
  if (!draw) return { words, copy: text };

  const good = drawn.filter((part) => part !== null);
  const undrawn = !streaming && good.length < drawn.length;
  const empty = !streaming && !end && !words && !good.length;
  if (empty) return { words, copy: "", empty };
  return {
    words,
    copy: [words, ...good.map(({ copy }) => copy)].filter(Boolean).join("\n\n"),
    below: (good.length > 0 || coming || undrawn) && (
      <>
        {good.length > 0 && (
          // The chat's status line names them, so the log doesn't read out every cell.
          <div className="orr-chat__parts" aria-live="off" data-names={good.map(({ name }) => name.replace(/[^.!?]$/, "$&.")).join(" ")}>
            {drawn.map(
              (part, i) =>
                part && (
                  <Guard key={i} onBreak={() => setBroken((before) => new Set(before).add(part.line))}>
                    {part.element}
                  </Guard>
                ),
            )}
          </div>
        )}
        {coming && (
          <p className="orr-chat__waiting" aria-hidden="true">
            Adding {coming}
          </p>
        )}
        {undrawn && (
          // Said by the status line as well, so the log leaves it out.
          <p className="orr-chat__undrawn" aria-live="off">
            {UNDRAWN}
          </p>
        )}
      </>
    ),
  };
}
