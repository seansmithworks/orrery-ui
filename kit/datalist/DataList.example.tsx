// Golden example: the side panel of a billing page. A description list of plan details, then recent payments as
// rich rows, each one link to its invoice. Spacing is token variables only; the headings name both lists.
import { useId } from "react";
import { DataList, RowList } from "../index";

const PAYMENTS = [
  {
    id: "1042",
    client: "Northwind Traders",
    what: "Invoice 1042",
    amount: "$1,280.00",
    when: "Today",
  },
  {
    id: "1041",
    client: "Kiln & Co.",
    what: "Invoice 1041",
    amount: "$640.50",
    when: "Dec 12",
  },
  {
    id: "1039",
    client: "Harbor Supply",
    what: "Invoice 1039, refunded",
    amount: "-$95.00",
    when: "Dec 9",
  },
];

export default function BillingSummary() {
  const planId = useId();
  const paymentsId = useId();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-32)",
      }}
    >
      <section aria-labelledby={planId}>
        <h3 id={planId} style={{ margin: 0 }}>
          Plan
        </h3>
        <DataList.Root>
          <DataList.Item label="Plan" value="Team, billed yearly" />
          <DataList.Item label="Seats" value="12 of 20" />
          <DataList.Item
            label="Renews"
            value={<time dateTime="2027-03-01">Mar 1, 2027</time>}
          />
        </DataList.Root>
      </section>
      <section aria-labelledby={paymentsId}>
        <h3 id={paymentsId} style={{ margin: 0 }}>
          Recent payments
        </h3>
        <RowList.Root aria-labelledby={paymentsId}>
          {PAYMENTS.map((p) => (
            <RowList.Row
              key={p.id}
              href={`#invoice-${p.id}`}
              title={p.client}
              secondary={p.what}
              trailing={p.amount}
              meta={p.when}
            />
          ))}
        </RowList.Root>
      </section>
    </div>
  );
}
