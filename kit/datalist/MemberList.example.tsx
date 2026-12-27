// Golden page: a team's members. Invite someone, change a role, remove a person. Each row ends in its controls: a role
// and a quiet delete, which keep their columns and go under the name on a phone. Removing asks first; the row and its
// button are gone after it, so focus goes to the list. The last owner can't be changed or removed: a word stands in.
import { useRef, useState } from "react";
import {
  Avatar,
  Button,
  Dialog,
  Field,
  Form,
  Icon,
  IconButton,
  Input,
  Page,
  PageHeader,
  RowList,
  Section,
  Select,
  Split,
  Toast,
} from "../index";

const ROLES = { owner: "Owner", admin: "Admin", member: "Member" };
const CAN = {
  owner: "Does everything; a team always has one",
  admin: "Invites people and sets their roles",
  member: "Creates and edits the team’s work",
};
type Role = keyof typeof ROLES;
/** No name until the person has joined. */
type Member = { email: string; name?: string; role: Role };

const TEAM: Member[] = [
  { name: "Priya Raman", email: "priya@northwind.example", role: "owner" },
  { name: "Marcus Bell", email: "marcus@northwind.example", role: "admin" },
  { name: "Lucía Fernández", email: "lucia@northwind.example", role: "admin" },
  { name: "Kenji Watanabe", email: "kenji@northwind.example", role: "member" },
  { name: "Amara Okafor", email: "amara@northwind.example", role: "member" },
  { name: "Tom Lindqvist", email: "tom@northwind.example", role: "member" },
  { name: "Hana Haddad", email: "hana@northwind.example", role: "member" },
  { email: "sam.ortiz@northwind.example", role: "member" },
];

