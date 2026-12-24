import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "../cx";
import { Icon } from "../icon/Icon";

/** Why there is nothing: first nothing has been made yet, none a search or filter found nothing, error it did not load. */
export type EmptyStateKind = "first" | "none" | "error";

export type EmptyStateProps = Omit<
  ComponentPropsWithRef<"div">,
  "className" | "title" | "children"
> & {
  /** Why there is nothing. error draws the alert sign in the negative role. */
  kind: EmptyStateKind;
  /** What is so, in a few plain words: No invoices yet. */
  title: ReactNode;
  /** One or two sentences: what will be here, what to change, or what went wrong. */
  description?: ReactNode;
  /** The one next step, a Button, with at most one quieter Button after it. */
  actions?: ReactNode;
  /** The heading level, one under the heading the state sits beneath. The size does not change. */
  level?: 2 | 3 | 4;
  className?: string;
};

/**
 * EmptyState: what a list, a table or a page says when it has nothing to show, and the one thing to do next. It sits
 * where the content would, on the text's own edge, with no box and no picture. Styles: kit.css (.orr-emptystate).
 *
 * ```tsx
 * <EmptyState kind="first" title="No invoices yet" description="Invoices you send appear here."
 *   actions={<Button variant="primary">New invoice</Button>} />
 * ```
 */
export function EmptyState({
  kind,
  title,
  description,
  actions,
  level = 2,
  className,
  ...props
}: EmptyStateProps) {
  const Title = `h${level}` as const;
  return (
    <div
      {...props}
      data-kind={kind}
      className={cx("orr-emptystate", className)}
    >
      {kind === "error" && (
        <Icon name="alert" size={24} className="orr-emptystate__sign" />
      )}
      <Title className="orr-emptystate__title">{title}</Title>
      {description !== undefined && (
        <p className="orr-emptystate__description">{description}</p>
      )}
      {actions !== undefined && (
        <div className="orr-emptystate__actions">{actions}</div>
      )}
    </div>
  );
}
