// Golden example: the status strip of Orbit 7 over the scene. A floating panel named by aria-label,
// with a line of live readings. Spacing is token variables only.
import { Panel } from "../index";

export default function OrbitStatusStrip() {
  return (
    <Panel
      variant="floating"
      density="compact"
      render={<aside />}
      aria-label="Orbit 7 status"
    >
      <p style={{ margin: 0 }}>
        Orbit 7 · altitude 408 km ·{" "}
        <span style={{ color: "var(--text-muted)" }}>docking in 12 min</span>
      </p>
    </Panel>
  );
}
