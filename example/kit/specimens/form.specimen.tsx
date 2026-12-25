import {
  Button,
  Card,
  CheckboxGroup,
  Field,
  Form,
  Input,
} from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Form";
export const note = "strawman";

const Name = () => (
  <Field.Root name="name">
    <Field.Label>Name</Field.Label>
    <Input defaultValue="Orbit 7" />
  </Field.Root>
);

export default function FormSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="rest">
        <span className="spec-label" aria-hidden="true">
          rest
        </span>
        <Form.Root>
          <Form.Group>
            <Form.Legend>Passes</Form.Legend>
            <Form.Description>When it can be heard.</Form.Description>
            <Form.Row>
              <Field.Root name="from">
                <Field.Label>From</Field.Label>
                <Input defaultValue="22:00" />
              </Field.Root>
              <Field.Root name="to">
                <Field.Label>To</Field.Label>
                <Input defaultValue="07:00" />
              </Field.Root>
            </Form.Row>
          </Form.Group>
          <Form.Actions>
            <Button variant="primary" type="submit">
              Save
            </Button>
            <Button type="reset">Discard</Button>
            <Button variant="quiet" tone="negative">
              Delete
            </Button>
          </Form.Actions>
          <Form.Status />
        </Form.Root>
      </div>
      <div className="spec-cell" data-cell="sending">
        <span className="spec-label" aria-hidden="true">
          sending
        </span>
        <Form.Root>
          <Name />
          <Form.Actions>
            <Button variant="primary" type="submit" loading>
              Save
            </Button>
          </Form.Actions>
        </Form.Root>
      </div>
      <div className="spec-cell" data-cell="saved">
        <span className="spec-label" aria-hidden="true">
          saved
        </span>
        <Form.Root>
          <Name />
          <Form.Actions>
            <Button variant="primary" type="submit">
              Save
            </Button>
          </Form.Actions>
          <Form.Status tone="positive">Orbit saved.</Form.Status>
        </Form.Root>
      </div>
      <div className="spec-cell" data-cell="failed">
        <span className="spec-label" aria-hidden="true">
          failed
        </span>
        <Form.Root>
          <Name />
          <Form.Actions>
            <Button variant="primary" type="submit">
              Save
            </Button>
          </Form.Actions>
          <Form.Status tone="negative">Not saved. Try again.</Form.Status>
        </Form.Root>
      </div>
      <div className="spec-cell" data-cell="disabled group">
        <span className="spec-label" aria-hidden="true">
          disabled group
        </span>
        <Form.Root>
          <Form.Group disabled>
            <Form.Legend>Billing</Form.Legend>
            <Form.Description>Set by your organization.</Form.Description>
            <Name />
            <Field.Root>
              <Field.Label>Send receipts to</Field.Label>
              <CheckboxGroup.Root defaultValue={["me"]}>
                <CheckboxGroup.Item value="me">Me</CheckboxGroup.Item>
                <CheckboxGroup.Item value="team">The team</CheckboxGroup.Item>
              </CheckboxGroup.Root>
            </Field.Root>
          </Form.Group>
        </Form.Root>
      </div>
      <div className="spec-cell" data-cell="in a card">
        <span className="spec-label" aria-hidden="true">
          in a card
        </span>
        <Card.Root>
          <Form.Root>
            <Name />
            <Form.Actions>
              <Button variant="primary" type="submit">
                Save
              </Button>
            </Form.Actions>
          </Form.Root>
        </Card.Root>
      </div>
    </div>
  );
}
