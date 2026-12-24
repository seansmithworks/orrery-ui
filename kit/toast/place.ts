// Where the stack stands, which CSS alone cannot tell: whether a dialog's title or buttons are under it, and how
// much room is left there. All of it is measured only while toasts show. (How far an open phone keyboard comes up is
// UI SDK's --keyboard-inset on the region.)

type Span = { top: number; bottom: number };
const overlap = (a: Span, b: Span) => a.top < b.bottom && b.top < a.bottom;

/** Keeps the region clear of the open dialog and inside the room there is. Returns a function that stops. */
export function keepClear(region: HTMLElement): () => void {
  const doc = region.ownerDocument;
  const view = doc.defaultView!;
  const list = region.querySelector<HTMLElement>('[data-slot="toast-list"]');
  if (!list) return () => {};
  let place = "";
  let had = false;

  const px = (name: string) =>
    parseFloat(getComputedStyle(region).getPropertyValue(name)) || 0;

  /** The dialog on top, and the parts of it that must stay in sight. One still moving is looked at when it stands. */
  function dialog() {
    const el = [
      ...doc.querySelectorAll<HTMLElement>(".orr-dialog[data-open]"),
    ].at(-1);
    if (!el) return null;
    const moving = el
      .getAnimations()
      .filter((a) => a.playState === "running")
      .map((a) => a.finished);
    if (moving.length) {
      void Promise.allSettled(moving).then(soon);
      return "moving" as const;
    }
    const box = el.getBoundingClientRect();
    const seen = (selector: string) => {
      const r = el.querySelector(selector)?.getBoundingClientRect();
      if (!r) return null;
      const top = Math.max(r.top, box.top);
      const bottom = Math.min(r.bottom, box.bottom);
      return bottom > top ? { top, bottom } : null;
    };
    return {
      box,
      title: seen(".orr-dialog__title"),
      actions: seen(".orr-dialog__actions"),
    };
  }

  function update() {
    if (!region.isConnected) return;
    const has = list!.offsetHeight > 0;
    const open = has ? dialog() : null;
    if (open !== "moving") {
      const next = open ? choose(open) : null;
      move(next);
    }
    had = has;

    const css = getComputedStyle(region);
    const room =
      region.clientHeight -
      parseFloat(css.paddingTop) -
      parseFloat(css.paddingBottom);
    region.toggleAttribute("data-scrolls", list!.offsetHeight > room + 1);
  }

  /** null is the place the CSS gives it: the bottom of the window. */
  function choose(open: Exclude<ReturnType<typeof dialog>, null | "moving">) {
    const gap = px("--orr-toast-gap");
    const { left, right } = region.getBoundingClientRect();
    if (right <= open.box.left || left >= open.box.right) return null;
    const height = list!.offsetHeight;
    const keep = [open.title, open.actions].filter((s) => s !== null);
    const clear = (s: Span) => !keep.some((k) => overlap(s, k));
    // Where it would stand with no dialog: measured with nothing of ours on it.
    const own = region.style.getPropertyValue("--orr-toast-bottom");
    const ownRoom = region.style.getPropertyValue("--orr-toast-room");
    region.style.removeProperty("--orr-toast-bottom");
    region.style.removeProperty("--orr-toast-room");
    const home = region.getBoundingClientRect();
    if (own) {
      region.style.setProperty("--orr-toast-bottom", own);
      region.style.setProperty("--orr-toast-room", ownRoom);
    }
    if (clear({ top: home.bottom - height, bottom: home.bottom })) return null;

    const lowest = home.bottom;
    const highest = px("scroll-padding-top");
    // Over the dialog, then between its title and its buttons, then under it.
    const spots: Span[] = [
      { top: highest, bottom: open.box.top - gap },
      {
        top: Math.max(highest, (open.title?.bottom ?? open.box.top) + gap),
        bottom: Math.min(lowest, (open.actions?.top ?? open.box.bottom) - gap),
      },
      { top: open.box.bottom + gap, bottom: lowest },
    ];
    const size = (s: Span) => s.bottom - s.top;
    return (
      spots.find((s) => size(s) >= height) ??
      spots.reduce((a, b) => (size(b) > size(a) ? b : a))
    );
  }

  function move(next: Span | null) {
    const bottom = next && `${view.innerHeight - next.bottom}px`;
    const to = bottom ?? "";
    if (next) {
      region.style.setProperty("--orr-toast-bottom", bottom!);
      region.style.setProperty(
        "--orr-toast-room",
        `${next.bottom - next.top}px`,
      );
    } else {
      region.style.removeProperty("--orr-toast-bottom");
      region.style.removeProperty("--orr-toast-room");
    }
    if (to === place) return;
    place = to;
    if (!had) return;
    // Toasts already read somewhere else fade in here; sliding across a dialog would cover it on the way.
    region.dataset.arriving = "";
    void region.offsetHeight;
    delete region.dataset.arriving;
  }

  let frame = 0;
  const soon = () => {
    frame ||= view.requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };

  const sizes = new ResizeObserver(update);
  sizes.observe(list);
  const dialogs = new MutationObserver(soon);
  dialogs.observe(doc.body, {
    subtree: true,
    childList: true,
    attributeFilter: ["data-open"],
  });
  const off = new AbortController();
  const { signal } = off;
  view.addEventListener("resize", soon, { signal });
  view.visualViewport?.addEventListener("resize", soon, { signal });
  view.visualViewport?.addEventListener("scroll", soon, { signal });
  doc.addEventListener("scroll", soon, { signal, capture: true, passive: true });
  update();
  return () => {
    off.abort();
    sizes.disconnect();
    dialogs.disconnect();
    view.cancelAnimationFrame(frame);
  };
}
