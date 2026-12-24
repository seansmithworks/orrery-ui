"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createGlide } from "./glide.ts";
import { useMove } from "./MoveRoot.tsx";
import { byKey } from "./press.ts";

const decimals = (n: number) => {
  const [digits, power = "0"] = String(n).split("e");
  return Math.max(0, (digits.split(".")[1]?.length ?? 0) - Number(power));
};

/** The decimals the number is drawn with: the ones its format always shows, or the ones either end really has. */
export function shownDigits(
  format: Intl.NumberFormatOptions | undefined,
  ...ends: number[]
) {
  const {
    style,
    minimumFractionDigits = 0,
    maximumFractionDigits = 0,
  } = new Intl.NumberFormat("en-US", format).resolvedOptions();
  const percent = style === "percent" ? 2 : 0;
  return Math.min(
    maximumFractionDigits + percent,
    Math.max(minimumFractionDigits + percent, ...ends.map(decimals)),
  );
}

/**
 * The number to hand to the format: a true zero for one that the format rounds to zero, which it would write as "-0".
 * signDisplay: "negative" says the same, but throws in browsers the kit supports.
 */
export function unsigned(
  value: number,
  format: Intl.NumberFormatOptions | undefined,
) {
  if (value > 0) return value;
  const text = new Intl.NumberFormat("en-US", format);
  return text.format(-value) === text.format(0) ? 0 : value;
}

/** What to draw this frame. Spread it on a Figure. */
export type Counting = { value: number; format?: Intl.NumberFormatOptions };

export type UseCountOptions = {
  /** Whether a number on the way may be drawn. The first that may not ends the count: the total is drawn from then on. */
  fits?: (now: Counting) => boolean;
};

const WHOLE = { minimumFractionDigits: 0, maximumFractionDigits: 0 };

/**
 * The number to draw this frame, on its way to `total`: `<Figure {...useCount(total, format)} label="Fares taken" />`.
 * It starts at `total` (nothing counts on first load), never goes past it, and ends on it exactly. On the way it is
 * rounded to the decimals `format` shows; money counts in whole units, and its cents appear as soon as the whole units are right.
 *
 * It renders its component every frame, so give each counting number a small component of its own. Never put it in a
 * live region. In a sentence use Count, which reads as the final number.
 */
export function useCount(
  total: number,
  format?: Intl.NumberFormatOptions,
  { fits }: UseCountOptions = {},
): Counting {
  const { roles, reduced } = useMove();
  // null: the total itself, in its full format.
  const [passing, setPassing] = useState<number | null>(null);
  const [glide] = useState(() => createGlide(total));
  const heading = useRef(total);
  const unwatch = useRef<(() => void) | null>(null);

  // No dependency list: format is usually written inline, a new object every render.
  useLayoutEffect(() => {
    if (Object.is(heading.current, total)) return;
    const from = glide.value.get();
    const money = format?.style === "currency";
    const digits = money ? 0 : shownDigits(format, heading.current, total);
    heading.current = total;
    unwatch.current?.();
    const land = () => {
      unwatch.current?.();
      glide.put(total);
      setPassing(null);
    };
    const round = (n: number) => Number(n.toFixed(digits));
    const drawn = (n: number) => draw(round(n), format);
    if (
      reduced ||
      byKey() ||
      !Number.isFinite(total) ||
      !Number.isFinite(from) ||
      // Only the cents change: there is nothing to count through.
      round(from) === round(total) ||
      fits?.(drawn(from)) === false
    )
      return land();
    // The total as it looks on the way. Once that is reached there is nothing left to count, only the cents to add.
    const goal = round(total);
    // A number that turns around mid-count carries on past `from` first, as anything with speed does.
    const rising = total > from;
    // A spring that bounces comes back past the total. Once the total is drawn it stays.
    let there = false;
    setPassing(round(from));
    glide.go(total, roles.count, { onRest: land });
    unwatch.current = glide.value.on("change", (latest) => {
      if (fits?.(drawn(latest)) === false) return land();
      const next = round(latest);
      there ||= rising ? next >= goal : next <= goal;
      setPassing(there ? null : next);
    });
  });

  useEffect(
    () => () => {
      // Hidden is not always gone: shown again (an Activity), it is at its total, not where it was stopped.
      unwatch.current?.();
      glide.put(heading.current);
      setPassing(null);
    },
    [glide],
  );
  return passing === null
    ? { value: unsigned(total, format), format }
    : draw(passing, format);
}

const draw = (
  value: number,
  format: Intl.NumberFormatOptions | undefined,
): Counting => {
  const drawn = format?.style === "currency" ? { ...format, ...WHOLE } : format;
  return { value: unsigned(value, drawn), format: drawn };
};
