// Placeholder for the 3D page. It says what will be there and nothing more.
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
        <Heading level={1}>3D</Heading>
        <Text>
          Not built yet. This page will hold one orrery instrument with three
          poses.
        </Text>
        <Text>
          It will have a brand and mode switch, a Pause button, and a list of
          the instrument's parts that moves the camera.
        </Text>
      </Stack>
    </Page>
  </StrictMode>,
);
