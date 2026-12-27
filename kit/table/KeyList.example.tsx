// Golden page: a project's API keys. Four facts and two controls each, so it is a Table, and narrow="list" draws each
// key as a record on a phone. Create shows the secret once; rename and revoke each ask in a dialog. A key's cell is in
// <code>. A revoked row takes its button with it, so focus goes to Create key.
import { useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Button,
  CodeBlock,
  Dialog,
  EmptyState,
  Field,
  Form,
  Icon,
  IconButton,
  Input,
  Page,
  PageHeader,
  Table,
  Toast,
} from "../index";

/** The full secret is shown once and never kept. */
type Key = {
  id: string;
  name: string;
  end: string;
  created: string;
  used?: string;
};

const KEYS: Key[] = [
  { id: "k4", name: "Staging server", end: "9QfT", created: "2026-12-18" },
  {
    id: "k3",
    name: "Mobile app",
    end: "w3Lc",
    created: "2026-10-02",
    used: "2026-12-26",
  },
  {
    id: "k2",
    name: "Nightly data export",
    end: "7hRm",
    created: "2026-08-14",
    used: "2026-12-25",
  },
  {
    id: "k1",
    name: "CI pipeline",
    end: "Xp2a",
    created: "2026-05-30",
    used: "2026-12-23",
  },
];

const format = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const Day = ({ date }: { date: string }) => (
  <time dateTime={date}>{format.format(new Date(date))}</time>
);

/** Names a key, for creating one and for renaming one. Goes inside a Dialog.Popup. */
function NameForm({
  field,
  name = "",
  taken,
  submit,
  cancel,
  onSubmit,
}: {
  field: RefObject<HTMLInputElement | null>;
  name?: string;
  taken: string[];
  submit: string;
  /** The dialog's own way out: a Dialog.Close. */
  cancel: ReactNode;
  onSubmit: (name: string) => void;
}) {
  const [problem, setProblem] = useState("");
  const [tries, setTries] = useState(0);
  return (
    <Form.Root
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const next = String(
          new FormData(event.currentTarget).get("name"),
        ).trim();
        const used = next !== name && taken.includes(next);
        setTries((n) => n + 1);
        if (!next) return setProblem("Enter a name.");
        if (used) return setProblem("Another key has this name.");
        onSubmit(next);
      }}
    >
      <Field.Root name="name" invalid={problem ? true : undefined}>
        <Field.Label>Name</Field.Label>
        <Input
          ref={field}
          defaultValue={name}
          autoComplete="off"
          required
          onValueChange={() => setProblem("")}
        />
        <Field.Description>Say where the key is used.</Field.Description>
        {/* A new one for each try, so the same problem is said again. */}
        <Field.Error key={tries} match={!!problem}>
          {problem}
        </Field.Error>
      </Field.Root>
      <Form.Actions>
        {cancel}
        <Button variant="primary" type="submit">
          {submit}
        </Button>
      </Form.Actions>
    </Form.Root>
  );
}

