"use client";
// Shared by Message and CodeBlock: the copy button and the glyphs of the chat parts. Not exported from kit/index.ts;
// each component that uses them is. Styles: kit/copy.css (.orr-copy).
import { useState, type ReactNode } from "react";
import { IconButton } from "./button/Button";

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const CopyGlyph = () => (
  <Glyph>
    <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
    <path d="M13 4.5V4a1.5 1.5 0 0 0-1.5-1.5h-7A1.5 1.5 0 0 0 3 4v7a1.5 1.5 0 0 0 1.5 1.5H5" />
  </Glyph>
);
export const CheckGlyph = () => (
  <Glyph>
    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
  </Glyph>
);
export const RetryGlyph = () => (
  <Glyph>
    <path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9" />
    <path d="M15.5 3.5v3h-3" />
  </Glyph>
);
// The thumbs fill when pressed: copy.css fills the path of a pressed button's glyph.
export const GoodGlyph = () => (
  <Glyph>
    <path
      data-fill=""
      d="M6.5 9l3-6a2 2 0 0 1 2 2v3h4a1.5 1.5 0 0 1 1.5 1.7l-.9 5.6A1.5 1.5 0 0 1 14.6 17H6.5zM6.5 9h-3v8h3"
    />
  </Glyph>
);
export const BadGlyph = () => (
  <Glyph>
    <path
      data-fill=""
      d="M13.5 11l-3 6a2 2 0 0 1-2-2v-3h-4A1.5 1.5 0 0 1 3 10.3l.9-5.6A1.5 1.5 0 0 1 5.4 3h8.1zM13.5 11h3V3h-3"
    />
  </Glyph>
);
export const SendGlyph = () => (
  <Glyph>
    <path d="M10 16V4M5 9l5-5 5 5" />
  </Glyph>
);
export const StopGlyph = () => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <rect x="5.5" y="5.5" width="9" height="9" rx="1.5" />
  </svg>
);

/**
 * A quiet size s IconButton that copies text. After a copy it reads "Copied" with a check, and says so once in a
 * polite status, until focus or the pointer leaves it. No timer: nothing changes while the person is still on it.
 */
export function CopyButton({
  text,
  label,
  copiedLabel = "Copied",
}: {
  /** The text to copy, or a function that reads it at the moment of the press. */
  text: string | (() => string);
  label: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="orr-copy">
      <IconButton
        size="s"
        variant="quiet"
        aria-label={copied ? copiedLabel : label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(
              typeof text === "function" ? text() : text,
            );
            setCopied(true);
          } catch {
            // No clipboard permission: the button stays as it was, so it never claims a copy that did not happen.
          }
        }}
        onBlur={() => setCopied(false)}
        onPointerLeave={() => setCopied(false)}
      >
        {copied ? <CheckGlyph /> : <CopyGlyph />}
      </IconButton>
      <span role="status" className="orr-copy__status">
        {copied ? copiedLabel : ""}
      </span>
    </span>
  );
}
