import { Button, Panel } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Panel";

const cell = (name: string, label: string, children: React.ReactNode) => (
  <div className="spec-cell" data-cell={name}>
    <span className="spec-label" aria-hidden="true">
      {label}
    </span>
    {children}
  </div>
);

export default function PanelSpecimen({ panel }: SpecimenProps) {
  const id = (s: string) => `${panel.id}-panel-${s}`;
  return (
    <div className="spec-fields">
      {cell("page", "page, regular", <Panel>Orbit 7 · altitude 408 km</Panel>)}
      {cell(
        "floating",
        "floating, regular",
        <Panel variant="floating">Orbit 7 · altitude 408 km</Panel>,
      )}
      {cell(
        "compact",
        "compact",
        <Panel density="compact">Orbit 7 · docking in 12 min</Panel>,
      )}
      {cell(
        "controls",
        "wrapping a row of controls",
        <Panel
          variant="floating"
          density="compact"
          render={<aside />}
          aria-label="Orbit 7 controls"
          className="panel-extra"
          ref={(el) => el?.setAttribute("data-ref", el.tagName)}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-8)",
            }}
          >
            <Button size="s" variant="quiet" id={id("hold")}>
              Hold
            </Button>
            <Button size="s" variant="primary">
              Dock
            </Button>
          </div>
        </Panel>,
      )}
    </div>
  );
}
