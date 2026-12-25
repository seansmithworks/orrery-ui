import { CheckboxGroup, Field } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "CheckboxGroup";
export const note = "strawman";
// The box's size is declared in checkbox.css (--space-16); its option row holds text, so it is not locked.
export const fixedSize = { width: ".orr-checkbox", height: ".orr-checkbox" };

type GroupState = {
  name: string;
  root?: { invalid?: boolean; disabled?: boolean };
  value?: string[];
  /** Properties for the box at an index, 0 being All. */
  boxes?: Record<number, Record<string, unknown>>;
  description?: string;
  error?: string;
};

const TOPICS = [
  { value: "replies", label: "Replies" },
  { value: "summary", label: "Weekly summary" },
  { value: "news", label: "Product news" },
];

const STATES: GroupState[] = [
  { name: "none", description: "Choose any that help." },
  { name: "some", value: ["replies"] },
  { name: "all", value: ["replies", "summary", "news"] },
  { name: "hover", boxes: { 1: { "data-preview": "hover" } } },
  { name: "focus", value: ["news"], boxes: { 0: { "data-preview": "focus" } } },
  {
    name: "invalid",
    root: { invalid: true },
    error: "Choose at least one.",
  },
  {
    name: "disabled item",
    value: ["replies"],
    boxes: { 1: { disabled: true } },
    description: "Replies always reach you.",
  },
  {
    name: "disabled",
    root: { disabled: true },
    value: ["summary"],
    description: "Set by your organization.",
  },
];

export default function CheckboxGroupSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      {STATES.map((s) => (
        <div key={s.name} className="spec-cell" data-cell={s.name}>
          <span className="spec-label" aria-hidden="true">
            {s.name}
          </span>
          <Field.Root {...s.root}>
            <Field.Label>Send me</Field.Label>
            {s.description && (
              <Field.Description>{s.description}</Field.Description>
            )}
            <CheckboxGroup.Root
              defaultValue={s.value}
              allValues={TOPICS.map((t) => t.value)}
            >
              <CheckboxGroup.All {...s.boxes?.[0]}>Everything</CheckboxGroup.All>
              {TOPICS.map((t, i) => (
                <CheckboxGroup.Item
                  key={t.value}
                  value={t.value}
                  {...s.boxes?.[i + 1]}
                >
                  {t.label}
                </CheckboxGroup.Item>
              ))}
            </CheckboxGroup.Root>
            {s.error && <Field.Error match>{s.error}</Field.Error>}
          </Field.Root>
        </div>
      ))}
    </div>
  );
}