function Invite({
  taken,
  onInvite,
}: {
  taken: (email: string) => boolean;
  onInvite: (member: Member) => void;
}) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState("");
  const [tries, setTries] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const check = (email: string) => {
    if (!email) return "Enter an email address.";
    if (!/^\S+@\S+\.\S+$/.test(email))
      return "Enter a full address, for example ada@northwind.example.";
    return taken(email) ? "This address is already on the list." : "";
  };
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setProblem("");
      }}
    >
      <Dialog.Trigger variant="primary">
        <Icon name="plus" />
        Invite
      </Dialog.Trigger>
      <Dialog.Popup narrow="sheet" initialFocus={field}>
        <Dialog.Header>
          <Dialog.Title>Invite someone</Dialog.Title>
          <Dialog.CloseIcon />
        </Dialog.Header>
        <Form.Root
          // The checks are ours, not the browser's, which takes ada@northwind. Field.Error says aloud an error set this
          // way, even when Enter found it and focus never left the field.
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const email = String(data.get("email")).trim().toLowerCase();
            const wrong = check(email);
            setTries((n) => n + 1);
            if (wrong) return setProblem(wrong);
            onInvite({ email, role: data.get("role") as Role });
            setOpen(false);
          }}
        >
          <Field.Root name="email" invalid={problem ? true : undefined}>
            <Field.Label>Email address</Field.Label>
            <Input
              ref={field}
              type="email"
              autoComplete="off"
              required
              onValueChange={() => setProblem("")}
            />
            {/* A new one for each try, so the same problem is said again. */}
            <Field.Error key={tries} match={!!problem}>
              {problem}
            </Field.Error>
          </Field.Root>
          <Field.Root name="role">
            <Field.Label>Role</Field.Label>
            <Select.Root items={ROLES} defaultValue="member">
              <Select.Trigger />
              <Select.Popup>
                {Object.entries(ROLES).map(([id, label]) => (
                  <Select.Item key={id} value={id}>
                    {label}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </Field.Root>
          <Form.Actions>
            <Dialog.Close>Cancel</Dialog.Close>
            <Button variant="primary" type="submit">
              Send invite
            </Button>
          </Form.Actions>
        </Form.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function Remove({
  member,
  onRemove,
  focusAfter,
}: {
  member: Member;
  onRemove: () => void;
  focusAfter: () => HTMLElement | null;
}) {
  const removed = useRef(false);
  const { name, email } = member;
  const action = name ? "Remove" : "Cancel invite";
  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={
          <IconButton
            icon="trash"
            size="s"
            variant="quiet"
            tone="negative"
            aria-label={name ? `Remove ${name}` : `Cancel invite to ${email}`}
          />
        }
      />
      <Dialog.Popup
        narrow="sheet"
        finalFocus={() => (removed.current ? focusAfter() : undefined)}
      >
        <Dialog.Header>
          <Dialog.Title>
            {name ? `Remove ${name}?` : "Cancel this invite?"}
          </Dialog.Title>
          <Dialog.CloseIcon />
        </Dialog.Header>
        <Dialog.Description>
          {name
            ? "They lose access right away. You can invite them again."
            : `The link sent to ${email} stops working.`}
        </Dialog.Description>
        <Dialog.Actions>
          <Dialog.Close>{name ? "Keep" : "Keep invite"}</Dialog.Close>
          <Dialog.Close
            variant="primary"
            tone="negative"
            onClick={() => {
              removed.current = true;
              onRemove();
            }}
          >
            {action}
          </Dialog.Close>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function Members() {
  const [team, setTeam] = useState(TEAM);
  const list = useRef<HTMLUListElement>(null);
  const joined = team.filter((m) => m.name);
  const invited = team.length - joined.length;
  const owners = joined.filter((m) => m.role === "owner");

  return (
    // The page's one <main>. Leave render out where AppShell or the app's layout has it already.
    <Page render={<main />}>
      <PageHeader
        title="Members"
        description={`${joined.length} ${joined.length === 1 ? "person" : "people"}${invited ? `, ${invited} invited` : ""}`}
        actions={
          <Invite
            taken={(email) => team.some((m) => m.email === email)}
            onInvite={(member) => {
              setTeam((t) => [...t, member]);
              Toast.show.success(`Invited ${member.email}`);
            }}
          />
        }
      />
      <Split
        side={
          <Section title="Roles">
            <RowList.Root aria-label="Roles">
              {Object.entries(ROLES).map(([role, label]) => (
                <RowList.Row
                  key={role}
                  title={label}
                  secondary={CAN[role as Role]}
                />
              ))}
            </RowList.Root>
          </Section>
        }
      >
        <RowList.Root ref={list} tabIndex={-1} aria-label="Members">
          {team.map((member) => {
            const { email, name, role } = member;
            const who = name ?? email;
            const lastOwner = owners.length === 1 && owners[0] === member;
            return (
              <RowList.Row
                key={email}
                leading={<Avatar.Root name={who} decorative />}
                title={who}
                secondary={name ? email : "Invited, not joined yet"}
                actions={
                  lastOwner ? (
                    ROLES.owner
                  ) : (
                    <>
                      <Select.Root
                        items={ROLES}
                        value={role}
                        onValueChange={(next) => {
                          setTeam((t) =>
                            t.map((m) =>
                              m.email === email
                                ? { ...m, role: next as Role }
                                : m,
                            ),
                          );
                          Toast.show.success(
                            `Changed ${who} to ${ROLES[next as Role]}`,
                            { id: email },
                          );
                        }}
                      >
                        <Select.Trigger
                          size="s"
                          aria-label={`Role for ${who}`}
                        />
                        <Select.Popup align="end">
                          {Object.entries(ROLES).map(([id, label]) => (
                            <Select.Item key={id} value={id}>
                              {label}
                            </Select.Item>
                          ))}
                        </Select.Popup>
                      </Select.Root>
                      <Remove
                        member={member}
                        focusAfter={() => list.current}
                        onRemove={() => {
                          setTeam((t) => t.filter((m) => m.email !== email));
                          Toast.show.success(
                            name
                              ? `Removed ${name}`
                              : `Canceled the invite to ${email}`,
                          );
                        }}
                      />
                    </>
                  )
                }
              />
            );
          })}
        </RowList.Root>
      </Split>
    </Page>
  );
}

export default function App() {
  return (
    <>
      <Members />
      <Toast.Region />
    </>
  );
}
