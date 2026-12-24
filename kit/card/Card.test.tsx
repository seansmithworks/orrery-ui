import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card } from "./Card";

const footer = (children: React.ReactNode) =>
  renderToString(<Card.Footer>{children}</Card.Footer>).replace(
    /^<div class="orr-card__footer">|<\/div>$/g,
    "",
  );

describe("Card.Footer words", () => {
  const days = 2;
  it("puts bare words in one span, joined where React splits them", () => {
    expect(
      footer(
        <>
          <b>Hi</b>
          Saved {days} days ago
        </>,
      ),
    ).toBe("<b>Hi</b><span>Saved 2 days ago</span>");
  });
  it("finds them inside a fragment, and joins them across its edge", () => {
    expect(
      footer([
        "Saved ",
        <hr key="a" />,
        <span key="b">
          <>x</>
        </span>,
      ]),
    ).toBe("<span>Saved </span><hr/><span>x</span>");
    const nested = (
      <Card.Footer>
        Saved{" "}
        <>
          {days} days ago
          <hr />
        </>
        <hr />
      </Card.Footer>
    );
    expect(renderToString(nested)).toBe(
      '<div class="orr-card__footer"><span>Saved 2 days ago</span><hr/><hr/></div>',
    );
  });
  it("leaves a lone space alone", () => {
    expect(footer([<hr key="a" />, " ", <br key="b" />])).toBe("<hr/> <br/>");
  });
});
