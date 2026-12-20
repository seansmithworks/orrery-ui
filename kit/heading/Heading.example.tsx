// Golden example: the outline of a release note. One h1 for the page, h2 for each part, h3 for a change inside
// it. Each level picks its tag and its size together, so the outline and the look never disagree.
import { Heading, Stack, Text } from "../index";

export default function ReleaseNote() {
  return (
    <Stack>
      <Heading level={1}>Release 4.2</Heading>
      <Heading level={2}>Improvements</Heading>
      <Heading level={3}>Faster search</Heading>
      <Text>Results now appear as you type, even in large workspaces.</Text>
      <Heading level={4}>Known issue</Heading>
      <Text>Saved filters from 4.0 need to be saved again.</Text>
    </Stack>
  );
}
