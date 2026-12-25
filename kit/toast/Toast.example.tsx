// Golden example: a message view. Archiving offers Undo in a toast, and the page keeps its own way back once the toast
// is gone. Saving is one toast that waits, then says how it went; a failure stays until it is dismissed. The Region is
// placed once, at the app's root, beside the page and not in it.
import { useState } from "react";
import { Button, Panel, Stack, Text, Toast } from "../index";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

function MessageActions() {
  const [archived, setArchived] = useState(false);
  const archive = () => {
    setArchived(true);
    Toast.show("Message archived", {
      id: "archive",
      action: { label: "Undo", onAction: () => setArchived(false) },
    });
  };
  const restore = () => {
    setArchived(false);
    Toast.show.dismiss("archive");
  };
  const save = () =>
    Toast.show.promise(() => wait(1500), {
      id: "save",
      loading: "Saving draft",
      success: "Draft saved",
      error: {
        message: "Draft was not saved",
        description: "Check your connection.",
        action: { label: "Try again", onAction: () => void save() },
      },
    });
  return (
    <Panel>
      <Stack>
        <Text>{archived ? "In your archive." : "From Mae Jemison, today."}</Text>
        <Stack direction="row">
          <Button onClick={archived ? restore : archive}>
            {archived ? "Move to inbox" : "Archive"}
          </Button>
          <Button onClick={save}>Save draft</Button>
        </Stack>
      </Stack>
    </Panel>
  );
}

export default function App() {
  return (
    <>
      <MessageActions />
      <Toast.Region />
    </>
  );
}
