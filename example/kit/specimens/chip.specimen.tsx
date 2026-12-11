import { useState } from "react";
import { Button, Chip } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Chip";
export const note = "strawman";
// Height comes from chip.css (--space-32); the remove button's size too (--space-24). A chip's width holds text,
// so it is not locked.
export const fixedSize = {
  height: ".orr-chip",
  width: ".orr-chip__remove",
};

const noop = () => {};

type ChipState = {
  name: string;
  props: Record<string, unknown>;
  text: string;
};

const STATES: ChipState[] = [
  { name: "static", props: {}, text: "Beta" },
  { name: "static counter", props: {}, text: "3 of 6 glimmers" },
  { name: "selectable off", props: { defaultSelected: false }, text: "Ringed" },
  { name: "selected", props: { defaultSelected: true }, text: "Has moons" },
  {
    name: "hover off",
    props: { defaultSelected: false, "data-preview": "hover" },
    text: "Ringed",
  },
  {
    name: "hover selected",
    props: { defaultSelected: true, "data-preview": "hover" },
    text: "Has moons",
  },
  {
    name: "pressed",
    props: { defaultSelected: false, "data-preview": "active" },
    text: "Ringed",
  },
  {
    name: "focus",
    props: { defaultSelected: false, "data-preview": "focus" },
    text: "Ringed",
  },
  {
    name: "disabled off",
    props: { defaultSelected: false, disabled: true },
    text: "Dwarf",
  },
  {
    name: "disabled selected",
    props: { defaultSelected: true, disabled: true },
    text: "Dwarf",
  },
  { name: "removable", props: { onRemove: noop }, text: "Jupiter" },
  {
    name: "disabled removable",
    props: { onRemove: noop, disabled: true },
    text: "Jupiter",
  },
];

/** A live row: removing a chip drops it, and focus moves to the next one. The behaviour suite drives it. */
function LiveRow() {
  const [terms, setTerms] = useState(["Mercury", "Venus", "Earth"]);
  return (
    <div className="spec-cell">
      <span className="spec-label" aria-hidden="true">
        live
      </span>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-20)",
        }}
      >
        <div>
          <Button size="s">Before the row</Button>
        </div>
        <div
          role="group"
          aria-label="Search terms"
          data-live-row=""
          style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-12)" }}
        >
          {terms.map((t) => (
            <Chip
              key={t}
              onRemove={() => setTerms((all) => all.filter((x) => x !== t))}
            >
              {t}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ChipSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      {STATES.map((s) => (
        <div key={s.name} className="spec-cell" data-cell={s.name}>
          <span className="spec-label" aria-hidden="true">
            {s.name}
          </span>
          <div>
            <Chip {...s.props}>{s.text}</Chip>
          </div>
        </div>
      ))}
      <LiveRow />
    </div>
  );
}
