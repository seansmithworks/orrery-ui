// What a form does once a submit's outcome is on the page: focus the first invalid field, and have Form.Status say its
// words again when they are the ones it already held. The browser and UI SDK do the first for the browser's own checks;
// this covers an error your code or your server sets, at once or after a wait.
//
// One submit has one watch, and it ends at the outcome. What counts as the outcome:
//   - the handler returned a promise: it settled;
//   - the submit button was loading: it stopped;
//   - neither: the page shows one, as new words in Form.Status or an invalid field.
// With none of these nothing is known yet, so nothing is said and nothing moves.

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

// Time for the outcome to reach the page, and for a library that sets loading a moment after the submit. Not motion.
const LAND = 50;

/** Follows one submit to its outcome. Start it before the handler runs, then give `handled` what the handler returned. */
export function followSubmit(
  form: HTMLFormElement,
  submitter: HTMLElement | null | undefined,
  sayAgain: () => void,
) {
  const doc = form.ownerDocument;
  const from = (form.getRootNode() as Document | ShadowRoot).activeElement;
  let over = false;
  let answering = true;
  // Whether the end can be seen: a promise or a loading button.
  let tracked = false;
  let said = false;
  let mayFocus = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const watch = (records: MutationRecord[]) => {
    tracked ||= isSending(form);
    said ||= records.some(({ target }) => {
      const el = target instanceof Element ? target : target.parentElement;
      return !!el?.closest(".orr-form__status")?.textContent;
    });
  };
  const soon = () => {
    if (!over) timer ??= setTimeout(judge, LAND);
  };
  const observer = new MutationObserver((records) => {
    watch(records);
    soon();
  });

  function judge() {
    timer = undefined;
    watch(observer.takeRecords());
    if (answering || isSending(form)) return;
    const field = firstInvalid(form);
    if (!tracked && !said && !field) return;
    stop();
    // Words that did not change are known to be this submit's only when its end was seen.
    if (tracked && !said && form.querySelector(".orr-form__status")?.textContent)
      sayAgain();
    if (mayFocus) field?.focus();
  }

  // The first sign that the person has gone on leaves focus to them; the words are still said. A press anywhere counts,
  // on plain text too, which is also how a touch scroll and a drag begin. So do a key, a wheel, text from dictation or a
  // paste, and focus arriving somewhere else. The page's own scroll events do not: a layout change sends them as well.
  const movedOn = (event: Event) => {
    const at = event.composedPath();
    const onButton = !!submitter && at.includes(submitter);
    const key = event.type === "keydown" ? (event as KeyboardEvent).key : "";
    // Asking for the same submit again is not going on: another press on its button, or Enter where it was sent from.
    if (event.type === "pointerdown" || key === " ") {
      if (onButton) return;
    } else if (event.type === "focusin" || key === "Enter") {
      if (onButton || at[0] === from) return;
    }
    // A modifier alone does nothing, and Control is how a screen reader is told to be quiet.
    if (/^(Shift|Control|Alt|Meta)$/.test(key)) return;
    mayFocus = false;
    unlisten();
  };
  const signs = ["pointerdown", "keydown", "wheel", "input", "focusin"];
  const listen = { capture: true, passive: true };
  const unlisten = () =>
    signs.forEach((type) => doc.removeEventListener(type, movedOn, listen));

  function stop() {
    over = true;
    observer.disconnect();
    clearTimeout(timer);
    unlisten();
  }

  signs.forEach((type) => doc.addEventListener(type, movedOn, listen));
  observer.observe(form, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ["aria-invalid", "aria-busy"],
  });
  return {
    stop,
    handled(answer: unknown) {
      tracked ||= typeof (answer as PromiseLike<unknown>)?.then === "function";
      // finally, not then: a promise that fails is still reported as unhandled.
      void Promise.resolve(answer).finally(() => {
        answering = false;
        soon();
      });
    },
  };
}
