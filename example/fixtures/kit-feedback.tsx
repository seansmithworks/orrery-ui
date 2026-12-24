// Fixture for example/kit/toast.kit.spec.ts, emptystate.kit.spec.ts and avatar.kit.spec.ts: the three parts on a page
// with a TabBar and a Dialog, in one brand and mode. ?brand=<name>&theme=<light|dark>&dir=<ltr|rtl>. The brand's
// generated token CSS loads alone, with its prefers-color-scheme block dropped so data-theme picks the mode.
// &nobar drops the TabBar; &tall fills the dialog past a phone's height, &custom gives
// it a title and footer of the app's own, &grow puts in it what can grow. &center keeps it off the bottom edge.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import {
  AppShell,
  Avatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  Icon,
  Input,
  Page,
  RowList,
  Section,
  TabBar,
  Toast,
} from "../../kit";

// Vite's import.meta.glob (the example has no vite/client types).
declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string,
      options: { eager: true; query: string; import: string },
    ): Record<string, T>;
  }
}
const css = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});

const params = new URLSearchParams(location.search);
const brand = params.get("brand") ?? "orrery";
const html = document.documentElement;
html.dataset.brand = brand;
html.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";
html.dir = params.get("dir") === "rtl" ? "rtl" : "ltr";
const style = document.createElement("style");
style.textContent = [`${brand}.css`, `${brand}.system.css`]
  .map((f) =>
    css[`../../tokens/generated/css/${f}`].replace(
      /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
      "",
    ),
  )
  .join("\n");
document.head.prepend(style);
document.body.style.margin = "0";

// The specs show toasts of their own.
Object.assign(window, { toast: Toast.show });

const PICTURE = "/media/orrery-iris-portrait.jpg";
const SIZES = ["s", "m", "l"] as const;
const LONG =
  "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";

function States() {
  return (
    <Page>
      <Section title="People" data-part="Avatar">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-16)" }}>
          {SIZES.map((size) => (
            <Avatar.Root key={size} name="Ada Lovelace" src={PICTURE} size={size} />
          ))}
          {SIZES.map((size) => (
            <Avatar.Root key={size} name="Wanda Maximoff" size={size} />
          ))}
          <Avatar.Root name="Broken Picture" src="/nowhere.png" data-testid="broken" />
          {["王小明", "محمد علي", "דוד לוי", "เกษม สุข", "Лев Толстой"].map((n) => (
            <Avatar.Root key={n} name={n} />
          ))}
        </div>
        {SIZES.map((size) => (
          <Avatar.Stack key={size} label={`Reviewers, ${size}`} size={size} max={3}>
            <Avatar.Root name="Ada Lovelace" src={PICTURE} />
            <Avatar.Root name="Grace Hopper" />
            <Avatar.Root name="Mae Jemison" />
            {Array.from({ length: 12 }, (_, i) => (
              <Avatar.Root key={i} name="Sally Ride" />
            ))}
          </Avatar.Stack>
        ))}
        <Card.Root>
          <RowList.Root aria-label="Crew">
            <RowList.Row
              leading={<Avatar.Root name="Ines Moreau" decorative />}
              title="Ines Moreau"
              secondary="Commander"
              onClick={() => {}}
            />
          </RowList.Root>
        </Card.Root>
      </Section>
      <Section title="Nothing here" data-part="EmptyState">
        <EmptyState
          kind="first"
          level={3}
          title="No flights yet"
          description="Flights you plan appear here, with their crew and launch date."
          actions={
            <>
              <Button variant="primary">Plan a flight</Button>
              <Button variant="quiet">Import flights</Button>
            </>
          }
        />
        <EmptyState
          kind="none"
          level={3}
          title={`No crew match “${LONG}”`}
          description="Check the spelling, or search by first name."
          actions={<Button>Clear search</Button>}
        />
        <EmptyState
          kind="error"
          level={3}
          title="Invoices did not load"
          description="The connection dropped. Nothing was lost."
          actions={<Button>Try again</Button>}
        />
      </Section>
    </Page>
  );
}

/** Four ways a dialog grows: only the last adds nodes. */
function Grows() {
  const [rows, setRows] = useState(0);
  return (
    <div style={{ flex: "none" }}>
      <details>
        <summary>More</summary>
        <div style={{ height: 600 }} />
      </details>
      <img alt="" data-picture style={{ display: "block" }} />
      <textarea aria-label="Notes" />
      <Button onClick={() => setRows(rows + 12)}>Add rows</Button>
      {Array.from({ length: rows }, (_, i) => (
        <p key={i}>Row {i + 1}</p>
      ))}
    </div>
  );
}

function App() {
  const [undone, setUndone] = useState(0);
  return (
    <Page>
      <Section title="Message">
        <Input aria-label="Reply" />
        <Button
          onClick={() =>
            Toast.show("Message archived", {
              action: { label: "Undo", onAction: () => setUndone((n) => n + 1) },
            })
          }
        >
          Archive
        </Button>
        <output data-testid="undone">{undone}</output>
        <Dialog.Root>
          <Dialog.Trigger>Rename</Dialog.Trigger>
          <Dialog.Popup narrow={params.has("center") ? "center" : "sheet"}>
            {params.has("custom") ? (
              <h2 data-title style={{ margin: 0 }}>
                Rename orbit
              </h2>
            ) : (
              <Dialog.Title data-title>Rename orbit</Dialog.Title>
            )}
            {params.has("tall") &&
              Array.from({ length: 14 }, (_, i) => (
                <div key={i} style={{ flex: "none" }}>
                  <Input aria-label={`Name ${i + 1}`} />
                </div>
              ))}
            {params.has("grow") && <Grows />}
            {params.has("custom") && (
              <footer data-footer>
                <Button onClick={() => Toast.show.error("Name not saved")}>
                  Store
                </Button>
              </footer>
            )}
            {!params.has("custom") && (
            <Dialog.Actions>
              <Button
                variant="primary"
                onClick={() =>
                  Toast.show.error("Name not saved", {
                    action: { label: "Try again", onAction: () => {} },
                  })
                }
              >
                Save
              </Button>
              <Dialog.Close>Cancel</Dialog.Close>
            </Dialog.Actions>
            )}
          </Dialog.Popup>
        </Dialog.Root>
      </Section>
    </Page>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppShell
      tabBar={
        params.has("nobar") ? undefined : (
        <TabBar.Root aria-label="Main">
          <TabBar.Item href="#home" current icon={<Icon name="home" />}>
            Home
          </TabBar.Item>
          <TabBar.Item href="#chat" icon={<Icon name="chat" />}>
            Chat
          </TabBar.Item>
          <TabBar.Item href="#you" icon={<Icon name="user" />}>
            You
          </TabBar.Item>
        </TabBar.Root>
        )
      }
    >
      {params.has("states") ? <States /> : <App />}
    </AppShell>
    <Toast.Region />
  </StrictMode>,
);
