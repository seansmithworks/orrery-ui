const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** What Tab can reach inside `el`. Not what is on its way out, or gone and waiting for an answer: that is inert. */
export const focusables = (el: ParentNode) =>
  [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (control) => !control.closest("[inert]"),
  );

/** The controls after `el` on the page, nearest first, then the ones before it. Read it while `el` is still there. */
export function beside(el: Element): HTMLElement[] {
  const others = focusables(document).filter((other) => !el.contains(other));
  const follows = (other: Element) =>
    el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING;
  return [
    ...others.filter(follows),
    ...others.filter((other) => !follows(other)).reverse(),
  ];
}

/** Moves focus to the first of these that takes it, and returns it. */
export function focusFirst(controls: HTMLElement[]): HTMLElement | null {
  for (const next of controls) {
    next.focus();
    // One that is not shown, or is behind an open dialog, refuses it.
    if (document.activeElement === next) return next;
  }
  return null;
}
