import { readLook, type SceneLook } from "./look";

const MARKS = ["data-brand", "data-theme", "class", "style"];

/** Calls back when the brand or the mode around `element` changes, and only when the look did too. */
export function watchLook(
  element: Element,
  first: SceneLook,
  onChange: (look: SceneLook) => void,
): () => void {
  let last = JSON.stringify(first);
  const check = () => {
    const look = readLook(element);
    const next = JSON.stringify(look);
    if (next === last) return;
    last = next;
    onChange(look);
  };
  const marks = new MutationObserver(check);
  for (let at: Element | null = element; at; at = at.parentElement)
    marks.observe(at, { attributeFilter: MARKS });
  const mode = matchMedia("(prefers-color-scheme: dark)");
  mode.addEventListener("change", check);
  return () => {
    marks.disconnect();
    mode.removeEventListener("change", check);
  };
}
