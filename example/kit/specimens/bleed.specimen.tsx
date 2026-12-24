import { Bleed, Button, Input, Page, PageHeader, Text } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Bleed";
export const note = "strawman";

function Cell({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="spec-cell" data-cell={name}>
      <span className="spec-label" aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

const Hills = () => (
  <svg
    viewBox="0 0 400 200"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <path d="M0 200V150Q100 90 200 140T400 110V200z" fill="var(--layer-2)" />
  </svg>
);

export default function BleedSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <Cell name="picture">
        <Page>
          <Bleed picture={<Hills />} />
        </Page>
      </Cell>
      <Cell name="title and panel">
        <Page>
          <Bleed picture={<Hills />} panel={<Text>Open until 17:00</Text>}>
            <PageHeader size="l" title="North ridge" description="Dry today" />
          </Bleed>
        </Page>
      </Cell>
      <Cell name="column on the selected ground">
        <Page>
          <Bleed
            picture={<Hills />}
            panel={<Text>Open until 17:00</Text>}
            panelShape="column"
            panelColumns={6}
            ground="selected"
          >
            <PageHeader size="l" title="South ridge" description="Wet today" />
          </Bleed>
        </Page>
      </Cell>
      <Cell name="controls on the selected ground">
        <Page>
          <Bleed picture={<Hills />} ground="selected">
            <PageHeader size="l" title="East ridge" description="Clear today" />
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "var(--space-12)",
              }}
            >
              <Input aria-label="Your name" defaultValue="Ada" />
              <Button variant="primary">Book</Button>
              <Button>See the map</Button>
            </div>
          </Bleed>
        </Page>
      </Cell>
    </div>
  );
}
