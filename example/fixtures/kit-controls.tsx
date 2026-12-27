// Fixture for example/kit/controls.kit.spec.ts: rows with controls, and a page header with an action. Also
// records.kit.spec.ts: a Table that draws records where it is narrow.
// ?view=<list|page|keys|records|header|matrix|sticky|buttons>&brand=<name>&theme=<light|dark>. In list, --w is the width of every list.
import { useState, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Avatar,
  Button,
  Checkbox,
  DataList,
  Icon,
  IconButton,
  PageHeader,
  RowList,
  Select,
  Stack,
  Table,
  Toast,
} from "../../kit";
import "../../kit/kit.css";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "list";
const brand = params.get("brand") ?? "orrery";
document.documentElement.dataset.brand = brand;
document.documentElement.dataset.theme = params.get("theme") ?? "light";
// The brand's tokens, without the system's mode block, so data-theme alone picks the mode.
const tokens = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});
const style = document.createElement("style");
style.textContent = [`${brand}.css`, `${brand}.system.css`]
  .map((file) =>
    tokens[`../../tokens/generated/css/${file}`].replace(
      /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
      "",
    ),
  )
  .join("\n");
document.head.prepend(style);
// Else the browser's 8px pushes the lists 8px into the page's own 16px gutter.
document.body.style.margin = "0";
// Not a plain import: the page is newer than this file.
const pages = import.meta.glob<{ default: ComponentType }>(
  [
    "../../kit/datalist/MemberList.example.tsx",
    "../../kit/table/KeyList.example.tsx",
  ],
  { eager: true },
);

const ROLES = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  billing: "Billing and invoices",
};

function Role({ who, value = "member" }: { who: string; value?: string }) {
  const [role, setRole] = useState(value);
  return (
    <Select.Root
      items={ROLES}
      value={role}
      onValueChange={(next) => setRole(String(next))}
    >
      <Select.Trigger size="s" aria-label={`Role for ${who}`} />
      <Select.Popup align="end">
        {Object.entries(ROLES).map(([id, label]) => (
          <Select.Item key={id} value={id}>
            {label}
          </Select.Item>
        ))}
      </Select.Popup>
    </Select.Root>
  );
}
const Trash = ({ who }: { who: string }) => (
  <IconButton
    icon="trash"
    variant="quiet"
    tone="negative"
    size="s"
    aria-label={`Remove ${who}`}
  />
);
/** What a row's own component returns: the row sees one element, and the page shows two controls. */
const Controls = ({ who, value }: { who: string; value?: string }) => (
  <>
    <Role who={who} value={value} />
    <Trash who={who} />
  </>
);
/** A component that leaves out the control an owner doesn't have, and one that says the word in its place. */
const NoRole = ({ who, owner }: { who: string; owner?: boolean }) => (
  <>
    {owner ? null : <Role who={who} />}
    <Trash who={who} />
  </>
);
const Word = ({ who, owner }: { who: string; owner?: boolean }) =>
  owner ? "Owner" : <Controls who={who} />;
const Quiet = ({ children }: { children: string }) => (
  <Button variant="quiet" size="s">
    {children}
  </Button>
);

