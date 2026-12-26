/**
 * Is a drawn screen on the base grid? Both functions run inside the page (page.evaluate), so each is self-contained.
 * example/kit-grid.spec.ts runs them on the kit's screens in every brand; `npm run grid:check -- <url>` on any screen.
 */

export type GridScan = {
  /** Blocks measured: every cell of a side-by-side layout, and every child of a Page. */
  blocks: number;
  /** One line per block that is off the grid, or per page that has none. */
  off: string[];
  /** Blocks left out by data-off-grid, with the reason written there. */
  allowed: string[];
};

/**
 * Measures every .orr-page. The page's column holds --grid-columns columns with --grid-gutter between them. Each child of
 * the page must start on a column, and where blocks sit side by side (a Split, a Grid, or grid and flex layouts of your
 * own), every block must start where a column starts and end where one ends, to within a pixel.
 *
 * A row counts as a layout when two or more of its cells are at least 64px tall, so buttons, chips and lines of text in a
 * row are not measured. It stops at anything with its own side padding or border (a card, a table cell): what is inside
 * sits on that part's inset, not on the page. A Split's main pane is the exception: its padding is the seam, so what is
 * inside still starts on the page's columns and may end where the pane's room does. A kit Grid inside a Split divides its pane evenly, so its cells follow the pane,
 * not the page. data-off-grid="<reason>" leaves a block and its contents out.
 */
export function scanGrid(): GridScan {
  const BLOCK = 64;
  const NEAR = 1;
  const out: GridScan = { blocks: 0, off: [], allowed: [] };
  const seen = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  const inFlow = (el: Element) => !/absolute|fixed/.test(getComputedStyle(el).position);
  const kids = (el: Element) => [...el.children].filter((k) => seen(k) && inFlow(k));
  const name = (el: Element) => {
    const kit = [...el.classList].find((c) => c.startsWith("orr-"));
    const label = el.getAttribute("aria-label") ?? el.querySelector("h1, h2, h3, h4")?.textContent;
    return `${kit ? `.${kit}` : `<${el.tagName.toLowerCase()}>`}${label ? ` "${label.trim().slice(0, 30)}"` : ""}`;
  };
  const px = (n: number) => `${Math.round(n * 10) / 10}px`;

  const pages = [...document.querySelectorAll(".orr-page")].filter(seen);
  if (!pages.length) out.off.push("no Page on this screen, so nothing sits on the base grid; put the screen's content in a Page");
  for (const page of pages) {
    const cs = getComputedStyle(page);
    const columns = parseInt(cs.getPropertyValue("--grid-columns"), 10);
    const probe = document.createElement("div");
    probe.style.cssText = "position: absolute; visibility: hidden; width: var(--grid-gutter, 0px)";
    page.append(probe);
    const gutter = probe.getBoundingClientRect().width;
    probe.remove();
    const tracks = cs.gridTemplateColumns.split(" ").map(parseFloat);
    if (!(columns > 0) || !(gutter > 0) || tracks.length !== 3) {
      out.off.push(`${name(page)} has no base grid: load the brand's system CSS from this version's npm run tokens:build`);
      continue;
    }
    const left = page.getBoundingClientRect().left + tracks[0];
    const width = tracks[1];
    const column = (width - (columns - 1) * gutter) / columns;
    const starts = Array.from({ length: columns }, (_, i) => left + i * (column + gutter));
    const ends = starts.map((x) => x + column);
    const nearest = (x: number, lines: number[]) =>
      lines.reduce((a, b, i) => (Math.abs(b - x) < Math.abs(lines[a] - x) ? i : a), 0);
    const miss = (x: number, lines: number[], edge: string, line: string) => {
      const i = nearest(x, lines);
      const by = x - lines[i];
      return Math.abs(by) > NEAR ? `${edge} ${px(Math.abs(by))} ${by > 0 ? "after" : "before"} column ${i + 1} ${line}` : null;
    };
    // Whether a block's edge is where the room of the main pane it sits in begins or ends.
    const flush = (el: Element, side: "left" | "right") => {
      const pane = el.parentElement!.closest(".orr-split__main");
      if (!pane) return false;
      const p = pane.getBoundingClientRect();
      const pad = getComputedStyle(pane);
      const edge = side === "left" ? p.left + parseFloat(pad.paddingLeft) : p.right - parseFloat(pad.paddingRight);
      return Math.abs(el.getBoundingClientRect()[side] - edge) <= NEAR;
    };
    const check = (el: Element, where: string, both: boolean) => {
      out.blocks++;
      const r = el.getBoundingClientRect();
      const why = [
        flush(el, "left") ? null : miss(r.left, starts, "starts", "starts"),
        both ? (flush(el, "right") ? null : miss(r.right, ends, "ends", "ends")) : r.right > left + width + NEAR ? `runs ${px(r.right - left - width)} past the last column` : null,
      ].filter(Boolean);
      if (why.length) out.off.push(`${where}: ${name(el)} ${why.join(" and ")}`);
    };
    const walk = (el: Element) => {
      const why = el.getAttribute("data-off-grid");
      if (why !== null) {
        if (why.trim().split(/\s+/).length < 3) out.off.push(`${name(el)}: data-off-grid needs a reason of three words or more`);
        out.allowed.push(`${name(el)}: ${why}`);
        return;
      }
      const s = getComputedStyle(el);
      const cells = kids(el);
      const dividesPane = el.matches(".orr-split .orr-grid");
      if (/grid|flex/.test(s.display) && !dividesPane) {
        const boxes = cells.map((c) => c.getBoundingClientRect());
        const beside = cells.filter((_, i) =>
          boxes.some((b, j) => {
            const a = boxes[i];
            return j !== i && b.height >= BLOCK && a.height >= BLOCK && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1 && (b.left >= a.right - 1 || a.left >= b.right - 1);
          }),
        );
        for (const c of beside) if (!c.hasAttribute("data-off-grid")) check(c, `in ${name(el)}`, true);
      }
      for (const c of cells) {
        const k = getComputedStyle(c);
        const inset = [k.paddingLeft, k.paddingRight, k.borderLeftWidth, k.borderRightWidth].some((v) => parseFloat(v) > 0);
        if (!inset || c.matches(".orr-split__main") || c.hasAttribute("data-off-grid")) walk(c);
      }
    };
    const all = page.getBoundingClientRect();
    for (const child of kids(page)) {
      const r = child.getBoundingClientRect();
      const fullBleed = Math.abs(r.left - all.left) <= NEAR && Math.abs(r.right - all.right) <= NEAR;
      if (!fullBleed && !child.hasAttribute("data-off-grid")) check(child, "in the page", false);
    }
    walk(page);
  }
  return out;
}

