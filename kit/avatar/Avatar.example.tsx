// Golden example: a crew list. The name is written in the row, so its avatar is decorative; a person with no picture
// gets initials, in any script. The reviewers are a Stack: one named list, with a count for the rest.
import { Avatar, RowList, Section, Stack } from "../index";

const CREW = [
  { name: "Ines Moreau", job: "Mission commander", src: "/media/orrery-iris-portrait.jpg" },
  { name: "Tomasz Wójcik", job: "Flight engineer" },
  { name: "王小明", job: "Science officer" },
];
const REVIEWERS = [
  "Ada Lovelace",
  "Grace Hopper",
  "Katherine Johnson",
  "Mae Jemison",
  "Sally Ride",
];

export default function CrewList() {
  return (
    <Stack>
      <Section title="Crew">
        <RowList.Root aria-label="Crew">
          {CREW.map(({ name, job, src }) => (
            <RowList.Row
              key={name}
              leading={<Avatar.Root name={name} src={src} decorative />}
              title={name}
              secondary={job}
            />
          ))}
        </RowList.Root>
      </Section>
      <Section title="Reviewers">
        <Avatar.Stack label="Reviewers" max={3}>
          {REVIEWERS.map((name) => (
            <Avatar.Root key={name} name={name} />
          ))}
        </Avatar.Stack>
      </Section>
    </Stack>
  );
}
