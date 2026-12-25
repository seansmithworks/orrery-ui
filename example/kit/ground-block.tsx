import {
  Button,
  Checkbox,
  Field,
  Heading,
  IconButton,
  Input,
  Menu,
  Prose,
  Stack,
  Text,
} from "../../kit";

/**
 * The action block of a phone screen: one line, a quiet line, a field, a choice and what to do about it. The Ground
 * specimen and the every-brand fixture draw the same one, on whatever it stands on.
 */
export function ActionBlock() {
  return (
    <Stack gap={24}>
      <Stack gap={4}>
        <Heading level={2}>Dock at 6:40</Heading>
        <Text tone="muted">The bay is clear until seven.</Text>
      </Stack>
      <Field.Root>
        <Field.Label>Note to the crew</Field.Label>
        <Input placeholder="What should they know?" />
      </Field.Root>
      <Field.Root>
        <Field.Label>
          <Checkbox defaultChecked />
          Tell them when I arrive
        </Field.Label>
      </Field.Root>
      <Stack gap={12}>
        <Stack direction="row" gap={12}>
          <Button variant="primary" className="ground-block__main">
            Start docking
          </Button>
          <Button>Hold here</Button>
        </Stack>
        <Stack direction="row" gap={12}>
          <Menu.Root>
            <Menu.Trigger variant="quiet">Change bay</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item value="north">North bay</Menu.Item>
              <Menu.Item value="south">South bay</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <IconButton variant="quiet" icon="bell" aria-label="Alerts" />
          <Prose>
            <p>
              <a href="#plan">See the plan</a>
            </p>
          </Prose>
        </Stack>
      </Stack>
    </Stack>
  );
}
