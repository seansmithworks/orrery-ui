import type { ComponentPropsWithRef } from "react";
import { cx } from "../cx";

/** The image's frame, width to height. The picture fills it, cropped to the center. */
export type ImageRatio = "16:9" | "3:2" | "4:3" | "1:1" | "3:4";

export type ImageProps = Omit<
  ComponentPropsWithRef<"img">,
  "className" | "children" | "src" | "alt" | "width" | "height"
> & {
  /** The image URL. */
  src: string;
  /** What the image shows, for people who cannot see it. "" marks a decorative image screen readers skip. */
  alt: string;
  /** The frame, width to height. The image fills its container's width and crops to the frame. */
  ratio?: ImageRatio;
  className?: string;
};

/**
 * Image: a picture at the full width of its container in a fixed frame, cropped to the center, so a slow or missing
 * file never shifts the layout. Corners are the brand's panel radius; the frame shows layer-1 until it loads.
 * Loads lazily. Styles: kit.css (.orr-image).
 *
 * ```tsx
 * <Image src="/launch.jpg" alt="The rocket on the pad at dawn" ratio="3:2" />
 * ```
 */
export function Image({
  src,
  alt,
  ratio = "16:9",
  className,
  ...props
}: ImageProps) {
  return (
    <img
      loading="lazy"
      decoding="async"
      {...props}
      src={src}
      alt={alt}
      data-ratio={ratio}
      className={cx("orr-image", className)}
    />
  );
}
