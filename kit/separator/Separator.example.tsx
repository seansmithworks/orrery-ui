// Golden example: an order summary. The line items, then a rule, then the total: the rule parts two groups that
// spacing alone would run together. The Stack's gap spaces it; the rule adds no margin of its own.
import { Separator, Stack, Text } from "../index";

export default function OrderSummary() {
  return (
    <Stack gap={12}>
      <Text>Team plan, 8 seats: $96.00</Text>
      <Text>Extra storage, 100 GB: $12.00</Text>
      <Separator />
      <Text size="l">Total due today: $108.00</Text>
    </Stack>
  );
}
