// Placeholder for the Voice page. It says what will be there and nothing more.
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
        <Heading level={1}>Voice</Heading>
        <Text>
          Not built yet. This page will hold a working chat about a ferry
          booking, run by a scripted conversation.
        </Text>
        <Text>
          It will also have a control for all nine voice states, a brand and
          mode switch, and a "Use my microphone" button that drives the level
          only.
        </Text>
      </Stack>
    </Page>
  </StrictMode>,
);