function Create({
  trigger,
  taken,
  onCreate,
}: {
  trigger: RefObject<HTMLButtonElement | null>;
  taken: string[];
  onCreate: (name: string, secret: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState("");
  const field = useRef<HTMLInputElement>(null);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        // The secret is never shown again, so only Done closes it: not Escape, nor a press outside.
        if (!next && secret) return;
        if (next) setSecret("");
        setOpen(next);
      }}
    >
      <Dialog.Trigger ref={trigger} variant="primary">
        <Icon name="plus" />
        Create key
      </Dialog.Trigger>
      <Dialog.Popup narrow="sheet" initialFocus={field}>
        <Dialog.Header>
          <Dialog.Title>
            {secret ? "Copy your key now" : "Create a key"}
          </Dialog.Title>
          {!secret && <Dialog.CloseIcon />}
        </Dialog.Header>
        {secret ? (
          <>
            <Dialog.Description>
              This is the only time the full key is shown.
            </Dialog.Description>
            <CodeBlock label="Secret key">{secret}</CodeBlock>
            <Dialog.Actions>
              {/* The form that held focus is gone. */}
              <Button
                variant="primary"
                autoFocus
                onClick={() => setOpen(false)}
              >
                Done
              </Button>
            </Dialog.Actions>
          </>
        ) : (
          <NameForm
            field={field}
            taken={taken}
            submit="Create key"
            cancel={<Dialog.Close>Cancel</Dialog.Close>}
            onSubmit={(name) => {
              // Your server makes the real one.
              const made = `sk_live_${crypto.randomUUID().replaceAll("-", "")}`;
              onCreate(name, made);
              setSecret(made);
            }}
          />
        )}
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function Rename({
  name,
  taken,
  onRename,
}: {
  name: string;
  taken: string[];
  onRename: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={
          <IconButton
            icon="edit"
            size="s"
            variant="quiet"
            aria-label={`Rename ${name}`}
          />
        }
      />
      <Dialog.Popup narrow="sheet" initialFocus={field}>
        <Dialog.Header>
          <Dialog.Title>Rename this key</Dialog.Title>
          <Dialog.CloseIcon />
        </Dialog.Header>
        <NameForm
          field={field}
          name={name}
          taken={taken}
          submit="Save name"
          cancel={<Dialog.Close>Cancel</Dialog.Close>}
          onSubmit={(next) => {
            onRename(next);
            setOpen(false);
          }}
        />
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function Revoke({
  name,
  onRevoke,
  focusAfter,
}: {
  name: string;
  onRevoke: () => void;
  focusAfter: () => HTMLElement | null;
}) {
  const revoked = useRef(false);
  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={
          <IconButton
            icon="trash"
            size="s"
            variant="quiet"
            tone="negative"
            aria-label={`Revoke ${name}`}
          />
        }
      />
      <Dialog.Popup
        narrow="sheet"
        finalFocus={() => (revoked.current ? focusAfter() : undefined)}
      >
        <Dialog.Header>
          <Dialog.Title>Revoke {name}?</Dialog.Title>
          <Dialog.CloseIcon />
        </Dialog.Header>
        <Dialog.Description>
          Anything using this key stops working right away. You can’t undo this.
        </Dialog.Description>
        <Dialog.Actions>
          <Dialog.Close>Keep key</Dialog.Close>
          <Dialog.Close
            variant="primary"
            tone="negative"
            onClick={() => {
              revoked.current = true;
              onRevoke();
            }}
          >
            Revoke key
          </Dialog.Close>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function Keys() {
  const [keys, setKeys] = useState(KEYS);
  const create = useRef<HTMLButtonElement>(null);
  const taken = keys.map((key) => key.name);
  return (
    // The page's one <main>. Leave render out where AppShell or the app's layout has it already.
    <Page render={<main />}>
      <PageHeader
        title="API keys"
        description="Secret keys let your code call this project’s API. Keep them out of browsers and public repos."
        actions={
          <Create
            trigger={create}
            taken={taken}
            onCreate={(name, secret) =>
              setKeys((all) => [
                {
                  id: crypto.randomUUID(),
                  name,
                  end: secret.slice(-4),
                  created: new Date().toISOString().slice(0, 10),
                },
                ...all,
              ])
            }
          />
        }
      />
      {keys.length === 0 ? (
        <EmptyState
          kind="first"
          title="No API keys"
          description="Create a key to let your code call this project’s API."
        />
      ) : (
        <Table.Root aria-label="API keys" narrow="list">
          <Table.Head>
            <Table.Row>
              <Table.Header>Name</Table.Header>
              <Table.Header>Key</Table.Header>
              <Table.Header>Created</Table.Header>
              <Table.Header>Last used</Table.Header>
              <Table.Header actions>Actions</Table.Header>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            {keys.map(({ id, name, end, created, used }) => (
              <Table.Row key={id}>
                <Table.Cell>{name}</Table.Cell>
                {/* No label: on a phone it sits under the name, and needs none. */}
                <Table.Cell>
                  <code>sk_live_…{end}</code>
                </Table.Cell>
                <Table.Cell label="Created">
                  <Day date={created} />
                </Table.Cell>
                <Table.Cell label="Last used">
                  {used ? <Day date={used} /> : "Never"}
                </Table.Cell>
                <Table.Cell actions>
                  <Rename
                    name={name}
                    taken={taken}
                    onRename={(next) => {
                      setKeys((all) =>
                        all.map((k) =>
                          k.id === id ? { ...k, name: next } : k,
                        ),
                      );
                      Toast.show.success(`Renamed to ${next}`);
                    }}
                  />
                  <Revoke
                    name={name}
                    focusAfter={() => create.current}
                    onRevoke={() => {
                      setKeys((all) => all.filter((k) => k.id !== id));
                      Toast.show.success(`Revoked ${name}`);
                    }}
                  />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      )}
    </Page>
  );
}

export default function App() {
  return (
    <>
      <Keys />
      <Toast.Region />
    </>
  );
}
