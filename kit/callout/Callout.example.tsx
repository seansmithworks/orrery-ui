// Golden example: notes at the top of a billing page. A caution callout with a title asks for an action; a
// neutral one with only a body gives context. The tone tints the whole box; the title says what it is.
import { Button, Callout, Stack, Text } from "../index";

export default function BillingNotes() {
  return (
    <Stack>
      <Callout tone="caution" title="Your card expires this month">
        <Text>Update it before 31 December so the Team plan keeps running.</Text>
        <Button>Update card</Button>
      </Callout>
      <Callout>Invoices are sent on the first of each month.</Callout>
    </Stack>
  );
}
