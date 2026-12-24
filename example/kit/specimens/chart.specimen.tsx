import { BarChart, LineChart, Sparkline } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Chart";
export const note = "strawman";
// The plot's height is chart.css's (5 x --space-40), the sparkline's box too (4 x --space-24 by --space-24).
export const fixedSize = {
  height: ".orr-chart__plot, .orr-sparkline",
  width: ".orr-sparkline",
};

const SERIES = [12, 18, 15, 22, 19, 27, 31, 29, 34];
const at = (v: number) => v;

export default function ChartSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="line">
        <span className="spec-label" aria-hidden="true">
          line
        </span>
        <LineChart
          data={SERIES}
          y={at}
          summary="Builds per day rose from 12 to 34."
          xLabels={["Day 1", "Day 9"]}
          yLabels={["10", "35"]}
          yDomain={[10, 35]}
          highlight={SERIES.length - 1}
          table={{ x: "Day", y: "Builds" }}
        />
      </div>
      <div className="spec-cell" data-cell="area">
        <span className="spec-label" aria-hidden="true">
          area
        </span>
        <LineChart
          data={SERIES}
          y={at}
          area
          summary="Builds per day rose from 12 to 34."
        />
      </div>
      <div className="spec-cell" data-cell="bar">
        <span className="spec-label" aria-hidden="true">
          bar
        </span>
        <BarChart
          data={[8, 14, -4, 11]}
          y={at}
          highlight={1}
          summary="Net seats per week, best in week 2 at 14, one loss of 4."
          xLabels={["Week 1", "Week 4"]}
        />
      </div>
      <div className="spec-cell" data-cell="bar from zero">
        <span className="spec-label" aria-hidden="true">
          bar from zero
        </span>
        <BarChart
          data={[8, 14, 5, 11]}
          y={at}
          highlight={1}
          summary="Seats sold per week, best in week 2 at 14."
          xLabels={["Week 1", "Week 4"]}
        />
      </div>
      <div className="spec-cell" data-cell="sparkline">
        <span className="spec-label" aria-hidden="true">
          sparkline
        </span>
        <p style={{ margin: 0 }}>
          Deploys{" "}
          <Sparkline
            data={SERIES}
            highlight={SERIES.length - 1}
            summary="Up from 12 to 34"
          />{" "}
          this week
        </p>
      </div>
      <div className="spec-cell" data-cell="marked line">
        <span className="spec-label" aria-hidden="true">
          marked line
        </span>
        <LineChart
          data={[0, 12, 43, 68]}
          x={(_, i) => [0, 4, 7, 10][i]}
          y={at}
          yDomain={[0, 100]}
          xDomain={[0, 14]}
          values
          mark={85}
          markLabel="Pass mark 85"
          highlight={3}
          summary="Up from 0 to 68 by day 10, under a pass mark of 85"
          xLabels={["Day 0", "Day 14"]}
        />
      </div>
    </div>
  );
}
