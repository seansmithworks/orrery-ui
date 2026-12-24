"use client";
import {
  createContext,
  useContext,
  type ComponentPropsWithRef,
  type ReactNode,
} from "react";
import { cx } from "../cx";
import { Icon } from "../icon/Icon";

/** Where a step stands: todo not yet, current the one to do now, done finished. */
export type StepStatus = "todo" | "current" | "done";

type Drawings = { marker?: ReactNode; connector?: ReactNode; doneLabel: string };
const StepsContext = createContext<Drawings>({ doneLabel: "Done" });

export type StepsRootProps = Omit<ComponentPropsWithRef<"ol">, "className"> & {
  /** Your drawing for every step's marker, in place of the numbered circle. */
  marker?: ReactNode;
  /** Your drawing from one marker to the next, in place of the line. It is stretched to the distance between them. */
  connector?: ReactNode;
  /** The word a screen reader hears after a finished step you cannot untick. */
  doneLabel?: string;
  className?: string;
};

function Root({
  marker,
  connector,
  doneLabel = "Done",
  className,
  ...props
}: StepsRootProps) {
  return (
    <StepsContext value={{ marker, connector, doneLabel }}>
      {/* The role is said outright: Safari drops a list's when its CSS takes the markers away. */}
      <ol role="list" {...props} className={cx("orr-steps", className)} />
    </StepsContext>
  );
}

export type StepsStepProps = Omit<ComponentPropsWithRef<"li">, "className"> & {
  /** Where the step stands. It is on the item as data-status, for your own drawings to read. */
  status?: StepStatus;
  /** Makes the row a checkbox the reader ticks: called with the state it should take. */
  onDoneChange?: (done: boolean) => void;
  /** A second line under the step, muted. */
  detail?: ReactNode;
  /** This step's own marker, over the list's. */
  marker?: ReactNode;
  className?: string;
};

function Step({
  status = "todo",
  onDoneChange,
  detail,
  marker,
  className,
  children,
  ...props
}: StepsStepProps) {
  const list = useContext(StepsContext);
  const drawn = marker ?? list.marker;
  const done = status === "done";
  const row = (
    <>
      <span className="orr-steps__rail" aria-hidden="true">
        <span
          className="orr-steps__connector"
          data-drawn={list.connector !== undefined || undefined}
        >
          {list.connector}
        </span>
        <span
          className="orr-steps__marker"
          data-drawn={drawn !== undefined || undefined}
        >
          {drawn ?? (done ? <Icon name="check" size={16} /> : null)}
        </span>
      </span>
      <span className="orr-steps__words">
        <span className="orr-steps__title">{children}</span>
        {detail !== undefined && (
          <span className="orr-steps__detail">{detail}</span>
        )}
        {done && !onDoneChange && (
          <span className="orr-steps__said">{list.doneLabel}</span>
        )}
      </span>
    </>
  );
  return (
    <li
      {...props}
      data-status={status}
      aria-current={status === "current" ? "step" : undefined}
      className={cx("orr-steps__step", className)}
    >
      {onDoneChange ? (
        <label className="orr-steps__row">
          <input
            type="checkbox"
            className="orr-steps__input"
            checked={done}
            onChange={(event) => onDoneChange(event.target.checked)}
          />
          {row}
        </label>
      ) : (
        <div className="orr-steps__row">{row}</div>
      )}
    </li>
  );
}

/**
 * Steps: an ordered list where each step is not yet done, the one to do now, or done, joined down its start edge. A
 * brand's own drawing can take the place of the numbered circle (marker) and of the line between two (connector): a chain,
 * a trail, a row of stops. Each item carries data-status, so the drawing changes with it from your own CSS. With
 * onDoneChange the whole row is a checkbox. Styles: kit.css (.orr-steps).
 *
 * ```tsx
 * <Steps.Root aria-label="Set up your account">
 *   <Steps.Step status="done">Choose a name</Steps.Step>
 *   <Steps.Step status="current" detail="About two minutes">Invite your team</Steps.Step>
 * </Steps.Root>
 * ```
 */
export const Steps = { Root, Step };
