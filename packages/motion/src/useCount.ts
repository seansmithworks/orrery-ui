"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createGlide } from "./glide.ts";
import { useMove } from "./MoveRoot.tsx";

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
 * The number to draw this frame, on its way to `total`. It starts at `total` (nothing counts on first load), rounds to
 * the decimals `format` shows, never goes past `total`, and ends on it exactly. Pass the same `format` to the Figure.
 *
 * Never put it in a live region: it changes every frame. In a sentence use Count, which reads as the final number.
 */
export function useCount(total: number, format?: Intl.NumberFormatOptions) {
  const { roles, reduced } = useMove();
  const [shown, setShown] = useState(total);
  const [glide] = useState(() => createGlide(total));
  const heading = useRef(total);
  const unwatch = useRef<(() => void) | null>(null);

  // No dependency list: format is usually written inline, a new object every render.
  useLayoutEffect(() => {
    if (Object.is(heading.current, total)) return;
    const from = glide.value.get();
    const digits = shownDigits(format, heading.current, total);
    heading.current = total;
    unwatch.current?.();
    if (reduced || !Number.isFinite(total) || !Number.isFinite(from)) {
      glide.put(total);
      setShown(total);
      return;
    }
    // A number that turns around mid-count carries on past `from` first, as anything with speed does.
    const rising = total > from;
    glide.go(total, roles.count, { onRest: () => setShown(total) });
    unwatch.current = glide.value.on("change", (latest) => {
      const past = rising ? latest >= total : latest <= total;
      // + 0 turns -0 into 0, which a format would draw with a minus sign.
      setShown(past ? total : Number(latest.toFixed(digits)) + 0);
    });
  });

  useEffect(
    () => () => {
      unwatch.current?.();
      glide.stop();
    },
    [glide],
  );
  return shown;
}
