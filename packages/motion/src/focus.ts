const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** What Tab can reach inside `el`. Not what is on its way out, or gone and waiting for an answer: that is inert. */
export const focusables = (el: ParentNode) =>
  [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (control) => !control.closest("[inert]"),
  );

/** The control Tab would go to after `el`, or before it if there is none after. Moves focus there and returns it. */
export function focusBeside(el: Element): HTMLElement | null {
  const others = focusables(document).filter((other) => !el.contains(other));
  const follows = (other: Element) =>
    el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING;
  for (const next of [
    ...others.filter(follows),
    ...others.filter((other) => !follows(other)).reverse(),
  ]) {
    next.focus();
    // One that is not shown, or is behind an open dialog, refuses it.
    if (document.activeElement === next) return next;
  }
  return null;
}
