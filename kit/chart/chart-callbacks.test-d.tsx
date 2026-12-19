// Typecheck-only (npm run typecheck): the accessor shapes a coding agent writes for a chart must compile and infer
// the datum type from data, so d.visitors is checked against the item shape.
import type { ReactElement } from "react";
import { BarChart, LineChart, Sparkline } from "../index";

const days = [{ date: new Date(Date.UTC(2026, 11, 1)), visitors: 1204 }];

export function ChartCallbacks(): ReactElement {
  return (
    <>
      {/* Accessors read the inferred item. */}
      <LineChart
        data={days}
        x={(d) => d.date}
        y={(d) => d.visitors}
        summary="Visitors"
      />
      {/* The index argument is there for those who want it. */}
      <BarChart
        data={[3, 5, 8]}
        x={(_, i) => `Week ${i + 1}`}
        y={(v) => v}
        highlight={2}
        summary="Up"
      />
      {/* A wrong field fails. */}
      {/* @ts-expect-error: visits is not a field of the item */}
      <LineChart data={days} y={(d) => d.visits} summary="Visitors" />
      <Sparkline data={[1, 2, 3]} summary="Up" />
    </>
  );
}
