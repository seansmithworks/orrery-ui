// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let Count: typeof import("./Count.tsx").Count;
let useCount: typeof import("./useCount.ts").useCount;
/** The number alone, as a Figure draws it, with room for any length. */
function Total({ value, format }: import("./Count.tsx").CountProps) {
  const now = useCount(value, format);
  return (
    <span className="orr-count__shown">
      {new Intl.NumberFormat("en-US", now.format).format(now.value)}
    </span>
  );
}
beforeAll(async () => {
  at = await stage();
  ({ Count } = await import("./Count.tsx"));
  ({ useCount } = await import("./useCount.ts"));
});
beforeEach(() => at.setReduced(false));
afterEach(() => at.clear());

const drawn = (host: Element) =>
  host.querySelector(".orr-count__shown")!.textContent!;
const read = (host: Element) =>
  host.querySelector(".orr-count__final")!.textContent!;
const number = (text: string) => Number(text.replace(/[^\d.-]/g, ""));

it("does not count on first load", async () => {
  const { host, unmount } = await at.mount(<Count value={142} />, {
    strict: true,
  });
  const seen = new Set<string>();
  await at.run(300, () => seen.add(drawn(host)));
  expect([...seen]).toEqual(["142"]);
  await unmount();
});

const usd = { style: "currency", currency: "USD" } as const;
it.each([
  [0, 1284, undefined, "1,284"],
  [12, -7, undefined, "-7"],
  [-3, 0, undefined, "0"],
  [1280, 1931.05, usd, "$1,931.05"],
  [50.5, -19.99, usd, "-$19.99"],
  [0.1, 0.425, { style: "percent", maximumFractionDigits: 1 }, "42.5%"],
  [1e6, 1e-3, { maximumFractionDigits: 3 }, "0.001"],
] as const)(
  "%s to %s (%o) ends on exactly %s",
  async (from, to, format, end) => {
    const { host, render, unmount } = await at.mount(
      <Total value={from} format={format} />,
    );
    await render(<Total value={to} format={format} />);
    const seen: string[] = [];
    await at.run(700, () => {
      seen.push(drawn(host));
    });
    expect(new Set(seen).size).toBeGreaterThan(2);
    expect(seen.at(-1)).toBe(end);
    for (const text of seen) {
      expect(number(text)).toBeGreaterThanOrEqual(
        number(to < from ? end : "-9e9"),
      );
      expect(text).not.toMatch(/^-0(\.0*)?$/);
    }
    await unmount();
  },
);

it("the words a screen reader gets are the final ones the whole time", async () => {
  const { host, render } = await at.mount(<Count value={0} />);
  await render(<Count value={1284} />);
  await at.run(500, () => expect(read(host)).toBe("1,284"));
});

it.each([
  [1280.4, 1931.05, "$1,931.05"],
  [1931.05, 1280.4, "$1,280.40"],
  [1931.05, 1280.6, "$1,280.60"],
  [0, 19.99, "$19.99"],
])(
  "money counts in whole units and shows its cents as soon as those are right (%s to %s)",
  async (from, to, final) => {
    const { host, render } = await at.mount(
      <Total value={from} format={usd} />,
    );
    await render(<Total value={to} format={usd} />);
    const seen: string[] = [];
    await at.run(500, () => seen.push(drawn(host)));
    const end = seen.indexOf(final);
    expect(end).toBeGreaterThan(5);
    const whole = `$${new Intl.NumberFormat("en-US").format(Math.round(to))}`;
    for (const text of seen.slice(0, end)) {
      expect(text).toMatch(/^\$[\d,]+$/);
      expect(text).not.toBe(whole);
    }
    for (const text of seen.slice(end)) expect(text).toBe(final);
  },
);

it("money that changes only in cents has nothing to count", async () => {
  const { host, render } = await at.mount(<Total value={1.6} format={usd} />);
  await render(<Total value={1.9} format={usd} />);
  expect(drawn(host)).toBe("$1.90");
});

it("in a sentence, no number on the way is longer than the final one", async () => {
  const { host, render } = await at.mount(<Count value={142} />);
  await render(<Count value={96} />);
  expect(drawn(host)).toBe("96");
  await at.run(500, () => expect(drawn(host)).toBe("96"));
  // Turned around at full speed below 1,000, it would run on past it.
  await render(<Count value={4000} />);
  while (number(drawn(host)) < 500) await at.run(8);
  expect(number(drawn(host))).toBeLessThan(1000);
  await render(<Count value={600} />);
  await at.run(500, () => expect(drawn(host).length).toBeLessThan(4));
  expect(drawn(host)).toBe("600");
});

it("changed with the keyboard, the total is final at once", async () => {
  const { host, render } = await at.mount(<Count value={3} />);
  await at.key(window, "Enter");
  await render(<Count value={900} />);
  expect(drawn(host)).toBe("900");
  // Mid-count too: the count that was running ends.
  await at.pointer("pointerdown", window, {});
  await render(<Count value={5000} />);
  await at.run(48);
  await at.key(window, "Enter");
  await render(<Count value={6000} />);
  await at.run(300, () => expect(drawn(host)).toBe("6,000"));
});

it("whole numbers stay whole on the way", async () => {
  const { host, render, unmount } = await at.mount(<Count value={0} />);
  await render(<Count value={97} />);
  await at.run(500, () => expect(drawn(host)).toMatch(/^\d+$/));
  await unmount();
});

it("a new total mid-count carries on from the number shown, at the speed it had", async () => {
  const { host, render, unmount } = await at.mount(<Total value={0} />);
  await render(<Total value={10000} />);
  const seen: number[] = [];
  const note = () => seen.push(number(drawn(host)));
  await at.run(64, note);
  const speed = seen.at(-1)! - seen.at(-2)!;
  await render(<Total value={20000} />);
  expect(number(drawn(host))).toBe(seen.at(-1));
  await at.run(16, note);
  expect(seen.at(-1)! - seen.at(-2)!).toBeGreaterThan(speed * 0.8);
  // Turned around at full speed, it runs on a little before it comes back. It does not stop dead.
  const top = seen.at(-1)!;
  await render(<Total value={0} />);
  await at.run(16, note);
  expect(seen.at(-1)).toBeGreaterThan(top);
  await at.run(800, note);
  expect(seen.at(-1)).toBe(0);
  await unmount();
});

it("reduced motion shows the new number at once", async () => {
  await at.setReduced(true);
  const { host, render, unmount } = await at.mount(<Count value={3} />);
  await render(<Count value={900} />);
  expect(drawn(host)).toBe("900");
  await unmount();
});

it("removed mid-count, it asks for no more frames", async () => {
  const { render, unmount } = await at.mount(<Count value={0} />);
  await render(<Count value={5000} />);
  await at.run(48);
  await unmount();
  await at.run(48);
  const asked = at.framesAsked();
  await at.run(200);
  expect(at.framesAsked()).toBe(asked);
  expect(at.reduceListeners()).toBe(0);
});
