// Golden example: choose which orbits a report covers. Any number may be ticked, at least one must be, and All ticks or
// clears the rest. The group is named by its label; the browser checks it on submit, and the error shows under it.
import { useState } from "react";
import { Button, CheckboxGroup, Field, Form } from "../index";

const ORBITS = [
  { value: "luna", label: "Luna" },
  { value: "europa", label: "Europa" },
  { value: "vesta", label: "Vesta" },
];

export default function ReportOrbits() {
  const [saved, setSaved] = useState("");

  return (
    <Form.Root
      onInput={() => setSaved("")}
      onSubmit={(event) => {
        event.preventDefault();
        const count = new FormData(event.currentTarget).getAll("orbits").length;
        setSaved(`The report covers ${count} of ${ORBITS.length} orbits.`);
      }}
    >
      <Field.Root>
        <Field.Label>Orbits in this report</Field.Label>
        <CheckboxGroup.Root
          name="orbits"
          required
          defaultValue={["luna"]}
          allValues={ORBITS.map((o) => o.value)}
        >
          <CheckboxGroup.All>All orbits</CheckboxGroup.All>
          {ORBITS.map((o) => (
            <CheckboxGroup.Item key={o.value} value={o.value}>
              {o.label}
            </CheckboxGroup.Item>
          ))}
        </CheckboxGroup.Root>
        <Field.Error match="valueMissing">
          Choose at least one orbit.
        </Field.Error>
      </Field.Root>
      <Form.Actions>
        <Button variant="primary" type="submit">
          Save report
        </Button>
      </Form.Actions>
      <Form.Status tone="positive">{saved}</Form.Status>
    </Form.Root>
  );
}
