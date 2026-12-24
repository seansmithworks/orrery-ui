// Golden example: storage on a team plan. The bar turns to caution near the limit, and the mark says where backups stop.
import { Button, Card, Gauge, Heading } from "../index";

export default function Storage() {
  return (
    <Card.Root>
      <Card.Header>
        <Heading level={2}>Storage is nearly full</Heading>
      </Card.Header>
      <Card.Body>
        <Gauge
          label="Used"
          value={412}
          max={500}
          valueText="412 of 500 GB"
          mark={450}
          markLabel="Backups stop at 450 GB"
          tone="caution"
        />
      </Card.Body>
      <Card.Footer>
        <Button>Review large files</Button>
      </Card.Footer>
    </Card.Root>
  );
}
