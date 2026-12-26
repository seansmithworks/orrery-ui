import {
  Button,
  DataList,
  Icon,
  IconButton,
  RowList,
  Select,
} from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "DataList";
export const note = "strawman";

function Avatar() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="currentColor" opacity="0.15" />
    </svg>
  );
}

export default function DataListSpecimen({ panel }: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="pairs">
        <span className="spec-label" aria-hidden="true">
          pairs
        </span>
        <DataList.Root>
          <DataList.Item label="Plan" value="Team" />
          <DataList.Item label="Seats" value="12 of 20" />
          <DataList.Item label="Renews" value="Mar 1, 2027" />
        </DataList.Root>
      </div>
      <div className="spec-cell" data-cell="with a total">
        <span className="spec-label" aria-hidden="true">
          with a total
        </span>
        <DataList.Root>
          <DataList.Item label="Crossing" value="21:30 to 08:30" />
          <DataList.Item label="Cabin" value="C, sea view" />
          <DataList.Item label="Dogs" value="1" />
          <DataList.Item label="Total" value="$186.00" total />
        </DataList.Root>
      </div>
      <div className="spec-cell" data-cell="static rows">
        <span className="spec-label" aria-hidden="true">
          static rows
        </span>
        <RowList.Root aria-label="Crew">
          <RowList.Row
            leading={<Avatar />}
            title="Ada Okafor"
            secondary="Flight engineer"
            trailing="12"
            meta="tasks"
          />
          <RowList.Row
            leading={<Avatar />}
            title="Lin Chen"
            secondary="Navigator"
            trailing="4"
            meta="tasks"
          />
        </RowList.Root>
      </div>
      <div className="spec-cell" data-cell="link rows" data-live-row="">
        <span className="spec-label" aria-hidden="true">
          link rows
        </span>
        <RowList.Root aria-label="Payments">
          <RowList.Row
            href={`#${panel.id}-1042`}
            title="Northwind"
            secondary="Invoice 1042"
            trailing="$1,280.00"
            current={false}
          />
          <RowList.Row
            href={`#${panel.id}-1041`}
            title="Kiln & Co."
            secondary="Invoice 1041"
            trailing="$640.50"
            current
          />
          <RowList.Row
            href={`#${panel.id}-1040`}
            title="Harbor"
            secondary="Invoice 1040"
            trailing="$95.00"
            current={false}
          />
        </RowList.Root>
      </div>
      <div className="spec-cell" data-cell="rows that open">
        <span className="spec-label" aria-hidden="true">
          rows that open
        </span>
        <RowList.Root aria-label="Checks">
          <RowList.Row
            href={`#${panel.id}-fuel`}
            title="Fuel line"
            trailing={
              <>
                <Icon name="check" size={16} />
                Done
              </>
            }
          />
          <RowList.Row
            onClick={() => {}}
            opens
            title="Radio"
            trailing={
              <>
                <Icon name="alert" size={16} />
                Needs a look
              </>
            }
          />
        </RowList.Root>
      </div>
      <div className="spec-cell" data-cell="button rows">
        <span className="spec-label" aria-hidden="true">
          button rows
        </span>
        <RowList.Root aria-label="Projects">
          <RowList.Row onClick={() => {}} title="Orbit 7" trailing="Live" />
          <RowList.Row onClick={() => {}} title="Orbit 8" trailing="Draft" />
        </RowList.Root>
      </div>
      <div className="spec-cell" data-cell="size l">
        <span className="spec-label" aria-hidden="true">
          size l
        </span>
        <RowList.Root size="l" aria-label="Sailings">
          <RowList.Row
            onClick={() => {}}
            title="21:30"
            secondary="Overnight"
            trailing="$64"
            meta="11 h"
          />
          <RowList.Row
            onClick={() => {}}
            title="23:40"
            secondary="Takes dogs"
            trailing="$52"
            meta="11 h"
          />
        </RowList.Root>
      </div>
      <div className="spec-cell" data-cell="rows with controls">
        <span className="spec-label" aria-hidden="true">
          rows with controls
        </span>
        <RowList.Root aria-label="Members">
          <RowList.Row
            leading={<Avatar />}
            title="Ada Okafor"
            secondary="ada@orbit.dev"
            actions="Owner"
          />
          {["Lin Chen", "Mae Jemison"].map((name) => (
            <RowList.Row
              key={name}
              leading={<Avatar />}
              title={name}
              secondary={`${name.split(" ")[0].toLowerCase()}@orbit.dev`}
              actions={
                <>
                  <Select.Root
                    items={{ admin: "Admin", member: "Member" }}
                    defaultValue="member"
                  >
                    <Select.Trigger size="s" aria-label={`Role for ${name}`} />
                    <Select.Popup>
                      <Select.Item value="admin">Admin</Select.Item>
                      <Select.Item value="member">Member</Select.Item>
                    </Select.Popup>
                  </Select.Root>
                  <IconButton
                    icon="trash"
                    size="s"
                    variant="quiet"
                    tone="negative"
                    aria-label={`Remove ${name}`}
                  />
                </>
              }
            />
          ))}
          <RowList.Row
            href={`#${panel.id}-lab`}
            title="The lab"
            secondary="4 people"
            actions={
              <>
                {null}
                <Button size="s" variant="quiet">
                  Leave
                </Button>
              </>
            }
          />
        </RowList.Root>
      </div>
    </div>
  );
}
