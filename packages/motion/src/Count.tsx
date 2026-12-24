"use client";
import { useCount, type Counting } from "./useCount.ts";

export type CountProps = {
  value: number;
  format?: Intl.NumberFormatOptions;
};

const write = ({ value, format }: Counting) =>
  new Intl.NumberFormat("en-US", format).format(value === 0 ? 0 : value); // no "-0"

/**
 * A changing number inside a sentence. The final number is in the page at once, so a screen reader always reads that
 * one and it alone sets the width; the counting number is drawn over it and hidden from screen readers. A number on
 * the way that is longer than the final one would cover the words beside it, so then the final one is drawn at once.
 */
export function Count({ value, format }: CountProps) {
  const final = write({ value, format });
  const shown = useCount(value, format, {
    fits: (now) => write(now).length <= final.length,
  });
  return (
    <span className="orr-count">
      <span className="orr-count__final">{final}</span>
      <span className="orr-count__shown" aria-hidden="true">
        {write(shown)}
      </span>
    </span>
  );
}
