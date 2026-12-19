// Golden example: two titled groups on a settings page. Each Section is a landmark named by its heading; the
// second draws the brand's rule above it when the brand is ruled. Actions sit at the end of the title row.
import { Button, Section, Switch, Field } from "../index";

export default function NotificationSettings() {
  return (
    <div>
      <Section
        title="Alerts"
        description="What reaches you when an orbit changes."
        actions={<Button size="s">Send a test</Button>}
      >
        <Field.Root>
          <Field.Label>
            <Switch defaultChecked />
            Close passes
          </Field.Label>
        </Field.Root>
      </Section>
      <Section title="Digest" description="One summary a week, on Monday morning.">
        <Field.Root>
          <Field.Label>
            <Switch />
            Weekly digest
          </Field.Label>
        </Field.Root>
      </Section>
    </div>
  );
}
