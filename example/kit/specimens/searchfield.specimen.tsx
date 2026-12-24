import { SearchField } from "../../../kit";
import type { SearchFieldProps } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "SearchField";
export const note = "strawman";
export const fixedSize = {
  height: ".orr-search__input, .orr-search__clear",
  width: ".orr-search__clear",
};

const STATES: [
  name: string,
  props: Partial<SearchFieldProps> & { "data-preview"?: string },
][] = [
  ["empty", {}],
  ["filled", { defaultValue: "Luna" }],
  ["hover", { "data-preview": "hover" }],
  ["focus", { defaultValue: "Luna", "data-preview": "focus" }],
  ["disabled", { defaultValue: "Luna", disabled: true }],
  ["read-only", { defaultValue: "Luna", readOnly: true }],
  ["label hidden", { hideLabel: true }],
  ["size s", { defaultValue: "Luna", size: "s" }],
];

export default function SearchFieldSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      {STATES.map(([name, props]) => (
        <div key={name} className="spec-cell" data-cell={name}>
          <span className="spec-label" aria-hidden="true">
            {name}
          </span>
          <SearchField label="Search" placeholder="Name" {...props} />
        </div>
      ))}
    </div>
  );
}
