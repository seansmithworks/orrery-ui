// Golden example: confirm before deleting an orbit. Every row can be deleted, so the button that offers it is a quiet
// icon, and the red waits for the button that confirms. A delete that stands alone, as at the foot of a settings page,
// says it in red words: <Dialog.Trigger tone="negative">Delete orbit</Dialog.Trigger>.
// Close the dialog any way but Delete and focus returns to its trigger, the default: set no finalFocus for that, on a
// Dialog, Menu or Popover. Only Delete removes the row, and the trigger with it, so only then does finalFocus send
// focus to the list heading.
import { useRef, useState } from "react";
import { Dialog, IconButton, RowList } from "../index";

const ORBITS = [
  { id: "kepler", name: "Kepler", moons: 12 },
  { id: "vesta", name: "Vesta", moons: 3 },
];

export default function DeleteOrbit() {
  const [orbits, setOrbits] = useState(ORBITS);
  const heading = useRef<HTMLHeadingElement>(null);
  // The orbit being deleted, read when its dialog closes.
  const deleting = useRef<string | null>(null);

  return (
    <section aria-labelledby="orbits-heading">
      <h2 id="orbits-heading" ref={heading} tabIndex={-1} style={{ margin: 0 }}>
        Orbits
      </h2>
      <RowList.Root aria-labelledby="orbits-heading">
        {orbits.map((orbit) => (
          <RowList.Row
            key={orbit.id}
            title={orbit.name}
            secondary={`${orbit.moons} moons`}
            actions={
              <Dialog.Root>
                <Dialog.Trigger
                  render={
                    <IconButton
                      icon="trash"
                      size="s"
                      variant="quiet"
                      tone="negative"
                      aria-label={`Delete ${orbit.name}`}
                    />
                  }
                />
                {/* Unset or undefined, finalFocus is the trigger. Override it only when the trigger is gone at close. */}
                <Dialog.Popup
                  finalFocus={() =>
                    deleting.current === orbit.id ? heading.current : undefined
                  }
                >
                  <Dialog.Header>
                    <Dialog.Title>Delete {orbit.name}?</Dialog.Title>
                    <Dialog.CloseIcon />
                  </Dialog.Header>
                  <Dialog.Description>
                    Its {orbit.moons} moons and their notes go with it. This
                    cannot be undone.
                  </Dialog.Description>
                  <Dialog.Actions>
                    <Dialog.Close variant="secondary">Keep orbit</Dialog.Close>
                    <Dialog.Close
                      variant="primary"
                      tone="negative"
                      onClick={() => {
                        deleting.current = orbit.id;
                        setOrbits((all) =>
                          all.filter((o) => o.id !== orbit.id),
                        );
                      }}
                    >
                      Delete orbit
                    </Dialog.Close>
                  </Dialog.Actions>
                </Dialog.Popup>
              </Dialog.Root>
            }
          />
        ))}
      </RowList.Root>
    </section>
  );
}
