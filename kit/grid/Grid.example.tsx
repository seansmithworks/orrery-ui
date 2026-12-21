// Golden example: three plans side by side. Grid holds three columns on a wide screen and drops to two, then one,
// as the screen narrows. Below it an auto grid fits as many team members as the row allows. Every gap is the
// brand's; nothing is sized by hand.
import { Card, Grid, Heading, Stack, Text } from "../index";

const PLANS = [
  { name: "Starter", note: "Up to three seats and one workspace." },
  { name: "Team", note: "Unlimited seats with shared billing." },
  { name: "Scale", note: "Audit log, single sign-on and uptime terms." },
];

const PEOPLE = ["Ada Ortiz", "Ben Kaur", "Chen Wu", "Dina Rossi", "Eli Park"];

export default function PlanPicker() {
  return (
    <Stack gap={32}>
      <Grid columns={3}>
        {PLANS.map((p) => (
          <Card.Root key={p.name}>
            <Card.Body>
              <Heading level={3}>{p.name}</Heading>
              <Text tone="muted">{p.note}</Text>
            </Card.Body>
          </Card.Root>
        ))}
      </Grid>
      <Grid min="s" gap={12}>
        {PEOPLE.map((name) => (
          <Text key={name}>{name}</Text>
        ))}
      </Grid>
    </Stack>
  );
}
