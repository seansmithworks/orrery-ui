// Golden example: the bottom bar of a phone app with four top-level pages. Activity is the page showing, so it is
// current. Each link has a one-word label under its glyph. Spacing is token variables only.
import { useState } from "react";
import { TabBar } from "../index";

function Glyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const PAGES = [
  { href: "#home", label: "Home", d: "M3.5 9 10 3.5 16.5 9v7.5h-13z" },
  { href: "#activity", label: "Activity", d: "M2.5 10h3l2-5 5 10 2-5h3" },
  { href: "#accounts", label: "Accounts", d: "M3 6h14v9H3zM3 9h14" },
  {
    href: "#settings",
    label: "Settings",
    d: "M10 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2",
  },
];

export default function AppTabBar() {
  const [page, setPage] = useState("#activity");
  return (
    <TabBar.Root aria-label="Main">
      {PAGES.map((p) => (
        <TabBar.Item
          key={p.href}
          href={p.href}
          current={page === p.href}
          icon={<Glyph d={p.d} />}
          onClick={(event) => {
            event.preventDefault();
            setPage(p.href);
          }}
        >
          {p.label}
        </TabBar.Item>
      ))}
    </TabBar.Root>
  );
}
