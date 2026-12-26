import { useEffect, useState } from "react";
import { createToaster } from "@ui-sdk/react/toast";
import { Button } from "../../../kit";
import { createShow, ToastRegion } from "../../../kit/toast/Toast";
import type { SpecimenProps } from "../specimen";
import { HeldOpenFrame } from "../held-open-frame";
import "./toast.specimen.css";

export const block = "Toast";
// The kit's CSS declares the height of the buttons.
export const fixedSize = { height: ".orr-button" };

type Queue = Parameters<typeof createShow>[0];
type Show = ReturnType<typeof createShow>;

/** The same queue with the clock taken out: a picture of a toast stays. */
const still = (queue: Queue): Queue =>
  Object.assign(
    (toast: object) => queue({ ...toast, duration: Infinity }),
    queue,
  ) as Queue;
/** A queue of the cell's own, under the kit's rules, so a toast shows in one panel and not in all three. */
const useQueue = (held?: boolean) =>
  useState(() => {
    const queue = createToaster<string>();
    return { queue, show: createShow(held ? still(queue) : queue) };
  })[0];

/** Toasts held in their own frame (../held-open-frame.tsx), the frame's document their window. */
function Held({ fill }: { fill: (show: Show) => void }) {
  const { queue, show } = useQueue(true);
  useEffect(() => {
    fill(show);
    return () => show.dismiss();
  }, [fill, show]);
  return <ToastRegion queue={queue} />;
}

const waits = () => new Promise<void>(() => {});
const undo = { label: "Undo", onAction: () => {} };
const CELLS: Record<string, (show: Show) => void> = {
  neutral: (show) => void show("Message archived", { action: undo }),
  positive: (show) => void show.success("Changes saved"),
  caution: (show) => void show("Storage almost full", { tone: "caution" }),
  negative: (show) =>
    void show.error("Not saved", { description: "You are offline." }),
  loading: (show) =>
    void show.promise(waits, { loading: "Saving", success: "", error: "" }),
  stacked: (show) => {
    show("Message archived", { action: undo });
    show.success("Changes saved");
    show.error("Not saved", { description: "You are offline." });
  },
};

export default function ToastSpecimen(_: SpecimenProps) {
  const { queue, show } = useQueue();
  return (
    <div className="spec-fields">
      <div className="spec-cell" data-cell="rest">
        <span className="spec-label" aria-hidden="true">
          rest
        </span>
        <div className="spec-toast-row">
          <Button
            onClick={() => show("Message archived", { action: undo })}
          >
            Archive
          </Button>
          <Button onClick={() => show.success("Changes saved")}>Save</Button>
          <Button onClick={() => show.error("Not saved")}>Fail</Button>
        </div>
        <ToastRegion queue={queue} />
      </div>
      {Object.entries(CELLS).map(([name, fill]) => (
        <div key={name} className="spec-cell spec-toast-wide" data-cell={name}>
          <span className="spec-label" aria-hidden="true">
            {name}
          </span>
          <HeldOpenFrame
            className={`spec-toast-frame${name === "stacked" ? " spec-toast-frame--tall" : ""}`}
            title={`Toast, ${name}, held open`}
          >
            {() => <Held fill={fill} />}
          </HeldOpenFrame>
        </div>
      ))}
    </div>
  );
}
