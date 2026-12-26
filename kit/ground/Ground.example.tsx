// Golden example: the one thing a phone screen asks for, on a solid block of the brand's color. The primary button is
// first and widest. The menu opens in its normal colors with nothing set on it. Spacing is token variables only.
import { useState } from "react";
import {
  Button,
  Field,
  Ground,
  Heading,
  Input,
  Menu,
  Stack,
  Text,
} from "../index";

export default function DockingCall() {
  const [bay, setBay] = useState("north");
  const [sent, setSent] = useState(false);

  return (
    <Ground
      render={<section />}
      aria-labelledby="docking-call"
      style={{ maxWidth: "calc(var(--space-72) * 5)" }}
    >
      <Stack gap={24}>
        <Stack gap={4}>
          <Heading level={2} id="docking-call">
            Dock at 6:40
          </Heading>
          <Text tone="muted" role="status">
            {sent ? `The ${bay} bay is yours.` : `The ${bay} bay is clear.`}
          </Text>
        </Stack>
        <Field.Root>
          <Field.Label>Note to the crew</Field.Label>
          <Input placeholder="What should they know?" />
        </Field.Root>
        <Stack direction="row" gap={12}>
          <Button
            variant="primary"
            style={{ flexGrow: 1 }}
            onClick={() => setSent(true)}
          >
            Start docking
          </Button>
          <Menu.Root onAction={setBay}>
            <Menu.Trigger>Change bay</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item value="north">North bay</Menu.Item>
              <Menu.Item value="south">South bay</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Stack>
      </Stack>
    </Ground>
  );
}
