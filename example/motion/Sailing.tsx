import { useLayoutEffect, useRef } from "react";
import { Button, DataList, Grid, PageHeader, Section, Stack } from "../../kit";
import { fares, USD, type Ship } from "./ships";
import { Total } from "./Total";

/** One ship's page, loaded when it is first opened. */
export default function Sailing({
  ship,
  onBook,
  onBack,
}: {
  ship: Ship;
  onBook: (by: number) => void;
  onBack: () => void;
}) {
  const heading = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <Stack gap={48}>
      <div ref={heading} tabIndex={-1} className="sailing">
        <PageHeader
          title={ship.id}
          description={`Sailing to ${ship.to}`}
          actions={<Button onClick={onBack}>Back to the queue</Button>}
        />
      </div>
      <Grid columns={2}>
        <Total value={ship.booked} label="Passengers booked" />
        <Total value={fares([ship])} format={USD} label="Fares taken" />
      </Grid>
      <Stack direction="row" gap={12}>
        <Button onClick={() => onBook(25)}>Add 25 passengers</Button>
        <Button onClick={() => onBook(-25)} disabled={ship.booked === 0}>
          Remove 25
        </Button>
      </Stack>
      <Section title="Details">
        <DataList.Root>
          <DataList.Item label="Destination" value={ship.to} />
          <DataList.Item
            label="Fare"
            value={new Intl.NumberFormat("en-US", USD).format(ship.fare)}
          />
          <DataList.Item label="Pier" value="North" />
        </DataList.Root>
      </Section>
    </Stack>
  );
}
