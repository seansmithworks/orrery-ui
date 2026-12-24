// Golden example: a table for some of the people you are with. Each count steps or types, and the line under it says the limit.
import { useState } from "react";
import { Button, Field, NumberInput, Stack } from "../index";

export default function TableForSome() {
  const [adults, setAdults] = useState<number | null>(2);
  const [children, setChildren] = useState<number | null>(0);
  const seats = (adults ?? 0) + (children ?? 0);
  return (
    <Stack gap={24}>
      <Field.Root>
        <Field.Label>Adults</Field.Label>
        <NumberInput min={1} max={8} value={adults} onValueChange={setAdults} />
      </Field.Root>
      <Field.Root>
        <Field.Label>Children</Field.Label>
        <NumberInput
          min={0}
          max={6}
          value={children}
          onValueChange={setChildren}
        />
        <Field.Description>High chairs are by the door.</Field.Description>
      </Field.Root>
      <Button variant="primary">{`Hold ${seats} seats`}</Button>
    </Stack>
  );
}
