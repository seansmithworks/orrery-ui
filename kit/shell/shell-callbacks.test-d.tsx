// Typecheck-only (npm run typecheck): the shapes a coding agent writes for the app shell must compile, and the
// mistakes it makes must not, as kit/chip/chip-callbacks.test-d.tsx does for Chip.
import { useState, type ReactElement } from "react";
import {
  AppShell,
  NavList,
  Page,
  PageHeader,
  Section,
  Sidebar,
  Split,
  Stack,
} from "../index";

export function ShellShapes(): ReactElement {
  const [page, setPage] = useState("#home");
  return (
    <AppShell
      sidebar={
        <Sidebar header="Orbit desk">
          <NavList.Root aria-label="Main">
            <NavList.Section title="Workspace">
              {/* A click handler that keeps routing client-side. */}
              <NavList.Item
                href="#home"
                current={page === "#home"}
                count={3}
                onClick={(event) => {
                  event.preventDefault();
                  setPage("#home");
                }}
              >
                Home
              </NavList.Item>
              <NavList.Group label="Reports" defaultOpen>
                <NavList.Item href="#weekly">Weekly report</NavList.Item>
              </NavList.Group>
            </NavList.Section>
          </NavList.Root>
        </Sidebar>
      }
    >
      <Page>
        <PageHeader title="Home" />
        <Split side={<Section title="Upcoming" level={3} />}>
          <Stack gap={12} direction="row">
            <span>One</span>
          </Stack>
        </Split>
      </Page>
    </AppShell>
  );
}

export function ShellMistakes(): ReactElement {
  return (
    <>
      {/* @ts-expect-error a nav landmark needs a name */}
      <NavList.Root>
        <NavList.Item href="#a">A</NavList.Item>
      </NavList.Root>
      {/* @ts-expect-error gap is a step of the space scale, not any number */}
      <Stack gap={10} />
      {/* @ts-expect-error Split needs its side pane */}
      <Split>main</Split>
    </>
  );
}
