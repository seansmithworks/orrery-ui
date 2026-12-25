"use client";

// Orrery's parts on their own, with everything that opens. ORRERY is the copied folder, or this repo's kit for the reference.
import { useState } from "react";
import { Button, Card, Dialog, Field, Input, Menu, Popover, Select, Switch, Toast, Tooltip } from "ORRERY";

export default function Ours() {
  const [on, setOn] = useState(true);
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div data-shot="card">
        <Card.Root>
          <Card.Header>
            <h3>Orrery&apos;s card</h3>
          </Card.Header>
          <Card.Body>
            <Field.Root>
              <Field.Label>Name</Field.Label>
              <Input defaultValue="Ana Ortiz" />
            </Field.Root>
            <Field.Root>
              <Field.Label>
                <Switch checked={on} onCheckedChange={setOn} />
                Weekly summary
              </Field.Label>
            </Field.Root>
          </Card.Body>
          <Card.Footer>
            <Button variant="primary">Save changes</Button>
            <Button>Cancel</Button>
          </Card.Footer>
        </Card.Root>
      </div>
      <div data-shot="row" style={{ display: "flex", gap: 12 }}>
        <Dialog.Root>
          <Dialog.Trigger>Rename</Dialog.Trigger>
          <Dialog.Popup>
            <Dialog.Header>
              <Dialog.Title>Rename this board</Dialog.Title>
              <Dialog.CloseIcon />
            </Dialog.Header>
            <Dialog.Description>Everyone on it sees the new name.</Dialog.Description>
            <Dialog.Actions>
              <Dialog.Close variant="secondary">Cancel</Dialog.Close>
              <Dialog.Close variant="primary">Rename</Dialog.Close>
            </Dialog.Actions>
          </Dialog.Popup>
        </Dialog.Root>
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item value="copy">Duplicate</Menu.Item>
            <Menu.Separator />
            <Menu.Item value="away">Archive</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Select.Root items={{ mars: "Mars", venus: "Venus" }} defaultValue="mars">
          <Select.Trigger aria-label="Body" />
          <Select.Popup>
            <Select.Item value="mars">Mars</Select.Item>
            <Select.Item value="venus">Venus</Select.Item>
          </Select.Popup>
        </Select.Root>
        <Popover.Root>
          <Popover.Trigger>About</Popover.Trigger>
          <Popover.Popup>
            <Popover.Title>Orbit</Popover.Title>
            <Popover.Description>It takes 27 days.</Popover.Description>
          </Popover.Popup>
        </Popover.Root>
        <Tooltip.Root>
          <Tooltip.Trigger variant="secondary">Hint</Tooltip.Trigger>
          <Tooltip.Popup>Saves the board</Tooltip.Popup>
        </Tooltip.Root>
        <Button onClick={() => Toast.show("Message archived")}>Archive</Button>
      </div>
      <Toast.Region />
    </div>
  );
}
