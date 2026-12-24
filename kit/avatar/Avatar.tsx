"use client";
import {
  Children,
  createContext,
  useContext,
  type ComponentProps,
  type ComponentPropsWithRef,
  type ReactNode,
} from "react";
import {
  Avatar as SdkAvatar,
  AvatarFallback,
  AvatarImage,
} from "@ui-sdk/react/avatar";
import { cx } from "../cx";
import { Icon } from "../icon/Icon";
import { initialsOf } from "./initials";

export type AvatarSize = "s" | "m" | "l";

// The size a Stack gives the avatars in it.
const SizeContext = createContext<AvatarSize | undefined>(undefined);

export type AvatarRootProps = Omit<
  ComponentProps<typeof SdkAvatar>,
  "className" | "children" | "render"
> & {
  /** The person's or team's full name. It is what a screen reader reads, and where the initials come from. */
  name: string;
  /** The picture's URL. Without one, and until it loads or when it fails, the initials show. */
  src?: string;
  /** The drawn size: s 24px, m 32px, l 48px. In a Stack, the Stack's. */
  size?: AvatarSize;
  /** The name is written beside it, so screen readers skip the avatar. */
  decorative?: boolean;
  className?: string;
};

/** One person or team: a picture, or the initials of the name while there is none. */
function Root({
  name,
  src,
  size,
  decorative,
  className,
  ...props
}: AvatarRootProps) {
  const inherited = useContext(SizeContext);
  const drawn = size ?? inherited ?? "m";
  const label = name.trim();
  // Two letters do not fit the smallest circle.
  const initials = initialsOf(label, drawn === "s" ? 1 : 2);
  // The whole avatar is one image with one name, so the picture, the initials and the moment between them are never
  // read as three things.
  const named =
    decorative || !label
      ? { "aria-hidden": true }
      : { role: "img", "aria-label": label };
  return (
    <SdkAvatar
      {...props}
      {...named}
      data-size={drawn}
      className={cx("orr-avatar", className)}
    >
      <AvatarFallback className="orr-avatar__initials" aria-hidden="true">
        {initials || <Icon name="user" size={16} />}
      </AvatarFallback>
      {src ? <AvatarImage src={src} alt="" className="orr-avatar__image" /> : null}
    </SdkAvatar>
  );
}

export type AvatarStackProps = Omit<
  ComponentPropsWithRef<"ul">,
  "className" | "aria-label"
> & {
  /** What the people have in common: Reviewers, Crew. A screen reader reads it as the list's name. */
  label: string;
  /** The most avatars drawn. The rest become one count, such as +3. Unset, all are drawn. */
  max?: number;
  /** The size of every avatar in it. */
  size?: AvatarSize;
  /** What a screen reader hears for the count, for a page in another language. Default: "3 more". */
  moreLabel?: (count: number) => string;
  /** Avatar.Root elements, the people who matter most first. */
  children: ReactNode;
  className?: string;
};

/** A few people as one named list, with a count for those it has no room for. */
function Stack({
  label,
  max,
  size = "m",
  moreLabel,
  children,
  className,
  ...props
}: AvatarStackProps) {
  const people = Children.toArray(children);
  const shown = max === undefined ? people : people.slice(0, Math.max(0, max));
  const more = people.length - shown.length;
  return (
    <SizeContext.Provider value={size}>
      {/* The role is said outright: Safari drops a list's when its CSS takes the markers away. */}
      <ul
        role="list"
        {...props}
        aria-label={label}
        className={cx("orr-avatars", className)}
      >
        {shown.map((person, i) => (
          <li key={i} className="orr-avatars__item">
            {person}
          </li>
        ))}
        {more > 0 && (
          <li className="orr-avatars__item">
            <span
              role="img"
              aria-label={moreLabel ? moreLabel(more) : `${more} more`}
              data-size={size}
              className="orr-avatar orr-avatar--more"
            >
              +{more}
            </span>
          </li>
        )}
      </ul>
    </SizeContext.Provider>
  );
}

/**
 * Avatar on UI SDK: a person or a team as a picture, or as initials while it loads, when it fails and when there is
 * none. The box never changes size. Styles: kit.css (.orr-avatar).
 *
 * ```tsx
 * <Avatar.Root name="Ada Lovelace" src="/people/ada.jpg" />
 * <Avatar.Stack label="Reviewers" max={3}>
 *   <Avatar.Root name="Ada Lovelace" />
 *   <Avatar.Root name="Grace Hopper" />
 * </Avatar.Stack>
 * ```
 */
export const Avatar = { Root, Stack };
