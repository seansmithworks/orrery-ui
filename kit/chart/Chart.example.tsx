// Golden example: the traffic card of an analytics page. A line of daily visitors with the latest day marked,
// a bar chart of signups per week, and a sparkline beside a number in running text. Every chart is named by a
// summary that states its key numbers, and the line carries its data as a hidden table.
import { BarChart, LineChart, Sparkline } from "../index";

const VISITORS = [
  1204, 1290, 1250, 1380, 1342, 1460, 1520, 1488, 1570, 1610, 1595, 1688,
].map((visitors, i) => ({
  date: new Date(Date.UTC(2026, 11, 1 + i)),
  visitors,
}));

const SIGNUPS = [
  { week: "Nov 10", count: 84 },
  { week: "Nov 17", count: 102 },
  { week: "Nov 24", count: 96 },
  { week: "Dec 1", count: 131 },
  { week: "Dec 8", count: 148 },
];

export default function TrafficOverview() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-32)",
      }}
    >
      <LineChart
        data={VISITORS}
        x={(d) => d.date}
        y={(d) => d.visitors}
        yDomain={[1000, 1800]}
        area
        highlight={VISITORS.length - 1}
        summary="Daily visitors rose from 1,204 on Dec 1 to 1,688 on Dec 12."
        xLabels={["Dec 1", "Dec 12"]}
        yLabels={["1,000", "1,800"]}
        table={{ x: "Day", y: "Visitors" }}
      />
      <BarChart
        data={SIGNUPS}
        x={(d) => d.week}
        y={(d) => d.count}
        highlight={SIGNUPS.length - 1}
        summary="Signups per week, highest in the week of Dec 8 at 148."
        xLabels={["Nov 10", "Dec 8"]}
        yLabels={["0", "148"]}
      />
      <p style={{ margin: 0 }}>
        Conversion is 3.8%{" "}
        <Sparkline
          data={[2.9, 3.1, 3.0, 3.4, 3.6, 3.8]}
          highlight={5}
          summary="Up from 2.9% six weeks ago"
        />{" "}
        and still climbing.
      </p>
    </div>
  );
}
