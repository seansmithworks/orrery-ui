/* Finished-screen checks: what a machine can judge about a drawn page without taste. Pure in-page DOM code: no Node APIs.
 * Usage: globalThis.orreryScreen(document, { phone, artifact }) -> [{ check, selector, detail }], empty when nothing is wrong.
 * `phone` adds the two checks that are about a narrow window; `artifact` says that this is an Artifact page, whose tile rows are reported as
 * tile-grid (its own strip, .os-tally, is not one). Used by the page checker (check.mjs) and by eval lane 2
 * (eval/lane2/browse.mjs). Every check stays silent when it cannot tell: README.md says what each one leaves alone. */
(() => {
  const CHECKS = [
    "sideways-scroll",
    "squeezed-text",
    "dead-link",
    "hidden-label",
    "hover-only",
    "status-dot",
    "status-swap",
    "color-alone",
    "number-align",
    "number-clash",
    "total-off",
    "left-off",
    "share-off",
    "long-lines",
    "tile-row",
    "tile-grid",
    "nested-cards",
    "current-mark",
    "reduced-motion",
  ];
  // Running text squeezed past reading: lines this short, in a box this narrow, on text long enough for its lines to mean
  // something. The width keeps out a large headline, whose lines are short in characters and not in pixels.
  const SHORT_LINE = 14;
  const NARROW = 160;
  const MIN_LINES = 4;
  const MIN_WORDS = 8;
  const DOT_MAX = 20; // px each way: a status mark, not a badge or a bar
  // Running text (words) and its longest line (characters). WCAG 1.4.8 stops at 80; past 100 is this check's own choice.
  const PROSE_WORDS = 20;
  const LONG_LINE = 100;
  const TILES = 4; // the kit's own count: "a row of four or more small numbers with labels" is not what Figure is for
  const NESTED = 3; // boxes inside boxes: one or two can have a reason, a page of them has none
  const MARK_CONTRAST = 3; // a difference in text color alone has to be this strong (WCAG technique G183)
  // Two fills or lines nobody tells apart. The weakest mark the kit draws, in any brand and mode, is riot's selected fill at 3.67:1 (an
  // underline is in the text's color); the weakest an Artifact page draws is layer-2 on the page at 1.15:1. A layer-1 fill is 1.07 to 1.09.
  const FAINT = 1.09;
  const MANY = 60; // options: past this a list is data
  const SAME_INK = 1.2; // text colors this close count as one
  const WEAK_INK = 1.85; // two grays of one text this close say nothing to most people: a choice marked by them alone, or beside a faint fill

  const CONTROLS =
    'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="option"], [role="combobox"]';

  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const words = (s) => squash(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

  function orreryScreen(doc, { phone = false, artifact = false } = {}) {
    const win = doc.defaultView;
    const root = doc.documentElement;
    const cs = (el, pseudo) => win.getComputedStyle(el, pseudo);
    const box = (el) => el.getBoundingClientRect();
    const out = [];
    const add = (check, el, detail) =>
      out.push({ check, selector: globalThis.orreryScreen.selector(el), detail });
    const all = [...doc.body.querySelectorAll("*")].filter(
      (e) => !/^(script|style|template|noscript|link|meta)$/i.test(e.localName),
    );

    // Seen by a person: drawn, not faded away, not clipped to nothing (the usual visually-hidden class).
    const seenMemo = new Map();
    const seen = (el) => {
      if (!el || el.nodeType !== 1) return true;
      if (seenMemo.has(el)) return seenMemo.get(el);
      const s = cs(el), r = box(el);
      const clipped =
        (r.width <= 2 || r.height <= 2) && s.overflow !== "visible" ||
        /inset\(\s*(50|100)%/.test(s.clipPath || "") ||
        /rect\(\s*(0|1)(px)?[, ]+(0|1)(px)?[, ]+(0|1)(px)?[, ]+(0|1)(px)?\s*\)/.test(s.clip || "");
      const ok =
        // A closed <details> is not displayed either, which only checkVisibility knows.
        (!el.checkVisibility || el.checkVisibility()) &&
        s.display !== "none" && s.visibility !== "hidden" && s.visibility !== "collapse" && Number(s.opacity || 1) >= 0.1 && !clipped &&
        (el === doc.body || el === root || seen(el.parentElement));
      seenMemo.set(el, ok);
      return ok;
    };
    // The text a person reads in `el`, without what is visually hidden.
    const readable = (el) => {
      let t = "";
      for (const n of el.childNodes) {
        if (n.nodeType === 3) { if (seen(el)) t += n.nodeValue; }
        else if (n.nodeType === 1 && !/^(script|style|template|noscript)$/i.test(n.localName)) t += ` ${readable(n)} `;
      }
      return squash(t);
    };
    const ownText = (el) => squash([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(" "));
    const byIds = (ids) => squash(ids).split(" ").filter(Boolean).map((id) => doc.getElementById(id)).filter(Boolean);
    const quote = (s) => `"${squash(s).slice(0, 48)}"`;

    // ---------- a narrow window
    if (phone) {
      const iw = win.innerWidth;
      const scroller = doc.scrollingElement || root;
      const wide = [];
      for (const el of all) {
        if (!(ownText(el) || el.matches("input, select, textarea, button, img, video, canvas")) || !seen(el)) continue;
        const r = box(el);
        if (r.right <= iw + 1 || r.left >= iw) continue; // inside, or parked off the screen on purpose
        let kept = false;
        for (let a = el.parentElement; a && a !== doc.body && a !== root && !kept; a = a.parentElement) {
          const o = cs(a).overflowX;
          // A scroller of its own keeps the content reachable; a small clip is a picture or a carousel; an ellipsis says there is more.
          kept = /auto|scroll/.test(o) || (/hidden|clip/.test(o) && (box(a).width < 0.9 * iw || (cs(a).textOverflow === "ellipsis" && !el.matches("button, input, select, textarea") && box(a).right <= iw + 1)));
        }
        if (!kept) wide.push(el);
      }
      if (scroller.scrollWidth > iw + 1 && !/hidden|clip/.test(cs(root).overflowX + cs(doc.body).overflowX))
        add("sideways-scroll", wide[0] || root, `the page scrolls sideways: ${scroller.scrollWidth}px of content in a ${iw}px window`);
      else {
        // Cut off, not scrolled to. A picture may run past the edge on purpose; words and controls may not.
        const cut = wide.filter((el) => !el.matches("img, video, canvas"));
        if (cut.length) add("sideways-scroll", cut[0], `${cut.length} element(s) cut off at the window's right edge, first ${quote(readable(cut[0]) || cut[0].localName)}`);
      }

      for (const el of all) {
        const text = squash(el.textContent);
        // The innermost block of text: it holds text itself, and no block inside it does.
        if (!ownText(el) || words(text).length < MIN_WORDS || /^(inline|contents)/.test(cs(el).display) || !seen(el)) continue;
        if (/^(pre|code|text|textarea|select)$/i.test(el.localName)) continue;
        const n = lineCount(el);
        if (n >= MIN_LINES && text.length / n < SHORT_LINE && box(el).width < NARROW)
          add("squeezed-text", el, `${n} lines of about ${Math.round(text.length / n)} characters, in ${Math.round(box(el).width)}px: ${quote(text)}`);
      }
    }

    // ---------- links
    let menus = null;
    const viewMenus = () => (menus ||= [...doc.querySelectorAll("nav, [role=navigation]")].filter((m) => m.querySelector("[aria-current]:not([aria-current=false])")));
    for (const a of doc.querySelectorAll("a[href], area[href]")) {
      const href = a.getAttribute("href").trim();
      const what = quote(readable(a) || a.getAttribute("aria-label") || "") ;
      if (href === "" || href === "#" || href === "#!") { add("dead-link", a, `${what} has href="${href}", which goes nowhere`); continue; }
      if (/^javascript:/i.test(href)) { add("dead-link", a, `${what} runs a script instead of going somewhere; use a button`); continue; }
      let to;
      try { to = new URL(href, doc.baseURI); } catch { add("dead-link", a, `${what} has href="${href}", which is not an address`); continue; }
      const samePage = href.startsWith("#") || (to.hash && to.href.split("#")[0] === doc.URL.split("#")[0]);
      if (!samePage) continue;
      const raw = to.hash.slice(1);
      // "#/people" and "#!people" are routes, "#:~:text=" is a browser feature, "#top" always works.
      if (!raw || /^(\/|!|:~:)/.test(raw) || raw.toLowerCase() === "top") continue;
      // A menu of views, one of them marked current: its other links name views this page is not showing.
      // A link elsewhere to one of those views is one of them too.
      if (viewMenus().some((m) => m.contains(a) || [...m.querySelectorAll("a[href]")].some((x) => x.getAttribute("href").trim() === href))) continue;
      let id = raw;
      try { id = decodeURIComponent(raw); } catch { /* a stray %: matched as written */ }
      if (![raw, id].some((x) => doc.getElementById(x) || doc.getElementsByName(x).length))
        add("dead-link", a, `${what} points at #${id}, and nothing on the page has that id`);
    }

    // ---------- labels
    const FIELDS =
      'input:not([type=hidden], [type=submit], [type=button], [type=reset], [type=image]), select, textarea, [role=combobox], [role=textbox], [role=searchbox], [role=spinbutton], [role=slider], [role=switch], [role=checkbox]';
    for (const el of doc.querySelectorAll(FIELDS)) {
      if (el.closest('[aria-hidden="true"], [inert]') || (el.localName === "input" && /^(checkbox|radio|file)$/.test(el.type) ? !seen(el.parentElement) : !seen(el))) continue;
      const labels = [...(el.labels || []), el.closest("label"), ...byIds(el.getAttribute("aria-labelledby"))].filter(Boolean);
      // A label's text without the field's own: a select inside its label would otherwise name itself by its options.
      const textOf = (l) => (l.contains(el) && l !== el ? squash([...l.childNodes].filter((n) => !n.contains(el)).map((n) => (n.nodeType === 1 ? readable(n) : n.nodeValue)).join(" ")) : readable(l));
      if (labels.some((l) => l !== el && seen(l) && textOf(l))) continue;
      // Where the place is the label: a table cell has its column header, a toolbar its icons, a search box its glass.
      if (el.closest('td, th, [role=cell], [role=gridcell], [role=toolbar], [role=search], search') || el.type === "search" || el.getAttribute("role") === "searchbox") continue;
      const name = squash(labels.map((l) => l.textContent).join(" ") || el.getAttribute("aria-label") || el.getAttribute("title") || "");
      const hint = squash(el.getAttribute("placeholder"));
      if ([name, hint].some((x) => /^(search|find|filter)\b/i.test(x))) continue;
      // A switch or a picker with no name at all, beside text: the label is there and not wired, which is axe's to report.
      if (!name && !hint && !el.matches("input:not([type=checkbox], [type=radio]), textarea") && readable(el.parentElement).replace(readable(el), "").trim()) continue;
      // A message box is named by its Send button.
      let form = el.closest("form") || el.parentElement;
      for (let i = 0; i < 3 && form !== el.closest("form") && !form.querySelector("button") && form.parentElement && !form.parentElement.matches("body, main"); i++) form = form.parentElement;
      const oneLine = el.matches("input:not([type]), input[type=text]") && form.querySelectorAll(FIELDS).length === 1;
      if ((el.localName === "textarea" || el.getAttribute("role") === "textbox" || oneLine) && [...form.querySelectorAll("button")].some((b) => /^(send|stop|reply|post|ask|comment)\b/i.test(squash(b.getAttribute("aria-label") || b.textContent)))) continue;
      // A box or a switch beside words: they say what it turns on, whatever longer name a screen reader gets.
      if (el.matches("[type=checkbox], [type=radio], [role=checkbox], [role=switch]")) {
        let near = el.parentElement;
        for (let i = 0; i < 2 && near.parentElement && !near.matches("li, tr, fieldset, form") && !readable(near); i++) near = near.parentElement;
        if (!near.matches("form, main, body") && readable(near)) continue;
      }
      // A sort, a language, a date range: a list that shows its own choice, outside a form.
      if (el.localName === "select" && !el.closest("form")) continue;
      // The unit beside an amount, the country code beside a phone number.
      if (el.parentElement && [...el.parentElement.querySelectorAll(FIELDS)].some((f) => f !== el && [...(f.labels || [])].some((l) => seen(l) && readable(l)))) continue;
      // A quantity between its minus and plus.
      if (el.previousElementSibling?.matches("button") && el.nextElementSibling?.matches("button")) continue;
      // One question in several fields: a code in six boxes, a price from and to. The group's own title is what a person reads.
      const group = name && el.closest("fieldset, [role=group], [role=radiogroup]");
      if (group) {
        const titles = [...[...group.children].filter((c) => c.localName === "legend"), ...byIds(group.getAttribute("aria-labelledby"))];
        if (titles.some((t) => seen(t) && readable(t))) continue;
      }
      // The name is on screen, only not wired as a label: the text beside the field says it.
      if (name) {
        let near = el.parentElement;
        for (let i = 0; i < 3 && near && near !== doc.body && !near.matches("main, form"); i++, near = near.parentElement)
          if (readable(near).toLowerCase().includes(name.toLowerCase())) break;
        if (near && near !== doc.body && readable(near).toLowerCase().includes(name.toLowerCase())) continue;
      }
      add("hidden-label", el, `${name ? `the field ${quote(name)}` : `a field${hint ? ` with only the placeholder ${quote(hint)}` : ""}`} has no label a person can see`);
    }

    // ---------- shown on hover only
    let pageWords = null;
    const onPage = (w) => (pageWords ||= new Set(words(readable(doc.body)))).has(w);
    for (const el of doc.body.querySelectorAll("[title]")) {
      const title = squash(el.getAttribute("title"));
      if (!title || !seen(el) || el.matches("iframe, abbr, dfn, time, input, select, textarea")) continue;
      const own = readable(el);
      // On a control with no text of its own, the title is its name: a tooltip on an icon button.
      if (el.matches(CONTROLS) && !own) continue;
      if (own.toLowerCase().includes(title.toLowerCase())) continue; // the whole of a shortened text
      const missing = words(title).filter((w) => (w.length > 3 || /\d/.test(w)) && !onPage(w));
      if (missing.length) add("hover-only", el, `the title ${quote(title)} is the only place that says "${missing.slice(0, 4).join(", ")}": touch and the keyboard never show it`);
    }
    for (const { target, shows, focus } of hoverReveals(doc)) {
      let els;
      try { els = doc.querySelectorAll(target); } catch { continue; }
      for (const el of els) {
        if (seen(el) || el.closest('[aria-hidden="true"], [role=tooltip], [inert]')) continue;
        // Hidden by something else as well (a closed panel, another width's layout): hover is not what shows it.
        const s = cs(el), away = Object.keys(SHOWS).filter((p) => !SHOWS[p](s.getPropertyValue(p) || (p === "opacity" ? "1" : "")));
        if ((el.parentElement && !seen(el.parentElement)) || !away.length || away.some((p) => !shows.includes(p))) continue;
        const what = squash(el.textContent) || (el.matches(CONTROLS) || el.querySelector(CONTROLS) ? squash(el.getAttribute("aria-label") || el.querySelector("[aria-label]")?.getAttribute("aria-label") || "a control") : "");
        if (!what || focus.some((f) => { try { return el.matches(f); } catch { return false; } })) continue;
        add("hover-only", el, `${quote(what)} is hidden until a mouse is over it, and no focus style shows it`);
      }
    }

    const clear = (c) => !c || c === "transparent" || /^(rgba|hsla)\(.*,\s*0(\.0+)?\)$|\/\s*0(\.0+)?%?\)$/.test(c);
    // ---------- a status drawn as a dot with no word
    const headRows = new Map(); // finding one walks the table, and every cell asks for it
    const headRow = (table) => {
      if (!headRows.has(table)) headRows.set(table, table.tHead?.rows[table.tHead.rows.length - 1] ?? [...table.rows].find((r) => !r.querySelector("td")));
      return headRows.get(table);
    };
    const columnTitle = (cell) => {
      const table = cell.closest("table"), row = table && headRow(table);
      return row && row !== cell.parentElement && row.cells[cell.cellIndex] ? readable(row.cells[cell.cellIndex]) : "";
    };
    const statusOf = (el) => {
      const s = cs(el);
      const paint = [s.backgroundColor, ...(el.namespaceURI === "http://www.w3.org/2000/svg" ? [s.fill] : [])];
      for (const role of ["positive", "negative", "caution"]) {
        if (!s.getPropertyValue(`--${role}`).trim()) continue;
        const c = resolve(el, `var(--${role})`);
        if (c && paint.includes(c)) return role;
      }
      return null;
    };
    const resolve = (el, value) => {
      const probe = doc.createElement("span");
      probe.style.cssText = `position:absolute;visibility:hidden;color:${value}`;
      (el.closest("svg") || el).parentElement.append(probe);
      const c = cs(probe).color;
      probe.remove();
      return c;
    };
    const reported = new Set(); // marks reported here, so that a list of them is not reported again below
    for (const el of all) {
      if (el.namespaceURI === "http://www.w3.org/2000/svg" && el.localName !== "svg") continue;
      if (!seen(el) || readable(el)) continue;
      const r = box(el);
      if (r.width < 3 || r.height < 3 || r.width > DOT_MAX || r.height > DOT_MAX || Math.abs(r.width - r.height) > 2) continue;
      if (el.querySelector("img, input, button")) continue;
      // An svg counts when it draws only plain shapes: a check, a cross or an arrow is a sign, and a sign may carry a status.
      if (el.localName === "svg" && !el.querySelector("circle, ellipse, rect")) continue;
      if (el.querySelector("path, line, polyline, polygon, text, use")) continue;
      const role = [el, ...el.querySelectorAll("circle, ellipse, rect")].map(statusOf).find(Boolean);
      if (!role) continue;
      // What stands beside it: the cell, the row or the line it sits in.
      const unit = el.closest("td, th, li, dd, dt, p, button, a, label, [role=cell], [role=gridcell], [role=listitem], figcaption") || el.parentElement;
      let beside = readable(unit);
      const hidden = squash(el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || (el.nextElementSibling && !readable(el.nextElementSibling) ? el.nextElementSibling.textContent : ""));
      // Next to text, a dot with no name of its own may only be decorating a word that is there: that is not judged. The word may stand
      // in the next box of the same row, or in the cell before or after, unless the column says that the dot is its value.
      if (!hidden && !beside) {
        const cell = el.closest("td, th, dt, [role=cell], [role=gridcell]");
        if (cell) beside = /\b(status|state|health|condition|result|severity)\b/i.test(columnTitle(cell)) ? "" : [cell.previousElementSibling, cell.nextElementSibling].map((c) => (c ? readable(c) : "")).find((t) => /\p{L}/u.test(t)) ?? "";
        else
          for (let a = unit.parentElement; a && !beside && !a.matches("ul, ol, dl, table, main, section, article, body, [role=list]"); a = a.parentElement) {
            beside = readable(a);
            if (a.matches("li, tr, [role=row], [role=listitem]")) break;
          }
      }
      if (beside && !(hidden && words(hidden).some((w) => !words(beside).includes(w)))) continue;
      reported.add(el);
      add("status-dot", el, `a ${role} dot${hidden ? ` for ${quote(hidden)}` : ""} with no word beside it: the color alone carries the status`);
    }

    // The same in a list that says it is about how things are ("Service status", "Integrations"), or whose marks are called status marks: a dot
    // before each name, in two status colors or three, one of them twice, and nothing else that differs from row to row but the name.
    const STATES = /^(?:(?:[\p{L}-]+ ){0,3}status|status (?:of|by|for) .{1,30}|(?:system|service|server|site|network|platform|cluster|device|api|app) health|health checks?|uptime|servers|hosts|integrations|deployments|pipelines|backups)$/iu;
    const WHOSE = /^(room|floor|location|region|city|site|building|address|owner|team|host)$/i; // a column that says where or whose, not how
    const STATE_WORD = /\b(ok|up|down|on|off|in|out|online|offline|slow|late|degraded|failed|failing|errors?|issues?|paused|stopped|running|broken|unavailable|available|(in)?active|(un)?healthy|pending|delayed|operational)\b/i;
    const HEADS = "h1, h2, h3, h4, h5, h6";
    /** The name of a list or a box: its label, its caption, or the heading right before it or before the box it fills. */
    const titleOf = (el) => {
      for (let a = el.closest("table") || el, i = 0; a && a !== doc.body && i < 3; i++, a = a.parentElement) {
        const named = squash(a.getAttribute("aria-label") || byIds(a.getAttribute("aria-labelledby")).map(readable).join(" ") || (a.caption ? readable(a.caption) : ""));
        if (named) return named;
        let before = a.previousElementSibling;
        while (before?.localName === "p") before = before.previousElementSibling;
        if (!before) continue;
        const heads = before.matches(HEADS) ? [before] : before.querySelectorAll(HEADS);
        return heads.length === 1 && before.textContent.length <= 120 ? readable(heads[0]) : "";
      }
      return "";
    };
    const inks = new Map();
    /** Which of the status colors `color` is, as `el` has them. */
    const roleOf = (color, el) => clear(color) ? null : ["positive", "negative", "caution"].find((r) => {
      const value = cs(el).getPropertyValue(`--${r}`).trim();
      if (value && !inks.has(value)) inks.set(value, resolve(el, `var(--${r})`));
      return value && inks.get(value) === color;
    }) || null;
    /** The status color of a small mark with no words: a dot, an icon, a dot typed as a character or drawn by ::before. */
    const dotRole = (el) => {
      const s = cs(el), r = box(el), own = ownText(el);
      if (own) { if (/^[\u25cf\u2022\u25a0\u25c6\u2b24]$/.test(own)) return roleOf(s.color, el); }
      else if (!el.children.length && r.width >= 3 && r.height >= 3 && r.width <= DOT_MAX && r.height <= DOT_MAX && roleOf(s.backgroundColor, el)) return roleOf(s.backgroundColor, el);
      if (el.localName === "svg") return r.width <= 24 ? [el, ...el.querySelectorAll("*")].flatMap((e) => [cs(e).fill, cs(e).stroke]).map((c) => roleOf(c, el)).find(Boolean) : null;
      const b = cs(el, "::before");
      return /^(""|'')$/.test(b.content) && parseFloat(b.width) <= DOT_MAX && parseFloat(b.height) <= DOT_MAX ? roleOf(b.backgroundColor, el) : null;
    };
    const drawn = (el) => [el, ...el.querySelectorAll("*")].filter((e) => !e.parentElement?.closest("svg") && !/^(style|script|template)$/.test(e.localName));
    for (const list of all) {
      const first = list.children[0];
      if (list.children.length < 3 || !first || list.closest("nav, figure, svg, [contenteditable]")) continue;
      if (!first.querySelector("[class*=status i], [class*=health i], [data-status], [data-health]") && !STATES.test(titleOf(list))) continue;
      const rows = [...list.children].filter((r) => seen(r) && !(r.localName === "tr" && !r.querySelector("td")));
      if (rows.length < 3 || rows.length > 200 || !seen(list) || rows.some((r) => r.localName !== rows[0].localName)) continue;
      const marks = [];
      for (const r of rows) {
        const found = drawn(r).filter((e) => seen(e) && !reported.has(e) && dotRole(e));
        if (found.length !== 1 || /absolute|fixed/.test(cs(found[0]).position)) break;
        marks.push({ el: found[0], role: dotRole(found[0]) });
      }
      const roles = new Set(marks.map((m) => m.role));
      if (marks.length < rows.length || roles.size < 2 || roles.size === marks.length || new Set(marks.map((m) => (m.el.localName === "svg" ? m.el.innerHTML : ["border-radius", "clip-path", "mask-image", "-webkit-mask-image", "transform"].map((k) => cs(m.el).getPropertyValue(k)).join()))).size > 1) continue;
      if (onlyNamed(list, rows, marks)) add("status-dot", marks[0].el, `${rows.length} rows are told apart by a ${[...roles].join(" or ")} mark, and no row says what it means: the color alone carries the status`);
    }
    /** Whether the rows hold a name each and nothing more that differs, seen or only told to a screen reader, and no key or sentence on the page says the rest. */
    function onlyNamed(list, rows, marks) {
      // Words that the stylesheet writes are words on the screen.
      if (rows.some((r) => [r, ...r.querySelectorAll("*")].some((e) => ["::before", "::after"].some((p) => /^["'].*\p{L}{2}/u.test(win.getComputedStyle(e, p).content))))) return false;
      const texts = rows.map((r, i) => drawn(r).filter((e) => ownText(e) && !marks[i].el.contains(e) || ownText(e) && marks[i].el === r).map((e) => ({ e, t: ownText(e) })));
      if (new Set(texts.map((t) => t.length)).size > 1) return false;
      const varies = (texts[0] || []).map((_, k) => k).filter((k) => new Set(texts.map((t) => t[k].t)).size > 1);
      const head = list.closest("table") && headRow(list.closest("table"));
      const name = varies.find((k) => !(head && WHOSE.test(titleIn(head, texts[0][k].e))));
      if (name === undefined || varies.some((k) => k !== name && !(head && WHOSE.test(titleIn(head, texts[0][k].e))))) return false;
      const names = texts.map((t) => t[name].t);
      if (new Set(names).size < names.length || names.some((n) => words(n).length > 4 || !/\p{L}{2,}/u.test(n) || /\d/.test(n.replace(/[ #_-]?\d{1,4}$/, "")) || STATE_WORD.test(n))) return false;
      const told = rows.map((r, i) => drawn(r).flatMap((e) => ["aria-label", "title", "alt"].map((a) => e.getAttribute(a) || "")).join("|").replaceAll(names[i], ""));
      if (new Set(told).size > 1 || rows.some((r) => r.querySelector("svg title"))) return false;
      // Another drawing in some rows and not in the others may be the state; one of its own in each is a logo.
      const art = new Set(rows.map((r, i) => [...r.querySelectorAll("svg, img")].filter((e) => !marks[i].el.contains(e)).map((e) => e.getAttribute("src") || e.innerHTML).join())).size;
      if (art > 1 && art < rows.length) return false;
      const rest = readable(doc.body);
      if (/\b(green|red|amber|yellow|orange)\b/i.test(rest) || names.some((n) => rest.split(n).length > 2)) return false;
      return !all.some((e) => !list.contains(e) && !e.contains(list) && !e.parentElement.closest("svg") && seen(e) && dotRole(e));
    }
    function titleIn(head, el) {
      const cell = el.closest("td, th");
      return cell && head.cells[cell.cellIndex] ? readable(head.cells[cell.cellIndex]) : "";
    }

    // ---------- number columns
    // An amount, with its thousands in groups of three if it is grouped at all: a date (3.4.2026) or a phone number is not one.
    const NUMBER = /^[-+\u2212(]?\s*[$€£¥]?\s*(\d+([.,]\d+)?|\d{1,3}([,.\s'\u2019]\d{2,3})*[,.\s'\u2019]\d{3}([.,]\d+)?)\s*(%|[kmb]|[kmgt]i?b|pts?|px|ms|s|h|kg|g|km|mi|[$€£¥]|usd|eur|gbp)?\)?$/i;
    const BLANK = /^(|-|\u2013|\u2014|n\/a|none)$/i;
    // Digits that name a thing are not an amount, and need not line up.
    const NAMES = /\b(id|ids|no|nr|num|code|zip|postcode|year|order|invoice|room|unit|version|build|ref|reference|sku|phone|rank|account|ticket|issue|case|seat|floor|port|route|pr|gate|lane|bay|platform|ext|extension|postal|tel|mobile|date|day|week|step|track|position|apt|suite|chapter|page)\b|#|\bnumber$/i;
    for (const table of doc.querySelectorAll("table")) {
      if (!seen(table) || table.matches('[role=presentation], [role=none]')) continue;
      const rows = [...table.rows].filter((r) => r.closest("table") === table && r.parentElement.localName !== "thead" && r.querySelector("td") && seen(r));
      if (rows.length < 2 || rows.some((r) => [...r.cells].some((c) => c.colSpan > 1 || c.rowSpan > 1))) continue;
      const head = headRow(table);
      const cols = Math.min(...rows.map((r) => r.cells.length));
      for (let i = 0; i < cols; i++) {
        const cells = rows.map((r) => r.cells[i]);
        const title = head && head.cells.length === cols ? head.cells[i] : null;
        const name = title ? readable(title) : "";
        const nums = cells.filter((c) => !BLANK.test(readable(c)));
        if (nums.length < 2 || !nums.every((c) => NUMBER.test(readable(c))) || NAMES.test(name)) continue;
        // 1, 2, 3 down the rows: places in a list, not amounts.
        if (nums.every((c, k) => !k || Number(readable(c)) === Number(readable(nums[k - 1])) + 1)) continue;
        // One width of number lines up from either side.
        if (new Set(nums.map((c) => readable(c).length)).size === 1) continue;
        const loose = nums.filter((c) => !atEnd(c));
        if (loose.length) add("number-align", loose[0], `the numbers in ${name ? `the column ${quote(name)}` : `column ${i + 1}`} are not aligned to the end, so units do not sit under units`);
        else if (title && name && !atEnd(title, title.querySelector("svg, img") ? 32 : 2)) add("number-align", title, `the header ${quote(name)} is not aligned with the numbers under it`);
      }
    }
    /** `slack`: room at the end for the sort mark of a title. */
    function atEnd(cell, slack = 2) {
      const rtl = cs(cell).direction === "rtl";
      const end = (s) => s.textAlign === "end" || s.textAlign.endsWith(rtl ? "left" : "right");
      if (end(cs(cell))) return true;
      // Placed by a flex or grid box inside the cell, or by a margin: judge where the text lands. Text as wide as its cell is at both
      // ends; the shorter numbers in the column tell which.
      const r = textBox(cell), c = box(cell), s = cs(cell);
      if (!r || !c.width) return false;
      const gap = rtl ? r.left - c.left - parseFloat(s.paddingLeft || 0) : c.right - parseFloat(s.paddingRight || 0) - r.right;
      return gap <= slack;
    }

    // ---------- a status in the color of its opposite
    // As the value of a data attribute any of these; as the end of a class name only the ones that name nothing but a status.
    const GOOD_NAME = /^(positive|success|successful|passed|ok|good)$/, BAD_NAME = /^(negative|danger|error|failed|failure|destructive|critical|bad)$/;
    const GOOD_CLASS = /^(positive|success)$/, BAD_CLASS = /^(negative|danger|error|failed|failure|critical)$/;
    // The mark says this and nothing else: "Paid", "Status: paid", "Payment failed", "2 errors". "Tax paid", "12% complete" and "Works offline" say more.
    const THING = "(?:(?:payment|build|deploy(?:ment)?|upload|sync|delivery|card|order|checks?|tests?|all|all tests|all checks|import|export|backup|request|job|run) )?";
    const GOOD_WORD = new RegExp(`^(?:${THING}(?:passed|passing|delivered|approved|succeeded)|paid|completed?|done|healthy|success|successful|resolved|on time|on track|up to date|(?:within|on) (?:the |your )?budget|(?:target|goal) (?:met|reached))$`);
    const BAD_WORD = new RegExp(`^(?:${THING}(?:failed|failing|declined|rejected)|[1-9]\\d* (?:errors?|failed|overdue)|errors?|overdue|past due|unpaid|not paid|expired|critical|outage|over (?:the |your )?(?:budget|limit)|budget exceeded|(?:target|goal) missed)$`);
    // Over the budget is good news for what comes in.
    const EARNED = /\b(revenue|sales|income|donations?|grants?|earnings|profit|bookings|sign-?ups|raised|fund-?raising|pledged|collected|savings|steps)\b/i;
    const verdict = (text) => {
      const t = text.toLowerCase().replace(/^status:?\s+/, "").replace(/[.!]$/, "");
      return BAD_WORD.test(t) ? "bad" : GOOD_WORD.test(t) ? "good" : null;
    };
    for (const el of all) {
      const s = cs(el);
      if (!s.getPropertyValue("--positive").trim() || !s.getPropertyValue("--negative").trim() || el.closest("pre, code, kbd, ins, del, s")) continue;
      const text = ownText(el);
      const names = ["data-tone", "data-status", "data-state", "data-variant", "data-kind", "data-type"].map((n) => (el.getAttribute(n) || "").toLowerCase());
      const classes = (el.getAttribute("class") || "").toLowerCase().split(/\s+/).filter((c) => !/[:[]|(^|[-_])(non|not|no)[-_]/.test(c)).map((c) => c.split(/[-_]+/).pop());
      const named = names.some((n) => GOOD_NAME.test(n)) || classes.some((n) => GOOD_CLASS.test(n)) ? "good" : names.some((n) => BAD_NAME.test(n)) || classes.some((n) => BAD_CLASS.test(n)) ? "bad" : null;
      // What it reads as comes before what it is called: "Failed" in a badge--success is a failure. A button names what it will do, not how things are.
      let says = (text || !clear(s.backgroundColor)) && !el.closest(CONTROLS) ? verdict(readable(el)) : null;
      // "Overdue" beside a 0 is good news.
      if (says === "bad" && [el.parentElement, el.parentElement?.parentElement].some((a) => a && words(readable(a)).length <= 6 && /\b(0|no|none|zero)\b/.test(readable(a).toLowerCase()))) says = null;
      if (says && /budget|limit/i.test(readable(el)) && EARNED.test(nearText(el))) says = null;
      // A class or tone called negative on "-0.4%" or "Down 4% from last month" may only mean the sign.
      if (!/\d/.test(readable(el))) says ||= named;
      if (!says || !seen(el)) continue;
      const [good, bad] = ["positive", "negative"].map((r) => resolve(el, `var(--${r})`));
      if (!good || !bad || good === bad) continue;
      const wrong = says === "good" ? bad : good;
      if (!(text && s.color === wrong) && s.backgroundColor !== wrong && !(s.borderTopColor === wrong && parseFloat(s.borderTopWidth))) continue;
      add("status-swap", el, `${quote(readable(el) || [...names, ...classes].find((n) => GOOD_NAME.test(n) || BAD_NAME.test(n)))} says ${says} and is drawn in the ${says === "good" ? "negative" : "positive"} color`);
    }

    /** The words around a short mark: the largest box within three steps up that holds under twenty words. */
    function nearText(el) {
      let t = readable(el);
      for (let a = el.parentElement, i = 0; a && i < 3 && words(readable(a)).length < 20; i++, a = a.parentElement) t = readable(a);
      return t;
    }

    // A change whose color says the opposite of its label: "+8" late returns in green, revenue "+4%" in red. Read in three shapes only,
    // and only where every word of the shape is known: a figure (one label, its number, the change, a period and nothing more), a sentence that
    // is the change ("8 more late returns than October"), and a table with a column for the change or named after the thing.
    const WHEN = "(?:(?:vs\\.?|versus|compared (?:to|with)|than|since|over|in|on|from|against) )?(?:the )?(?:(?:last|this|previous|prior|past) )?(?:year|quarter|month|week|day|yesterday|today|q[1-4]|(?:jan|febr)uary|march|april|may|june|july|august|(?:septem|octo|novem|decem)ber|(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
    const WHICH = "(?:(?:total|new|open|average|avg\\.?|median|daily|weekly|monthly|customer|checkout|api|site|page|support) ){0,2}";
    const TIMED = "(?:wait|waiting|response|load|queue|handling|resolution) times?|time to (?:first (?:reply|response|byte)|resolution)|latency|downtime";
    const known = (list) => new RegExp(`^${WHICH}(?:${list})(?:,? (?:\\d\\dth percentile|p\\d\\d))?(?: ${WHEN})?$`, "i");
    const WORSE = known(`(?:late|overdue|missed|failed|abandoned|unpaid|lost) (?:returns|payments|orders|calls|jobs|builds|log-?ins|deliveries|shipments|invoices|bills|tasks|appointments|carts)|errors|bugs|crashes|complaints|outages|incidents|refund requests|cancell?ations|chargebacks|no-shows|churn|cart abandonment|failures|timeouts|(?:error|failure|churn|bounce|crash|cancell?ation|abandonment|cart abandonment|no-show|complaint|refund) rate|${TIMED}`);
    const BETTER = known("revenue|profit|net income|mrr|arr|sign-?ups|new (?:customers|subscribers|members)|active (?:users|members|subscribers)|uptime|(?:customer )?retention|(?:conversion|retention|renewal|on-time) rate|customer satisfaction|nps");
    const kindOf = (t) => (WORSE.test(t) ? "bad" : BETTER.test(t) ? "good" : null);
    const AMOUNT = "[$€£]?\\d[\\d,.]*\\s?(?:([%kmb]|pts?|pp|points?)|(ms|s|sec|min|h|hours?|minutes?|seconds?))?";
    const CHANGE = new RegExp(`^\\(?(?:([+\\u2191\\u25b2\\u2197]|up )|[-\\u2212\\u2193\\u25bc\\u2198]|down )\\s?[+\\-\\u2212]?${AMOUNT}\\)?(?: ${WHEN})?$`, "i");
    const MORE = new RegExp(`^\\d[\\d,]*%? (?:(more)|fewer) (?!than )(.+?)(?: ${WHEN})?$`, "i");
    const BESIDE = new RegExp(`^(?:${AMOUNT}|ms|min|[/()\\u00b7]|${WHEN})$`, "i"); // what may stand beside: the number itself, its unit, a period
    // Under a title like these the same words count what was mended.
    const TURNED = /\b(fixed|resolved|closed|solved|handled|avoided|prevented|saved|recovered|caught|found|detected|blocked|goals?|targets?|budget|forecast)\b/i;
    const partTitle = new Map(); // the title of the part a figure stands in
    const turned = (el) => {
      const part = el.closest("section, article, aside, main, body");
      if (!partTitle.has(part)) { const h = part.querySelector(HEADS); partTitle.set(part, h ? readable(h) : ""); }
      return TURNED.test(`${titleOf(el)} ${partTitle.get(part)}`);
    };
    /** The one name that stands with the change in `el`: "" when there is none, more than one, or anything else beside it. */
    const nameNear = (el) => {
      const cell = el.closest("td, th, [role=cell], [role=gridcell]");
      for (let a = el, i = 0; a && i < 5 && !a.matches("body, main, tr, table, [role=row]"); i++, a = a.parentElement) {
        if (a.textContent.length > 160 || a.hasAttribute("aria-label") || a.hasAttribute("title")) return "";
        const rest = [a, ...a.querySelectorAll("*")].filter((e) => !el.contains(e)).map(ownText).filter((t) => t && !BESIDE.test(t));
        if (rest.length) return rest.length === 1 && kindOf(rest[0].replace(/:$/, "")) && !turned(a) ? rest[0].replace(/:$/, "") : "";
        if (a.localName === "dd" && a.previousElementSibling?.localName === "dt") return ownText(a.previousElementSibling);
        if (a === cell) break;
      }
      const row = cell?.parentElement, table = cell?.closest("table"), head = table && headRow(table);
      if (row?.localName !== "tr" || cell.localName !== "td" || !head || head === row || head.cells.length !== row.cells.length || table.tHead?.rows.length > 1 || turned(table)) return "";
      if ([...head.cells, ...row.cells].some((c) => c.colSpan > 1 || c.rowSpan > 1)) return "";
      const title = readable(head.cells[cell.cellIndex]);
      // "Sales" down a column of teams is a team.
      if (/^(change|trend|difference)$/i.test(title) || new RegExp(`^${WHEN}$`, "i").test(title)) return /^(|metric|measure|kpi|what)$/i.test(readable(head.cells[0])) ? readable(row.cells[0]) : "";
      return /%$/.test(readable(el)) ? title : "";
    };
    // Red is a rise where stocks are read that way.
    if (!/^(zh|ja|ko)\b/i.test(root.lang))
      for (const el of all) {
        if (el.textContent.length > 80 || !ownText(el)) continue;
        const text = readable(el), more = MORE.exec(text), change = more ? null : CHANGE.exec(text);
        if ((!more && !change) || !/[1-9]/.test(text) || el.closest(`pre, code, del, ins, s, ${CONTROLS}`) || !seen(el)) continue;
        const role = [roleOf(cs(el).color, el), roleOf(cs(el).backgroundColor, el)].find((r) => r === "positive" || r === "negative");
        if (!role) continue;
        const name = more ? more[2] : nameNear(el), kind = kindOf(name), up = Boolean((more || change)[1]);
        // A refund of $40 is good news to the one who gets it, and three days are no change in a number of customers.
        if (more && (readable(el.parentElement) !== text || turned(el))) continue;
        if (change && kind === "bad" && !up && role === "negative") {
          // A count taken off, in the red of a ledger: under a month and not under "Change", or the largest number of its box.
          if (/^\s*[-\u2212]\s?\d[\d,]*$/.test(text)) {
            const cell = el.closest("td"), t = cell && headRow(cell.closest("table"))?.cells[cell.cellIndex];
            if (t ? new RegExp(`^${WHEN}$`, "i").test(readable(t)) : el.parentElement && [...el.parentElement.children].every((e) => e === el || parseFloat(cs(e).fontSize) < parseFloat(cs(el).fontSize))) continue;
          }
          let a = el.closest("tr"); if (!a) { a = el; for (let i = 0; i < 5 && !a.parentElement.matches("body, main, dl") && !readable(a).includes(name); i++) a = a.parentElement; }
          if (![a, ...a.querySelectorAll("*")].some((e) => !el.contains(e) && /^[$€£]?\d/.test(ownText(e)))) continue;
        }
        if (!kind || (kind === "bad" && /[$€£]/.test(text)) || (change?.[3] && !new RegExp(TIMED, "i").test(name)) || (up === (kind === "good")) === (role === "positive")) continue;
        add("status-swap", el, `${quote(text)} is a ${up ? "rise" : "fall"} in something ${kind === "good" ? "good" : "bad"}, and is drawn in the ${role} color`);
      }

    // ---------- numbers that contradict each other
    const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
    const UNITS = Object.fromEntries("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((w, i) => [w, i]));
    /**
     * The words of a sentence. A plain count, in digits or written out, is { n }: not a percent, a price, an ordinal, a range, a time, a year,
     * a length or a rounded "1.2k", which are { w } alone. "One hundred twenty" is not read either.
     */
    const tokens = (t) => {
      const raw = squash(t).toLowerCase().match(/[^\s]+/g) || [], got = [];
      for (let i = 0; i < raw.length; i++) {
        const w = raw[i].replace(/^["'(\u201c\u2018]+|["').,;:!?\u201d\u2019]+$/g, ""), tens = /^([a-z]+)(?:-([a-z]+))?$/.exec(w);
        if (/^(\d{1,3}(,\d{3})+|\d+)$/.test(w) && !/^(19|20)\d\d$/.test(w)) got.push({ w, n: Number(w.replace(/,/g, "")) });
        else if (tens && TENS[tens[1]] && (!tens[2] || UNITS[tens[2]])) got.push({ w, n: TENS[tens[1]] + (UNITS[tens[2]] || 0) });
        else if (UNITS[w] > 1) got.push({ w, n: UNITS[w] });
        else got.push({ w: w.replace(/^[^\p{L}\d]+|[^\p{L}\d%]+$/gu, "") });
        got[got.length - 1].stop = /[.,;:!?)\u2014]["'\u201d\u2019]?$/.test(raw[i]);
      }
      return got.map((x, i) => (x.n !== undefined && [got[i - 1], got[i + 1]].some((y) => y && (y.n !== undefined || /^(hundred|thousand|million|dozen|half|point)s?$/.test(y.w))) ? { w: x.w, stop: x.stop } : x));
    };
    // Singular and plural only: "applicants" are not "applications".
    const stem = (w) => w.replace(/ies$/, "y").replace(/s$/, "");
    // The innermost blocks of text outside a table, sentence by sentence.
    const sentences = [];
    for (const el of all) {
      if (!ownText(el) || /^(inline|contents)/.test(cs(el).display) || el.closest("table, pre, code, button, select, svg, nav") || !seen(el)) continue;
      for (const t of readable(el).split(/(?<=[.!?;])\s+/)) if (words(t).length >= 5) sentences.push({ el, t });
    }
    // A percent a hundred times off: a fraction read as a whole number, or the other way about. The sentence has to be about the same thing.
    // "Error rate 0.2%" beside "The error rate fell 20%": a rate and its change.
    const MOVED = /\b(fell|rose|grew|up|down|cut|slid|gain(ed)?|(drop|climb|jump|increas|decreas|improv|declin)\w*)\b/i;
    const PERCENT = /(\d[\d,]*(?:\.\d+)?)\s*%/;
    for (const el of all) {
      const m = PERCENT.exec(ownText(el));
      if (!m || words(ownText(el)).filter((w) => /\p{L}/u.test(w)).length > 2 || el.closest("table") || !seen(el)) continue;
      const drawn = Number(m[1].replace(/,/g, ""));
      if (!drawn || drawn === 100) continue;
      let about = el;
      while (about.parentElement && about.parentElement !== doc.body && !words(readable(about)).some((w) => /\p{L}{4,}/u.test(w))) about = about.parentElement;
      while (about.parentElement && about.parentElement !== doc.body && words(readable(about.parentElement)).length <= 12) about = about.parentElement;
      const topic = words(readable(about)).filter((w) => /^\p{L}{4,}$|^\d{2,}$/u.test(w) && !m[1].split(/[.,]/).includes(w)).map(stem);
      for (const { el: at, t } of sentences) {
        if (about.contains(at)) continue;
        const said = [...t.matchAll(new RegExp(PERCENT, "g"))].map((x) => Number(x[1].replace(/,/g, "")));
        const off = said.find((v) => v && v !== 100 && (Math.abs(v * 100 - drawn) < 1e-6 * drawn || ((!MOVED.test(t) || /^\s*[-+\u2212]/.test(ownText(el))) && Math.abs(drawn * 100 - v) < 1e-6 * v)));
        if (off === undefined || said.includes(drawn) || !words(t).map(stem).some((w) => topic.includes(w))) continue;
        add("number-clash", el, `${quote(ownText(el))} here, and ${off}% in ${quote(t)}: a hundred times apart`);
        break;
      }
    }
    // A sentence that names one row of a table and gives a plain count right before the name of a column: the cell has to agree.
    const NOT_NOW = /\b(last|previous(ly)?|earlier|ago|was|were|had|yesterday|than|usually|normal(ly)?|typical(ly)?|average|expect(ed|s)?|would|will|could|if|goal|target|limit|before|until|per|each|every|today|tonight|this|since|so far|during|alone|of which)\b/i;
    // Only a statement of how many there are: "has 9", "with nine". "Completed 3 tasks", "needs 2 reviews" and "over 5" are something else.
    // And it is the row that has them: "the pressure washer, with fourteen", not "you have 1,320 orders and North needs a driver".
    const owns = (before, label) => { const b = before.join(" ").replace(/ now$/, ""), verb = / (has|have|with|holds?)$/.exec(b); return !!verb && new RegExp(`(^| )${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?( now)?$`).test(b.slice(0, verb.index)); };
    // The count has to be all that is said of it: "9 orders waiting", "4 seats left" and "12 seats used" are a part, in more words than a list can hold.
    const ends = (x, next, also) => !next || x.stop || /^(and|but|while|now|right|overall|altogether)$/.test(next.w) || (also && next.w === also);
    const counted = sentences.filter(({ t }) => !NOT_NOW.test(t)).map((x) => ({ ...x, said: tokens(x.t) })).filter((x) => x.said.some((w) => w.n !== undefined)).map((x) => ({ ...x, text: ` ${words(x.t).join(" ")} ` }));
    if (counted.length)
      for (const table of doc.querySelectorAll("table")) {
        const head = headRow(table);
        if (!head?.cells.length || !seen(table) || table.rows.length > 200) continue;
        const titles = [...head.cells].map((c) => words(readable(c)));
        const rows = [...table.rows].filter((r) => r !== head && r.closest("table") === table && r.cells.length === head.cells.length && ![...r.cells].some((c) => c.colSpan > 1))
          .map((r) => ({ r, label: words(readable(r.cells[0])).join(" ") })).filter(({ label }) => label.length >= 4 && /\p{L}/u.test(label));
        for (const { el, t, text, said } of counted) {
          const named = rows.filter(({ label }) => text.includes(` ${label} `) || text.includes(` ${label}s `));
          // "On mobile, North has 31 orders" is about less than the row.
          if (named.length !== 1 || /^\s*(on|in|at|for|among|with|by|across|from)\b/i.test(t)) continue;
          const cells = [...named[0].r.cells].slice(1).map((c) => (/^\d[\d,]*$/.test(readable(c)) ? Number(readable(c).replace(/,/g, "")) : null));
          said.forEach((x, i) => {
            if (x.n === undefined || cells.includes(x.n) || !owns(said.slice(0, i).map((y) => y.w), named[0].label)) return;
            // "nine orders", "40 open issues", or "nine people waiting" where the column is what they are doing.
            const after = said.slice(i + 1), is = (x, title) => x && stem(x.w) === stem(title);
            const col = cells.findIndex((v, k) => {
              const title = titles[k + 1];
              if (v === null || !title.length || (title.length === 1 && title[0].length < 4)) return false;
              if (title.every((w, m) => is(after[m], w) && (m === title.length - 1 || !after[m].stop))) return ends(after[title.length - 1], after[title.length], /ing$/.test(title[title.length - 1]) && "for");
              return title.length === 1 && /ing$/.test(after[1]?.w) && /(people|s)$/.test(after[0].w) && is(after[1], title[0]) && ends(after[1], after[2], "for");
            });
            // Two tables may hold the row, for two months: one that agrees is enough.
            if (col !== -1 && ![...doc.querySelectorAll("tr")].some((r) => r.cells[0] && words(readable(r.cells[0])).join(" ") === named[0].label && [...r.cells].some((c) => readable(c).replace(/,/g, "") === String(x.n)))) add("number-clash", el, `${quote(t)} says ${x.n}, and the table's ${quote(readable(head.cells[col + 1]))} for ${quote(readable(named[0].r.cells[0]))} says ${cells[col]}`);
          });
        }
      }

    // ---------- arithmetic on the page that does not add up
    // Each rule here speaks only about one plain shape, read whole, and is silent about everything else: a sum on a real page has many reasons
    // to come out otherwise (tax, a discount, a deposit, overlap, rows not shown), and most of them are said in words no list can hold.
    const isEnglish = (el) => /^(en\b|$)/i.test(squash((el.closest("[lang]") || root).getAttribute("lang")));
    const HEADING = "h1, h2, h3, h4, h5, h6, [role=heading]", OUTER = "section, article, aside, main, dialog, form, body, [role=dialog], [role=region]";
    const TOTAL = /^(grand total|totals?|sum|altogether):?$/i, SUBTOTAL = /^sub-?total:?$/i;
    const PERIOD = /^((mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?|(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*( \d{4})?|q[1-4]( \d{4})?|(19|20)\d\d|(week|day|month|year|quarter) \d{1,2})$/i;
    // Today is in this week, and this week in this month.
    const TO_DATE = /^(today|yesterday|(this|last|past) (week|month|quarter|year)|(week|month|quarter|year) to date|[wmqy]td)$/i;
    const SPAN = /^(an?|per|one|two|three|four|six|eight|ten|twelve|\d+) (hour|day|week|month|quarter|year)s?$/i;
    // A column of money that a total under it sums. Not a budget or a target, which are set, nor a monthly price, which is multiplied.
    const PAID_COLUMN = /^(|amount|costs?|price|spent|paid|charges?|(line )?total|sales|revenue|raised|expenses?)$/i;
    const PLAIN_NAME = /^\p{L}[\p{L}'\u2019 &-]*$/u;
    // What stands between a subtotal and its total.
    const ADDED = /^((standard |express )?(shipping|delivery)( fee)?|postage|handling|((sales|estimated) )?tax(es)?|vat|gst|hst|tip|gratuity|(service|booking|cleaning) (fee|charge))( \(?\d+(\.\d+)?%\)?)?:?$/i;
    const TAKEN = /^((member |loyalty )?discount|promo(tion| code)?|coupon|voucher|gift card|(store )?credit)( \(?\d+(\.\d+)?%\)?)?:?$/i;
    const PART_OF = /\b(best[- ]?sell\w*|top|latest|recent|newest|largest|biggest|highest|main|some|selected|sample|examples?|popular|first|last|next|estimated?|bundle|deal|offer|split|share|deposit)\b/i;
    const show = (n, sign) => `${sign}${n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: sign && !Number.isInteger(Math.round(n * 100) / 100) ? 2 : 0 })}`;

    /**
     * Whether a list or a table stands alone under its heading: nothing after it, up to the next heading, but buttons and links, and with
     * `before` nothing ahead of it either. A line of text beside a sum may say why it is so.
     */
    const alone = (el, before) => {
      if (before && [...el.querySelectorAll(HEADING)].some((h) => PART_OF.test(readable(h)))) return false;
      const says = (e) => [e, ...e.querySelectorAll("*")].some((x) => ownText(x) && seen(x) && (!x.closest(CONTROLS) || /\b(all|more|full|next|previous|page)\b|^\d+$/i.test(readable(x))));
      for (const way of before ? ["nextElementSibling", "previousElementSibling"] : ["nextElementSibling"]) {
        let at = el, head = null;
        for (; !head && at !== doc.body && !at.matches(OUTER); at = at.parentElement) {
          if (ownText(at.parentElement)) return false;
          for (let s = at[way]; s && !head; s = s[way]) {
            head = s.matches(HEADING) ? s : s.querySelector(HEADING);
            if (!head ? says(s) : way !== "nextElementSibling" && (readable(head) !== readable(s) || PART_OF.test(readable(head)) || /\d/.test(readable(head).replace(/\b(19|20)\d\d\b|\bq[1-4]\b|^(invoice|order|receipt|quote|bill) #?\d+$/gi, "")))) return false;
          }
        }
        if (!head && way === "nextElementSibling" && at.nextElementSibling?.matches("p, small, footer")) return false;
      }
      return true;
    };

    /** Whether `d` is what one row counted for its nights, months or tickets would add. */
    const manyOf = (rows, d) => rows.some((a) => a.v && [...Array(12)].some((_, k) => Math.abs(a.v * (k + 1) - d) < 0.006));
    /** What the rows come to when `total` is wrong and nothing in the numbers says why, else null. `backed`: another column has shown that these rows add up. */
    const wrongSum = (rows, total, backed) => {
      const all = [...rows, total];
      if (rows.length < 3 || all.some((a) => !a || a.v < 0 || a.unit !== total.unit)) return null;
      const sum = rows.reduce((n, a) => n + a.v, 0), d = total.v - sum, near = (x) => Math.abs(d - x) < 0.006;
      // Money may be rounded in every row; a total that is not the largest number is an average, a balance or a peak; one far off is of something else.
      if (Math.abs(d) <= (total.unit ? all.reduce((n, a) => n + a.half, 0) : 0) + 0.006 || Math.abs(d) > sum / 4 || rows.some((a) => a.v >= total.v)) return null;
      // On its own a smaller total may be a bundle's price or have something taken off, and a larger one may count a row for its nights or add a round percent.
      return backed || (d > 0 && !manyOf(rows, d) && !near(sum * Math.round((400 * d) / sum) / 400)) ? { sum } : null;
    };
    /** A subtotal and the lines from it to the total, each of them one that a receipt has. A line may be in the subtotal already, be due later, or be charged for each thing. */
    const wrongReceipt = (rows, total) => {
      const [first, ...rest] = rows;
      if (!rest.length || rest.length > 8 || !rest.every((r) => ADDED.test(r.label) || TAKEN.test(r.label)) || [...rows, { a: total }].some(({ a }) => !a || (a.unit !== total.unit && a.v)) || total.v < 0) return null;
      const parts = rest.map((r) => (TAKEN.test(r.label) ? -Math.abs(r.a.v) : r.a.v)), sum = parts.reduce((n, v) => n + v, first.a.v);
      const slack = [...rows.map((r) => r.a), total].reduce((n, a) => n + a.half, 0.02);
      if (Math.abs(total.v - sum) > sum / 4 || manyOf(rest.map((r) => r.a), total.v - sum) || parts.reduce((s, v) => s.flatMap((n) => [n, n + v]), [first.a.v]).some((n) => Math.abs(total.v - n) <= slack)) return null;
      return { sum };
    };
    const tellTotal = (el, label, sum, sign) => add("total-off", el, `${quote(label)} says ${quote(readable(el))}, and the rows above it come to ${show(sum, sign)}`);
    /** Rows of a name and an amount, the last of them the total. */
    const judge = (rows, box, names) => {
      const total = rows[rows.length - 1], at = rows.findIndex((r) => SUBTOTAL.test(r.label));
      if (!TOTAL.test(total.label) || !total.a?.unit || rows.slice(0, -1).some((r, i) => i !== at && /total/i.test(r.label))) return;
      const items = rows.slice(0, at === -1 ? -1 : at), end = at === -1 ? total : rows[at];
      if (names && !items.some((r) => TO_DATE.test(r.label)) && items.every((r) => PLAIN_NAME.test(r.label) || PERIOD.test(r.label)) && end.a) {
        const off = wrongSum(items.map((r) => r.a), end.a);
        if (off && alone(box, true)) return tellTotal(end.at, end.label, off.sum, end.a.unit);
      }
      const off = at === -1 ? null : wrongReceipt(rows.slice(at, -1), total.a);
      if (off && alone(box, false)) tellTotal(total.at, total.label, off.sum, total.a.unit);
    };

    const NOUNS = "seats?|places?|spots?|beds?|desks?|rooms?|licen[cs]es?|credits?|storage|tickets?|lockers?|copies";
    const LEFT_NAME = new RegExp(`^((${NOUNS}) )?(left|remaining|available|free)$`, "i"), USED_NAME = new RegExp(`^((${NOUNS}) )?(used|in use|spent|taken|booked|filled|sold|assigned)$`, "i");
    const WHOLE_NAME = new RegExp(`^(total|capacity|budget|(total )?(${NOUNS}))$`, "i");
    /** More taken and left than there is. Less than there is may be held, skipped or kept back, and is left alone. */
    const tooMuch = (whole, used, left) => [whole, used, left].every((a) => a && a.v >= 0 && a.unit === whole.unit) && used.v <= whole.v && used.v + left.v - whole.v > (whole.unit || !Number.isInteger(whole.v + used.v + left.v) ? whole.half + used.half + left.half : 0) + 0.006;
    const tellLeft = (el, label, whole, used) => add("left-off", el, `${quote(label)} says ${quote(readable(el))}, and ${show(whole.v, whole.unit)} less ${show(used.v, used.unit)} is ${show(whole.v - used.v, whole.unit)}`);

    for (const table of doc.querySelectorAll("table")) {
      if (!seen(table) || !isEnglish(table) || table.matches("[role=presentation], [role=none]") || table.querySelector("input, select, textarea, table, del, s, sup") || Number(table.getAttribute("aria-rowcount") || 0) > table.rows.length) continue;
      const { lines, heads } = grid(table), cols = lines[0]?.at.length;
      if (!cols || heads.length > 1 || lines.length < 3 || lines.some((l) => !seen(l.tr)) || (table.caption && (PART_OF.test(readable(table.caption)) || /\d/.test(readable(table.caption))))) continue;
      const titles = Array.from({ length: cols }, (_, c) => (heads[0]?.at[c] ? readable(heads[0].at[c].cell) : ""));
      const total = lines[lines.length - 1], label = (l) => readable(l.tr.cells[0]), cell = (l, c) => { const x = l.at[c]; return c && x && !x.above && x.end === c && x.cell !== l.tr.cells[0] ? x.cell : null; };
      const read = lines.map((l) => titles.map((_, c) => (cell(l, c) ? amount(readable(cell(l, c))) : null)));
      if (lines.some((l) => !l.tr.cells.length || /[*\u2020\u2021]/.test(label(l)))) continue;
      const body = lines.slice(0, -1), last = body.length, column = (c) => body.map((_, i) => read[i][c]);

      // "Budget, Spent, Left": the row that breaks what two others or more keep.
      if (cols === 4 && WHOLE_NAME.test(titles[1]) && USED_NAME.test(titles[2]) && LEFT_NAME.test(titles[3])) {
        const held = lines.filter((_, i) => read[i][1] && read[i][2] && read[i][3] && Math.abs(read[i][1].v - read[i][2].v - read[i][3].v) < 0.006), bad = lines.filter((l) => !held.includes(l));
        if (bad.length === 1 && held.length > 1) { const [w, u, l] = read[lines.indexOf(bad[0])].slice(1); if (tooMuch(w, u, l) && alone(table, false)) tellLeft(cell(bad[0], 3), label(bad[0]), w, u); }
        continue;
      }
      if (!TOTAL.test(label(total))) continue;
      const money = titles.map((_, c) => c).filter((c) => read[last][c]?.unit && column(c).every((a) => !a || a.unit)), c = money[money.length - 1];
      // The one column of amounts there is, or the last of a receipt whose other columns are numbers too.
      if (money.length === 1 && c === cols - 1 && (body.some((l) => SUBTOTAL.test(label(l))) || (body.every((l) => l.tr.cells.length === cols) && PAID_COLUMN.test(titles[c])))) {
        const beside = titles.map((_, k) => k).slice(1, c), item = body.map((l, i) => i).filter((i) => !SUBTOTAL.test(label(lines[i])) && !ADDED.test(label(lines[i])));
        const plainRows = item.every((i) => beside.every((k) => read[i][k])) && !beside.some((k) => { const n = body.reduce((x, l, i) => x + (item.includes(i) ? read[i][k].v : ADDED.test(label(l)) ? 1 : 0) * (read[i][c]?.v ?? 0), 0); return read.some((r) => r[c] && Math.abs(r[c].v - n) < 0.006); });
        judge(lines.map((l, i) => ({ label: label(l), a: read[i][c], at: cell(l, c) })), table, plainRows);
        continue;
      }
      // Several columns, one of which is off while another of the same kind adds up: the rows are the total's own.
      if (body.some((l) => /total/i.test(label(l)) || TO_DATE.test(label(l)) || l.tr.cells.length !== cols)) continue;
      const good = (k) => { const v = column(k), t = read[last][k]; return !!t && v.length > 2 && v.every((a) => a && a.unit === t.unit) && t.v > Math.max(...v.map((a) => a.v)) && Math.abs(v.reduce((n, a) => n + a.v, 0) - t.v) < 0.006; };
      // Counts only where the columns are parts of one thing: days, quarters, or parts that every row adds up in a last column called Total.
      const across = cols > 3 && TOTAL.test(titles[cols - 1]) && body.every((_, i) => { const v = read[i].slice(1); return v.every((a) => a && a.v >= 0) && Math.abs(v.slice(0, -1).reduce((n, a) => n + a.v, 0) - v[v.length - 1].v) < 0.006; });
      for (let k = 1; k < cols; k++) {
        const t = read[last][k], parts = across || PERIOD.test(titles[k]);
        if (!t || !(parts || (t.unit && (PAID_COLUMN.test(titles[k]) || SPAN.test(titles[k]))))) continue;
        if (!titles.some((x, j) => j !== k && read[last][j]?.unit === t.unit && good(j) && (t.unit ? PAID_COLUMN.test(x) || SPAN.test(x) || PERIOD.test(x) || across : across || PERIOD.test(x)))) continue;
        const off = wrongSum(column(k), t, true);
        if (off && (t.unit || t.v > off.sum) && alone(table, false)) tellTotal(cell(total, k), label(total), off.sum, t.unit);
      }
    }

    // The same outside a table: a data list, a list, an order summary. Every row is a name and one amount, and nothing else.
    const pairOf = (el) => {
      if (el.childElementCount > 3 || el.matches("table, input, select, textarea, button, pre, code")) return null;
      const kids = el.querySelectorAll("*");
      if (kids.length > 6 || el.querySelector("input, select, textarea, del, s, sup, table, svg text")) return null;
      const leaves = [el, ...kids].filter((e) => ownText(e) && seen(e)), texts = leaves.map(ownText);
      if (leaves.length === 1) { const m = /^(\p{L}[^:\d$€£¥]*?):? ([$€£¥]?\d\S*)$/u.exec(texts[0]); return m ? { label: m[1], a: amount(m[2]), at: leaves[0] } : null; }
      if (leaves.length !== 2) return null;
      const n = texts.map((t) => amount(t)), k = n[0] ? 0 : 1;
      return n[k] && !n[1 - k] ? { label: texts[1 - k].replace(/:$/, ""), a: n[k], at: leaves[k] } : null;
    };
    const rowsMemo = new Map();
    const rowsOf = (box, deep = 2) => {
      if (rowsMemo.has(box)) return rowsMemo.get(box);
      let rows = box.matches("table, nav, pre, code, blockquote, svg, select") || ownText(box) ? null : [], dt = null;
      for (const kid of rows ? box.children : []) {
        if (!rows) break;
        if (!seen(kid) || kid.matches("hr, [role=separator], script, style, template") || (!rows.length && kid.matches(`${HEADING}, header`))) continue;
        if (kid.localName === "dt") { if (dt) rows = null; dt = kid; continue; }
        if (kid.localName === "dd") { const a = amount(readable(kid)); if (dt && a) rows.push({ label: readable(dt), a, at: kid }); else rows = null; dt = null; continue; }
        const one = pairOf(kid), more = one || !deep ? null : rowsOf(kid, deep - 1);
        if (one) rows.push(one); else if (more?.length) rows.push(...more); else if (kid.matches("button, a") || !readable(kid)) continue; else rows = null;
      }
      if (dt) rows = null;
      if (deep === 2) rowsMemo.set(box, rows);
      return rows;
    };
    const asked = new Set();
    for (const el of all) {
      const name = ownText(el).replace(/:?( [$€£¥][\d,.]+)?$/, ""), sums = TOTAL.test(name);
      if ((!sums && !LEFT_NAME.test(name)) || el.closest("table, nav, pre, code, blockquote, svg, select, button, a") || !seen(el) || !isEnglish(el)) continue;
      for (let box = el.parentElement, i = 0; box && box !== doc.body && i < 4; box = box.parentElement, i++) {
        const rows = rowsOf(box);
        if (!rows || rows.length < 3) { if (box.matches(OUTER)) break; continue; }
        if (asked.has(box)) break;
        asked.add(box);
        const [w, u, l] = rows;
        if (sums) judge(rows, box, true);
        else if (rows.length === 3 && WHOLE_NAME.test(w.label) && USED_NAME.test(u.label) && LEFT_NAME.test(l.label) && tooMuch(w.a, u.a, l.a) && alone(box, true)) tellLeft(l.at, l.label, w.a, u.a);
        break;
      }
    }

    // The same said in words, and a percent beside its counts. Each is a whole phrase from the start of a sentence to a stop, in one order.
    const NUM = "([$€£¥]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?)", NOUN = "((?: (?!of |are |is |were |was |and |or |so |to |in |on |left|free|used|remaining|available)[a-z]+){0,2}?)", STOP = "(?= *(?:$|[.,;:!)|\u00b7]))";
    const GONE = "(?:in use|used|taken|filled|booked|sold|spent|claimed|assigned|occupied|done|finished|packed|returned|delivered|back)", BE = "(?: (?:are|is|were|was|have been|now|already))*", STAY = "(?:left|remaining|to go|to come|free|available)";
    const START = "(?:^|[.;:!|] +|\\()", NEXT = "(?: by \\d+:\\d\\d(?: [ap]m)?)?(?: *[.,;|(\u00b7] *| )(?:and |so |with |which )?(?:only |just )?", UNTIL = `(?:${STOP}|(?<=left|remaining|to go|to come)(?= (?:before|until|this|on your|in your) ))`;
    const OF = `${NUM}(?: [kmgt]b)?(?: of (?:the |your |its |our )?| ?/ ?)${NUM}${NOUN}`, DID = `(?:(?:you|we)(?: have|'ve)? )?${GONE} `;
    const LEFT = `(?:${NUM}${NOUN}(?: are| is)?(?: still)? ${STAY}|leav(?:es|ing) ${NUM}${NOUN}(?: ${STAY})?)${UNTIL}`;
    const HELD = [
      new RegExp(`${START}${OF}${BE} ${GONE}${NEXT}${LEFT}`, "g"), // 18 of 25 seats used, 9 left
      new RegExp(`${START}${DID}${OF}${NEXT}${LEFT}`, "g"), // You have used 18 of 25 seats. 9 left
      new RegExp(`${START}(?:your [a-z]+(?: [a-z]+)? (?:has|covers|includes) )?${NUM}${NOUN}[.;,] (?:(?:you|we)(?: have|'ve)? ${GONE} )?${NUM}(?: of them)?(?:${BE} ${GONE})?,? (?:and |so )?(?:you can (?:still )?[a-z]+ ${NUM} more${UNTIL}|${LEFT})`, "g"), // 25 seats. 18 are taken, so you can invite 9 more
    ];
    const LEFT_FIRST = new RegExp(`${START}${NUM}${NOUN} ${STAY} ?[(,;|\u00b7] ?${OF}${BE} ${GONE}${STOP}`, "g"); // 9 seats left (18 of 25 used)
    const COUNTED = new RegExp(`${START}${OF}(${BE} (?:failed|answered|replied|voted|attended|signed up|sold|booked|used|taken|returned|filled|raised|spent))? \\((\\d+(?:\\.\\d+)?)%\\)${STOP}`, "g"); // 12 of 40 (25%)
    const BOTH = new RegExp(`${START}(\\d+)% ${GONE},? (?:and )?(\\d+)% ${STAY}${STOP}`, "g"); // 72% used, 38% left
    const NUMBER_WORD = new RegExp(`(?<![\\p{L}-])(${Object.keys({ ...UNITS, ...TENS }).sort((a, b) => b.length - a.length).join("|")})(?:-(${Object.keys(UNITS).slice(1, 10).join("|")}))?(?![\\p{L}-]| (?:hundred|thousand|million|dozen))`, "gu");
    const wrongIn = (text) => {
      const t = text.toLowerCase().replace(NUMBER_WORD, (_, a, b) => String((TENS[a] ?? UNITS[a]) + (b ? UNITS[b] : 0)));
      const same = (a, b) => !squash(a) || (!!squash(b) && stem(words(a).pop()) === stem(words(b).pop()));
      const held = (whole, noun, used, left, own) => {
        const [w, u, l] = [whole, used, left].map((x) => amount(x));
        const measured = /^([kmgt]b|hours?|days?|miles?|km|kg)$/.test(words(noun).pop() || "") ? 1.5 : 0;
        return same(own, noun) && tooMuch(w, u, l) && u.v + l.v - w.v > measured ? { check: "left-off", detail: `${used} of ${whole}${noun} leaves ${show(w.v - u.v, w.unit)}, not ${left}` } : null;
      };
      const tries = [
        ...HELD.map((re, i) => [re, (m) => (i < 2 ? held(m[2], m[3], m[1], m[4] || m[6], m[5] || m[7] || "") : held(m[1], m[2], m[3], m[4] || m[5] || m[7], m[6] || m[8] || ""))]),
        [LEFT_FIRST, (m) => held(m[4], squash(m[5]) ? m[5] : m[2], m[3], m[1], m[2])],
        [COUNTED, (m) => {
          const [a, b] = [amount(m[1]), amount(m[2])], is = (100 * a?.v) / b?.v;
          // Only money, or with what was done: "3 of 5 (48%)" may be by size. "2 of 3 are sold (70%)" is rounded.
          return a && b?.v && a.unit === b.unit && a.v <= b.v && (m[4] || a.unit) && Math.abs(is - m[5]) >= 4 && Math.abs(100 - is - m[5]) >= 1 ? { check: "share-off", detail: `${m[1]} of ${m[2]} is ${show(Math.round(is * 10) / 10, "")}%, not ${m[5]}%` } : null;
        }],
        [BOTH, (m) => (Number(m[1]) + Number(m[2]) > 101 ? { check: "share-off", detail: `${m[1]}% used and ${m[2]}% left come to ${Number(m[1]) + Number(m[2])}%` } : null)],
      ];
      // "12 MB of 15 GB" is two units, and what is left may count a bonus or days carried over.
      if (/\d ?([kmgt]b)(?! ?(?:of|\/)[^|.;]* ?\d ?\1\b) ?(?:of|\/)[^|.;]* ?\d ?[kmgt]b\b|\b(?:bonus|roll(?:s|ed)?[- ]?over|carried|carry|bought|added|extra|including)\b/.test(t)) return null;
      for (const [re, make] of tries) for (const m of t.matchAll(re)) { const x = make(m); if (x) return x; }
      return null;
    };
    /** The text of `el` with a bar between the boxes in it, so that two labels side by side do not run into one sentence. */
    const spoken = (el) => {
      const boxed = /flex|grid/.test(cs(el).display);
      let t = "";
      for (const n of el.childNodes) {
        if (n.nodeType === 3) t += seen(el) ? n.nodeValue : "";
        else if (n.nodeType === 1 && !/^(script|style|template|noscript|svg)$/i.test(n.localName) && seen(n)) t += n.localName === "br" || boxed || !/^(inline|contents)$/.test(cs(n).display) ? ` | ${spoken(n)} | ` : ` ${spoken(n)} `;
      }
      return squash(t).replace(/(\| ?)+/g, "| ").replace(/^\| |\| ?$/g, "").replace(/ ([),.;:%])/g, "$1").trim();
    };
    const spokenFor = new Set(), told = new Set();
    for (const el of all) {
      if (!/\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|\w+ty)\b/i.test(ownText(el)) || el.closest("table, pre, code, blockquote, q, svg, select, button, nav, textarea, [contenteditable]") || !isEnglish(el)) continue;
      for (let a = el, i = 0; i < 4 && a && a !== doc.body && !spokenFor.has(a); a = a.parentElement, i++) {
        spokenFor.add(a);
        if (!seen(a) || a.textContent.length > 600) break;
        if (/^(inline|contents)/.test(cs(a).display) && a.parentElement && ownText(a.parentElement)) continue;
        if (a.querySelector("progress, [role=progressbar]") && /%/.test(a.textContent)) break;
        const text = spoken(a), wrong = told.has(a) || text.length > 400 ? null : wrongIn(text);
        if (!wrong) continue;
        for (let up = a; up; up = up.parentElement) told.add(up);
        add(wrong.check, a, `${quote(text)}: ${wrong.detail}`);
        break;
      }
    }

    // ---------- lines too long to read
    if (!phone && win.innerWidth >= 1024)
      for (const el of all) {
        if (!(ownText(el) || [...el.children].some((c) => /^(inline|contents)$/.test(cs(c).display) && readable(c))) || /^(inline|contents)/.test(cs(el).display) || el.closest("table, pre, code, button, a, label, nav, textarea, select, svg") || /nowrap|^pre$/.test(cs(el).whiteSpace) || !seen(el)) continue;
        const { text, lines } = ownLines(el);
        // A footer or a "Popular:" line is a row of links, not reading; a clamped preview is cut short.
        const linked = [...el.querySelectorAll("a, button")].reduce((n, a) => n + readable(a).length, 0);
        if (linked > 0.3 * text.length || /^\d/.test(cs(el).webkitLineClamp || cs(el).getPropertyValue("-webkit-line-clamp"))) continue;
        if (words(text).length < PROSE_WORDS || !lines.length) continue;
        const long = Math.round((text.length * Math.max(...lines)) / lines.reduce((a, b) => a + b, 0));
        // Letters this thin are not drawn text: no layout to measure.
        if (Math.max(...lines) < 3 * long) continue;
        if (long > LONG_LINE) add("long-lines", el, `about ${long} characters on one line, of ${quote(text)}: cap running text at the reading measure`);
      }

    // ---------- a row of small number tiles
    const COUNT = /^[-+\u2212~<>]?\s*[$€£¥]?\s*\d[\d,.]*\s*(%|[kmb]|ms|s|h|min|pts?|[$€£¥])?\+?(\s*(\/|of)\s*\d[\d,.]*|(\s*\d+\s*(h|m|min|s))+)?$/i;
    const TIME_LABEL = /^((mon|tue|wed|thu|fri|sat|sun)[a-z]*|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|years?|months?|weeks?|days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|now|today|tomorrow|noon|(week|day|month|year|hour|quarter|round|sprint|q|h|w)\s?\d{1,2}|\d{1,2}(:\d\d)?\s*(am|pm)|\d{1,2}:\d\d)$/i;
    /** The number a tile exists to show, in larger type than the words beside it. */
    const tile = (el) => {
      if (!seen(el) || el.matches("table, tr, svg") || el.closest(CONTROLS) || el.querySelector(`${CONTROLS}, table, svg text`)) return null;
      const text = readable(el);
      if (words(text).length > 14 || !/\p{L}{2,}/u.test(text)) return null;
      const leaves = [el, ...el.querySelectorAll("*")].filter((e) => ownText(e) && seen(e)).map((e) => ({ t: ownText(e), size: parseFloat(cs(e).fontSize) }));
      const big = leaves.filter((l) => COUNT.test(l.t)).sort((a, b) => b.size - a.size)[0], rest = leaves.filter((l) => l !== big && /\p{L}{2,}/u.test(l.t));
      return big && rest.length && rest.every((l) => l.size * 1.2 < big.size) ? { n: big.t, timed: rest.some((l) => TIME_LABEL.test(l.t)), size: big.size, twice: leaves.some((l) => l !== big && COUNT.test(l.t) && l.size === big.size) } : null;
    };
    // Along a row of days, hours or years the numbers are a scale or a clock; 1, 2, 3 are steps.
    const scale = (found, nums) => found.filter((f) => f.timed).length >= found.length - 1 || nums.every((n) => /^(19|20)\d\d$/.test(n)) || nums.every((n, i) => !i || parseFloat(n) === parseFloat(nums[i - 1]) + 1);
    // What a tile of a dashboard counts: the usual names, a thing with its state ("Overdue tools"), a thing in a period ("Loans last week"). Shirt
    // numbers, routes, rooms, prices and albums have none of these.
    const METRIC = /^(?:(?:average|avg\.?|median|total|net|gross|monthly|daily|weekly) )?(?:(?:net |gross )?(?:revenue|sales|profit|income|expenses|spend)|orders|customers|users|members|subscribers|visitors|visits|sessions|page ?views|impressions|clicks|downloads|sign-?ups|leads|bookings|returns|refunds|cancell?ations|no-shows|complaints|errors|incidents|deployments|deliveries|shipments|conversion|conversions|churn|retention|uptime|latency|occupancy|attendance|rating|nps|mrr|arr|aov|order value|average order|(?:conversion|bounce|churn|retention|error|open|click|click-through|win|response|renewal|refund) rate|(?:response|wait|load|session|delivery|handling) (?:time|duration)|(?:new|active|open|late|overdue|pending|missed|failed|completed|repeat|returning|unpaid) \p{L}+s|\p{L}+(?: \p{L}+)? (?:today|(?:this|last) (?:week|month|quarter|year)))$/iu;
    const METRICS = /^(?:key|main|top)? ?(?:metrics|kpis|numbers|figures)$/i;
    /** Whether these tiles are figures of a dashboard: the kit's own Figure in each, a title that says so, or all names but one on the list. */
    const figures = (grid, kids) => {
      if (kids.every((k) => k.matches(".orr-figure") || k.querySelectorAll(".orr-figure").length === 1) || METRICS.test(titleOf(grid))) return true;
      const named = (k) => [k, ...k.querySelectorAll("*")].some((e) => METRIC.test(ownText(e)));
      return kids.filter(named).length >= kids.length - 1;
    };
    for (const row of all) {
      if (row.children.length < 2 || !seen(row) || row.closest("table, svg")) continue;
      if (artifact && row.closest(".os-tally")) continue; // the strip an Artifact page has for this
      if (wrapped(row) || row.children.length < TILES) continue;
      const kids = [...row.children].filter(seen);
      const line = kids.filter((k) => Math.abs(box(k).top - box(kids[0]).top) <= 4);
      if (line.length < TILES) continue;
      const found = line.map(tile);
      if (found.includes(null)) continue;
      const nums = found.map((f) => f.n);
      if (scale(found, nums) || (artifact && !figures(row, line))) continue;
      add(artifact ? "tile-grid" : "tile-row", row, `${nums.length} small numbers of one size in a row (${nums.slice(0, 5).join(", ")}): say the one that matters, and put the rest in a list or a table`);
    }

    /** The figures of a dashboard, all of one size, on more than one line: five or more, or three and one. Four in a square are left alone. */
    function wrapped(grid) {
      let kids = [...grid.children].filter(seen);
      // Two rows of three, each in a box of its own.
      if (kids.length > 1 && kids.length < TILES && kids.every((k) => k.children.length > 2 && tile(k.children[0]))) kids = kids.flatMap((k) => [...k.children].filter(seen));
      if (kids.length < TILES || !tile(kids[0])) return false;
      const lines = new Map();
      for (const k of kids) { const top = Math.round(box(k).top / 8); lines.set(top, (lines.get(top) || 0) + 1); }
      const across = Math.max(...lines.values());
      if (lines.size < 2 || across < 2 || (kids.length === TILES && across < 3)) return false;
      const found = kids.map(tile);
      if (found.includes(null) || found.some((f) => f.twice || f.size !== found[0].size) || kids.some((k) => k.querySelector("img, picture, video, canvas"))) return false;
      const nums = found.map((f) => f.n);
      if (scale(found, nums) || !figures(grid, kids)) return false;
      add("tile-grid", grid, `${nums.length} small numbers of one size in a grid (${nums.slice(0, 5).join(", ")}): say the one that matters, and put the rest in a list or a table`);
      return true;
    }

    // ---------- boxes inside boxes
    const card = (el) => {
      if (el.matches(`${CONTROLS}, main, table, pre, code, blockquote, aside, figure, img, svg, ul, ol, li, label, fieldset, dialog, [role=menu], [role=listbox], [role=note], [role=status], [role=alert], [role=dialog], [role=group], [role=radiogroup], [role=tablist], [role=toolbar], [contenteditable]`) || !seen(el) || !readable(el)) return false;
      const s = cs(el), r = box(el);
      if (r.width < 96 || r.height < 48 || /^inline/.test(s.display) || el.querySelector(":scope > input, :scope > pre") || (el.querySelector("textarea") && !el.querySelector("h1, h2, h3, h4, legend")) || el.closest("table, pre, nav, dialog, [role=dialog]")) return false;
      const sides = ["Top", "Right", "Bottom", "Left"].every((d) => parseFloat(s[`border${d}Width`]) > 0 && s[`border${d}Style`] !== "none" && !clear(s[`border${d}Color`]));
      // A framework's empty shadow is a list of transparent ones.
      const shadow = s.boxShadow && !/\bnone\b/.test(s.boxShadow) && s.boxShadow.split(/,(?![^(]*\))/).some((layer) => !clear((/rgba?\([^)]*\)|color\([^)]*\)|okl(ch|ab)\([^)]*\)/.exec(layer) || ["ink"])[0]));
      return (sides || shadow) && (parseFloat(s.paddingLeft) >= 8 || [...el.children].some((c) => parseFloat(cs(c).paddingLeft) >= 8));
    };
    const cards = new Set(all.filter(card));
    const inside = new Map();
    for (const c of cards) for (let a = c.parentElement; a; a = a.parentElement) if (cards.has(a)) { inside.set(c, a); break; }
    // Lanes: three or more boxes of one width side by side (a board, a week). They hold cards by design. So does a band across the window.
    const lane = (el) => box(el).width >= 0.9 * win.innerWidth || [...el.parentElement.children].filter((e) => cards.has(e) && Math.abs(box(e).top - box(el).top) <= 4 && Math.abs(box(e).width - box(el).width) <= 4).length >= 3;
    for (const [c, outer] of [...inside]) if (lane(outer)) inside.delete(c);
    // Three deep, or several cards that each hold cards. One panel with a few cards in it is an ordinary layout.
    const deep = [...inside].find(([, outer]) => inside.has(outer)), outers = new Set(inside.values());
    if (deep || (inside.size >= NESTED && outers.size > 1))
      add("nested-cards", deep ? deep[0] : [...outers][0], deep ? "a box in a box in a box: let space and a line group things" : `${outers.size} boxes hold ${inside.size} more boxes: let space and a line group things`);

    // ---------- the current page, the chosen tab, the chosen option
    // Two items are alike when every computed style of theirs is the same, on each element in them and on what ::before and ::after draw: a mark
    // can be made with any property, so none is taken for the list of them. Left out: sizes that follow from the words, and what is not drawn.
    const UNDRAWN = /^(--|border-(block|inline)-|(min-|max-)?(width|height|inline-size|block-size)$|perspective-origin|transform-origin|grid-template-(columns|rows)|color$|cursor|pointer-events|(-webkit-)?user-select|transition|will-change|view-transition|anchor-|scroll-|touch-action|(-webkit-)?locale)/;
    const styleOf = (e, pseudo) => {
      const s = cs(e, pseudo), out = new Map([["color", s.color]]);
      if (pseudo && (!s.content || /^(none|normal)$/.test(s.content) || s.display === "none")) return new Map();
      // What ::after draws may be as wide as the item: its width counts as a part of it.
      if (pseudo) for (const [k, all] of [["width", box(e).width], ["height", box(e).height]]) out.set(k, Math.round((20 * (parseFloat(s[k]) || 0)) / (all || 1)) + (s[k] === "100%" ? 20 : 0));
      const line = (side) => parseFloat(s.getPropertyValue(`border-${side}-width`)) > 0 && !/none|hidden/.test(s.getPropertyValue(`border-${side}-style`));
      for (let n = 0; n < s.length; n++) {
        const name = s[n];
        const side = /^border-(top|right|bottom|left)-(color|style|width)$/.exec(name)?.[1];
        if (UNDRAWN.test(name) || (side && !line(side)) || (/^outline-(color|width|offset)$/.test(name) && /^(none|)$/.test(s.outlineStyle)) || (name === "text-decoration-color" && /^(none|)$/.test(s.textDecorationLine))) continue;
        out.set(name, s.getPropertyValue(name));
      }
      return out;
    };
    /** The properties in which two styles differ. The color of the words is read apart, and a line or an icon in that color goes with it. */
    const differ = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => {
      const [x, y] = [String(a.get(k) ?? ""), String(b.get(k) ?? "")], ink = (v, s) => v.replaceAll(s.get("color") || "\0", "ink");
      return k !== "color" && x !== y && ink(x, a) !== ink(y, b);
    });
    /** What is drawn in an item: its elements, the drawings and signs in it, and the size of what has no words. An outline icon counts as one, whatever it shows. */
    const shape = (el) => {
      const parts = [el, ...el.querySelectorAll("*")].filter((e) => !e.parentElement?.closest("svg") && seen(e));
      const filled = (svg) => [...svg.querySelectorAll("path[d], circle[r], ellipse, rect, polygon")].some((e) => { const f = cs(e).fill; return f && f !== "none" && !clear(f) && Number(cs(e).opacity || 1) > 0 && Number(cs(e.parentElement).opacity || 1) > 0; });
      const strokes = (svg) => [...new Set([svg, ...svg.querySelectorAll("*")].map((e) => { const s = cs(e); return [s.fill, s.stroke, s.strokeWidth, s.opacity, s.visibility, s.display].map((v) => (v === s.color ? "ink" : v)).join(); }))].sort().join(" ");
      const said = parts.map((e) => {
        if (e.localName === "svg") return filled(e) ? e.innerHTML + strokes(e) : strokes(e);
        if (/^(img|video|canvas)$/.test(e.localName)) return `${e.localName} ${e.getAttribute("src")}`;
        // A font of icons draws with words.
        if (/icon|symbol|awesome|glyph/i.test(cs(e).fontFamily)) return ownText(e);
        return `${/^(a|button|span)$/.test(e.localName) ? "" : e.localName}${readable(e) ? "" : ` ${Math.round(box(e).height)}x${box(e).width > 24 ? "wide" : Math.round(box(e).width)}`}`;
      });
      return { parts, said: said.join("\n") + readable(el).replace(/[\p{L}\p{N}\s.,:;()&/'"-]/gu, "") };
    };
    const styles = new Map();
    const styled = (e, pseudo) => { const key = pseudo || ""; if (!styles.has(e)) styles.set(e, {}); return (styles.get(e)[key] ??= styleOf(e, pseudo)); };
    /** The opaque color behind `el`, or null when it cannot be known: nothing painted, a picture, a box that lies over something else. */
    const ground = (el) => {
      if (!el) return null;
      const s = cs(el), own = paint(s.backgroundColor);
      if (!own || (s.backgroundImage && s.backgroundImage !== "none") || Number(s.opacity || 1) < 1 || (s.backdropFilter && s.backdropFilter !== "none")) return null;
      if (own[3] === 1) return own.slice(0, 3);
      const under = /absolute|fixed|sticky/.test(s.position) ? null : ground(el.parentElement);
      return under && over(own, under);
    };
    /** A shadow nobody sees: none, or every layer all but clear. Tailwind's smallest is 5% black, and is seen. */
    const noShadow = (v) => !v || v === "none" || v.split(/,(?![^(]*\))/).every((l) => { const c = paint((/(?:rgba?|color)\([^)]*\)/.exec(l) || [""])[0]); return c && c[3] <= 0.02; });
    /** What is left of a part whose fill, border colors or shadow differ from its twin's: the contrasts multiplied, or null when one of them shows. */
    const faintly = (el, p, q, odd) => {
      // A browser lists box-shadow whole; jsdom lists its parts.
      const shadow = (s) => s.get("box-shadow") ?? (/^(none|)$/.test(s.get("box-shadow-offset") || "") ? "none" : s.get("box-shadow-color"));
      if (!odd.every((k) => /^box-shadow|^(background|border-(top|right|bottom|left))-color$/.test(k)) || ![p, q].every((s) => noShadow(shadow(s)) || !odd.some((k) => k.startsWith("box-shadow")))) return null;
      const under = ground(el.parentElement), fills = [p, q].map((s) => paint(s.get("background-color") || ""));
      const [m, n] = under && fills[0] && fills[1] ? fills.map((c) => over(c, under)) : [];
      if (!m || !faint(m, n)) return null;
      const lines = odd.filter((k) => k.startsWith("border")).map((k) => [[p, m], [q, n]].map(([s, fill]) => { const c = paint(s.get(k) || ""); return c && over(c, fill); }));
      if (lines.some(([a, b]) => !a || !b || !faint(a, b))) return null;
      const all = ratio(m, n) * Math.max(1, ...lines.map(([a, b]) => ratio(a, b)));
      return all < 1.12 ? all : null;
    };
    /** 1 when two items look the same, the contrast between them when all that differs is one part drawn in fills nobody can tell apart, and null when they differ. */
    const alike = (a, b, ends) => {
      const [x, y] = [shape(a), shape(b)];
      if (x.said !== y.said || x.parts.length !== y.parts.length || Math.abs(box(a).height - box(b).height) > (ends ? 5 : 1)) return null;
      let tint = null;
      for (let i = 0; i < x.parts.length; i++)
        for (const pseudo of [null, "::before", "::after"]) {
          const [p, q] = [styled(x.parts[i], pseudo), styled(y.parts[i], pseudo)];
          // The rule between two rows, which the first or the last one goes without, is no mark.
          const rule = (k) => ends && /^border-(top|right|bottom|left)-(color|style|width)$/.test(k) && ((ends.includes(a) && !p.has(k)) || (ends.includes(b) && !q.has(k)));
          const odd = differ(p, q).filter((k) => !rule(k));
          if (!odd.length) continue;
          tint = tint || pseudo ? null : faintly(x.parts[i], p, q, odd);
          if (!tint) return null;
        }
      return tint || 1;
    };
    // The largest box around one item that holds no other.
    const upTo = (e, items, group) => { let a = e; while (a !== group && a.parentElement !== group && !items.some((o) => o !== e && a.parentElement.contains(o))) a = a.parentElement; return a; };
    /** How far apart the text of two items is. Infinity for a color of its own, or one this cannot read. */
    const inkGap = (a, b) => {
      const inks = (e) => [e, ...e.querySelectorAll("*")].filter((x) => seen(x) && (ownText(x) || x.localName === "svg")).map((x) => cs(x).color);
      const [x, y] = [inks(a), inks(b)];
      return Math.max(1, ...x.slice(0, y.length).map((c, i) => {
        if (c === y[i]) return 1;
        const [m, o] = [rgb(c), rgb(y[i])];
        // Blue against gray, or orange against blue, is a color of its own and not a shade of the text.
        return !m || !o || ownColor(m, o) ? Infinity : ratio(m, o);
      }));
    };
    /**
     * What is left to see of the mark on `mine`, or null when something may tell it from the others. `most`: how many of them have to look like it.
     * `around` is where a bar of its own may stand.
     */
    const unmarked = (mine, others, group, around, shade, most, ends) => {
      const items = [mine, ...others], at = new Map(items.map((e) => [e, upTo(e, items, group)])), own = at.get(mine);
      const same = [];
      let tint = 1;
      for (const [i, o] of others.entries()) {
        const how = alike(own, at.get(o), ends?.map((e) => at.get(e)));
        if (how) { same.push(o); tint = Math.max(tint, how); }
        if (same.length + others.length - 1 - i < most) return null;
      }
      const wide = others.map((o) => box(o).width);
      if (wide.length > 1 && wide.every((w) => Math.abs(w - wide[0]) <= 1) && Math.abs(box(mine).width - wide[0]) > 2) return null;
      const apart = inkGap(own, at.get(same[0]));
      if (apart * tint >= (tint > 1 ? WEAK_INK : shade)) return null;
      // Or a bar or a pill of its own that moves to the item: under it, over it, behind it or down its side.
      const beside = [around, ...around.querySelectorAll("*")].filter((e) => seen(e) && (e.contains(mine) || !readable(e)) && !items.some((i) => at.get(i).contains(e)));
      // Placed by a clip or a transform, or drawn by ::before, its box does not say where it is: taken on trust.
      if (beside.some((e) => ["::before", "::after"].some((p) => { const s = cs(e, p); return s.content && !/^(none|normal)$/.test(s.content) && s.display !== "none"; }))) return null;
      const bars = beside.filter((e) => !e.contains(mine) && box(e).width > 0 && box(e).height > 0);
      if (bars.some((e) => (cs(e).clipPath && cs(e).clipPath !== "none") || (cs(e).transform && cs(e).transform !== "none"))) return null;
      const mid = (e) => { const r = box(e); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
      const gap = (e, i) => Math.hypot(mid(e)[0] - mid(i)[0], mid(e)[1] - mid(i)[1]);
      if (bars.some((e) => box(e).width <= 1.6 * box(mine).width && box(e).height <= 1.6 * box(mine).height && others.every((o) => gap(e, mine) < gap(e, o)))) return null;
      if (tint > 1) return `is told from the others by a fill of ${tint.toFixed(2)}:1, too faint to see${apart >= SAME_INK ? `, and a shade of its text (${apart.toFixed(1)}:1)` : ""}`;
      return apart < 1.05 ? "looks like every other" : `only a shade of its text says so (${apart.toFixed(1)}:1 from the others)`;
    };
    const CRUMBS = "[aria-label*=breadcrumb i], [class*=breadcrumb i], ol";
    const off = (e) => e.disabled || e.getAttribute("aria-disabled") === "true";
    for (const group of doc.querySelectorAll("nav, [role=navigation], [role=tablist]")) {
      if (!seen(group) || group.closest("footer")) continue;
      const tabs = group.matches("[role=tablist]");
      const items = [...group.querySelectorAll(tabs ? "[role=tab]" : "a[href], button, [aria-current]")].filter((e) => seen(e) && readable(e) && !e.closest(CRUMBS) && !e.querySelector("[aria-current]"));
      const now = items.filter((e) => (tabs ? e.getAttribute("aria-selected") === "true" : /^(page|true|location|step)$/.test(e.getAttribute("aria-current") || "")));
      if (now.length !== 1) continue;
      const mine = now[0], others = items.filter((e) => e !== mine && (e.localName === mine.localName || !/^(a|button)$/.test(mine.localName)) && !off(e));
      if (!others.length || others.length > 200) continue;
      // A "Get started" as bold as the current page is one look-alike; the mark is missing when most of them are.
      const left = unmarked(mine, others, group, (tabs && group.parentElement) || group, MARK_CONTRAST, Math.floor(others.length / 2) + 1);
      if (left) add("current-mark", mine, `${quote(readable(mine))} is the current one, and ${left}`);
    }

    // ---------- a choice that says which one is on, and does not show it
    // Buttons whose word is swapped when they are on.
    const SWAPS = /\b(un)?(mute|hide|show|play|pause|lock|like|love|save|bookmark|follow|watch|expand|collapse|notif\w+|stop|start|turn|record|pin|share|subscribe|join|add|remove|select)(d|ed|ing)?\b/i;
    const CHOSEN = /\b(selected|current|active|chosen|on|off|default|now|you|your)\b/i;
    /**
     * Whether the options are plain names side by side, so that their looks alone can say which one is on: one name each, every one with letters,
     * or a number or a size (3, 1.5, XL), no two the same, and any other words the same in all. Stars, swatches, "Follow" and "Following" are not.
     */
    const namesOnly = (items, group) => {
      const boxes = items.map((e) => upTo(e, items, group));
      if (new Set(boxes.map((b) => b.parentElement)).size > 1) return false;
      const texts = boxes.map((b) => [b, ...b.querySelectorAll("*")].filter((e) => ownText(e) && seen(e)).map(ownText));
      if (texts.some((t) => t.length !== texts[0].length)) return false;
      const varies = texts[0].map((_, k) => k).filter((k) => new Set(texts.map((t) => t[k])).size > 1), names = texts.map((t) => t[varies[0]] || "");
      return varies.length === 1 && new Set(names).size === names.length && names.every((n) => (/\p{L}{2,}/u.test(n) || /^[\p{L}\d]+([.:,]\d+)?\+?$/u.test(n)) && !SWAPS.test(n) && !CHOSEN.test(n));
    };
    /** Whether one icon is drawn in the others and another in this one: a full circle among empty ones, a crossed-out bell. */
    const swapped = (mine, rest, items, group) => {
      const [own, ...arts] = [mine, ...rest].map((e) => [...upTo(e, items, group).querySelectorAll("svg")].filter(seen).map((s) => s.innerHTML).join());
      return new Set(arts).size === 1 && arts[0] !== own;
    };
    /** Whether the choice is said near the group: "Color: Navy", the button of an open list, the value of its field. */
    const namedNear = (mine, items, group) => {
      const said = words(readable(mine)).join(" ");
      for (let a = group, i = 0; a && i < 3 && !a.matches("html"); i++, a = a.parentElement)
        for (const e of [a, ...a.querySelectorAll("*")]) {
          if (items.some((x) => x.contains(e)) || !seen(e)) continue;
          const t = words(e.matches("input, select") ? e.value : ownText(e));
          if (t.length <= 5 && ` ${t.join(" ")}`.endsWith(` ${said}`)) return true;
        }
      return false;
    };
    const choice = (items, isOn, group, detail) => {
      const on = items.filter(isOn), rest = items.filter((e) => !isOn(e) && !off(e));
      if (!on.length || !rest.length || items.length > MANY || on.some(off) || items.some((a) => items.some((b) => a !== b && a.contains(b))) || !namesOnly(items, group)) return;
      // A scale filled to its end: low, medium, high, all of them painted.
      if (items.length > 2 && on.length === 1 && on[0] === items[items.length - 1] && !clear(cs(on[0]).backgroundColor)) return;
      const around = group.parentElement && !group.parentElement.matches("body, main, html") ? group.parentElement : group;
      const left = on.map((e) => unmarked(e, rest, group, around, WEAK_INK, rest.length));
      if (left.every(Boolean) && !on.some((e) => swapped(e, rest, items, group)) && !namedNear(on[0], items, group)) add("current-mark", on[0], `${quote(readable(on[0]))} is the ${detail} one, and ${/^is told/.test(left[0]) ? left[0] : "looks like the others"}`);
    };
    for (const attr of ["aria-pressed", "aria-checked", "aria-selected"]) {
      const done = new Set();
      for (const on of doc.querySelectorAll(`[${attr}=true]`)) {
        // A switch moves its thumb, and tabs are read above.
        if (on.matches("[role=switch], [role=tab], input, tr, td") || !seen(on) || on.closest('[aria-hidden="true"], [inert]')) continue;
        const kin = (e) => e.localName === on.localName && e.getAttribute("role") === on.getAttribute("role") && /^(true|false)$/.test(e.getAttribute(attr)) && seen(e);
        // The nearest box, three steps up at most, with one like it that is off.
        let group = on.parentElement;
        for (let i = 0; i < 3 && group && !group.querySelector(`[${attr}=false]`); i++) group = group.parentElement;
        if (!group || group.matches("body, html") || done.has(group)) continue;
        done.add(group);
        const items = [...group.querySelectorAll(`[${attr}]`)].filter(kin);
        // A box to tick that the browser draws shows its own state.
        if (items.length < 2 || items.length > MANY || items.some((e) => [...upTo(e, items, group).querySelectorAll("input")].some(seen))) continue;
        choice(items, (e) => e.getAttribute(attr) === "true", group, "chosen");
      }
    }
    // Radio buttons drawn as something else: the button itself hidden, its label the option.
    const sets = new Map();
    for (const r of doc.querySelectorAll("input[type=radio][name]")) {
      const key = `${[...doc.forms].indexOf(r.form)} ${r.name}`;
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(r);
    }
    for (const set of sets.values()) {
      if (set.length < 2 || set.length > MANY) continue;
      const labels = set.map((r) => (r.labels || [])[0]);
      if (labels.some((l) => !l || !seen(l)) || new Set(labels).size < set.length || set.some((r) => seen(r) && box(r).right > 0)) continue;
      // The label holds its button, or the two stand in a row with nothing else that could be the mark.
      if (!set.every((r, i) => labels[i].contains(r) || [...labels[i].parentElement.children].every((c) => c.matches("input, label, legend")))) continue;
      let group = labels[0].parentElement;
      while (group && !labels.every((l) => group.contains(l))) group = group.parentElement;
      choice(labels, (l) => set[labels.indexOf(l)].checked, group, "chosen");
    }
    // A list outside a nav that marks its open item: a mailbox, a settings menu in an aside.
    for (const mine of doc.querySelectorAll("[aria-current=page], [aria-current=true], [aria-current=location]")) {
      if (!seen(mine) || !readable(mine) || mine.closest(`nav, [role=navigation], footer, table, [role=grid], [aria-hidden="true"], ${CRUMBS}`)) continue;
      const group = mine.closest("ul, menu, aside, [role=list], [role=group], [role=menu]");
      if (!group || !group.contains(mine.parentElement)) continue;
      const items = [...group.querySelectorAll(mine.localName)].filter((e) => seen(e) && readable(e) && !e.contains(mine) || e === mine);
      if (items.length > 2) choice(items, (e) => /^(page|true|location)$/.test(e.getAttribute("aria-current") || ""), group, "current");
    }

    // The same where the markup marks nothing for a screen reader, and the page itself says which one it is.
    const TOLD = "[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-pressed=true], [aria-checked=true], input:checked";
    const ON_CLASS = /^(is-|router-link-exact-)?(active|current|selected)$|(--|__)(active|current|selected)$/;
    const saysOn = (e) => (e.getAttribute("class") || "").split(/\s+/).some((c) => ON_CLASS.test(c)) || ["data-active", "data-current", "data-selected"].some((a) => /^(true|)$/.test(e.getAttribute(a) ?? "no")) || /^(active|selected)$/.test(e.getAttribute("data-state") || "");
    /** Whether the code says of `e`, or of the box around it that holds no other item, that it is the one that is on. */
    const isOn = (e, items, group) => { for (let a = e, top = upTo(e, items, group); a; a = a.parentElement) { if (saysOn(a)) return true; if (a === top || a === group) return false; } return false; };
    /** All of them look the same, and nothing with no words stands among them that could be the mark. */
    const allAlike = (mine, items, group, around = group) => /^looks/.test(unmarked(mine, items.filter((e) => e !== mine), group, around, SAME_INK, items.length - 1, items.length > 2 ? [items[0], items[items.length - 1]] : undefined) || "");
    const plainName = (s) => squash(s).toLowerCase().replace(/^(the|your|my|our|all|manage) (?=.)/, "");
    const wholeName = (s) => plainName(s).replace(/(?<=.) (settings|preferences|overview|details|page|dashboard)$/, "");
    const headingsNow = () => (headingsNow.all ||= [...doc.querySelectorAll(HEADS)].filter((h) => seen(h)).map((h) => plainName(readable(h))));
    /** The one item the page is named after: by its only main heading, or, where that is the name of the site or missing, by the title: "Stock | Bramble Farm". */
    const namedByPage = (items) => {
      const h1 = [...doc.querySelectorAll("h1")].filter(seen), names = items.map((e) => plainName(readable(e)));
      if (new Set(names).size < names.length || h1.length > 1) return null;
      // An index of the parts of this page has the names of several headings.
      if (names.filter((n) => headingsNow().includes(n)).length > 1) return null;
      const main = h1[0] && readable(h1[0]), title = squash(doc.title).split(/ *[|\u00b7\u2022\u2013\u2014] *| - /);
      for (const [name, clean] of [[main, plainName], [main, wholeName], [title.length === 2 && (!main || title[1] === main) && title[0], plainName]]) {
        const hit = name ? items.filter((_, i) => names[i] === clean(name)) : [];
        if (hit.length === 1) return hit[0];
      }
      return null;
    };
    /** Or by the heading straight under the menu or the strip, where no other heading has the name of another item. */
    const namedBelow = (items, group) => {
      let next = group.nextElementSibling;
      for (let i = 0; i < 2 && next && !next.matches(HEADS); i++) next = next.firstElementChild;
      const names = items.map((e) => plainName(readable(e)));
      return next?.matches(HEADS) && seen(next) && names.filter((n) => headingsNow().includes(n)).length === 1 ? items[names.indexOf(plainName(readable(next)))] || null : null;
    };
    // A site's own menu over a landing page often marks nothing. A menu inside the page or down its side belongs to a product, and is read.
    const OTHER_MENU = /\b(breadcrumbs?|related|see also|more|on this page|contents|pages|pagination|share|social|languages?|legal)\b/i;
    for (const group of doc.querySelectorAll("nav, [role=navigation]")) {
      if (!seen(group) || group.closest("footer") || group.querySelector(TOLD) || group.matches(CRUMBS) || group.querySelector("ol, [class*=breadcrumb i]")) continue;
      const items = [...group.querySelectorAll("a[href]")].filter((e) => seen(e) && readable(e));
      if (items.length < 3 || items.length > MANY || OTHER_MENU.test(titleOf(group)) || items.some((e) => /^#(?![/!])/.test(e.getAttribute("href").trim()))) continue;
      const on = items.filter((e) => isOn(e, items, group));
      if (on.length > 1) continue;
      if (on.length) { if (allAlike(on[0], items, group)) add("current-mark", on[0], `${quote(readable(on[0]))} is the current one in the code, and looks like every other`); continue; }
      const lefts = items.map((e) => box(e).left), tops = items.map((e) => box(e).top);
      const side = win.innerWidth >= 1024 && lefts.every((l) => Math.abs(l - lefts[0]) <= 2) && tops.every((t, i) => !i || t > tops[i - 1]);
      if (group.closest("header, [role=banner]") || !(side || group.closest("main, aside, [role=main], [role=complementary]"))) continue;
      const mine = namedByPage(items) || namedBelow(items, group);
      // "Home / Tools / Saws" is the way here.
      if (!mine || (mine === items[items.length - 1] && /^home$/i.test(readable(items[0]))) || [group, ...group.querySelectorAll("*")].some((e) => ownText(e) && !/[\p{L}\p{N}]/u.test(ownText(e)))) continue;
      if (allAlike(mine, items, group)) add("current-mark", mine, `the page is ${quote(readable(mine))} by its heading or title, and its link looks like every other: mark it (aria-current, and the selected look)`);
    }
    // A strip of buttons one of which the code calls active, or one whose panel is the one on show.
    const STRIP = /^(?:.*[-_])?(?:tabs|tab-?(?:list|bar|strip)|segments|segmented(?:-control)?|pills)$/i;
    const strips = new Set([...doc.querySelectorAll("[class*=active], [class*=current], [class*=selected], [data-active], [data-current], [data-selected], [data-state=active], [data-state=selected]")].filter((e) => e.matches("button, [role=tab]") && saysOn(e)).map((e) => e.parentElement));
    for (const group of new Set([...strips, ...doc.querySelectorAll("[role=tablist]"), ...[...doc.querySelectorAll("[class*=tab i], [class*=segment i], [class*=pills i]")].filter((e) => (e.getAttribute("class") || "").split(/\s+/).some((c) => STRIP.test(c)))])) {
      if (!seen(group) || group.closest("nav, footer") || group.querySelector(TOLD)) continue;
      const items = [...group.querySelectorAll(group.matches("[role=tablist]") ? "[role=tab]" : "button, a[href]")].filter(seen);
      if (items.length < 2 || items.length > MANY || items.some((e) => off(e) || !readable(e) || e.localName !== items[0].localName || e.matches("[aria-expanded], [aria-haspopup]")) || words(readable(group)).length !== items.reduce((n, e) => n + words(readable(e)).length, 0)) continue;
      const on = items.filter((e) => isOn(e, items, group));
      if (on.length === 1) { choice(items, (e) => e === on[0], group, "active"); continue; }
      const shown = items.filter((e) => [...byIds(e.getAttribute("aria-controls")), ...(e.id ? doc.querySelectorAll(`[role=tabpanel][aria-labelledby="${e.id.replace(/["\\]/g, "\\$&")}"]`) : [])].some((p) => seen(p) && readable(p)));
      let mine = !on.length && shown.length === 1 ? shown[0] : null;
      if (!mine && !on.length && !shown.length) mine = namedBelow(items, group);
      if (mine && allAlike(mine, items, group, group.parentElement)) add("current-mark", mine, `${quote(readable(mine))} is the one on show, and looks like every other`);
    }
    // The step of a list of steps.
    for (const mine of doc.querySelectorAll("li[aria-current=step]")) {
      const items = [...mine.parentElement.children].filter((e) => e.localName === "li" && seen(e) && readable(e));
      if (items.length > 2 && items.includes(mine) && !mine.closest(`footer, [aria-label*=breadcrumb i]`) && !items.some((e) => /[^\p{L}\p{N}\s.,'&/-]/u.test(readable(e)) || e.querySelector("svg, img"))) choice(items, (e) => e === mine, mine.parentElement, "current");
    }
    // "You are looking at one of these three", or "The current week is highlighted", straight over a list whose rows all look alike.
    const COUNT_WORDS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
    const LOOKING = "(?:looking at|viewing|reading|seeing|editing|listening to|watching)";
    const ONE_OF = new RegExp(`^(?:you(?:['\u2019]re| are) (?:now |currently )?${LOOKING}|this (?:page|report|view|screen) (?:is|shows|covers)) one of (?:these|them|the)(?: (${COUNT_WORDS.join("|")}|\\d+))?(?: [a-z]+)?(?: below)?[.:]?$`, "i");
    const ONE_IS = new RegExp(`^one of (?:these|them|the)(?: (${COUNT_WORDS.join("|")}|\\d+))?(?: [a-z]+)?(?: below)? is (?:now |being |currently )?(?:shown|displayed|selected|on screen|on show)(?: (?:now|here|above|below|right now|on the (?:left|right)))?[.:]?$`, "i");
    const IS_MARKED = new RegExp(`^(?:today|(?:the|your) (?:current|selected) [a-z]+|(?:the|your) (?:open|active) (?:one|report|page|file|document|tab|chat|version|draft|project|month)|the (?:one|[a-z]+) (?:that )?you(?:['\u2019]re| are) (?:now |currently )?(?:on|in|${LOOKING})) is (?:highlighted|marked|outlined|underlined|shaded|(?:shown |set )?in bold)(?: below| here)?[.:]?$`, "i");
    const SAID_IN_ROW = /\b(open|opened|shown|showing|viewing|current|currently|now|here|this|selected|today|active|live|playing|yours?)\b/i;
    for (const el of all) {
      const own = ownText(el);
      if (own.length < 16 || own.length > 200 || !/\bone of\b|\bis (highlighted|marked|outlined|underlined|shaded|shown|set|in bold)\b/i.test(own) || !seen(el) || el.closest("nav, pre, code, blockquote, li, td")) continue;
      const said = readable(el).split(/(?<=[.!?]) /).map((t) => ONE_OF.exec(t) || ONE_IS.exec(t) || IS_MARKED.exec(t)).find(Boolean);
      if (!said) continue;
      let list = nextTo(el);
      for (let i = 0; i < 3 && list && !list.matches("ul, ol, [role=list], [role=group], menu") && [...list.children].filter(seen).length < 2; i++) list = [...list.children].find(seen);
      const rows = list ? [...list.children].filter(seen) : [], many = said[1] && (COUNT_WORDS.indexOf(said[1].toLowerCase()) + 2 || Number(said[1]));
      if (rows.length < 2 || rows.length > MANY || (many > 1 && many !== rows.length) || list.querySelector(`${TOLD}, input, select`) || rows.some((r) => r.localName !== rows[0].localName || SAID_IN_ROW.test(readable(r)) || /[,:()\u2013\u2014]/.test(readable(r)) || [r, ...r.querySelectorAll("*")].some((e) => words(ownText(e)).length > 3))) continue;
      // One row with a word the others do not have, where theirs is one and the same: "Manage" beside "Choose".
      const inRows = rows.map((r) => [r, ...r.querySelectorAll("*")].filter((e) => ownText(e) && seen(e)).map(ownText));
      if (rows.length > 2 && inRows[0].some((_, k) => new Set(inRows.map((t) => t[k])).size === 2)) continue;
      if ([...list.querySelectorAll("*")].some((e) => seen(e) && !rows.some((r) => r.contains(e)) && !readable(e))) continue;
      if (allAlike(rows[0], rows, list)) add("current-mark", list, `${quote(said[0])} stands over ${rows.length} rows that all look alike: nothing shows which one it is`);
    }
    /** What stands right after `el`: the next box, of its own or of the header it closes. A drawing in between may be what is meant: null. */
    function nextTo(el) {
      for (let a = el, i = 0; a && i < 3 && !a.matches("body, main, section, article"); i++, a = a.parentElement) {
        let next = a.nextElementSibling;
        while (next && (!seen(next) || next.localName === "hr")) next = next.nextElementSibling;
        if (next) return readable(next) ? next : null;
      }
      return null;
    }

    // ---------- texts told apart by a color alone
    const HUES = { red: [342, 16], orange: [14, 45], amber: [22, 55], yellow: [38, 68], green: [75, 172], blue: [195, 255], purple: [255, 310] };
    const HUE = `(${Object.keys(HUES).join("|")})`;
    const isHue = (color, name) => {
      const c = paint(color || "");
      if (!c || c[3] < 0.5) return false;
      const hi = Math.max(...c.slice(0, 3)), span = hi - Math.min(...c.slice(0, 3)), at = c.indexOf(hi);
      if (span < 24) return false;
      const hue = (60 * (at * 2 + (c[(at + 1) % 3] - c[(at + 2) % 3]) / span) + 360) % 360, [from, to] = HUES[name];
      return from > to ? hue >= from || hue <= to : hue >= from && hue <= to;
    };
    const DRAWN = "(?:shown|marked|drawn|printed|written|set|colou?red)";
    // A sentence that gives a color a meaning: "Dates in red still need two people", "Red means late", "Closed days are marked in red".
    const BY_COLOR = [
      new RegExp(`^(?:the |any |all |every )?[a-z]+(?: [a-z]+)? (?:${DRAWN} (?:in )?|in )${HUE} (?:is|are|has|have|had|was|were|need|needs|still|mean|means|did|do|does|will|must|can|cannot|wait|show)\\b`, "i"),
      new RegExp(`^${HUE}(?: [a-z]+)? ?(?:means?|=|:|\u2013|\u2014|stands? for|marks?|shows?|is for)(?= )`, "i"),
      new RegExp(`^(?:the )?${HUE} [a-z]+ (?:are|have|need|still) [a-z]`, "i"),
      new RegExp(`^(?:the )?[a-z]+(?: [a-z]+){0,3} (?:is|are) (?:${DRAWN} )?in ${HUE}(?: (?:when|if|until|while|once) .+|[.!,;]?$)`, "i"),
      new RegExp(`^if (?:a|an|the) [a-z]+(?: [a-z]+)? is (?:${DRAWN} )?(?:in )?${HUE}\\b`, "i"),
      new RegExp(`^(?:we|you(?:['\u2019]ll| will)?) (?:show|mark|list|print|see|find) (?:[a-z]+ ){1,4}in ${HUE}[.!,;]?$`, "i"),
    ];
    const PAIRED = new RegExp(`^${HUE} is [a-z]`, "i"); // "Green is free, red is taken": only where the text names two colors
    const BY_DATE = /\b(late|overdue|past|passed|over|gone|expired|missed|due|before|after|soon|upcoming|over|under|above|below|more|less|high|low)\b/i;
    const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)", DAY = "(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,? )?";
    const A_DATE = new RegExp(`^${DAY}(?:${MONTH}\\.? \\d{1,2}|\\d{1,2}\\.? ${MONTH}\\.?|\\d{4}-\\d\\d-\\d\\d|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{1,2}\\.\\d{1,2}\\.(?:\\d{2,4})?)(?:,? \\d{4})?$`, "i"), A_TIME = /^\d{1,2}[:.]\d\d(?: ?[ap]\.?m\.?)?$/i, A_NUMBER = /^[$€£¥]?\d[\d,]*(?:\.\d+)?$/;
    const DATED = new RegExp(`^(?:${DAY}(?:${MONTH}\\.? \\d{1,2}|\\d{1,2}\\.? ${MONTH}\\.?)|\\d{1,2}:\\d\\d(?: ?[ap]m)?),? (?!\\d{4}$)\\S`, "i"); // a date or a time and more
    const valueOf = (t) => (/^[^\d]{0,20}\d[\d,]*(?:\.\d+)? ?[a-z%°]{0,5}$/i.test(t) ? parseFloat(t.replace(/[^\d.]/g, "")) : null);
    const turns = (flags) => flags.filter((f, i) => i && f !== flags[i - 1]).length;
    /** Whether no limit, and no span between two limits, puts the marked values on one side. */
    const scattered = (values, flags) => turns(values.map((v, i) => [v, flags[i]]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) > 2;
    /** The rows of a list, a table or a box: three or more of one kind, each with the same number of texts. A grid of days or times gives its cells. */
    const rowsIn = (list) => {
      const rows = (list.localName === "table" ? [...list.rows].filter((r) => r.closest("table") === list) : [...list.children]).filter((r) => !(r.localName === "tr" && (!r.querySelector("td") || r.closest("thead, tfoot"))) && !r.matches(`script, style, ${HEADS}`));
      if (list.childElementCount > 400 || rows.length < 3 || rows.length > 200 || rows.some((r) => r.localName !== rows[0].localName)) return null;
      const texts = (r) => [r, ...r.querySelectorAll("*")].filter((e) => ownText(e) && !e.closest("svg, style, script"));
      const got = rows.map((r) => ({ row: r, leaves: texts(r) }));
      if (rows[0].localName === "tr" && rows.every((r) => r.cells.length > 2 && [...r.cells].every((c) => A_NUMBER.test(readable(c)) || A_TIME.test(readable(c)) || !readable(c)))) return rows.flatMap((r) => [...r.cells]).filter((c) => readable(c)).map((c) => ({ row: c, leaves: texts(c), column: c.cellIndex }));
      return got;
    };
    /** Whether two rows are drawn alike in all but their colors: the same elements, signs and drawings, and no other weight, line, size or mark. */
    const sameButColor = (a, b) => {
      const [x, y] = [shape(a), shape(b)];
      if (x.said !== y.said || x.parts.length !== y.parts.length || [a, b].some((r) => r.querySelector("img, input, select, progress, meter"))) return false;
      return x.parts.every((e, i) => [null, "::before", "::after"].every((pseudo) => differ(styled(e, pseudo), styled(y.parts[i], pseudo)).every((k) => /^(background|border-(top|right|bottom|left)|text-decoration|outline|text-emphasis|caret|column-rule|accent)-color$|^(-webkit-text-(fill|stroke)-color|fill|stroke)$/.test(k))));
    };
    /** What a row tells besides its looks: every attribute with words or a state in it, what it points to, and any text that is not seen, without the row's own texts. */
    const toldBy = ({ row, leaves }) => {
      let t = [row, ...row.querySelectorAll("*")].map((e) => [...e.attributes].filter((a) => /^(aria-(?!controls|owns)|title$|alt$|disabled$|hidden$|role$|datetime$)/.test(a.name)).map((a) => `${a.name}=${/by$|details$/.test(a.name) ? byIds(a.value).filter((x) => !row.contains(x)).map((x) => x.textContent).join() : a.value}`).join()).join("|") + squash(row.textContent);
      for (const l of leaves) t = t.replaceAll(ownText(l), "");
      return t.replace(/datetime=[\d:TZ.+-]*|\s+/g, "");
    };
    /**
     * The first text of each row that is told from its like in other rows by a color alone, or null when anything else may tell it. `tone` gives the
     * color that counts, `limit` whether a limit may explain it, `named` whether a sentence on the page says that the color means something.
     */
    const byColorAlone = (rows, tone, { named, limit, means = [] }) => {
      const width = rows[0].leaves.length;
      if (!width || width > 8 || rows.some((r) => r.leaves.length !== width)) return null;
      const texts = Array.from({ length: width }, (_, k) => rows.map((r) => ownText(r.leaves[k])));
      for (let k = 0; k < width; k++) {
        const flags = rows.map((r) => tone(r.leaves[k], r.row));
        if (!flags.some(Boolean) || new Set(flags).size < 2) continue;
        const mine = texts[k], kinds = [A_DATE, A_TIME, A_NUMBER].map((re) => mine.every((t) => re.test(t)));
        // "Bay 1, Bay 2", "A-10, A-11": one name and a number.
        if (/\d/.test(mine[0]) && new Set(mine.map((t) => t.replace(/\d+/g, "0"))).size === 1) kinds.push(true);
        if (new Set(mine).size < mine.length || mine.some((t) => words(t).length > 4 || STATE_WORD.test(t) || new RegExp(`\\b${HUE}\\b`, "i").test(t) || (!/\d/.test(t) && rows[0].leaves[k].closest("button, [role=button]")) || /^[-+\u2212]|[()[\]:;,\u2013\u2014]| - /.test(A_DATE.test(t) || A_TIME.test(t) || A_NUMBER.test(t) ? "" : t) || DATED.test(t))) return null;
        // "April 11 full", "April 18 open": a word that all of one color have, and none of the other.
        const sides = [true, false].map((on) => mine.filter((_, i) => Boolean(flags[i]) === on).map(words));
        if (sides.some((side, i) => side.length > 1 && side[0].some((w) => side.every((t) => t.includes(w)) && !sides[1 - i].some((t) => t.includes(w))))) return null;
        // "Red means hot", over "Hot tap": the row says it.
        if (rows.some((r, i) => flags[i] && words(readable(r.row)).some((w) => means.includes(w)))) return null;
        // One column in one color: a weekend.
        if (rows[0].column !== undefined && [...new Set(rows.map((r) => r.column))].every((c) => new Set(flags.filter((_, i) => rows[i].column === c)).size === 1)) return null;
        const values = mine.map(valueOf), numbers = (kinds[2] || (!kinds[0] && !kinds[1])) && !(named && !limit && mine.every((t) => /^\p{L}/u.test(t))) && values.every((v) => v !== null);
        if (numbers && !scattered(values, flags)) return null;
        if (!named && (!kinds.some(Boolean) || rows.length < 4 || (!numbers && turns(flags) < 3))) return null;
        if (named && limit && !numbers && kinds.some(Boolean) && turns(flags) < 3) return null;
        // Every other text that varies is shown to say nothing of it: the same in a row with the color and in one without, or a number the color does not follow.
        const head = rows[0].row.localName === "tr" && headRow(rows[0].row.closest("table"));
        let names = 0;
        for (let j = 0; j < width; j++) {
          const other = texts[j];
          if (j === k || new Set(other).size === 1 || (head && WHOSE.test(titleIn(head, rows[0].leaves[j])))) continue;
          if ((kinds.some(Boolean) || limit || other.some((t) => A_DATE.test(t) || A_TIME.test(t))) && other.some((t) => /\d/.test(t))) return null;
          if (kinds.some(Boolean) && !names++ && new Set(other).size === other.length && other.every((t) => words(t).length <= 3 && !STATE_WORD.test(t))) continue;
          if (other.some((t, i) => other.some((u, n) => t === u && flags[i] !== flags[n]))) continue;
          const v = other.map(valueOf);
          if (!names++ && v.every((x) => x !== null) && scattered(v, flags)) continue;
          return null;
        }
        if (new Set(rows.map(toldBy)).size > 1 || new Set(rows.map((r) => shape(r.row).said)).size > 1 || rows.some((r) => !seen(r.row))) return null;
        // The first and the last row may go without a line or be rounder: they are held to it only where the rows between are of one color.
        const inner = rows.slice(1, -1), judged = new Set(inner.map((r) => flags[rows.indexOf(r)])).size > 1 ? inner : rows;
        if (judged.some((r) => !sameButColor(judged[0].row, r.row))) return null;
        return rows[flags.findIndex(Boolean)].leaves[k];
      }
      return null;
    };
    /** The colors a text is drawn in and on, up to its row. */
    const colorsOf = (leaf, row) => {
      const found = [cs(leaf).color];
      for (let a = leaf; a; a = a.parentElement) { const s = cs(a); found.push(s.backgroundColor); if (parseFloat(s.borderTopWidth) > 0) found.push(s.borderTopColor); if (a === row) break; }
      return found;
    };
    const painted = new Set(), ENOUGH = 20; // lists reported: past this the page has been told
    for (const el of all) {
      if (painted.size >= ENOUGH) break;
      const own = ownText(el);
      if (!own || own.length > 300 || !new RegExp(`\\b${HUE}\\b`, "i").test(own) || el.closest("svg, pre, code, blockquote, button, a, [contenteditable]") || !seen(el)) continue;
      for (const sentence of readable(el).split(/(?<=[.!?;,]) (?:and |while )?/)) {
        const two = new Set(own.toLowerCase().match(new RegExp(`\\b${HUE}\\b`, "g"))).size > 1;
        const name = [...BY_COLOR, ...(two ? [PAIRED] : [])].map((re) => re.exec(sentence)?.[1]).find(Boolean)?.toLowerCase();
        if (!name) continue;
        const means = words(sentence.slice(sentence.toLowerCase().indexOf(name) + name.length)).filter((w) => w.length > 2);
        for (let scope = el.parentElement, i = 0; scope && i < 3; scope = scope.parentElement, i++) {
          const lists = [scope, ...scope.querySelectorAll("*")].filter((e) => e.childElementCount > 2 || e.localName === "table").filter((e) => !e.contains(el) && !e.closest("svg, tr, pre, code") && !painted.has(e));
          let hit = null;
          for (const list of lists.slice(0, 60)) {
            const rows = rowsIn(list), leaf = rows && byColorAlone(rows, (l, r) => colorsOf(l, r).some((c) => isHue(c, name)), { named: true, limit: BY_DATE.test(sentence), means });
            if (!leaf) continue;
            hit = list;
            painted.add(list);
            add("color-alone", leaf, `${quote(sentence)}: ${name} is all that tells ${quote(readable(leaf))} from the ones beside it. Say it in a word or a sign too`);
            break;
          }
          if (hit || scope.matches("section, article, main, body, form")) break;
        }
      }
    }
    // With no sentence: dates, times or bare numbers in a list, some in the positive color and the others in the negative one, and nothing that says why.
    for (const list of all) {
      if (painted.size >= ENOUGH) break;
      if (list.childElementCount < 3 && list.localName !== "table" || painted.has(list) || list.closest("svg, nav, pre, code, [contenteditable]") || /^t(body|r|head|foot)$/.test(list.localName)) continue;
      const first = list.localName === "table" ? [...list.rows].find((r) => r.querySelector("td")) : list.children[0];
      if (!first || first.textContent.length > 200 || ![first, ...first.querySelectorAll("*")].some((e) => { const t = ownText(e); return t.length < 25 && /\d/.test(t) && colorsOf(e, first).some((c) => roleOf(c, e)); })) continue;
      const rows = rowsIn(list), role = (l, r) => colorsOf(l, r).map((c) => roleOf(c, l)).find((x) => x === "positive" || x === "negative");
      const leaf = rows && byColorAlone(rows, (l, r) => (role(l, r) ? role(l, r) === "negative" : null), { named: false });
      if (!leaf || new Set(rows.map((r) => r.leaves.map((l) => role(l, r.row)).filter(Boolean).length)).size > 1) continue;
      painted.add(list);
      add("color-alone", leaf, `${quote(readable(leaf))} and the ones beside it are told apart by the positive and the negative color alone. Say it in a word or a sign too`);
    }

    // ---------- movement for someone who asked for less
    if (win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frames = keyframes(doc);
      for (const el of all)
        for (const pseudo of [null, "::before", "::after"]) {
          const s = cs(el, pseudo);
          if (!s.animationName || s.animationName === "none" || !seen(el.parentElement)) continue;
          if (pseudo && (!s.content || s.content === "none" || s.content === "normal")) continue;
          const long = s.animationDuration.split(",").map((d) => parseFloat(d) / (/ms\s*$/.test(d) ? 1000 : 1));
          s.animationName.split(",").map((n) => n.trim()).forEach((n, i) => {
            // Under a hundredth of a second nobody sees it move: the usual reset sets 0.01ms, so that its end event still comes.
            if (long[i % long.length] >= 0.01 && frames.get(n)) add("reduced-motion", el, `${pseudo || ""} the animation ${n} moves by ${frames.get(n)} under reduced motion`.trim());
          });
        }
    }

    // One mistake repeated down a list is one finding with a count.
    const merged = new Map();
    for (const f of out) {
      const key = `${f.check} ${f.selector} ${f.check === "dead-link" || f.check === "hidden-label" || f.check === "number-align" ? f.detail : ""}`;
      if (merged.has(key)) merged.get(key).count++;
      else merged.set(key, { ...f, count: 1 });
    }
    return [...merged.values()].map(({ count, ...f }) => (count > 1 ? { ...f, detail: `${f.detail} (${count} times)` } : f));
  }

  // ---------- amounts and sums
  /** A plain amount as { v, half, unit }, `half` being half a unit of the precision shown and `unit` a money sign or none. "Free" is 0 of any money. Null for a range, "~20", "1.2k", "($50)", "8 h", "12%". */
  function amount(text) {
    const t = squash(text).replace(/^\u2212|^\u2013(?=\S)/, "-");
    if (/^free$/i.test(t)) return { v: 0, half: 0, unit: "$" };
    const m = /^(-)?((?:[A-Z]{1,2})?[$€£¥₹])?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?: ?(€))?$/.exec(t);
    if (!m || (m[2] && m[5])) return null;
    const v = Number(`${m[3].replace(/,/g, "")}.${m[4] || 0}`);
    return { v: m[1] ? -v : v, half: m[4] ? 0.5 * 10 ** -m[4].length : 0.5, unit: m[2] || m[5] || "" };
  }
  /** A table by row and column with its merged cells laid out: `at[c]` is { cell, end, above }, `above` where the cell began in an earlier row. */
  function grid(table) {
    const held = [], lines = [], heads = [];
    for (const tr of table.rows) {
      const at = [];
      held.forEach((h, c) => { if (h && h.left > 0) { at[c] = { cell: h.cell, end: h.end, above: true }; h.left--; } });
      let c = 0;
      for (const cell of tr.cells) {
        while (at[c]) c++;
        const end = c + cell.colSpan - 1;
        for (let k = c; k <= end; k++) { at[k] = { cell, end }; if (cell.rowSpan > 1) held[k] = { cell, end, left: cell.rowSpan - 1 }; }
        c = end + 1;
      }
      (tr.parentElement.localName === "thead" || (!tr.querySelector("td") && !lines.length) ? heads : lines).push({ tr, at });
    }
    return { lines, heads };
  }

  /** How many lines the text in `el` is drawn on. */
  function lineCount(el) {
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    const tops = [];
    for (const r of [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0).sort((a, b) => a.top - b.top))
      if (!tops.length || r.top >= tops[tops.length - 1].bottom - 1) tops.push({ bottom: r.bottom });
      else tops[tops.length - 1].bottom = Math.max(tops[tops.length - 1].bottom, Math.min(r.bottom, r.top + r.height));
    return tops.length;
  }

  /** The running text of `el` itself, without the blocks inside it, and how wide it is on each line it is drawn on. */
  function ownLines(el) {
    const doc = el.ownerDocument, walk = doc.createTreeWalker(el, 4), rects = [];
    let text = "";
    while (walk.nextNode()) {
      const node = walk.currentNode;
      let block = node.parentElement;
      while (block !== el && /^(inline|contents)$/.test(doc.defaultView.getComputedStyle(block).display)) block = block.parentElement;
      if (block !== el) continue;
      text += node.nodeValue;
      const range = doc.createRange();
      range.selectNodeContents(node);
      rects.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0));
    }
    const lines = [];
    for (const r of rects.sort((a, b) => a.top - b.top)) {
      const last = lines[lines.length - 1];
      if (!last || r.top >= last.bottom - 1) lines.push({ bottom: r.bottom, left: r.left, right: r.right });
      else Object.assign(last, { left: Math.min(last.left, r.left), right: Math.max(last.right, r.right), bottom: Math.max(last.bottom, Math.min(r.bottom, r.top + r.height)) });
    }
    return { text: squash(text), lines: lines.map((l) => l.right - l.left) };
  }

  /** A solid color as [r, g, b], or null for one this cannot read. */
  function rgb(c) {
    const m = /^rgba?\((\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)(?:,\s*1)?\)$/.exec(c);
    return m && m.slice(1, 4).map(Number);
  }
  /** A color as [r, g, b, alpha], or null for one this cannot read. */
  function paint(c) {
    if (c === "transparent") return [0, 0, 0, 0];
    const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(c), p = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/.exec(c), x = m || p;
    return x && [...x.slice(1, 4).map((v) => Number(v) * (p ? 255 : 1)), x[4] === undefined ? 1 : Number(x[4])];
  }
  /** One color laid over a solid one. */
  function over([r, g, b, a], under) {
    return a === 1 ? [r, g, b] : under && [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  }
  /** Whether two colors are too close to tell apart: next to no contrast, and no hue of its own (a pale blue shows on white). */
  function faint(a, b) {
    const moved = a.map((v, i) => v - b[i]);
    return ratio(a, b) < FAINT && Math.max(...moved) - Math.min(...moved) <= 8 && Math.max(...moved.map(Math.abs)) <= 12;
  }
  /** Whether one color is clearly colored where the other is gray, or the two are of different hues. */
  function ownColor(a, b) {
    const read = (c) => {
      const hi = Math.max(...c), span = hi - Math.min(...c), at = c.indexOf(hi);
      return { span, hue: span ? (60 * (at * 2 + (c[(at + 1) % 3] - c[(at + 2) % 3]) / span) + 360) % 360 : 0 };
    };
    const [x, y] = [read(a), read(b)], turn = Math.abs(x.hue - y.hue);
    return Math.abs(x.span - y.span) >= 40 || (Math.min(x.span, y.span) >= 45 && Math.min(turn, 360 - turn) >= 20);
  }
  /** The contrast of two colors. */
  function ratio(a, b) {
    const lum = (c) => { const [r, g, l] = c.map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * l; };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  /** Where the words in `el` are drawn. Text only: a block inside it is as wide as `el`, wherever its text stands. */
  function textBox(el) {
    const doc = el.ownerDocument, texts = doc.createTreeWalker(el, 4), rs = [];
    while (texts.nextNode()) {
      if (!texts.currentNode.nodeValue.trim()) continue;
      const range = doc.createRange();
      range.selectNodeContents(texts.currentNode);
      if (range.getClientRects) rs.push(...[...range.getClientRects()].filter((r) => r.width > 0));
    }
    return rs.length ? { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)) } : null;
  }

  /**
   * Every style rule that applies now, as { selector, style }: through @media, @layer, @supports, @import and nesting.
   * A sheet of another site cannot be read.
   */
  function* styleRules(doc) {
    const win = doc.defaultView;
    function* walk(rules, outer) {
      for (const r of rules) {
        if (r.styleSheet) { yield* open(r.styleSheet); continue; }
        if (/^@(-webkit-)?keyframes/.test(r.cssText) || (r.media && win.matchMedia && !win.matchMedia(r.media.mediaText).matches)) continue;
        let selector = outer;
        if (r.selectorText !== undefined)
          selector = outer ? split(r.selectorText).map((x) => (x.includes("&") ? x.replaceAll("&", `:is(${outer})`) : `:is(${outer}) ${x}`)).join(", ") : r.selectorText;
        if (r.style && selector) yield { selector, style: r.style };
        if (r.cssRules) yield* walk(r.cssRules, selector);
      }
    }
    function* open(sheet) {
      let rules;
      try { rules = sheet.cssRules; } catch { return; }
      if (rules && !sheet.disabled) yield* walk(rules);
    }
    for (const sheet of doc.styleSheets) yield* open(sheet);
  }

  // Properties that hide a thing, and when each does not.
  const SHOWS = {
    opacity: (v) => parseFloat(v) >= 0.1,
    visibility: (v) => v === "visible" || v === "",
    display: (v) => v !== "none",
    "clip-path": (v) => !/inset\(\s*(50|100)%/.test(v),
  };
  /** Rules that show something on hover: the elements they show, by which properties, and the selectors that show the same on focus. */
  function hoverReveals(doc) {
    const reveals = [], focus = [];
    // The state taken out of the selector leaves the elements it is about. An escaped colon is part of a class name.
    const HOVER = /(?<!\\):hover\b/, FOCUS = /(?<!\\):focus(-visible|-within)?\b/;
    const without = (sel) => sel.replace(/(?<!\\):(hover|focus-visible|focus-within|focus)\b/g, ":is(*)");
    for (const { selector, style } of styleRules(doc)) {
      if (!/:hover|:focus/.test(selector)) continue;
      const shows = Object.keys(SHOWS).filter((p) => { const v = style.getPropertyValue(p); return v && SHOWS[p](v); });
      if (!shows.length) continue;
      for (const sel of split(selector)) {
        if (FOCUS.test(sel)) focus.push(without(sel));
        else if (HOVER.test(sel) && !/:not\([^)]*:hover/.test(sel)) reveals.push({ target: without(sel), shows });
      }
    }
    return reveals.map((r) => ({ ...r, focus }));
  }
  function split(selectors) {
    const parts = [""];
    let depth = 0;
    for (const ch of selectors) {
      if (ch === "(" || ch === "[") depth++;
      if (ch === ")" || ch === "]") depth--;
      if (ch === "," && !depth) parts.push("");
      else parts[parts.length - 1] += ch;
    }
    return parts.map((p) => p.trim());
  }

  /** Keyframes that move or scale, by name: which property they move. */
  function keyframes(doc) {
    const out = new Map();
    const MOVES = ["transform", "translate", "scale", "rotate", "top", "right", "bottom", "left", "margin-top", "margin-left", "width", "height"];
    const walk = (rules) => {
      for (const r of rules) {
        if (r.media && !r.styleSheet && doc.defaultView.matchMedia && !doc.defaultView.matchMedia(r.media.mediaText).matches) continue;
        if (/^@(-webkit-)?keyframes/.test(r.cssText) && r.name) {
          const moved = MOVES.find((p) => {
            // The same value in every frame holds a thing in its place while it fades.
            const at = [...r.cssRules].map((k) => k.style.getPropertyValue(p));
            return at.some((v) => v && v !== "none") && !(at.length > 1 && at.every((v) => v === at[0]));
          });
          out.set(r.name, moved);
        } else if (r.styleSheet) open(r.styleSheet);
        else if (r.cssRules) walk(r.cssRules);
      }
    };
    const open = (sheet) => { try { walk(sheet.cssRules); } catch { /* another site's sheet */ } };
    for (const sheet of doc.styleSheets) open(sheet);
    return out;
  }

  orreryScreen.CHECKS = CHECKS;
  orreryScreen.selector = (el) => {
    const parts = [];
    for (let e = el, i = 0; e && e.nodeType === 1 && i < 3; e = e.parentElement, i++) {
      // Not an id a library made up (React's useId): it names nothing to a reader and changes between builds.
      if (e.id && !/_r_|:r|«|radix/.test(e.id)) { parts.unshift(`${e.localName}#${e.id}`); break; }
      const cl = (e.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 2);
      parts.unshift([e.localName, ...cl].join("."));
      if (e.localName === "body") break;
    }
    return parts.join(" > ");
  };
  globalThis.orreryScreen = orreryScreen;
})();
