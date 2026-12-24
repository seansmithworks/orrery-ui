import { IconButton, Popover, Toolbar, Tooltip } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Toolbar";
export const note = "layout only, no surface";
// The kit's CSS declares the Button's height (its hit target); the toolbar itself has no size of its own.
export const fixedSize = { height: ".orr-button" };

function Glyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function ZoomItem({ label, d }: { label: string; d: string }) {
  return (
    <Tooltip.Root type="label">
      <Tooltip.Trigger
        render={
          <Toolbar.Item
            render={
              <IconButton aria-label={label} variant="quiet">
                <Glyph d={d} />
              </IconButton>
            }
          />
        }
      />
      <Tooltip.Popup>{label}</Tooltip.Popup>
    </Tooltip.Root>
  );
}

type ToolbarState = {
  name: string;
  orientation?: "vertical";
  preview?: string;
  disabled?: boolean;
};

const STATES: ToolbarState[] = [
  { name: "horizontal" },
  { name: "vertical", orientation: "vertical" },
  { name: "focus", preview: "focus" },
  { name: "disabled item", disabled: true },
];

const B = "M6 4h5a3 3 0 0 1 0 6H6zM6 10h6a3 3 0 0 1 0 6H6z";
type Toggle = {
  label: string;
  variant?: "primary" | "secondary";
  size?: "s";
  pressed: boolean;
  disabled?: boolean;
  preview?: string;
};
const TOGGLES: Toggle[] = [
  { label: "Off", pressed: false },
  { label: "Off, hovered", pressed: false, preview: "hover" },
  { label: "On", pressed: true },
  { label: "On, hovered", pressed: true, preview: "hover" },
  { label: "On, focused", pressed: true, preview: "focus" },
  { label: "Off, disabled", pressed: false, disabled: true },
  { label: "On, disabled", pressed: true, disabled: true },
  { label: "Off, primary", pressed: false, variant: "primary" },
  { label: "Off, secondary", pressed: false, variant: "secondary" },
  { label: "On, size s", pressed: true, size: "s" },
];

function ToggleBar() {
  return (
    <Toolbar.Root aria-label="Toggle states">
      {TOGGLES.map((t) => (
        <Toolbar.Item
          key={t.label}
          disabled={t.disabled}
          data-preview={t.preview}
          render={
            <IconButton
              aria-label={t.label}
              variant={t.variant ?? "quiet"}
              size={t.size}
              pressed={t.pressed}
            >
              <Glyph d={B} />
            </IconButton>
          }
        />
      ))}
    </Toolbar.Root>
  );
}

function VariantBar() {
  return (
    <Toolbar.Root aria-label="Item variants">
      <Toolbar.Item variant="primary">Save</Toolbar.Item>
      <Toolbar.Item variant="primary" disabled>
        Publish
      </Toolbar.Item>
      <Toolbar.Item size="s">Copy</Toolbar.Item>
      <Toolbar.Item>A</Toolbar.Item>
      <Popover.Root>
        <Toolbar.Item render={<Popover.Trigger variant="quiet" />}>
          More
        </Toolbar.Item>
        <Popover.Popup>
          <Popover.Close variant="secondary">Done</Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    </Toolbar.Root>
  );
}

export default function ToolbarSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      {STATES.map((s) => (
        <div key={s.name} className="spec-cell" data-cell={s.name}>
          <span className="spec-label" aria-hidden="true">
            {s.name}
          </span>
          <Toolbar.Root aria-label="Orbit controls" orientation={s.orientation}>
            <Toolbar.Item variant="secondary" data-preview={s.preview}>
              Pause
            </Toolbar.Item>
            <Toolbar.Separator />
            <ZoomItem label="Zoom in" d="M10 4v12M4 10h12" />
            <ZoomItem label="Zoom out" d="M4 10h12" />
            <Toolbar.Item variant="quiet" disabled={s.disabled}>
              Reset
            </Toolbar.Item>
            <Toolbar.Item variant="quiet">Share</Toolbar.Item>
          </Toolbar.Root>
        </div>
      ))}
      <div className="spec-cell" data-cell="toggles">
        <span className="spec-label" aria-hidden="true">
          toggles
        </span>
        <ToggleBar />
      </div>
      <div className="spec-cell" data-cell="variants">
        <span className="spec-label" aria-hidden="true">
          variants
        </span>
        <VariantBar />
      </div>
    </div>
  );
}
