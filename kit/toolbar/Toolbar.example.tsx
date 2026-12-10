// Golden example: the controls of an orbit view. One toolbar, one Tab stop: Left and Right move between Pause, the
// zoom buttons and Reset. The zoom buttons have no visible text, so each tooltip is its name. Spacing is token
// variables only.
import { useState } from "react";
import { IconButton, Toolbar, Tooltip } from "../index";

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

export default function OrbitControls() {
  const [paused, setPaused] = useState(false);
  const [zoom, setZoom] = useState(1);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-16)",
      }}
    >
      <Toolbar.Root aria-label="Orbit controls">
        <Toolbar.Item onClick={() => setPaused((p) => !p)}>
          {paused ? "Resume" : "Pause"}
        </Toolbar.Item>
        <Toolbar.Separator />
        <Tooltip.Root type="label">
          <Tooltip.Trigger
            render={
              <Toolbar.Item
                onClick={() => setZoom((z) => z * 2)}
                render={
                  <IconButton aria-label="Zoom in" variant="quiet">
                    <Glyph d="M10 4v12M4 10h12" />
                  </IconButton>
                }
              />
            }
          />
          <Tooltip.Popup>Zoom in</Tooltip.Popup>
        </Tooltip.Root>
        <Tooltip.Root type="label">
          <Tooltip.Trigger
            render={
              <Toolbar.Item
                onClick={() => setZoom((z) => z / 2)}
                render={
                  <IconButton aria-label="Zoom out" variant="quiet">
                    <Glyph d="M4 10h12" />
                  </IconButton>
                }
              />
            }
          />
          <Tooltip.Popup>Zoom out</Tooltip.Popup>
        </Tooltip.Root>
        <Toolbar.Item
          variant="quiet"
          disabled={zoom === 1}
          onClick={() => setZoom(1)}
        >
          Reset
        </Toolbar.Item>
      </Toolbar.Root>
      <span role="status">
        {paused ? "Paused" : "Running"}, zoom {zoom}x.
      </span>
    </div>
  );
}
