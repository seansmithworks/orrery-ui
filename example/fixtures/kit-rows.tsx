// Fixture for the width table in example/kit/data-display.kit.spec.ts: one RowList row per value, bare, in a Card
// and in a Panel, left to right and right to left, with and without a picture, a chevron and a sign.
// Above them, two single cases: a sign after its words, and a card whose Remove is a Dialog.Trigger
// (card.kit.spec.ts).
// ?brand=<orrery|riot>. The lists are --w wide; the test sets it on the root. ?only=narrow shows a few, for a picture;
// ?only=content, lists in parents sized by their content; ?only=signs, lists of several rows with signs.
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Button, Card, Chip, Dialog, Icon, Panel, RowList } from "../../kit";
import "../../kit/kit.css";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";

const params = new URLSearchParams(location.search);
const riot = params.get("brand") === "riot";
const only = params.get("only");
const narrow = only === "narrow";
document.documentElement.dataset.brand = riot ? "riot" : "orrery";
document.documentElement.dataset.theme = "light";
const style = document.createElement("style");
style.textContent = (
  riot ? [riotCss, riotSystemCss] : [orreryCss, orrerySystemCss]
)
  .map((f) =>
    f.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""),
  )
  .join("\n");
document.head.prepend(style);

const PHRASE = "Waiting on customs in Aberdeen until Monday";
/** name, value, meta. */
const TEXT = [
  ["amount", "$1,280.00"],
  ["amount and date", "$1,280.00", "Due Fri"],
  ["large amount", "-$1,280,000.00"],
  ["time", "2 h 30 min"],
  ["phrase", PHRASE],
  ["email", "harbor.office@northwind-traders.example"],
  ["tracking number", "1Z999AA10123456784"],
  ["url", "https://northwind-traders.example/invoices/2026/1042"],
  ["long meta", "Late", PHRASE],
] as const;
const PARTS = [
  ["button", <Button size="s">Assign</Button>],
  ["chip", <Chip>In transit</Chip>],
] as const;
const HOSTS = { bare: Fragment, card: Card.Root, panel: Panel };
const FLAGS = [false, true];

const signed = (value: string) => (
  <>
    <Icon name="check" size={16} />
    {value}
  </>
);

const cases = FLAGS.flatMap((picture) =>
  FLAGS.flatMap((chevron) => [
    ...FLAGS.flatMap((sign) =>
      TEXT.map(([name, value, meta]) => ({
        name,
        meta,
        picture,
        chevron,
        sign,
        trailing: sign ? signed(value) : value,
      })),
    ),
    // A button cannot sit in a link, so these two come in static rows only.
    ...(chevron ? [] : PARTS).map(([name, trailing]) => ({
      name,
      meta: undefined,
      picture,
      chevron,
      sign: false,
      trailing,
    })),
  ]),
).filter(
  (c) =>
    !narrow ||
    (c.picture === c.chevron && (!c.sign || !c.picture)) ||
    c.name === "button",
);

/** Parents that take their width from the list. */
const PARENTS: Record<string, CSSProperties> = {
  "inline-block": { display: "inline-block" },
  "flex-row item": { display: "flex" },
  float: { float: "inline-start" },
  "auto grid column": {
    display: "grid",
    gridTemplateColumns: "auto auto",
    justifyContent: "start",
  },
  "align-items: flex-start": {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
  },
};
const SIZES = ["m", "l"] as const;
const TITLE = "Northwind Traders of Aberdeen";
/** title, value, sign. */
const CONTENT = [
  [TITLE, "$1,280.00", false],
  [TITLE, "$1,280.00", true],
  ["Fuel", PHRASE, true],
] as const;

function ByContent() {
  return (["ltr", "rtl"] as const).map((dir) =>
    Object.entries(PARENTS).map(([parent, look]) =>
      FLAGS.flatMap((picture) =>
        FLAGS.flatMap((chevron) =>
          SIZES.flatMap((size) =>
            CONTENT.map(([title, value, sign]) => {
              const name = [
                dir,
                parent,
                picture && "picture",
                chevron && "chevron",
                sign && "sign",
                size === "l" && "size l",
                title,
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div key={name} dir={dir} style={{ display: "flow-root" }}>
                  <div style={look}>
                    <RowList.Root
                      size={size}
                      aria-label={name}
                      data-content={name}
                    >
                      <RowList.Row
                        title={title}
                        leading={picture ? <Picture /> : undefined}
                        trailing={sign ? signed(value) : value}
                        meta="Due on Friday, January 8"
                        href={chevron ? "#open" : undefined}
                      />
                    </RowList.Root>
                  </div>
                </div>
              );
            }),
          ),
        ),
      ),
    ),
  );
}

