// Golden example: a crew member's notification settings. Two groups named by their legends, a row of two short fields,
// a main action, a second one and a destructive one at the far end. The browser checks the fields on submit; the server's
// answer comes back as an error on its field or as a line under the buttons.
import { useState } from "react";
import { Button, CheckboxGroup, Field, Form, Input } from "../index";

const TOPICS = [
  { value: "replies", label: "Mentions and replies" },
  { value: "summary", label: "Weekly summary" },
  { value: "news", label: "Product news" },
];

/** Stands in for a server: it answers after a moment, and one address is taken. */
const send = (email: string) =>
  new Promise<string>((answer) =>
    setTimeout(answer, 400, email === "ada@orbit.dev" ? "taken" : "saved"),
  );

export default function NotificationSettings() {
  const [sending, setSending] = useState(false);
  const [taken, setTaken] = useState(false);
  const [status, setStatus] = useState("");

  return (
    <Form.Root
      onSubmit={async (event) => {
        event.preventDefault();
        const email = String(new FormData(event.currentTarget).get("email"));
        setSending(true);
        setStatus("");
        const answer = await send(email);
        setSending(false);
        setTaken(answer === "taken");
        setStatus(answer === "saved" ? "Settings saved." : "");
      }}
      // Saved is about what was sent, so it goes once anything is edited.
      onInput={() => setStatus("")}
      onReset={() => {
        setTaken(false);
        setStatus("");
      }}
    >
      <Form.Group>
        <Form.Legend>Delivery</Form.Legend>
        <Form.Description>
          We only write when something needs you.
        </Form.Description>
        <Field.Root name="email" invalid={taken ? true : undefined}>
          <Field.Label>Email address</Field.Label>
          <Input
            type="email"
            autoComplete="email"
            required
            defaultValue="ana@orbitlab.co"
            onValueChange={() => setTaken(false)}
          />
          <Field.Description>Used for security alerts too.</Field.Description>
          <Field.Error match="valueMissing">Enter your email address.</Field.Error>
          <Field.Error match="typeMismatch">
            Enter a full address, for example ana@orbitlab.co.
          </Field.Error>
          <Field.Error match={taken}>
            Another crew member uses this address. Enter a different one.
          </Field.Error>
        </Field.Root>
        <Field.Root>
          <Field.Label>Send me</Field.Label>
          <CheckboxGroup.Root
            name="topics"
            required
            defaultValue={["replies", "summary"]}
          >
            {TOPICS.map((t) => (
              <CheckboxGroup.Item key={t.value} value={t.value}>
                {t.label}
              </CheckboxGroup.Item>
            ))}
          </CheckboxGroup.Root>
          <Field.Error match="valueMissing">Choose at least one.</Field.Error>
        </Field.Root>
      </Form.Group>
      <Form.Group>
        <Form.Legend>Quiet hours</Form.Legend>
        <Form.Description>Nothing arrives between these times.</Form.Description>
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
        <Button variant="primary" type="submit" loading={sending}>
          Save changes
        </Button>
        <Button type="reset">Discard</Button>
        <Button
          variant="quiet"
          tone="negative"
          onClick={() => setStatus("Notifications are off.")}
        >
          Turn off all
        </Button>
      </Form.Actions>
      <Form.Status tone="positive">{status}</Form.Status>
    </Form.Root>
  );
}
