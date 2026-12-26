// Golden example: a trail page. The relief map reaches every edge, the title sits on it, and the panel holds what to do.
import {
  Bleed,
  Button,
  DataList,
  Heading,
  Page,
  PageHeader,
  Section,
  Text,
} from "../index";

function Relief() {
  return (
    <svg
      viewBox="0 0 600 260"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="The loop climbs the north ridge and comes back along the lake"
    >
      <rect width="600" height="260" fill="var(--layer-2)" />
      <path
        d="M40 260C90 120 180 150 240 90S420 60 600 130V260z"
        fill="var(--layer-1)"
        stroke="var(--line-strong)"
      />
      <path
        d="M70 230C120 150 200 170 250 120S330 200 220 220 110 250 70 230z"
        fill="none"
        stroke="var(--accent-line)"
        strokeWidth="3"
      />
    </svg>
  );
}

export default function TrailPage() {
  return (
    <Page>
      <Bleed
        picture={<Relief />}
        panel={
          <>
            <Heading level={2}>Today</Heading>
            <DataList.Root>
              <DataList.Item label="Length" value="14 km" />
              <DataList.Item label="Climb" value="620 m" />
            </DataList.Root>
            <Button variant="primary">Start the loop</Button>
          </>
        }
      >
        <PageHeader
          size="l"
          title="North ridge loop"
          description="Dry, with wind on top"
        />
      </Bleed>
      <Section title="On the way">
        <Text>Water at the hut, open until 17:00.</Text>
      </Section>
    </Page>
  );
}
