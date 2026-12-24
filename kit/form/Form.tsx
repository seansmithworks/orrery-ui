"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import {
  FieldDescription as SdkFieldDescription,
  FieldLegend as SdkFieldLegend,
  FieldSet as SdkFieldSet,
} from "@ui-sdk/react/field";
import { cx } from "../cx";
import { Icon } from "../icon/Icon";
import { followSubmit, isSending } from "./follow-submit";

type WithClass<P> = Omit<P, "className"> & { className?: string };

/** Counts the submits whose outcome used the words already on the page, so Form.Status says them again. */
const Again = createContext(0);

export type FormRootProps = ComponentProps<"form">;

/**
 * The native form. While its submit button is loading, a second submit does nothing. A submit that fails, in the browser's
 * checks or in yours, moves focus to the first invalid field, unless the person has gone on to something else.
 *
 * Return a promise from onSubmit that settles when the server has answered, or set the button's loading: either one tells
 * the form when the submit is over. With neither, words that come back the same are not said again, and an error that
 * arrives after other words may not take focus.
 */
function Root({ className, onSubmit, children, ...props }: FormRootProps) {
  const [again, setAgain] = useState(0);
  const unfollow = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => unfollow.current?.(), []);

  const submit: FormRootProps["onSubmit"] = (event) => {
    const form = event.currentTarget;
    // React passes on the submit of a form in a dialog opened from this one. It is not this form's.
    if ((event as SyntheticEvent).target !== form) return;
    if (isSending(form)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    unfollow.current?.();
    const { submitter } = event.nativeEvent as SubmitEvent;
    const watch = followSubmit(form, submitter, () => setAgain((n) => n + 1));
    unfollow.current = watch.stop;
    watch.handled(onSubmit?.(event));
  };

  return (
    <form {...props} onSubmit={submit} className={cx("orr-form", className)}>
      <Again value={again}>{children}</Again>
    </form>
  );
}

export type FormGroupProps = WithClass<ComponentProps<typeof SdkFieldSet>>;

/** Fields that belong together: a native fieldset, named by its Legend. disabled turns every field in it off. */
function Group({ className, ...props }: FormGroupProps) {
  return (
    <SdkFieldSet {...props} className={cx("orr-form__group", className)} />
  );
}

/** The group's name. Keep it the group's first child. */
function Legend({
  className,
  ...props
}: WithClass<ComponentProps<typeof SdkFieldLegend>>) {
  return (
    <SdkFieldLegend {...props} className={cx("orr-form__legend", className)} />
  );
}

/** One line about the group, read as focus enters it. */
function Description({
  className,
  ...props
}: WithClass<ComponentProps<typeof SdkFieldDescription>>) {
  return (
    <SdkFieldDescription
      {...props}
      className={cx("orr-form__description", className)}
    />
  );
}

/** Two short fields side by side, one above the other when the form is narrow. */
function Row({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("orr-form__row", className)} />;
}

/**
 * The buttons: the main one first, a destructive one last. In a narrow form each is as wide as the form. In a Dialog they
 * sit as Dialog.Actions does, at the end, so put the main one last there.
 */
function Actions({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("orr-form__actions", className)} />;
}

export type FormStatusProps = Omit<ComponentProps<"div">, "role"> & {
  /** positive draws a check and negative an alert sign, each in its status role. Without it, plain words. */
  tone?: "positive" | "negative";
  /** What happened, in a few words. Clear it on the form's onInput, so it never outlives an edit. */
  children?: ReactNode;
};

/**
 * What came of the submit. It is in the page from the start, empty, so a screen reader hears its words when they arrive,
 * and hears them again when a second submit ends in the same ones.
 */
function Status({ tone, className, children, ...props }: FormStatusProps) {
  const again = useContext(Again);
  const words =
    children == null || children === "" || typeof children === "boolean"
      ? null
      : children;
  return (
    <div
      {...props}
      role="status"
      data-tone={tone}
      className={cx("orr-form__status", className)}
    >
      {words != null && (
        // A new key is a new element, which is what a live region announces.
        <span key={again} className="orr-form__said">
          {tone && (
            <Icon name={tone === "positive" ? "check" : "alert"} size={16} />
          )}
          <span>{words}</span>
        </span>
      )}
    </div>
  );
}

/**
 * Form: a native form laid out for you: one column of at most --orr-form-width, the buttons under it, and a line that
 * says what came of it. Its own width, not the screen's, decides when buttons and rows stack. Styles: kit.css (.orr-form).
 *
 * ```tsx
 * <Form.Root onSubmit={save}>
 *   <Field.Root name="email">
 *     <Field.Label>Email</Field.Label>
 *     <Input type="email" required />
 *     <Field.Error />
 *   </Field.Root>
 *   <Form.Actions>
 *     <Button variant="primary" type="submit" loading={saving}>Save</Button>
 *   </Form.Actions>
 *   <Form.Status tone="positive">{saved && "Saved."}</Form.Status>
 * </Form.Root>
 * ```
 */
export const Form = {
  Root,
  Group,
  Legend,
  Description,
  Row,
  Actions,
  Status,
};
