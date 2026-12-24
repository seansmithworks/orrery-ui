import { useState } from "react";
import {
  BarChart,
  Button,
  Callout,
  CodeBlock,
  Figure,
  PageHeader,
  Prose,
  RowList,
  Section,
  Table,
  Text,
} from "./kit";

const WEEKS = [
  { week: "Feb 2", loans: 58 },
  { week: "Feb 9", loans: 61 },
  { week: "Feb 16", loans: 55 },
  { week: "Feb 23", loans: 67 },
  { week: "Mar 2", loans: 74 },
  { week: "Mar 9", loans: 82 },
  { week: "Mar 16", loans: 79 },
  { week: "Mar 23", loans: 93 },
  { week: "Mar 30", loans: 104 },
  { week: "Apr 6", loans: 118 },
];

// Still to come back today, tools with a hold first.
const DUE_TODAY = [
  { tool: "Rotary hammer drill", borrower: "Amara Quist", hold: true },
  { tool: "Wallpaper steamer", borrower: "Felix Tran", hold: true },
  { tool: "Garden tiller", borrower: "Nora Castellan", hold: true },
  { tool: "Cordless nailer", borrower: "Hugh Abernathy", hold: false },
  { tool: "Socket set, metric", borrower: "Soo-jin Park", hold: false },
  { tool: "Paint sprayer", borrower: "Idris Cole", hold: false },
  { tool: "Moving dolly", borrower: "Beatriz Salas", hold: false },
];

const DUE_PREVIEW = 4;

const OVERDUE = [
  { tool: "Post-hole digger", borrower: "Marisol Vega", due: "Mar 30", daysLate: 16, status: "No reply" },
  { tool: "Tile saw", borrower: "Owen Lindqvist", due: "Apr 3", daysLate: 12, status: "No reply" },
  { tool: "Extension ladder", borrower: "Dana Whitlock", due: "Apr 7", daysLate: 8, status: "Reminded" },
  { tool: "Orbital sander", borrower: "Ravi Menon", due: "Apr 9", daysLate: 6, status: "Coming today" },
  { tool: "Hedge trimmer", borrower: "Colette Brandt", due: "Apr 11", daysLate: 4, status: "Not reminded" },
  { tool: "Pipe wrench set", borrower: "Jun Abara", due: "Apr 13", daysLate: 2, status: "Not reminded" },
];

// The word carries the status; the role only backs it.
const STATUS_TONE: Record<string, string> = {
  "No reply": "negative",
  "Not reminded": "caution",
  "Coming today": "positive",
  Reminded: "neutral",
};

const ACTIVITY = [
  { what: "Circular saw returned", who: "Lena Fairweather, checked in by Tom", time: "1:38 PM" },
  { what: "Stud finder borrowed", who: "Marcus Hale, due back April 22", time: "1:15 PM" },
  { what: "Pressure washer 2 sent to repair", who: "Logged by Priya", time: "12:50 PM" },
  { what: "New member joined", who: "Greta Osei, signed up by Priya", time: "11:24 AM" },
];

