import { IconButton, Toolbar, Tooltip } from "../../../kit";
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
    </div>
  );
}
