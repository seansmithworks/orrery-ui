// Golden example: the status lines under a sync job. One line of running text says what happened, a muted
// caption says when, and a larger line leads the block. Sizes are type roles picked by name, never set by hand.
import { Stack, Text } from "../index";

export default function SyncStatus() {
  return (
    <Stack gap={8}>
      <Text size="l">The nightly sync finished with two skipped files.</Text>
      <Text>Both were over the 50 MB limit and stay on your device.</Text>
      <Text size="s" tone="muted">
        Finished at 03:12, took four minutes.
      </Text>
    </Stack>
  );
}