/** Draws the base grid over every .orr-page: twelve columns, or four on a phone (each spans three of the twelve). */
export function drawGrid(): void {
  document.querySelectorAll("[data-grid-overlay]").forEach((el) => el.remove());
  for (const page of document.querySelectorAll<HTMLElement>(".orr-page")) {
    const cs = getComputedStyle(page);
    const [before, width] = cs.gridTemplateColumns.split(" ").map(parseFloat);
    const count = parseInt(cs.getPropertyValue("--grid-columns"), 10) / (innerWidth < 768 ? 3 : 1);
    const r = page.getBoundingClientRect();
    const overlay = document.createElement("div");
    overlay.dataset.gridOverlay = "";
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText = `position: absolute; z-index: 9999; pointer-events: none; display: grid; grid-template-columns: repeat(${count}, 1fr); column-gap: var(--grid-gutter); left: ${r.left + scrollX + before}px; top: ${r.top + scrollY}px; width: ${width}px; height: ${r.height}px;`;
    for (let i = 0; i < count; i++) {
      const c = document.createElement("div");
      c.style.cssText = "background: rgb(255 0 90 / 0.12); outline: 1px solid rgb(255 0 90 / 0.35); outline-offset: -1px;";
      overlay.append(c);
    }
    // Inside a brand scope, so --grid-gutter is the page's own.
    (page.closest("[data-brand]") ?? document.body).append(overlay);
  }
}
