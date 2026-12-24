import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Bleed } from "./Bleed";

describe("Bleed", () => {
  it.each([undefined, null, false] as const)(
    "draws no empty card for a panel of %s",
    (panel) => {
      const html = renderToStaticMarkup(
        <Bleed picture={<svg />} panel={panel}>
          {null}
        </Bleed>,
      );
      expect(html).not.toContain("orr-bleed__panel");
      expect(html).not.toContain("orr-bleed__over");
      expect(html).not.toContain("data-panel");
    },
  );
  it("draws the panel and what sits on the picture", () => {
    const html = renderToStaticMarkup(
      <Bleed picture={<svg />} panel="Open" panelHeight="fill">
        North ridge
      </Bleed>,
    );
    expect(html).toContain('data-panel="fill"');
    expect(html).toContain('orr-bleed__panel">Open');
    expect(html).toContain('orr-bleed__over">North ridge');
  });
});
