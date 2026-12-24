import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "../cx";

export type SectionProps = Omit<
  ComponentPropsWithRef<"section">,
  "className" | "title"
> & {
  /** The section's heading: a few words in sentence case, such as Recent signals. */
  title: ReactNode;
  /** One line under the title, in the muted text color. */
  description?: ReactNode;
  /** Controls at the end of the title row: a Button or two, a Select, a link. */
  actions?: ReactNode;
  /** The heading level: 2 under a page title, 3 inside another section. */
  level?: 2 | 3;
  className?: string;
};

/**
 * Section: a titled group of content on a page, a section landmark named by its heading. The brand sets the space
 * around it and whether a rule divides it from the section before (--kit-layout-rule). Styles: kit.css
 * (.orr-section).
 *
 * ```tsx
 * <Section title="Recent signals" description="The last 24 hours." actions={<Button size="s">Export</Button>}>
 *   ...
 * </Section>
 * ```
 */
export function Section({
  title,
  description,
  actions,
  level = 2,
  children,
  className,
  ...props
}: SectionProps) {
  const id = useId();
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section
      // The title names it, unless the caller says another name.
      aria-labelledby={props["aria-label"] ? undefined : id}
      {...props}
      className={cx("orr-section", className)}
    >
      <div className="orr-section__header">
        <div className="orr-section__titles">
          <Heading id={id} className="orr-section__title">
            {title}
          </Heading>
          {description !== undefined && (
            <p className="orr-section__description">{description}</p>
          )}
        </div>
        {actions !== undefined && (
          <div className="orr-section__actions">{actions}</div>
        )}
      </div>
      {children !== undefined && (
        <div className="orr-section__body">{children}</div>
      )}
    </section>
  );
}