export default function DeskOverview() {
  const [showAll, setShowAll] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(true);
  const [reminded, setReminded] = useState(false);

  const dueToday = showAll ? DUE_TODAY : DUE_TODAY.slice(0, DUE_PREVIEW);
  const overdue = OVERDUE.map((loan) =>
    reminded && loan.status === "Not reminded" ? { ...loan, status: "Reminded" } : loan,
  ).sort((a, b) => (oldestFirst ? b.daysLate - a.daysLate : a.daysLate - b.daysLate));

  return (
    <main className="desk">
      <div className="desk__frame">
        <PageHeader
          title="Fernhill Tool Library"
          description="Wednesday, April 15. Priya and Tom are at the desk until 6:00 PM."
          actions={
            <>
              <Button onClick={() => window.print()}>Print this page</Button>
              <Button
                variant="primary"
                disabled={reminded}
                focusableWhenDisabled
                onClick={() => setReminded(true)}
              >
                {reminded ? "Reminders sent" : "Send 2 reminders"}
              </Button>
            </>
          }
        />

        <div className="desk__body">
          <div className="desk__today">
            <section className="desk__hero" aria-label="Due today">
              <Figure
                size="display"
                value={18}
                label="Tools due back today"
                change={4}
                changeAs="number"
                changeTone="neutral"
                changeLabel="vs last Wednesday"
              />
              <Prose>
                <p>
                  Eleven of the 18 were back by 1:40 PM, which leaves seven to
                  come before we close. Three of those have someone waiting, so
                  check them in first and leave the hold tag on the handle.
                </p>
              </Prose>
            </section>

            <Callout tone="caution" title="Pressure washer 2 is off the shelf">
              <p>
                Its trigger valve leaks under load. Offer pressure washer 1
                instead, which is free until Saturday.
              </p>
            </Callout>

            <Section
              title="Still to come back"
              description="Holds are listed first."
              actions={
                <Button
                  size="s"
                  aria-expanded={showAll}
                  aria-controls="due-today"
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll ? "Show fewer" : "Show all 7"}
                </Button>
              }
            >
              <RowList.Root id="due-today" aria-label="Still to come back">
                {dueToday.map((loan) => (
                  <RowList.Row
                    key={loan.tool}
                    title={loan.tool}
                    secondary={loan.borrower}
                    trailing={loan.hold ? "Hold waiting" : undefined}
                  />
                ))}
              </RowList.Root>
            </Section>

            <Section title="Closing the day">
              <Text>
                After the last return, run this at the desk computer. It saves
                the count and lists anything still out.
              </Text>
              <CodeBlock language="bash" children="fernhill close --day 2026-04-15" />
            </Section>
          </div>

          <div className="desk__record">
            <Section
              title="Loans each week"
              description="118 last week, twice what we lent in early February."
            >
              <BarChart
                className="desk__chart"
                data={WEEKS}
                x={(d) => d.week}
                y={(d) => d.loans}
                yDomain={[0, 120]}
                highlight={WEEKS.length - 1}
                summary="Loans each week rose from 58 in the week of Feb 2 to 118 in the week of Apr 6."
                xLabels={["Week of Feb 2", "Week of Apr 6"]}
                yLabels={["0", "120"]}
                table={{ x: "Week of", y: "Loans" }}
              />
            </Section>

            <Section
              title="Overdue"
              description={
                <span role="status">
                  {reminded
                    ? "Colette and Jun have been reminded. Two others still need a call."
                    : "Six tools are late. Two borrowers have not been reminded yet."}
                </span>
              }
            >
              <div className="desk__scroll">
                <Table.Root className="desk__table" aria-label="Overdue tools">
                  <Table.Head>
                    <Table.Row>
                      <Table.Header>Tool</Table.Header>
                      <Table.Header>Borrower</Table.Header>
                      <Table.Header>Due</Table.Header>
                      <Table.Header
                        numeric
                        sort={oldestFirst ? "descending" : "ascending"}
                        onSort={() => setOldestFirst(!oldestFirst)}
                      >
                        Days late
                      </Table.Header>
                      <Table.Header>Status</Table.Header>
                    </Table.Row>
                  </Table.Head>
                  <Table.Body>
                    {overdue.map((loan) => (
                      <Table.Row key={loan.tool}>
                        <Table.Cell className="desk__tool">{loan.tool}</Table.Cell>
                        <Table.Cell>{loan.borrower}</Table.Cell>
                        <Table.Cell className="desk__due">{loan.due}</Table.Cell>
                        <Table.Cell numeric>{loan.daysLate}</Table.Cell>
                        <Table.Cell className="desk__status">
                          <span data-tone={STATUS_TONE[loan.status]}>{loan.status}</span>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </div>
            </Section>

            <Section title="Recent activity">
              <RowList.Root aria-label="Recent activity">
                {ACTIVITY.map((entry) => (
                  <RowList.Row
                    key={entry.what}
                    title={entry.what}
                    secondary={entry.who}
                    trailing={entry.time}
                  />
                ))}
              </RowList.Root>
            </Section>
          </div>
        </div>

        <footer className="desk__footer">
          <p className="desk__note">
            Counts update each time a tool is scanned. The last scan was at
            1:38 PM.
          </p>
        </footer>
      </div>
    </main>
  );
}
