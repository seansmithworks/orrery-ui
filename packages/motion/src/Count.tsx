"use client";
import { useCount } from "./useCount.ts";

export type CountProps = {
  value: number;
  format?: Intl.NumberFormatOptions;
};

/**
 * A changing number inside a sentence. The final number is in the page at once, so a screen reader always reads that
 * one and it alone sets the width; the counting number is drawn over it and hidden from screen readers.
 */
export function Count({ value, format }: CountProps) {
  const shown = useCount(value, format);
  const { format: write } = new Intl.NumberFormat("en-US", format);
  return (
    <span className="orr-count">
      <span className="orr-count__final">{write(value)}</span>
      <span className="orr-count__shown" aria-hidden="true">
        {write(shown)}
      </span>
    </span>
  );
}