const LONG = "hana.kobayashi@contractors.northwind.example";
/** What each list's four rows end in. The last row has none. */
const LISTS: Record<string, ReactNode[]> = {
  icons: [
    <>
      Owner
      {null}
    </>,
    <>
      <Role who="Marcus Bell" value="admin" />
      <Trash who="Marcus Bell" />
    </>,
    <>
      <Role who="Hana Kobayashi" />
      <Trash who="Hana Kobayashi" />
    </>,
  ],
  words: [
    <>
      <Role who="Priya Raman" value="owner" />
      <Quiet>Remove</Quiet>
    </>,
    <>
      {null}
      <Quiet>Remove</Quiet>
    </>,
    <>
      <Role who="Hana Kobayashi" />
      <Quiet>Cancel invite</Quiet>
    </>,
  ],
  three: [
    <>
      <Role who="Priya Raman" />
      <Button size="s">Resend</Button>
      <Quiet>Remove</Quiet>
    </>,
    <>
      <Role who="Marcus Bell" />
      <Button size="s">Send again</Button>
      <Quiet>Cancel invite</Quiet>
    </>,
    <>
      <Role who="Hana Kobayashi" />
      {null}
      <Quiet>Remove</Quiet>
    </>,
  ],
  // No row holds a fragment: nothing but what is drawn says there are two.
  component: [
    "Owner",
    <Controls who="Marcus Bell" value="billing" />,
    <Controls who="Hana Kobayashi" />,
  ],
  "missing first": [
    <NoRole who="Priya Raman" owner />,
    <NoRole who="Marcus Bell" />,
    <NoRole who="Hana Kobayashi" />,
  ],
  "missing last": [
    <>
      <Role who="Priya Raman" />
      {null}
    </>,
    <>
      <Role who="Marcus Bell" value="billing" />
      <Trash who="Marcus Bell" />
    </>,
    <Controls who="Hana Kobayashi" />,
  ],
  "own word": [
    <Word who="Priya Raman" owner />,
    <Word who="Marcus Bell" />,
    <Word who="Hana Kobayashi" />,
  ],
  stack: [
    <Stack direction="row">
      <NoRole who="Priya Raman" owner />
    </Stack>,
    <Stack direction="row">
      <Controls who="Marcus Bell" value="billing" />
    </Stack>,
    <Stack direction="row">
      <Controls who="Hana Kobayashi" />
    </Stack>,
  ],
  "stack of one": [
    <Stack direction="row">
      <Trash who="Priya Raman" />
    </Stack>,
    <Stack>
      <Trash who="Marcus Bell" />
    </Stack>,
    <Stack direction="row">
      <Trash who="Hana Kobayashi" />
    </Stack>,
  ],
  one: [
    <Trash who="Priya Raman" />,
    <Trash who="Marcus Bell" />,
    <Trash who="Hana Kobayashi" />,
  ],
};
const PEOPLE = [
  ["Priya Raman", "priya@northwind.example"],
  ["Marcus Bell", "marcus@northwind.example"],
  ["Hana Kobayashi", LONG],
  ["Tom Lindqvist", "tom@northwind.example"],
];

const Lists = () =>
  (["ltr", "rtl"] as const).map((dir) =>
    Object.entries(LISTS).flatMap(([kind, actions]) =>
      [false, true].map((href) => {
        const name = [dir, kind, href && "links"].filter(Boolean).join(" ");
        return (
          <RowList.Root
            key={name}
            dir={dir}
            data-list={name}
            aria-label={name}
            style={{ width: "var(--w, 320px)" }}
          >
            {PEOPLE.map(([who, email], i) => (
              <RowList.Row
                key={who}
                // One row has no picture: its words still stand in line.
                leading={
                  i === 1 ? undefined : <Avatar.Root name={who} decorative />
                }
                title={who}
                secondary={email}
                href={href ? `#${who}` : undefined}
                actions={actions[i]}
              />
            ))}
          </RowList.Root>
        );
      }),
    ),
  );

/** A list in a parent that takes its width from it. */
const Sized = () => (
  <div style={{ display: "flex" }}>
    <RowList.Root data-sized="" aria-label="Sized by its content">
      <RowList.Row
        title="Priya Raman"
        secondary="priya@northwind.example"
        actions={LISTS.icons[1]}
      />
    </RowList.Root>
  </div>
);

/** Two controls in an element of the caller's own, laid out by it. */
const Wrapped = () => (
  <RowList.Root
    data-wrapped=""
    aria-label="Wrapped"
    style={{ width: "var(--w, 320px)" }}
  >
    {PEOPLE.slice(0, 2).map(([who, email]) => (
      <RowList.Row
        key={who}
        title={who}
        secondary={email}
        actions={
          <div style={{ display: "flex", gap: "var(--space-12)" }}>
            <Controls who={who} />
          </div>
        }
      />
    ))}
  </RowList.Root>
);

