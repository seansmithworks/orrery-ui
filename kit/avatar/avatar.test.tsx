// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Avatar } from "../index";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (ui: ReactNode) => act(() => root.render(ui));
const avatar = () => host.querySelector<HTMLElement>(".orr-avatar")!;
const initials = () => host.querySelector(".orr-avatar__initials")?.textContent;

describe("Avatar.Root", () => {
  it("is one image named by the full name, with a picture, while it loads and when it fails", () => {
    draw(<Avatar.Root name="Ada Lovelace" src="/ada.png" />);
    const img = host.querySelector("img")!;
    const reads = () => {
      expect(avatar().getAttribute("role")).toBe("img");
      expect(avatar().getAttribute("aria-label")).toBe("Ada Lovelace");
      expect(img.alt).toBe("");
    };
    reads();
    expect(initials()).toBe("AL");
    act(() => void img.dispatchEvent(new Event("load")));
    reads();
    expect(initials()).toBe(undefined);
    act(() => void img.dispatchEvent(new Event("error")));
    reads();
    expect(initials()).toBe("AL");
  });

  it("is hidden when the name is beside it, and when there is no name to read", () => {
    draw(<Avatar.Root name="Ada Lovelace" decorative />);
    expect(avatar().getAttribute("aria-hidden")).toBe("true");
    expect(avatar().getAttribute("role")).toBe(null);
    draw(<Avatar.Root name=" " />);
    expect(avatar().getAttribute("aria-hidden")).toBe("true");
    expect(host.querySelector("svg")).not.toBe(null);
  });

  it("is passed over by Tab when a picture is drawn, and keeps a tab stop its caller gives it", () => {
    draw(
      <>
        <Avatar.Root name="Ada Lovelace" src="/ada.png" />
        <Avatar.Root name="Grace Hopper" tabIndex={0} />
      </>,
    );
    act(() => void host.querySelector("img")!.dispatchEvent(new Event("load")));
    const [plain, stop] = host.querySelectorAll<HTMLElement>(".orr-avatar");
    plain.focus();
    expect(document.activeElement).not.toBe(plain);
    stop.focus();
    expect(document.activeElement).toBe(stop);
  });
});

describe("Avatar.Stack", () => {
  const people = ["Ada Lovelace", "Grace Hopper", "Mae Jemison"].map((n) => (
    <Avatar.Root key={n} name={n} />
  ));

  it("is one named list that ends in a count, read in words", () => {
    draw(
      <Avatar.Stack label="Reviewers" max={2} size="l">
        {people}
      </Avatar.Stack>,
    );
    const list = host.querySelector("ul")!;
    expect(list.getAttribute("role")).toBe("list");
    expect(list.getAttribute("aria-label")).toBe("Reviewers");
    const each = [...list.querySelectorAll<HTMLElement>(".orr-avatar")];
    expect(each.map((el) => el.getAttribute("aria-label"))).toEqual([
      "Ada Lovelace",
      "Grace Hopper",
      "1 more",
    ]);
    expect(each.map((el) => el.dataset.size)).toEqual(["l", "l", "l"]);
    expect(each[2].textContent).toBe("+1");
  });

  it("draws everyone and no count when they fit", () => {
    draw(
      <Avatar.Stack label="Reviewers" max={3}>
        {people}
      </Avatar.Stack>,
    );
    expect(host.querySelectorAll("li")).toHaveLength(3);
    expect(host.textContent).not.toContain("+");
  });
});