/** title, value, meta; a value in an array has no sign. */
const SIGNS: Record<string, [string, string | [string], string?][]> = {
  statuses: [
    ["Fuel line", "Done"],
    ["Radio", "Needs a look", "46 min"],
    ["Hull survey", "Waiting on customs"],
    ["Northwind Traders", "Late", "Due Fri"],
  ],
  amounts: [
    ["Northwind Traders", "$1,280.00"],
    ["Harbor office", "-$1,280,000.00"],
    ["Kiln & Co.", "$95.00", "Due Fri"],
  ],
  "mixed amounts": [
    ["Northwind Traders", ["$12,800.00"]],
    ["Harbor office", "$1,280.00"],
    ["Kiln & Co.", ["$95.00"], "Due Fri"],
  ],
};

/** A list without signs, until a row with one joins it. */
function Toggled() {
  const [on, setOn] = useState(false);
  return (
    <div>
      <Button onClick={() => setOn(!on)}>Toggle the signed row</Button>
      <RowList.Root
        aria-label="Toggled"
        data-toggled=""
        style={{ width: "var(--w, 320px)" }}
      >
        <RowList.Row title="Northwind Traders" trailing="$1,280.00" href="#a" />
        {on && (
          <RowList.Row title="Radio" trailing={signed("Late")} href="#b" />
        )}
        <RowList.Row title="Kiln & Co." trailing="$95.00" href="#c" />
      </RowList.Root>
    </div>
  );
}

function Signs() {
  return (["ltr", "rtl"] as const).map((dir) =>
    FLAGS.flatMap((chevron) =>
      SIZES.flatMap((size) =>
        Object.entries(SIGNS).map(([kind, rows]) => {
          const name = [
            dir,
            chevron && "chevron",
            size === "l" && "size l",
            kind,
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <RowList.Root
              key={name}
              dir={dir}
              size={size}
              aria-label={name}
              data-signs={name}
              style={{ width: "var(--w, 320px)" }}
            >
              {rows.map(([title, value, meta]) => (
                <RowList.Row
                  key={title}
                  title={title}
                  trailing={typeof value === "string" ? signed(value) : value}
                  meta={meta}
                  href={chevron ? "#open" : undefined}
                />
              ))}
            </RowList.Root>
          );
        }),
      ),
    ),
  );
}

function Picture() {
  return (
    <svg width="32" height="32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="var(--scale-3)" />
    </svg>
  );
}

const root = createRoot(document.getElementById("root")!);
const sheet = (children: ReactNode, wrap = true) => (
  <main
    style={{
      display: wrap ? "flex" : "block",
      flexWrap: "wrap",
      alignItems: "flex-start",
      gap: "var(--space-24)",
      padding: "var(--space-32)",
      background: "var(--page)",
      color: "var(--text)",
      fontFamily: "var(--font-sans)",
      fontSize: "var(--type-size-14)",
      lineHeight: "var(--type-line-height-14)",
    }}
  >
    {children}
  </main>
);

const widths = () => (
  <>
    {!narrow && (
      <>
        <div data-extra="sign last" style={{ width: 200 }}>
          <RowList.Root aria-label="Sign last">
            <RowList.Row
              title="Northwind Traders"
              trailing={
                <>
                  Waiting on customs <Icon name="check" size={16} />
                </>
              }
              meta="46 min"
            />
          </RowList.Root>
        </div>
        <Card.Root data-extra="footer" style={{ width: 440 }}>
          <Card.Footer>
            <Button>Save</Button>
            <Dialog.Root>
              <Dialog.Trigger tone="negative">Remove</Dialog.Trigger>
              <Dialog.Popup>
                <Dialog.Title>Remove this orbit?</Dialog.Title>
              </Dialog.Popup>
            </Dialog.Root>
          </Card.Footer>
        </Card.Root>
      </>
    )}
    {(narrow ? (["ltr"] as const) : (["ltr", "rtl"] as const)).map((dir) =>
      Object.entries(HOSTS)
        .filter(([host]) => !narrow || host === "card")
        .map(([host, Host]) =>
          cases.map((c) => {
            const flags = [
              c.picture && "picture",
              c.chevron && "chevron",
              c.sign && "sign",
            ].filter(Boolean);
            return (
              <div
                key={[dir, host, c.name, ...flags].join()}
                dir={dir}
                style={{ width: "max-content" }}
              >
                <Host>
                  <RowList.Root
                    aria-label={c.name}
                    data-case={[dir, host, ...flags, c.name].join(" ")}
                    data-value={c.name}
                    style={{ width: "var(--w, 240px)" }}
                  >
                    <RowList.Row
                      title="Northwind Traders"
                      secondary="Invoice 1042"
                      leading={c.picture ? <Picture /> : undefined}
                      trailing={c.trailing}
                      meta={c.meta}
                      href={c.chevron ? "#open" : undefined}
                    />
                  </RowList.Root>
                </Host>
              </div>
            );
          }),
        ),
    )}
  </>
);

root.render(
  only === "content"
    ? sheet(<ByContent />, false)
    : sheet(
        only === "signs" ? (
          <>
            <Signs />
            <Toggled />
          </>
        ) : (
          widths()
        ),
      ),
);
