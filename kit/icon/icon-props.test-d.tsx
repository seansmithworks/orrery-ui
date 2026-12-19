// Typecheck-only (npm run typecheck): the Icon and IconButton icon shapes a coding agent writes must compile, and a
// name outside the set, or a size off the scale, must not.
import type { ReactElement } from "react";
import { Icon, IconButton, type IconName } from "../index";

export function IconProps(): ReactElement {
  const status: IconName = "check";
  return (
    <>
      {/* Decoration beside text: the name alone. */}
      <Icon name="bell" />
      {/* Meaningful alone: a label. A size from the scale. */}
      <Icon name="lock" size={16} label="Private" />
      <Icon name={status} size={24} />
      {/* IconButton draws the icon from its name. */}
      <IconButton icon="close" aria-label="Close" />
      <IconButton icon="more" variant="quiet" size="s" aria-label="More" />
      {/* @ts-expect-error a name outside the set */}
      <Icon name="rocket" />
      {/* @ts-expect-error a size off the scale */}
      <Icon name="bell" size={18} />
      {/* @ts-expect-error an icon button still needs a name */}
      <IconButton icon="close" />
    </>
  );
}
