import { useState, type ReactNode } from "react";
import {
  Button,
  Card,
  Checkbox,
  Chip,
  Field,
  Ground,
  IconButton,
  Input,
  Menu,
  Panel,
  Radio,
  Switch,
  Text,
} from "../../../kit";
import type { SpecimenProps } from "../specimen";
import { ActionBlock } from "../ground-block";
import { HeldOpenFrame } from "../held-open-frame";
import "../ground-block.css";

export const block = "Ground";
export const note =
  "how far each fill steps off the color: strawman, Sean's call";
export const fixedSize = { height: ".orr-button, .orr-input" };

const cell = (name: string, children: ReactNode) => (
  <div className="spec-cell ground-cell" data-cell={name}>
    <span className="spec-label" aria-hidden="true">
      {name}
    </span>
    {children}
  </div>
);

/** The menu is drawn in the block it was opened from, so the picture shows it taking the page's colors back. */
function HeldMenu() {
  const [ground, setGround] = useState<HTMLDivElement | null>(null);
  return (
    <Ground ref={setGround} className="ground-frame__block">
      {ground && (
        <Menu.Root open modal={false}>
          <Menu.Trigger>Change bay</Menu.Trigger>
          <Menu.Popup container={ground}>
            <Menu.Item value="north" data-highlighted="">
              North bay
            </Menu.Item>
            <Menu.Item value="south">South bay</Menu.Item>
            <Menu.Item value="leave" tone="negative">
              Leave
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      )}
    </Ground>
  );
}

export default function GroundSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      {cell(
        "action block",
        <Ground>
          <ActionBlock />
        </Ground>,
      )}
      {cell(
        "states",
        <Ground className="ground-row">
          <Button variant="primary" data-preview="hover">
            Hover
          </Button>
          <Button variant="primary" data-preview="active">
            Pressed
          </Button>
          <Button variant="primary" data-preview="focus">
            Focus
          </Button>
          <Button data-preview="hover">Hover</Button>
          <Button data-preview="active">Pressed</Button>
          <Button data-preview="focus">Focus</Button>
          <Button disabled>Disabled</Button>
          <Button tone="negative">Remove</Button>
          <IconButton icon="bell" pressed aria-label="Muted" />
          <Chip selected>Near</Chip>
          <Chip selected={false}>Far</Chip>
          <Switch aria-label="Lights" />
          <Switch defaultChecked aria-label="Heat" />
        </Ground>,
      )}
      {cell(
        "fields",
        <Ground className="ground-list">
          <Field.Root invalid>
            <Field.Label>Bay</Field.Label>
            <Input defaultValue="West" />
            <Field.Error match>There is no west bay.</Field.Error>
          </Field.Root>
          <Field.Root disabled>
            <Field.Label>Berth</Field.Label>
            <Input defaultValue="4" />
          </Field.Root>
          <Field.Root>
            <Field.Label>
              <Checkbox />
              Hold the door
            </Field.Label>
          </Field.Root>
          <Radio.Group defaultValue="port" aria-label="Side">
            <Radio.Item value="port">Port</Radio.Item>
            <Radio.Item value="starboard">Starboard</Radio.Item>
          </Radio.Group>
        </Ground>,
      )}
      {cell(
        "on other parts",
        <>
          <Panel data-ground="accent">Orbit 7 docks in 12 min</Panel>
          <Ground>
            <Card.Root>
              <Card.Body>
                <Text>In a card</Text>
                <Text tone="muted">Bay four, until seven.</Text>
              </Card.Body>
            </Card.Root>
          </Ground>
        </>,
      )}
      {cell(
        "menu open",
        <HeldOpenFrame
          className="ground-frame"
          bodyClassName="ground-frame__body"
          title="Menu opened from a colored block, held open"
        >
          {() => <HeldMenu />}
        </HeldOpenFrame>,
      )}
    </div>
  );
}