/** The same two, one over the other: in the kit's Stack, and in an element of the caller's own. */
const Stacked = () => (
  <RowList.Root
    data-stack=""
    aria-label="In a Stack"
    style={{ width: "var(--w, 320px)" }}
  >
    {PEOPLE.map(([who, email], i) => (
      <RowList.Row
        key={who}
        title={who}
        secondary={email}
        actions={
          i % 2 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-12)",
              }}
            >
              <Controls who={who} value="billing" />
            </div>
          ) : (
            <Stack>
              <Controls who={who} />
            </Stack>
          )
        }
      />
    ))}
  </RowList.Root>
);

/** A list in a column that centers what is in it. */
const Centered = () => (
  <div
    data-column=""
    style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      width: "100%",
    }}
  >
    <RowList.Root data-centered="" aria-label="Centered">
      <RowList.Row
        title="Priya Raman"
        secondary="priya@northwind.example"
        actions={LISTS.icons[1]}
      />
    </RowList.Root>
  </div>
);

/** A quiet delete in each of its states, and a plain toggle to hold the one that is on against. */
const Buttons = () => {
  const trash = {
    icon: "trash",
    variant: "quiet",
    tone: "negative",
  } as const;
  return (
    <div style={{ display: "flex", gap: "var(--space-24)" }}>
      <IconButton {...trash} aria-label="rest" />
      <IconButton {...trash} aria-label="on" pressed />
      <IconButton icon="trash" variant="quiet" aria-label="plain on" pressed />
      <IconButton {...trash} aria-label="disabled" disabled />
      <IconButton {...trash} aria-label="disabled on" disabled pressed />
      <IconButton {...trash} aria-label="sending" loading />
      {/* As Menu and Popover mark the button whose popup is showing. */}
      <IconButton
        {...trash}
        aria-label="opens"
        aria-haspopup="dialog"
        aria-expanded
      />
    </div>
  );
};

const Headers = () => (
  <>
    <div data-header="short">
      <PageHeader
        title="Members"
        description="7 people, 1 invited"
        actions={<Button variant="primary">Invite</Button>}
      />
    </div>
    <div data-header="wordy">
      <PageHeader
        title="Members"
        description="Invite people, set their roles, and remove access."
        actions={<Button variant="primary">Invite</Button>}
      />
    </div>
    <div data-header="long words">
      <PageHeader
        title="API keys"
        description="Secret keys let your code call this project’s API. Keep them out of browsers and public repos."
        actions={<Button variant="primary">Create key</Button>}
      />
    </div>
    <div data-header="long words l">
      <PageHeader
        size="l"
        title="Keys"
        description="Secret keys let your code call this project’s API. Keep them out of browsers and public repos."
        actions={<Button variant="primary">Create key</Button>}
      />
    </div>
    {(
      [
        [
          "icon",
          <Button variant="primary">
            <Icon name="plus" />
            Create key
          </Button>,
        ],
        [
          "in a column",
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-8)",
            }}
          >
            <Button variant="primary">Create key</Button>
            <Button>Import</Button>
          </div>,
        ],
        [
          "in a row",
          <Stack direction="row" gap={12}>
            <Button>Import a key</Button>
            <Button variant="primary">Create key</Button>
          </Stack>,
        ],
        [
          "too wide",
          <Stack direction="row" gap={12}>
            <Button>Import from a file</Button>
            <Button variant="primary">Create key</Button>
          </Stack>,
        ],
        [
          "large",
          <Button size="l" variant="primary">
            Create key
          </Button>,
        ],
      ] as [string, ReactNode][]
    ).map(([name, actions]) => (
      <div key={name} data-header={name}>
        <PageHeader
          title="API keys"
          description="Secret keys let your code call this project’s API. Keep them out of browsers and public repos."
          actions={actions}
        />
      </div>
    ))}
    <div data-header="no words">
      <PageHeader
        title="API keys"
        actions={<Button variant="primary">Create key</Button>}
      />
    </div>
    <div data-header="long title">
      <PageHeader
        title="Everyone in the Aberdeen office"
        description="7 people, 1 invited"
        actions={<Button variant="primary">Invite</Button>}
      />
    </div>
    <div data-header="two">
      <PageHeader
        title="Members"
        description="7 people, 1 invited"
        actions={
          <>
            <Button>Export everyone</Button>
            <Button variant="primary">Invite people</Button>
          </>
        }
      />
    </div>
  </>
);

