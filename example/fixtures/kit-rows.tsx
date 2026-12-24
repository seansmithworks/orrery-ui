// Fixture for the width table in example/kit/data-display.kit.spec.ts: one RowList row per value, bare, in a Card
// and in a Panel, left to right and right to left, with and without a picture, a chevron and a sign.
// Above them, three single cases: a sign after its words, a list sized by its content, and a card whose Remove is a
// Dialog.Trigger (card.kit.spec.ts).
// ?brand=<orrery|riot>. The lists are --w wide; the test sets it on the root. ?only=narrow shows a few, for a picture.
import { Fragment } from "react";
import { createRoot } from "react-dom/client";
import { Button, Card, Chip, Dialog, Icon, Panel, RowList } from "../../kit";
import "../../kit/kit.css";
import orreryCss from "../../tokens/generated/css/orrery.css?raw";
import orrerySystemCss from "../../tokens/generated/css/orrery.system.css?raw";
import riotCss from "../../tokens/generated/css/riot.css?raw";
import riotSystemCss from "../../tokens/generated/css/riot.system.css?raw";

const params = new URLSearchParams(location.search);
const riot = params.get("brand") === "riot";
const narrow = params.get("only") === "narrow";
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

const cases = FLAGS.flatMap((picture) =>
  FLAGS.flatMap((chevron) => [
    ...FLAGS.flatMap((sign) =>
      TEXT.map(([name, value, meta]) => ({
        name,
        meta,
        picture,
        chevron,
        sign,
        trailing: sign ? (
          <>
            <Icon name="check" size={16} />
            {value}
          </>
        ) : (
          value
        ),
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

createRoot(document.getElementById("root")!).render(
  <main
    style={{
      display: "flex",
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
        <div data-extra="by content">
          <RowList.Root aria-label="By content">
            <RowList.Row title="Northwind" trailing="$1,280.00" meta="Today" />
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
                      leading={
                        c.picture ? (
                          <svg width="32" height="32" aria-hidden="true">
                            <circle
                              cx="16"
                              cy="16"
                              r="16"
                              fill="var(--scale-3)"
                            />
                          </svg>
                        ) : undefined
                      }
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
  </main>,
);
