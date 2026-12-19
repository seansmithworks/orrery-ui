// Golden example: a dashboard page body. Page sets the content column from the brand (full-bleed, inset column or
// asymmetric, with the brand's gutters); Split puts the signals beside a rail of upcoming passes in the brand's
// ratio; Stack spaces each list. No spacing is set by hand: every gap is the brand's.
import { Button, Page, Split, Stack } from "../index";

const SIGNALS = [
  { name: "Luna", note: "Close pass in four days" },
  { name: "Phobos", note: "Brightness up 12%" },
  { name: "Io", note: "Charted by three people" },
];

export default function SignalsPage() {
  return (
    <Page>
      <h1 style={{ margin: 0 }}>Signals</h1>
      <Split
        side={
          <Stack render={<ul />} style={{ margin: 0, padding: 0, listStyle: "none" }}>
            <li>Luna, Thursday</li>
            <li>Europa, next week</li>
          </Stack>
        }
      >
        <Stack>
          {SIGNALS.map((s) => (
            <p key={s.name} style={{ margin: 0 }}>
              <strong>{s.name}</strong>. {s.note}.
            </p>
          ))}
          <Stack direction="row" gap={12}>
            <Button variant="primary">Review all</Button>
            <Button>Mute</Button>
          </Stack>
        </Stack>
      </Split>
    </Page>
  );
}