/** Every kind of actions beside every kind of title: nothing in a header may touch anything else. */
const MatrixActions: Record<string, ReactNode> = {
  one: <Button variant="primary">Deploy</Button>,
  two: (
    <>
      <Button>Export</Button>
      <Button variant="primary">Deploy</Button>
    </>
  ),
  three: (
    <>
      <Button>Export</Button>
      <Button>Import</Button>
      <Button variant="primary">Deploy</Button>
    </>
  ),
  "a select and a button": (
    <>
      <Select.Root items={{ all: "All" }} defaultValue="all">
        <Select.Trigger aria-label="Show" />
        <Select.Popup>
          <Select.Item value="all">All</Select.Item>
        </Select.Popup>
      </Select.Root>
      <Button variant="primary">Deploy</Button>
    </>
  ),
  "a column": (
    <div>
      <Button>Export</Button>
      <br />
      <Button variant="primary">Deploy</Button>
    </div>
  ),
  large: (
    <Button size="l" variant="primary">
      Deploy
    </Button>
  ),
};
const Matrix = () =>
  Object.entries(MatrixActions).flatMap(([name, actions]) =>
    ["Deployments", "Everyone in the Aberdeen office"].flatMap((title) =>
      (["m", "l"] as const).map((size) => (
        <div
          key={name + title + size}
          data-header={`${name}, ${title}, ${size}`}
        >
          <PageHeader
            size={size}
            title={title}
            description="Every build of this project, newest first. Choose one to see its logs or roll back to it."
            actions={actions}
          />
        </div>
      )),
    ),
  );

/** A table longer than the window, whose header sticks and whose rows have a header and a button of their own. */
const Sticky = () => (
  <Table.Root aria-label="Builds" narrow="list" stickyHeader>
    <Table.Head>
      <Table.Row>
        <Table.Header>Build</Table.Header>
        <Table.Header sort="ascending" onSort={() => {}}>
          When
        </Table.Header>
        <Table.Header>Took</Table.Header>
        <Table.Header actions>
          <Quiet>Add a build</Quiet>
        </Table.Header>
      </Table.Row>
    </Table.Head>
    <Table.Body>
      {Array.from({ length: 12 }, (_, i) => `Build ${i + 1}`).map((name) => (
        <Table.Row key={name}>
          <Table.Header scope="row">{name}</Table.Header>
          <Table.Cell label="When">Dec 28, 2026</Table.Cell>
          <Table.Cell label="Took">48 s</Table.Cell>
          <Table.Cell actions>
            <Trash who={name} />
          </Table.Cell>
        </Table.Row>
      ))}
    </Table.Body>
  </Table.Root>
);

