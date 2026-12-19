// Golden example: the top of an orbit's page. A breadcrumb back to the list, the title with one line under it, the
// page's actions at the end of the row, and the page's views as tabs under it. Tabs.Root wraps the whole page so
// the list in the header and the panels below share one state.
import { Button, PageHeader, Tabs } from "../index";

export default function OrbitHeader() {
  return (
    <Tabs.Root defaultValue="overview">
      <PageHeader
        breadcrumb={
          <ol>
            <li>
              <a href="#orbits">Orbits</a>
            </li>
            <li>
              <a href="#luna" aria-current="page">
                Luna
              </a>
            </li>
          </ol>
        }
        title="Luna"
        description="Period 27.3 days, tidally locked."
        actions={
          <>
            <Button>Share</Button>
            <Button variant="primary">Edit orbit</Button>
          </>
        }
        tabs={
          <Tabs.List aria-label="Luna views">
            <Tabs.Tab value="overview">Overview</Tabs.Tab>
            <Tabs.Tab value="passes">Passes</Tabs.Tab>
          </Tabs.List>
        }
      />
      <Tabs.Panel value="overview">
        <p style={{ margin: 0 }}>Next close pass in four days.</p>
      </Tabs.Panel>
      <Tabs.Panel value="passes">
        <p style={{ margin: 0 }}>Three passes charted this month.</p>
      </Tabs.Panel>
    </Tabs.Root>
  );
}
