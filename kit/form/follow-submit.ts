// What a form does after a submit, once its outcome is on the page: focus the first invalid field, and have Form.Status
// say its words again when they are the ones it already held. The browser and UI SDK do the first for the browser's own
// checks; this covers an error your code or your server sets, at once or after a wait.

/** Whether the form's submit button is loading. */
export const isSending = (form: HTMLFormElement) =>
  [...form.elements].some(
    (el) =>
      (el as HTMLButtonElement).type === "submit" &&
      el.getAttribute("aria-busy") === "true",
  );

const OFF = ':disabled, [aria-disabled="true"], [aria-hidden="true"]';
// The part of a control that takes focus. Not a box that ticks the others (aria-controls): the first option is the answer.
const INSIDE = `:is(input, textarea, button, [tabindex="0"]):not([tabindex="-1"], [aria-controls], ${OFF})`;

/** The first invalid field's own tab stop, or the one inside it for a group of radios or checkboxes. */
function firstInvalid(form: HTMLFormElement) {
  for (const el of form.querySelectorAll<HTMLElement>(
    `[aria-invalid="true"]:not(${OFF})`,
  )) {
    const stop =
      el.tabIndex >= 0 ? el : el.querySelector<HTMLElement>(INSIDE);
    if (stop) return stop;
  }
  return undefined;
}

/** Follows one submit until the next. Returns the function that stops it. */
export function followSubmit(form: HTMLFormElement, sayAgain: () => void) {
  const doc = form.ownerDocument;
  const from = doc.activeElement;
  let said = false;
  // Focus moves once at most, and never away from a person who has gone on to something else.
  let mayFocus = true;

  const settle = () => {
    if (isSending(form)) return;
    if (!said) {
      said = true;
      const status = form.querySelector(".orr-form__status");
      if (status?.textContent) sayAgain();
    }
    if (!mayFocus) return;
    const field = firstInvalid(form);
    if (!field) return;
    mayFocus = false;
    const now = doc.activeElement;
    if (!now || now === from || now === doc.body) field.focus();
  };

  const observer = new MutationObserver((records) => {
    said ||= records.some(({ target }) => {
      const el = target instanceof Element ? target : target.parentElement;
      return !!el?.closest(".orr-form__status")?.textContent;
    });
    settle();
  });
  observer.observe(form, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ["aria-invalid", "aria-busy"],
  });
  // An outcome that changes nothing on the page is still an outcome.
  const timer = setTimeout(settle);
  const typed = () => (mayFocus = false);
  form.addEventListener("input", typed);

  return () => {
    observer.disconnect();
    clearTimeout(timer);
    form.removeEventListener("input", typed);
  };
}