/** Tables that draw records where they are narrow: one to sort and choose from, and one whose controls have words. */
const Records = () => (
  <>
    <Table.Root aria-label="Invoices" narrow="list" stickyHeader>
      <Table.Head>
        <Table.Row>
          <Table.Header>Client</Table.Header>
          <Table.Header sort="ascending" onSort={() => {}}>
            Due
          </Table.Header>
          <Table.Header numeric sort="none" onSort={() => {}}>
            Amount
          </Table.Header>
          <Table.Header>State</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {["Northwind Traders", "Kiln & Co.", "Harbor Supply"].map((name, i) => (
          <Table.Row key={name} selected={i === 1}>
            <Table.Cell>{name}</Table.Cell>
            <Table.Cell label="Due">Dec 28, 2026</Table.Cell>
            <Table.Cell numeric label="Amount">
              $1,280.00
            </Table.Cell>
            <Table.Cell label="State" tone={i ? "neutral" : "negative"}>
              {i ? "Sent" : "Overdue"}
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
    <Table.Root aria-label="Deployments" narrow="list">
      <Table.Head>
        <Table.Row>
          <Table.Header>Branch</Table.Header>
          <Table.Header>Commit</Table.Header>
          <Table.Header>When</Table.Header>
          <Table.Header>Took</Table.Header>
          <Table.Header actions>Actions</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {["main", "fix/a-branch-with-a-long-name-of-its-own"].map((name) => (
          <Table.Row key={name}>
            <Table.Cell>{name}</Table.Cell>
            <Table.Cell>
              <code>3f9c21ab</code>
            </Table.Cell>
            <Table.Cell label="When">Dec 28, 2026</Table.Cell>
            <Table.Cell numeric label="Took">
              48 s
            </Table.Cell>
            <Table.Cell actions>
              <Button size="s">Roll back</Button>
              <Quiet>Open logs</Quiet>
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
    <Table.Root aria-label="Files" narrow="list">
      <Table.Head>
        <Table.Row>
          <Table.Header>
            <Checkbox aria-label="Select all" />
          </Table.Header>
          <Table.Header>
            <a href="#by-name">Name</a>
          </Table.Header>
          <Table.Header>Size</Table.Header>
          <Table.Header>Kind</Table.Header>
          <Table.Header actions>Actions</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {["Alpha report", "Beta report"].map((name) => (
          <Table.Row key={name}>
            <Table.Cell>
              <Checkbox aria-label={`Select ${name}`} />
            </Table.Cell>
            <Table.Header scope="row">{name}</Table.Header>
            <Table.Cell label="Size">3 MB</Table.Cell>
            <Table.Cell label="Kind">PDF</Table.Cell>
            <Table.Cell actions>
              <Trash who={name} />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
    <Table.Root aria-label="Days" narrow="list">
      <Table.Head>
        <Table.Row>
          <Table.Header>Day</Table.Header>
          <Table.Header numeric>Orders</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        <Table.Row>
          <Table.Header scope="row">Monday</Table.Header>
          <Table.Cell numeric label="Orders">
            4
          </Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table.Root>
    <RowList.Root aria-label="Commits">
      <RowList.Row title="Fix the menu" secondary={<code>3f9c21ab</code>} />
    </RowList.Root>
    <DataList.Root>
      <DataList.Item label="Webhook" value={<code>whsec_…8dKe</code>} />
    </DataList.Root>
  </>
);

const WHOLE: Record<string, string | undefined> = {
  page: "../../kit/datalist/MemberList.example.tsx",
  keys: "../../kit/table/KeyList.example.tsx",
};
const whole = WHOLE[view];
const Whole = whole && pages[whole]?.default;
// A whole page brings its own <main>.
const Frame = whole ? "div" : "main";

createRoot(document.getElementById("root")!).render(
  <Frame
    style={{
      display: whole ? "block" : "grid",
      justifyItems: view === "list" ? "start" : undefined,
      gap: "var(--space-32)",
      padding: whole ? 0 : "var(--space-32) var(--space-16)",
      minHeight: "100vh",
      boxSizing: "border-box",
      background: "var(--page)",
      color: "var(--text)",
      fontFamily: "var(--font-sans)",
    }}
  >
    {Whole ? (
      <Whole />
    ) : (
      <>
        <h1 style={{ margin: 0 }}>{view}</h1>
        {view === "header" ? (
          <Headers />
        ) : view === "buttons" ? (
          <Buttons />
        ) : view === "records" ? (
          <Records />
        ) : view === "matrix" ? (
          <Matrix />
        ) : view === "sticky" ? (
          <Sticky />
        ) : (
          <>
            <Lists />
            <Wrapped />
            <Stacked />
            <Sized />
            <Centered />
          </>
        )}
        <Toast.Region />
      </>
    )}
  </Frame>,
);
