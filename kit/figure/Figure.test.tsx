import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Figure } from "./Figure";

const change = (html: string) =>
  /orr-figure__change"[^>]*>(.*?)<\/span>/s
    .exec(html)![1]
    .replace(/<svg.*?<\/svg>/s, "")
    .replace(/<!-- -->/g, "");

describe("Figure change", () => {
  it("draws a fraction as a percent by default", () => {
    expect(change(renderToString(<Figure value={1688} change={0.042} />))).toBe(
      "+4.2%",
    );
    expect(
      change(
        renderToString(<Figure value={92} change={-0.12} changeAs="percent" />),
      ),
    ).toBe("-12%");
  });
  it("draws an absolute amount with changeAs number, no percent", () => {
    const text = change(
      renderToString(<Figure value={213} change={-81} changeAs="number" />),
    );
    expect(text).toBe("-81");
    expect(text).not.toContain("%");
  });
  it("uses value's format and unit for a number change", () => {
    expect(
      change(
        renderToString(
          <Figure
            value={48312}
            format={{ style: "currency", currency: "USD" }}
            change={-4794}
            changeAs="number"
          />,
        ),
      ),
    ).toBe("-$4,794.00");
    expect(
      change(
        renderToString(
          <Figure value={312} unit="ms" change={18} changeAs="number" />,
        ),
      ),
    ).toBe("+18 ms");
  });
  it("lets changeFormat win", () => {
    expect(
      change(
        renderToString(
          <Figure
            value={1}
            change={0.5}
            changeAs="number"
            changeFormat={{ style: "percent" }}
          />,
        ),
      ),
    ).toBe("+50%");
  });
});
