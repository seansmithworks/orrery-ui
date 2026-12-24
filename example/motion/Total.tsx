import { Figure } from "../../kit";
import { useCount } from "../../packages/motion/src";

/** Its own component, because it draws again on every frame of a count and the queue should not. */
export function Total({
  value,
  format,
  label,
}: {
  value: number;
  format?: Intl.NumberFormatOptions;
  label: string;
}) {
  return <Figure {...useCount(value, format)} label={label} />;
}
