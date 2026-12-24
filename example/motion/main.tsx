// Placeholder for the Motion page. It says what will be there and nothing more.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../tokens/generated/css/orrery.css";
import "../../tokens/generated/css/orrery.system.css";
import "../../kit/kit.css";
import { Heading, Page, Stack, Text } from "../../kit";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page render={<main />}>
      <Stack>
        <Heading level={1}>Motion</Heading>
        <Text>
          Not built yet. This page will hold a working day list where rows can
          be added, finished, reordered and swiped away.
        </Text>
        <Text>
          The total will count as it changes, a row will open a detail page, and
          a panel will tune each motion role.
        </Text>
      </Stack>
    </Page>
  </StrictMode>,
);
