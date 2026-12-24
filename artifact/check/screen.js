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
    "number-align",
    "number-clash",
    "total-off",
    "left-off",
    "share-off",
    "figure-off",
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
  const MANY = 200; // options: past this a list is data, and comparing every one of them takes too long
  const SAME_INK = 1.5; // text colors this close count as one, where the mark beside them is too faint to see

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
    const headRow = (table) => table.tHead?.rows[table.tHead.rows.length - 1] ?? [...table.rows].find((r) => !r.querySelector("td"));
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

    // A list whose rows differ in a status color and never say what it means. One dot beside a name may only decorate it; a green one, a red
    // one and a green one down a list of names are saying something.
    const MARK_MAX = 32; // px: an icon; a bar may be as long as its row is high
    // Words that say how a thing is, wherever they stand in a row; and words that do only as all of a short text ("Low", "Up", "New").
    const SAYS = new RegExp(
      "\\b(ok(ay)?|online|offline|idle|busy|away|late|overdue|on (time|track|hold)|off track|at risk|behind|ahead|due (in|on|by|now|soon|today|tomorrow|yesterday|\\d+|[a-z]{3,9} \\d+)|(un)?healthy|critical|urgent|severe|errors?|fail\\w*|warnings?|problems?|issues?|outages?|broken?|ready|pending|waiting|running|missing|syncing|updating|processing|closing|expir\\w+|passing|working|(in)?active|done|(in)?complete|(un)?paid|sent|lost|gone|stuck|(un)?available|in stock|out of|sold out|again|soon|still|until|since|no|not|never|cannot|\\w+n['\\u2019]t|without|needs|must|up to date|today|tomorrow|yesterday)\\b" +
      // "Connected", "Synced", "Expired", but not "Shared drive" or "Feed".
      "|\\b(?!(shared|based|used|assigned|located|embedded|advanced|unlimited|united|hundred|related|dedicated|combined|limited)\\b)[a-z]{2,}[^e\\W]ed\\b", "i");
    const WHOLE = /^(is |very |too )?(up|down|on|off|in|out|now|live|new|old|low|high|medium|normal|moderate|good|bad|poor|fair|great|full|empty|slow|fast|safe|unsafe|clear|open|closed|shut|stable|steady|yes|pass|won|weak|strong|fresh|stale|gains?|loss|losses|wins?)$/i;
    const listed = new Set(), markOf = new Map(), resolved = new Map();
    for (const el of all) {
      if ((el.namespaceURI === "http://www.w3.org/2000/svg" && el.localName !== "svg") || reported.has(el) || !statusMark(el)) continue;
      // The rows: the first boxes on the way up that have two or more like them, each with a mark of its own.
      let row = el, rows = [];
      for (let i = 0; i < 6 && rows.length < 3 && row.parentElement && !row.matches("body, main"); i++) {
        if (i) row = row.parentElement;
        rows = row.parentElement ? [...row.parentElement.children].filter((r) => r.localName === row.localName && seen(r) && marksIn(r).length) : [];
      }
      const list = row.parentElement;
      if (rows.length < 3 || !list || listed.has(list)) continue;
      listed.add(list);
      if (wordless(list, rows)) add("status-dot", el, `${rows.length} rows are told apart by a ${[...new Set(rows.map((r) => marksIn(r)[0].role))].join(" or ")} mark, and no row says what it means: the color alone carries the status`);
    }
    /** The status color of a small mark with no words: a dot, a bar, a swatch, an icon, a dot typed as a character or drawn by ::before. Null for anything else. */
    function statusMark(el) {
      if (!markOf.has(el)) markOf.set(el, findMark(el));
      return markOf.get(el);
    }
    function findMark(el) {
      if (!seen(el) || el.matches("input, button, progress, meter, [role=progressbar], [role=meter], [role=slider], [role=switch]")) return null;
      if (/^[\u25cf\u2022\u25a0\u25c6\u2b24\u25c9]$/.test(ownText(el)) && !el.children.length) return roleOf(cs(el).color, el);
      const r = box(el);
      if (!readable(el) && r.width >= 3 && r.height >= 3 && ((r.width <= MARK_MAX && r.height <= MARK_MAX) || (r.width <= 8 && r.height <= 96))) {
        if (el.localName === "svg") return [el, ...el.querySelectorAll("*")].flatMap((e) => [cs(e).fill, cs(e).stroke]).map((c) => roleOf(c, el)).find(Boolean) || null;
        return el.children.length ? null : roleOf(cs(el).backgroundColor, el);
      }
      for (const pseudo of ["::before", "::after"]) {
        const s = cs(el, pseudo), [w, h] = [parseFloat(s.width), parseFloat(s.height)];
        if (/^(""|'')$/.test(s.content) && s.display !== "none" && w >= 3 && h >= 3 && w <= DOT_MAX && h <= DOT_MAX) return roleOf(s.backgroundColor, el);
      }
      return null;
    }
    function roleOf(color, el) {
      return clear(color) ? null : ["positive", "negative", "caution"].find((r) => {
        const value = cs(el).getPropertyValue(`--${r}`).trim();
        if (value && !resolved.has(value)) resolved.set(value, resolve(el, `var(--${r})`));
        return value && resolved.get(value) === color;
      }) || null;
    }
    function marksIn(row) {
      return [row, ...row.querySelectorAll("*")].filter((e) => e.localName === "svg" || !e.closest("svg")).map((e) => ({ el: e, role: statusMark(e) })).filter((m) => m.role);
    }
    /**
     * Whether nothing but the color tells the rows apart. Silent on any doubt: fewer than two status colors, no color twice (that is a legend),
     * another hue among the marks (categories), icons with other drawings, a state in the words of a row, a word or a drawing that every row of
     * one color has and no other row (whatever language it is in), numbers that part the colors, a key or a color's name elsewhere on the page.
     */
    function wordless(list, rows) {
      const every = (r) => [r, ...r.querySelectorAll("*")].filter((e) => !/^(style|script|template)$/.test(e.localName)).map((e) => `${e.getAttribute("aria-label") || ""} ${ownText(e)}`).join(" ");
      const read = rows.map((r) => ({ r, marks: marksIn(r), text: readable(r), told: squash(every(r)), leaves: [r, ...r.querySelectorAll("*")].filter((e) => ownText(e) && seen(e)).map(ownText) }));
      const role = (x) => x.marks[0].role, roles = [...new Set(read.map(role))], of = (c) => read.filter((x) => role(x) === c);
      if (roles.length < 2 || !roles.some((c) => of(c).length > 1) || read.some((x) => x.marks.length > 1 || !/\p{L}{2,}/u.test(x.text) || words(x.text).length > 16)) return false;
      if (list.closest("figure, svg, nav, [role=img], [class*=legend i], [class*=chart i], [class*=calendar i], [contenteditable]")) return false;
      // A dot laid over a picture of a person is their presence; a mark with a name of its own is judged above.
      if (read.some(({ marks: [{ el }] }) => /absolute|fixed/.test(cs(el).position) || el.querySelector("title"))) return false;
      if (read.some(({ r, marks: [{ el }] }) => { const e = el.closest("[aria-label], [title]"); return e && r.contains(e); })) return false;
      if (read[0].marks[0].el.localName === "svg" && new Set(read.map((x) => x.marks[0].el.innerHTML)).size > 1) return false;
      const others = [...list.children].flatMap((r) => [...r.querySelectorAll("*")]).filter((e) => seen(e) && !readable(e) && !e.children.length && box(e).width <= DOT_MAX && box(e).height <= DOT_MAX && !statusMark(e)).map((e) => paint(cs(e).backgroundColor)).filter((c) => c && c[3]);
      if (others.some((c) => Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3)) >= 40)) return false;
      // Words that every row has ("Open", "Manage") say nothing about one of them. What a screen reader is told counts here: it is somewhere.
      const all = read.map((x) => new Set(words(x.told))), common = [...all[0]].filter((w) => all.every((set) => set.has(w)));
      const own = (t) => squash(t).split(" ").filter((w) => !common.includes(words(w)[0])).join(" ");
      if (read.some((x) => SAYS.test(own(x.told)) || x.leaves.some((t) => WHOLE.test(own(t))) || x.leaves.some((t) => /^[-+\u2212]\s?[$€£]?\d/.test(t)))) return false;
      const table = list.closest("table"), head = table && headRow(table);
      if (head && /\b(due|expir\w*|deadline|age|level|status|state|health|priority|severity|result|condition|outcome|type|category)\b/i.test(readable(head))) return false;
      // An agenda, dates the color may be about, lengths of time in other units; a grade, a check or an arrow typed as a character.
      const UNIT = /\b\d+ ?(s|sec|min|h|hours?|days?|weeks?|months?|years?|minutes?|seconds?)\b/i;
      if ([/\b\d{1,2}[:.]\d\d\b/, /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d|\d\.? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\b\d{4}-\d\d-\d\d\b/i].some((when) => read.every((x) => when.test(x.text)))) return false;
      if (read.every((x) => UNIT.test(x.text)) && new Set(read.map((x) => UNIT.exec(x.text)[1].toLowerCase().replace(/s$/, ""))).size > 1) return false;
      if (read.some((x) => x.leaves.some((t) => /^[A-F][+\-\u2212]?$/.test(t) || /[\u2713\u2714\u2717\u2718\u00d7\u26a0\u25b2\u25bc\u2190-\u2193]/.test(t)))) return false;
      const named = list.closest("section, article, aside, [aria-label], [aria-labelledby]") || list.parentElement;
      if (/\b(labels?|tags?|categor\w+|calendars?|legend|key|colou?rs?)\b/i.test([list, named].map((e) => `${e.getAttribute("aria-label") || ""} ${byIds(e.getAttribute("aria-labelledby")).map(readable).join(" ")}`).join(" ") + ` ${[...named.querySelectorAll("h1, h2, h3, h4, legend, caption")].map(readable)[0] || ""}`)) return false;
      const has = (x) => new Set([...words(x.text).filter((w) => /\p{L}{2,}/u.test(w) && !/^(the|and|for|of|to|in|a|an|at|by|with)$/.test(w)), ...[...x.r.querySelectorAll("svg, img")].filter((e) => !x.marks.some((m) => m.el === e || m.el.contains(e))).map((e) => e.innerHTML || e.getAttribute("src"))]);
      if (roles.some((c) => of(c).length > 1 && [...has(of(c)[0])].some((w) => read.every((x) => has(x).has(w) === (role(x) === c))))) return false;
      // "Room 12" among other rooms is a name and not a measure.
      const measured = (x) => x.leaves.filter((t) => !(/^\p{L}+[ #_-]*\d+$/u.test(t) && common.includes(words(t)[0]))).join(" ");
      const nums = read.map((x) => (measured(x).match(/\d[\d,]*(\.\d+)?/g) || []).map((n) => Number(n.replace(/,/g, ""))));
      for (let k = 0; nums.every((n) => n.length > k); k++) {
        const span = roles.map((c) => read.map((x, i) => (role(x) === c ? nums[i][k] : null)).filter((n) => n !== null)).map((n) => [Math.min(...n), Math.max(...n)]).sort((a, b) => a[0] - b[0]);
        if (span.every((v, i) => !i || v[0] > span[i - 1][1])) return false;
      }
      // A key: the same color beside a word or two somewhere else, or a sentence that names the colors.
      if (/\b(green|red|amber|yellow|orange)\b/i.test(readable(doc.body))) return false;
      return !marksBeside(list).some((m) => roles.includes(m.role) && words(beside(m.el)).length > 0 && words(beside(m.el)).length <= 4);
    }
    function beside(el) {
      return /\p{L}/u.test(readable(el)) ? readable(el) : readable(el.parentElement);
    }
    function marksBeside(list) {
      return all.filter((e) => !list.contains(e) && !e.contains(list) && (e.localName === "svg" || !e.closest("svg"))).map((el) => ({ el, role: statusMark(el) })).filter((m) => m.role);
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
    const GOOD_WORD = new RegExp(`^(?:${THING}(?:passed|passing|delivered|approved|succeeded)|paid|completed?|done|healthy|success|successful|resolved|on time|on track|up to date|(?:is )?(?:with)?in (?:the |its |your )?(?:budget|limits?|quota|range)|within (?:the |its |your )?(?:target|plan|allowance)|on (?:budget|target)|(?:[$€£]?\\d[\\d,.]*%? )?under (?:the |its |your )?budget|(?:target|goal) (?:met|reached|hit)|(?:meets|met|hit) (?:the |its |your )?(?:target|goal))$`);
    const BAD_WORD = new RegExp(`^(?:${THING}(?:failed|failing|declined|rejected)|[1-9]\\d* (?:errors?|failed|overdue)|errors?|overdue|past due|unpaid|not paid|expired|critical|outage|(?:is |[$€£]?\\d[\\d,.]*%? )?(?:over|above|exceeds|exceeded|past) (?:the |its |your )?(?:budget|limits?|allowance)(?: by [$€£]?\\d[\\d,.]*%?)?|(?:budget|limits?|quota|allowance) exceeded|out of range|off (?:track|target)|(?:target|goal) missed|missed (?:the |its |your )?(?:target|goal))$`);
    // Over the budget is good news for what comes in.
    const EARNED = /\b(revenue|sales|income|donations?|earnings|profit|bookings|sign-?ups|raised|pledged)\b/i;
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
      if (says && /budget|limit|quota|target|goal|plan|allowance|range/i.test(readable(el)) && EARNED.test(nearText(el))) says = null;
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

    // A change in the color of its opposite: "+8" late returns in green, revenue "-4%" in green. The label has to be the name of the thing and
    // nothing more, from these lists: "Errors fixed", "Refunds avoided" and "Crash-free sessions" are other things, and a name on neither list
    // (costs, returns, visits) can go either way.
    const COUNTS = "(?:returns|payments|calls|orders|jobs|builds|log-?ins|deliveries|shipments|arrivals|invoices|bills|tasks|tickets|tools|items|loans|books|visits|appointments|bookings|requests|uploads|tests|checks|runs|deploys|deployments|deadlines|carts|checkouts|parcels|packages|emails|messages|customers|members|users|accounts|subscriptions|days|shifts|trains|flights|trips|pickups|doses|classes|syncs|imports|charges|transactions|reports|milestones|projects|units|goods)";
    const WHICH = "(?:(?:total|new|open|all|average|avg\\.?|median|mean|typical|daily|weekly|monthly|yearly|annual|quarterly|overall|net|gross|peak|longest|customer|user|member|guest|patient|support|server|page|app|api|site|web|website|network|checkout|payment|delivery|shipping|order|build|login|data|sync|import|subscriber|revenue|reported|serious|production|desk|phone|p\\d\\d|unique|recurring|online) ){0,3}";
    const WHEN = "(?:,? (?:\\d+th percentile|p\\d\\d))?(?:,? (?:(?:vs\\.?|versus|compared (?:to|with)|than|since|over|in|on|from|for|per|a) (?:the |a )?)?(?:(?:last|this|previous|prior|past) )?(?:\\d+ )?(?:year|quarter|month|week|weekend|day|night|hour|today|yesterday|days|weeks|months|q[1-4]|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\\d{4})(?: ago)?){0,2}";
    const WORSE = new RegExp(`^${WHICH}(?:${COUNTS} (?:late|overdue|missed|failed|abandoned|dropped|unpaid|broken|damaged|cancell?ed|delayed|unresolved|unanswered|lost)|(?:late|overdue|missed|failed|abandoned|dropped|unpaid|past due|broken|damaged|cancell?ed|delayed|disputed|bounced|unresolved|unanswered|lost) ${COUNTS}|lost (?:revenue|sales)|(?:errors|bugs|crashes|incidents|outages|injuries|accidents|failures|defects|complaints|no-shows) (?:reported|logged|raised|recorded)|complaints received|errors?|bugs|mistakes|crashes|complaints|refunds|refund requests|cancell?ations|chargebacks|disputes|no-shows|outages|incidents|downtime|churn|unsubscribes|defects|failures|timeouts|delays|overdue|injuries|accidents|breakages|error count|(?:error|failure|churn|bounce|crash|refund|cancell?ation|abandonment|cart abandonment|defect|no-show|complaint|unsubscribe) rate|(?:wait|waiting|response|load|loading|queue|handling|resolution|turnaround) times?|wait|time to (?:first (?:response|reply|byte)|resolution|resolve|respond|reply)|latency)${WHEN}$`, "i");
    const BETTER = new RegExp(`^${WHICH}(?:revenue|sales|profit|net income|mrr|arr|sign-?ups|donations|subscribers|followers|retention|uptime|active (?:users|members|subscribers|customers)|(?:new )?(?:customers|members|subscribers)|on-time (?:returns|deliveries|arrivals|payments)|(?:conversion|retention|renewal|success|on-time|pass) rate|(?:customer|guest|patient) satisfaction|nps|net promoter score)${WHEN}$`, "i");
    // The change itself, whole: "+8", "-4.2%", "\u25b2 12 ms", "Up 8", "up 12% from last month". A bare number says no direction.
    const AMOUNT = "[$€£¥]?\\s?\\d[\\d,.]*\\s?(?:%|[kmb]|ms|s|sec|min|h|pts?|pp|points?|days?|hours?|minutes?|seconds?)?";
    const CHANGE = new RegExp(`^(?:([+\\u2191\\u25b2\\u2197]|up(?: by)?)|([-\\u2212\\u2013\\u2193\\u25bc\\u2198]|down(?: by)?))\\s?[+\\-\\u2212]?${AMOUNT}(?: ${COUNTS})?${WHEN}$`, "i");
    const MORE = new RegExp(`^(?:${AMOUNT} )(more|fewer|less) (.+)$`, "i");
    // Words that turn it round: "12% faster", "8 fewer", "3 below target".
    const TURNED = /\b(better|worse|faster|slower|quicker|shorter|longer|improv\w*|sav(ed|ings?)|reduc\w*|fewer|less|below|under|within|left|remaining|ahead|behind|goal|target|budget|limit|avoided|prevented|resolved|fixed|recovered)\b/i;
    const kindOf = (t) => { const x = squash(t).replace(/[:.]$/, ""); return WORSE.test(x) ? "bad" : BETTER.test(x) ? "good" : null; };
    const THAN = new RegExp(`^${AMOUNT} (?:(more|higher)|(?:fewer|less|lower))(?: than)?${WHEN}$`, "i");
    const rises = (t) => { const x = squash(t).replace(/^\((.*)\)$/, "$1"), m = CHANGE.exec(x) || THAN.exec(x); return m ? (m[1] ? "up" : "down") : null; };
    /** What the change in `el` is a change of: "good" when more of it is good, "bad" when more is bad, null when its label is not on a list. */
    const changeOf = (el) => {
      const names = (box) => [box, ...box.querySelectorAll("*")].filter((e) => !el.contains(e) && ownText(e) && seen(e)).map((e) => (e.contains(el) ? ownText(e) : readable(e)));
      const verdictOf = (texts) => { const kinds = new Set(texts.map(kindOf).filter(Boolean)); return kinds.size === 1 && !texts.some((t) => TURNED.test(t)) ? [...kinds][0] : null; };
      const cell = el.closest("td, th, [role=cell], [role=gridcell]");
      for (let a = el.parentElement, i = 0; a && i < 6 && !a.matches("body, main, tr, table, [role=row]"); i++, a = a.parentElement) {
        // Two changes in one box: which label is whose cannot be told.
        if (words(readable(a)).length > 20 || [...a.querySelectorAll("*")].some((e) => e !== el && !e.contains(el) && !el.contains(e) && rises(readable(e)))) return null;
        const texts = names(a);
        if (a.localName === "dd" && a.previousElementSibling?.localName === "dt") texts.push(readable(a.previousElementSibling));
        if (texts.some(kindOf)) return verdictOf(texts);
        if (a === cell) break;
      }
      if (!cell || cell.localName !== "td") return null;
      const first = cell.parentElement.cells[0];
      return verdictOf([first !== cell ? readable(first) : "", columnTitle(cell)]);
    };
    // Red is a rise where stocks are read that way.
    if (!/^(zh|ja|ko)\b/i.test(root.lang))
      for (const el of all) {
        if (!ownText(el) || el.closest(`pre, code, del, ins, s, ${CONTROLS}`) || !seen(el)) continue;
        const text = readable(el), said = MORE.exec(text), more = said && kindOf(said[2]) ? said : null, way = more ? (more[1].toLowerCase() === "more" ? "up" : "down") : rises(text);
        // Nothing changed; or money that moved: a refund of $40 is good news to the one who gets it.
        if (!way || !/[1-9]/.test(text)) continue;
        const s = cs(el), role = ["positive", "negative"].find((r) => { const c = s.getPropertyValue(`--${r}`).trim() && resolve(el, `var(--${r})`); return c && (s.color === c || s.backgroundColor === c); });
        if (!role) continue;
        const kind = more ? kindOf(more[2]) : changeOf(el);
        if (!kind || (kind === "bad" && /[$€£¥]/.test(text)) || ((way === "up") === (kind === "good")) === (role === "positive")) continue;
        add("status-swap", el, `${quote(text)} is a ${way === "up" ? "rise" : "fall"} in something ${kind === "good" ? "good" : "bad"}, and is drawn in the ${role} color`);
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
        if (!head || !seen(table) || table.rows.length > 200) continue;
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
    // The words that say how a number may be read are English, so another language is left alone.
    const english = /^(en\b|$)/i.test(squash(root.getAttribute("lang")));
    /** What a cell or a value says as an amount: the cents a design sets smaller belong to the number before them. */
    const figureText = (el) => readable(el).replace(/(\d) ([.,]\d)/g, "$1$2").replace(/([$€£¥(+-]) (?=[\d$€£¥(])/g, "$1").replace(/(\d) \)/g, "$1)");
    const show = (n, unit) => unit === "h:m" ? `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}` : `${n < 0 ? "-" : ""}${/^[^\p{L}%]+$/u.test(unit) ? unit : ""}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: /^[^\p{L}%]+$/u.test(unit) && !Number.isInteger(Math.round(n * 100) / 100) ? 2 : 0 })}${unit === "%" ? "%" : ""}`;
    // A list that shows a part of what its total counts says so in its name, or nearby. "Five more loans a week" in the text does not.
    const PART_LIST = /\b(top|latest|recent|newest|largest|biggest|highest|selected|sample|examples?|popular|leading|(first|last|most) (\d+|two|three|four|five|six|eight|ten|few))\b/i;
    const PART_NOTE = /\b(showing|(top|latest|largest|biggest|highest|most recent) (\d+|two|three|four|five|six|eight|ten|few)|(first|last) \S+ (rows|items|entries|results|orders|invoices|payments|transactions|lines|records)|\d+\s*[-\u2013]\s*\d+ of [\d,]+|(rows|items|results|\d+) per page|and [\d,]+ (more|others?)|not (shown|listed)|among others)\b|\+ ?[\d,]+ (more|others?)\b/i;
    const PART_BUTTON = /^((show|view|see|load|browse) (\S+ )*(all|more|full|rest|\d+)\b.*|\d+ more)$/i;
    const TWICE_NOTE = /\b(do|does|may|might|will)( not|n't) (always )?(add up|sum|total)\b(?![^.]*round)|\boverlap\w*|\b(in|to|under|choose|pick|have|use) more than one\b|\bcounted (once|twice|in each)\b|\bmultiple (answers|choices)\b|\bselect all\b/i;
    const ROUND_NOTE = /\brounding\b|\brounded\b/i;
    /** The part of the page a list stands in: up to the nearest box with a heading in it. */
    const placeOf = (el) => { let a = el.parentElement || el; while (a.parentElement && a !== doc.body && !a.matches("main, dialog, [role=dialog]") && !a.querySelector("h1, h2, h3, h4, h5, h6")) a = a.parentElement; return a; };
    const namesOf = (el) => [el.getAttribute("aria-label"), ...byIds(el.getAttribute("aria-labelledby")).map(readable), el.caption && readable(el.caption), el.closest("figure") && [...el.closest("figure").querySelectorAll("figcaption")].map(readable).join(" "), [...placeOf(el).querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((h) => h.compareDocumentPosition(el) & 4).map(readable).pop()].filter(Boolean).join(" | ");
    const partial = (el, shown) => {
      const at = placeOf(el), names = namesOf(el);
      // "48 orders" over a table of three.
      const said = [...names.replace(/[$€£¥]\s?[\d.,]+/g, "").matchAll(/\b([\d,]+) (?!(?:weeks?|days?|months?|hours?|years?|quarters?|minutes?)\b)\p{L}|\(([\d,]+)\)/gu)].some((m) => Number((m[1] || m[2]).replace(/,/g, "")) > shown);
      return said || PART_LIST.test(names) || PART_NOTE.test(readable(at)) || !!at.querySelector("[aria-label*=pagination i], [class*=pagination i], [class*=pager i]") || [...at.querySelectorAll("button, a, summary")].some((b) => PART_BUTTON.test(readable(b) || squash(b.getAttribute("aria-label"))));
    };
    const inexact = (el) => TWICE_NOTE.test(readable(placeOf(el)));
    const rounded = (el) => ROUND_NOTE.test(readable(placeOf(el)));

    // "Total", "Grand total", "Total due", "March total", "Total for March". Not "Total Wireless", a thing to buy, nor "% of total" or "Total budget".
    const NOT_TOTAL = /%|\b(of (the )?total|shares?|percent(age)?|running|cumulative|average|avg|mean|median|unique|distinct|previous|prior|last|to date|ytd|lifetime|all[- ]time|per|budget(ed)?|target|goal|limit|capacity|remaining|left|available|possible|max(imum)?|min(imum)?|score|rate|change|difference|estimated?|expected|projected|selected|profit|net|savings?|saved|surplus|deficit|margin|gain)\b/;
    const TOTAL_TAIL = /^(due|balance|costs?|spend|spent|amount|price|charges?|charged|payable|payment|to pay|owed|value|bill|fees?|expenses?|income|sales|revenue|usage|hours|time|(due |to pay )?(today|now)|(for|in|this|these|before|after|with|without|incl\w*|excl\w*|ex|inc|across|of|all)\b.*)$/;
    const totalLabel = (s, nouns = []) => {
      const t = squash(s).toLowerCase().replace(/[:.]$/, "");
      if (!t || t.length > 48 || NOT_TOTAL.test(t)) return false;
      if (/^(sum|altogether|in all|all together|together|combined|all combined|everything)$/.test(t)) return true;
      const m = /^(?:[\p{L}\d'\u2019&.-]+ ){0,3}(?:sub|grand)?[- ]?totals?(?:[ ,(]+(.*?)\)?)?$/u.exec(t);
      return !!m && (!m[1] || TOTAL_TAIL.test(m[1]) || /^\d/.test(m[1]) || words(m[1]).every((w) => nouns.includes(stem(w))));
    };
    // Rows that may be taken off instead of added, and rows that may not be in the total at all: a cancelled order, a part named again.
    const TAKEN_OFF = /\b(discounts?|credits?|credited|refund\w*|returns?|returned|coupons?|promo\w*|vouchers?|gift|deposits?|paid|payments?|prepaid|save|saved|savings?|less|minus|deduct\w*|withheld|withholding|withdrawals?|write[- ]?offs?|rebates?|allowances?|adjust\w*|fees?|commissions?|expens\w+|costs?|spen[dt]\w*|outgoing|charge ?backs?|reversals?|reversed|advance|off|loss(es)?|debits?|reimburs\w*|loyalty|points|rewards?|insurance|covered|contribution|subsidy|grant)\b/i;
    const LEFT_OUT = /^[-\u2013\u2014\u2022\u21b3\u2514]|\b(cancel\w*|void(ed)?|refund\w*|drafts?|exclud\w*|optional|waived|declined|rejected|failed|pending|unpaid|disputed|skipped|removed|returned|written off|trial|deferred|includ\w*|incl|inc|of which|thereof|average|avg|median|goal|target|budget|limit|capacity|last|previous|prior|max|min|opening|closing|starting|balance|forecast|planned|estimate\w*|vat|gst|hst|was|original|regular|list price|before|after|monthly|yearly|annual\w*|later|next|from|deposits?|paid|payments?|all|both|overall|whole|total|expired|inactive|unlisted|hidden|on hold|not (counted|billed|charged))\b/i;
    // A count of the open, the closed and the late ones counts the late ones twice.
    const SEEN_TWICE = /\b(late|overdue|at risk|flagged|urgent|new|returning|unassigned|archived|escalated|blocked|snoozed|starred|priority|high|critical|unread|reopened|repeat)\b/i;
    // A line that sums up the lines above it under another name.
    const RESULT = /^(gross|net|operating) (profit|income|margin|sales|revenue|earnings|pay|loss)$|^(ebitda|contribution|profit|taxable income)$/i;
    // Taxes come off what somebody earns, and are added to what somebody buys.
    const PAY = /\b(gross|salary|wages?|pay|payslip|paycheck|payout|earnings|income|revenue|sales)\b/i, OFF_PAY = /\b(tax(es)?|pension|social security|medicare|national insurance|super|union|benefits|health|dental)\b/i;
    // "Today, This week, This month, Total": each holds the one before it.
    const WINDOW = /\b(today|yesterday|this (week|month|quarter|year)|(last|past|previous) (\d+ )?(24 hours|days?|weeks?|months?|quarter|year)|so far|\d+ ?(d|h|days|hours)$)/i;
    // The open ones and the late ones are only some of the total.
    const ONGOING = /^(open|in progress|in review|active|waiting|pending|blocked|to do|late|overdue|online|failed|errors?|ready|queued|running|scheduled)$/i, ENDED = /\b(done|completed?|closed|resolved|passed|finished|merged|shipped|paid|delivered|offline|inactive|accepted)\b/i;
    // Time under a total may be an average that its column does not say.
    const TIME_UNIT = /^(h:m|h|hr|hour|m|min|minute|s|sec|second|day)$/, TIME_SPENT = /\b(hours?|hrs|time|worked|logged|tracked|spent|billed|billable|overtime|minutes|mins|days)\b/i, LEVEL_UNIT = /^(bpm|rpm|mph|kph|fps|dpi|db|ppm|ms|px|pt|k?hz|kwp?|v|w)$/;
    // Columns whose parts do not make their whole: a rate, an average, a price for one, a level, a count of people who are in two rows.
    const NOT_SUMMED = /\/|\b(averages?|avg|mean|median|typical|rates?|ratio|per|each|unit|score|rating|rank|growth|change|delta|diff(erence)?|variance|vs|yoy|mom|trend|margin|max(imum)?|min(imum)?|peak|high(est)?|low(est)?|best|worst|fastest|slowest|longest|shortest|latest|balance|cumulative|running|unique|distinct|active|concurrent|to date|ytd|lifetime|uptime|latency|p\d\d|temp(erature)?|speed|pace|age|conversion|ctr|cpc|cpm|cpa|roas|roi|arpu|aov|yield|frequency|percentile|index|target|goal|odds|level|density|share|weighting|an? (hour|day|night|week|month|quarter|year|person|seat|head|piece|visit|unit)|duration|elapsed|response|wait(ing)? time|time to|hourly|grade|gpa|height|width|depth|size)\b/i;
    const SHARED_OUT = /^(share|%|percent(age)?|portion|split|allocation|weight(ing)?|mix)$|\b(%|percent(age)?|share|portion|part) of (the |all )?(total|whole|budget|spend(ing)?|revenue|sales|cost|time|week|day|traffic|pie|bill|income|portfolio)\b/i;
    const PEOPLE = /\b(users?|visitors?|people|persons?|members?|customers?|accounts?|subscribers?|readers?|clients?|patients?|viewers?|devices?|attendees?|guests?|volunteers?|staff|employees|students?|contacts?|leads?|companies|households?|borrowers?|buyers?|sellers?|players?|teams?|speakers?|respondents?|reach)\b/i;
    const MANY_KINDS = /\b(tags?|labels?|topics?|categor(y|ies)|products?|items?|reasons?|skills?|channels?|sources?|keywords?|features?|genres?|interests?|themes?|types?|allerg\w+)\b/i;
    // Things that are counted one by one, so that their sum is exact. A measured or a money column may be rounded in every row.
    const COUNTED = /\b(qty|quantity|count|sold|staff|people|children|(?!hours|hrs|minutes|mins|seconds|days|costs|expenses|savings|earnings|fees|charges|taxes|calories|carbs|grams|kilos|lit(re|er)s|miles|meters|metres|minutes|tons|tonnes|thousands|millions|points|sales|wages|funds|assets|hectares|acres|kilometers|kilometres|totals|proceeds|receipts|goods|bytes|sis|its)\p{L}{2,}s)$/iu;
    const HOW_MANY = /^(#|no\.?|qty|quantity|units?|nights?|hours?|hrs|days?|seats?|copies|count|pieces|pcs|licen[sc]es|sessions?|tickets?|people|guests?)$/i;
    const TIMES = /\b\d+\s?[x\u00d7](?=\s|$|\d|[$€£¥])|(^|\s)[x\u00d7]\s?\d+\b|\bqty\b|@|\beach\b|\bea\b/i;
    const PERIOD = /^((mon|tue|wed|thu|fri|sat|sun)[a-z]*|(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?( \d{1,4})?|q[1-4]( \d{4})?|(19|20)\d\d|(week|day|month|year|quarter|sprint|w|h) ?\d{1,2})$/i;
    // The ways a row can stand in the sum above a total: added, taken off, not in it.
    const waysOf = ({ text, v, many }, money, pay) => [1, ...(many > 1 ? [many] : []), ...((TAKEN_OFF.test(text) || (pay && OFF_PAY.test(text))) && v > 0 ? [-1] : []), ...(LEFT_OUT.test(text) || (!money && SEEN_TWICE.test(text)) ? [0] : [])];

    /**
     * One total against the rows above it, each { text, value, total }, where `value` is the text of an amount. Returns what the rows come to
     * when no reading of them makes the total, and null when one does or nobody can tell: a value that is not an amount, two units, a
     * rounded number near enough. A total with a gap in its rows can only be too small.
     */
    const offTotal = (rows, total, { exact = false, share = false, lists = false, title = "" } = {}) => {
      if (rows.some((r) => WINDOW.test(r.name))) return null;
      const pay = rows.some((r) => PAY.test(r.text));
      const offs = [];
      for (const mark of ["point", "comma"]) {
        const got = [...rows, total].map((r) => ({ ...r, ...amount(r.value, mark) }));
        if (got.some((r) => r.v === undefined && !r.blank)) continue;
        const all = oneUnit(got);
        if (!all) return null;
        const { rows: vals, unit } = all, sum = vals.pop(), money = /^[^\p{L}%]+$|^(usd|eur|gbp|cad|aud|chf|sek|nok|dkk|inr|jpy|kr)$/iu.test(unit);
        if (sum.blank || (unit === "%") !== share || LEVEL_UNIT.test(unit) || (TIME_UNIT.test(unit) && !lists && !TIME_SPENT.test(title)) || (lists && !money && vals.some((r) => r.v < 0))) return null;
        const whole = !unit && vals.every((r) => r.blank || Number.isInteger(r.v));
        const found = makes(vals.map((r) => ({ ...r, ways: r.total || r.blank ? [1] : waysOf(r, money, pay) })), sum, whole && exact);
        if (!found) return null;
        if (!money && sum.v > found.sum && rows.every((r) => ONGOING.test(r.name) && !ENDED.test(r.name))) return null;
        offs.push({ ...found, unit, v: sum.v, money });
      }
      return offs[0] || null;
    };
    const tellTotal = (el, label, value, off) => add("total-off", el, `${quote(label || "the last row")} says ${quote(value)}, and the rows above it come to ${show(off.sum, off.unit)}`);

    for (const table of doc.querySelectorAll("table")) {
      if (!english || !seen(table) || table.matches("[role=presentation], [role=none]") || table.rows.length > 200 || table.querySelector("td input, td select, td textarea, td table") || Number(table.getAttribute("aria-rowcount") || 0) > table.rows.length || inexact(table)) continue;
      const { lines, heads } = grid(table);
      // A row put away (a filter, a closed group) may be in the total.
      if (lines.some(({ tr }) => !seen(tr))) continue;
      const cols = Math.max(0, ...lines.map((l) => l.at.length));
      const titleOf = (c) => squash([...new Set(heads.map((h) => h.at[c]?.cell).filter(Boolean))].map((e) => e.textContent).join(" ") || lines.map((l) => l.at[c]?.cell).map((e) => e?.getAttribute("data-label") || e?.getAttribute("data-l") || e?.getAttribute("data-title") || e?.getAttribute("data-th") || "").find(Boolean));
      const titles = Array.from({ length: cols }, (_, c) => titleOf(c));
      const nouns = words([...titles, namesOf(table)].join(" ")).map(stem);
      const rows = lines.map(({ tr, at }) => {
        const cells = [...new Set(at.filter(Boolean).map((x) => x.cell))], text = cells.map(readable);
        const isAmount = (t) => ["point", "comma"].some((m) => { const a = amount(t, m); return a && !a.blank && !a.free; });
        const first = cells.findIndex((c) => readable(c)), label = first === -1 ? "" : text[first];
        return { tr, at, label, first, text: text.filter((t) => !isAmount(t)).join(" "), heading: text.filter(Boolean).length < 2 && (cells.length < 2 || !!cells[first]?.matches("th, [colspan]")), foot: tr.parentElement.localName === "tfoot", struck: !!tr.querySelector("del, s"),
          total: !isAmount(label) && (totalLabel(label, nouns) || (tr === lines[lines.length - 1].tr && /^all( [\p{L}]+){0,2}$/iu.test(label))) };
      });
      const indent = (r) => parseFloat(cs(r.tr.cells[0]).paddingLeft) || 0;
      // "Total: $304" in one cell across the row belongs under the last amounts.
      const across = /^(.*\btotal\b[^$€£¥\d]*?):?\s*([-+]?[$€£¥]\s?\d.*)$/i;
      const valueAt = (r, c) => { if (r.heading && c === lastMoney && across.test(r.label)) return across.exec(r.label)[2]; const x = r.at[c]; return !x || x.above || x.end !== c ? null : figureText(x.cell); };
      const isMoney = (c) => rows.some((r) => !r.heading && /[$€£¥]|\b(usd|eur|gbp)\b/i.test(valueAt(r, c) || ""));
      let lastMoney = -1;
      const many = titles.findIndex((t) => HOW_MANY.test(t) || /\b(qty|quantity)\b/i.test(t));
      lastMoney = titles.reduce((k, _, c) => (isMoney(c) ? c : k), -1);
      for (const r of rows) if (r.heading && across.test(r.label) && totalLabel(across.exec(r.label)[1], nouns)) r.total = true;

      for (let c = 1; c < cols; c++) {
        const title = titles[c], money = isMoney(c), share = SHARED_OUT.test(title) && rows.some((r) => /%$/.test(valueAt(r, c) || ""));
        if ((NOT_SUMMED.test(title) && !share) || (NAMES.test(title) && !PERIOD.test(title)) || (!title && !money)) continue;
        // With a quantity beside it, a price is the price of one. The last amount is the line's, or that price: either may make the total.
        if (money && many !== -1 && c !== lastMoney) continue;
        if (money && rows.some((r) => !r.total && TIMES.test(r.text))) continue;
        rows.forEach((r, i) => {
          const value = valueAt(r, c), bare = r.foot && !r.label;
          if (!value || !(r.total || (bare && money)) || (r.total && !r.heading && r.at[c].cell === r.tr.cells[r.first])) return;
          const above = rows.slice(0, i).filter((x) => !x.heading || valueAt(x, c));
          if (above.some((x) => valueAt(x, c) === null && !x.at[c]?.above) || above.some((x) => x.struck)) return;
          const parts = above.filter((x) => valueAt(x, c) !== null).map((x) => ({ name: x.label, text: `${x.label} ${x.text}`, value: valueAt(x, c), total: x.total || RESULT.test(x.label), deep: indent(x), many: money && many !== -1 ? amount(valueAt(x, many) ?? "x")?.v : undefined }));
          const least = Math.min(...parts.map((p) => p.deep));
          for (const p of parts) if (p.deep > least + 4) p.text += " included";
          const off = offTotal(parts, { value }, { title, exact: COUNTED.test(title.replace(/ *\(.*\)$/, "")) && !rounded(table) && !/\b(thousands?|millions?|000s?|k|m)\b/i.test(`${title} ${namesOf(table)}`), share });
          if (!off) return;
          // "Total due" may leave out what is paid, where a column says which is.
          if (/\b(due|owed|paid|unpaid|outstanding|payable|to pay)\b/i.test(r.label) && above.some((x) => /\b(paid|unpaid|due|overdue|open|sent)\b/i.test(x.text))) return;
          const said = /(\d+)(?! ?(weeks?|days?|months?|hours?|years?|quarters?)\b)/i.exec(r.label.replace(/\b(19|20)\d\d\b|\b[qwh]\d+\b/gi, ""));
          if (off.v > off.sum ? partial(table, parts.length) || (said && Number(said[1]) > parts.length) : !money && (PEOPLE.test(`${title} ${titles[0]}`) || MANY_KINDS.test(titles[0]) || SEEN_TWICE.test(parts.map((p) => p.text).join(" ")))) return;
          tellTotal(r.at[c].cell, r.heading ? "Total" : r.label, value, off);
        });
        // Shares with no total under them: together over the whole. Under it, a part may only be missing.
        if (share && !rows.some((r) => r.total) && !PEOPLE.test(`${title} ${titles[0]}`)) tellShares(table, rows.filter((r) => !r.heading).map((r) => ({ text: r.text, value: valueAt(r, c) || "" })));
      }

      // Across a row: "Q1, Q2, Total", "Seats, Used, Left". The other rows show what the columns make; one that breaks it is the mistake.
      const read = titles.map((_, c) => rows.map((r) => (r.heading ? null : amount(valueAt(r, c) ?? "x"))));
      const numeric = titles.map((t, c) => c > 0 && !NAMES.test(t) && read[c].filter((a) => a && !a.blank).length > 1);
      titles.forEach((title, z) => {
        const ends = /^(row |line |grand )?total( \p{L}+)?$|^(sum|altogether|combined)$/iu.test(title) ? "sum" : new RegExp(`^(${LEFT_NAME})$|^[a-z]+ (${LEFT_NAME})$|^(${LEFT_NAME}) [a-z]+$`, "i").test(title) ? "left" : "";
        if (!ends || !numeric[z]) return;
        const before = titles.map((_, c) => c).filter((c) => c < z && numeric[c]);
        const models = [];
        const sums = before.filter((c) => !NOT_SUMMED.test(titles[c]) && !totalLabel(titles[c]));
        if (ends === "sum" && sums.length > 1 && sums.length === before.length) for (const k of [1, -1]) models.push({ cols: sums, of: (v) => v.reduce((n, x, i) => n + (TAKEN_OFF.test(titles[sums[i]]) ? k : 1) * x, 0), say: "the columns before it come to" });
        if (ends === "left" && before.length > 1) models.push({ cols: before, of: (v) => v.slice(1).reduce((n, x) => n - x, v[0]), say: `${quote(titles[before[0]])} less the rest is` });
        for (const { cols: from, of, say } of models) {
          const tried = rows.map((r, i) => {
            const got = [...from, z].map((c) => read[c][i]);
            if (r.struck || got.some((x) => !x || x.blank || x.free) || !oneUnit(got) || got.slice(0, -1).filter((x) => x.v).length < 2) return null;
            const v = of(got.slice(0, -1).map((x) => x.v)), slack = got.reduce((n, x) => n + x.half, 0);
            return { r, v, got: got[from.length], close: Math.abs(v - got[from.length].v) < 1e-6 ? 2 : Math.abs(v - got[from.length].v) <= slack + 0.0051 ? 1 : 0 };
          }).filter(Boolean);
          const good = tried.filter((x) => x.close), strict = good.length > 1 && good.filter((x) => x.close === 2).length > 1 && good.filter((x) => x.close === 1).length === 1 && good.length === tried.length;
          const bad = strict ? tried.filter((x) => x.close === 1 && !x.got.unit && Number.isInteger(x.v)) : tried.filter((x) => !x.close);
          const sure = from.every((c) => PERIOD.test(titles[c])) ? 1 : 2;
          if (bad.length !== 1 || tried.length - 1 < sure) continue;
          add("total-off", bad[0].r.at[z].cell, `${quote(title)} for ${quote(bad[0].r.label)} says ${quote(valueAt(bad[0].r, z))}, and ${say} ${show(bad[0].v, bad[0].got.unit)}, as in every other row`);
          return;
        }
      });
    }

    // The same outside a table: a data list, a list of rows, an order summary. Each row is words and one amount.
    const pair = (el) => {
      const leaves = [el, ...el.querySelectorAll("*")].filter((e) => ownText(e) && seen(e) && !e.closest("svg"));
      if (el.querySelector("input, select, textarea, table, del, s")) return { el, bad: true, label: "", text: readable(el) };
      const nums = leaves.filter((e) => { const a = amount(figureText(e)); return a && !a.blank && !a.free; }).filter((e, _, k) => !k.some((o) => o !== e && o.contains(e)));
      const free = leaves.length > 1 && leaves.find((e) => amount(figureText(e))?.free), at = nums[0] || free || null;
      const label = leaves.filter((e) => e !== at && !at?.contains(e)).map(ownText).find((t) => /\p{L}/u.test(t)) || "";
      if (!at) {
        const m = /^(.*\p{L}[^:]*?)(?::\s*|\s+)([-+(\u2212]?\s?[$€£¥].*)$/u.exec(readable(el)) || /^(.*\p{L}[^:]*?):\s*(\d[\d,.]*)$/u.exec(readable(el));
        return m && amount(m[2]) ? { el, label: squash(m[1]), text: readable(el), value: m[2], at: el } : { el, label, text: readable(el), none: true };
      }
      return nums.length > 1 ? { el, bad: true, label, text: readable(el) } : { el, label, text: readable(el), value: figureText(at), at };
    };
    /** The rows a box holds, with a list inside it opened up: a <dt> and its <dd>, a list item, a line of an order summary. */
    const pairs = (box, deep = true) => {
      const got = [];
      for (const kid of box.children) {
        if (!seen(kid) || kid.matches("hr, [role=separator], script, style, template")) continue;
        if (kid.localName === "dt") { got.push({ el: kid, label: readable(kid), text: readable(kid), none: true }); continue; }
        if (kid.localName === "dd" && got.length) {
          const last = got[got.length - 1], a = amount(figureText(kid));
          if (last.value !== undefined) { last.bad = true; continue; }
          Object.assign(last, a && !a.blank ? { value: figureText(kid), at: kid, none: false, bad: !!kid.querySelector("del, s, input, select") } : { text: `${last.text} ${readable(kid)}`, none: true });
          continue;
        }
        if (kid.matches("h1, h2, h3, h4, h5, h6, header, legend") || (kid.localName === "p" && words(readable(kid)).length > 7)) { got.push({ el: kid, wall: true }); continue; }
        const one = pair(kid), open = one.bad && deep && kid.children.length > 1 && !kid.querySelector("input, select, textarea, table, del, s") ? pairs(kid, false) : null;
        got.push(...(open && open.length > 1 && !open.some((r) => r.bad) ? open : [one]));
      }
      return got;
    };
    const plain = "table, pre, code, blockquote, q, svg, select, nav, [contenteditable]";
    for (const el of english ? all : []) {
      if (!totalLabel(ownText(el).replace(/^(.*?):?\s*[-+(]?[$€£¥]?[\d,.]+\)?$/, "$1")) || el.closest(plain) || !seen(el)) continue;
      let row = el;
      for (let i = 0; i < 4 && row.parentElement !== doc.body && pair(row).none && row.localName !== "dt"; i++) row = row.parentElement;
      if (row === doc.body) continue;
      const own = row.localName === "dt" ? pairs(row.parentElement).find((r) => r.el === row) : pair(row);
      if (!own || own.bad || own.value === undefined || TIMES.test(own.text)) continue;
      let above = [], stop = false;
      for (let at = row, i = 0; i < 3 && !stop && above.length < 2 && at !== doc.body; at = at.parentElement, i++) {
        const box = at.parentElement, here = pairs(box), k = here.findIndex((r) => at === r.el || at.contains(r.el));
        const before = here.slice(0, k === -1 ? 0 : k), wall = before.findLastIndex((r) => r.wall);
        above = [...before.slice(wall + 1), ...above];
        stop = wall !== -1 || box.matches("section, article, main, form, aside, dialog, li, body");
      }
      // Leading lines with no figure in them ("Plan: Team") are about the order. After the first amount every line has to be one.
      while (above.length && above[0].none && !/\d/.test(above[0].text)) above.shift();
      if (above.length < 2 || above.some((r) => r.value === undefined || r.bad || TIMES.test(r.text) || NOT_SUMMED.test(r.label)) || inexact(row)) continue;
      const off = offTotal(above.map((r) => ({ name: r.label, text: r.text, value: r.value, total: totalLabel(r.label) })), own, { exact: !rounded(row), lists: true });
      if (!off || (off.v > off.sum && partial(row, above.length)) || (!off.money && off.v < off.sum && above.some((r) => PEOPLE.test(r.label)))) continue;
      // Only one unit all the way: "Seats 12, Price $10, Total $120" is not a sum.
      if (off.money && above.some((r) => /^\d+$/.test(r.value) && r.value !== "0")) continue;
      tellTotal(own.at, own.label, own.value, off);
    }
    /** Shares of one whole, three or more, that come to over 100% by more than their rounding. */
    function tellShares(at, rows) {
      const got = rows.map((r) => amount(r.value));
      if (got.length < 3 || got.some((a) => !a || a.unit !== "%" || a.v < 0) || rows.some((r) => LEFT_OUT.test(r.text) || TAKEN_OFF.test(r.text)) || inexact(at) || PEOPLE.test(namesOf(at)) || MANY_KINDS.test(namesOf(at))) return;
      const sum = got.reduce((n, a) => n + a.v, 0);
      if (sum - 100 > got.reduce((n, a) => n + a.half, 0) + 1e-6 && sum <= 125) add("share-off", at, `the shares ${got.map((a) => show(a.v, "%")).join(", ")} come to ${show(sum, "%")}`);
    }
    for (const list of english ? doc.querySelectorAll("dl, ul, ol") : []) {
      if (!seen(list) || list.closest(plain) || !/\b(breakdown|split|mix|make-?up|allocation|distribution|shares? of|where (the|your|our|each) .* (goes|went|comes from))\b/i.test(namesOf(list))) continue;
      const rows = pairs(list);
      if (!rows.some((r) => r.value === undefined || r.bad || totalLabel(r.label))) tellShares(list, rows);
    }

    // What is taken, of how many, and what is left, in one text or one small group of texts: "18 of 25 seats used, 7 left".
    const USED = "(?:in use|used(?: up)?|taken|filled|booked|sold|spent|claimed|assigned|gone|full|occupied|redeemed|done|completed?|finished|back|returned|delivered|shipped|signed|reviewed|checked in|packed|scanned|answered|on loan|checked out)";
    const LEFT = "(?:left|remaining|remain|to go|to come|free|available|open|unused|empty|still to [a-z]+|still open)";
    const BE = "(?: (?:are|is|were|was|have|has|been|now|already|currently))*";
    const HALT = `(?:are|is|was|were|have|has|been|now|already|currently|and|or|but|so|with|which|that|on|in|for|at|to|of|from|by|more|not|still|${USED.slice(3, -1)}|${LEFT.slice(3, -1)})\\b`;
    const NOUN = `((?: (?!${HALT})[a-z][a-z'\u2019-]*){0,3})`;
    const N = "#(\\d+)", END = "(?= *(?:$|[.,;:!?()|\u2014\u2013\u00b7]|and\\b|before\\b|so\\b|today\\b|now\\b|until\\b|by\\b|this (?:month|week|year|cycle|term)\\b|to [a-z]+|(?:on|in) (?:this|your|the) (?:[a-z]+ )?(?:plan|workspace|cycle|term|pack|budget|month)\\b))";
    const OF = `${N} (?:of them )?(?:of|out of) (?:the |your |its |our |their |all |a total of )?${N}(?: free)?${NOUN}`;
    // Said of another time, or only supposed.
    const UNSURE = /\b(last|yesterday|previous\w*|average|usually|typically|if|would|could|once|when|next|tomorrow|goal|target|about|around|almost|nearly|over|under|roughly|at least|at most|up to|more than|less than|fewer than|approximately|some|between|minimum|maximum)\b|[~\u2248<>\u2264\u2265]/;
    // Between the two facts, only words that carry on: "so you can still invite", never "and on the waitlist".
    const LINK = /^(?:[\s.,;:|()\u00b7\u2013\u2014-]|\b(?:and|so|with|which|that|means|you|you've|your|can|still|have|has|got|there|there's|are|is|it|only|just|now|room|but|the|team|we|they|then|already|today|also)\b)*$/;
    const PLACE = /\b(day|step|page|question|lesson|week|round|level|chapter|stage|part|slide|night|leg|lap|game|match|season|episode|item|photo|image|no|number|rank(ed)?|place|position|sprint|phase|month|year|quarter|version)\.? $/;
    const SPOTS = /^(seat|spot|place|slot|space)$/;
    const COUNT_WORDS = Object.entries({ ...UNITS, ...TENS }).filter(([w, n]) => n > 1 && w !== "zero").sort((a, b) => b[0].length - a[0].length).map(([w]) => w).join("|");
    /** A text with every plain amount in it put as #0, #1, and what each was. "18/25" reads "18 of 25"; a time, a date, a range, "1.2k" and "18th" stay words. */
    const facts = (text) => {
      const nums = [];
      const t = ` ${text.toLowerCase().replace(/#/g, " ")} `
        .replace(/(\d) ([.,]\d)/g, "$1$2").replace(/([$€£¥(]) (?=\d)/g, "$1").replace(/ ([),.;:%])/g, "$1")
        .replace(new RegExp(`(?<![\\p{L}\\d-])(${COUNT_WORDS})(?:-(one|two|three|four|five|six|seven|eight|nine))?(?![\\p{L}\\d-]| (?:hundred|thousand|million|dozen|and a half|point|percent))`, "gu"), (_, a, b) => String((TENS[a] ?? UNITS[a]) + (b ? UNITS[b] : 0)))
        .replace(/\bone(?= (more|left|to go|to come|remaining|free)\b)/g, "1")
        .replace(/(?<![\d/.,]|\b(?:on|by|since|from|until|till|due|before|after) )(\d+) ?\/ ?(\d+)(?![\d/]|[.,]\d)/g, "$1 of $2")
        .replace(/(?<![\p{L}\d_.,:#$€£¥%/+\u2212\u2013-])([$€£¥])?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?: ?(%|percent|[kmgt]i?b|hours?|hrs?|h|minutes?|mins?|days?|weeks?|months?|miles?|km|kg|lbs?|credits?|points?)(?![\p{L}\d]))?(?![\p{L}\d_:/%+\u2013-]|[.,]\d|\.\p{L})/gu, (all, sign, whole, rest = "", unit) => {
          if (!sign && !unit && !rest && /^(19|20)\d\d$/.test(whole)) return all;
          nums.push({ v: Number(whole.replace(/,/g, "") + rest), half: 0.5 * 10 ** -Math.max(0, rest.length - 1), unit: sign || (unit ? stem(unit.replace("percent", "%")) : ""), said: squash(all) });
          return `#${nums.length - 1}`;
        });
      return { t: squash(t), nums };
    };
    const last = (noun) => stem(words(noun).pop() || "");
    /** The "T of C" pairs, the amounts said to be used and the ones said to be left, in the order they come. */
    const statements = (t, nums) => {
      const got = [];
      const find = (re, make) => { for (const m of t.matchAll(new RegExp(re, "g"))) { const x = make(m); if (x) got.push({ start: m.index, end: m.index + m[0].length, ...x }); } };
      const n = (i) => ({ i: Number(i), ...nums[i] });
      find(`(?<![#\\w])${OF}(?:${BE} (${USED}|${LEFT})(?![a-z]))?`, (m) => { const lead = t.slice(0, m.index); return { kind: "of", part: n(m[1]), whole: n(m[2]), noun: m[3], said: m[4] || (/\b(used|spent|filled) $/.test(lead) ? "used" : ""), state: m[4] ? (new RegExp(`^${USED}$`).test(m[4]) ? "used" : "left") : new RegExp(`\\b${USED} $`).test(lead) ? "used" : "", place: PLACE.test(lead) }; });
      find(`(?<![#\\w])${N}${NOUN} (?:${USED}|raised|pledged) (?:of|out of) (?:the |your |our |a )?${N}${NOUN}`, (m) => ({ kind: "of", part: n(m[1]), whole: n(m[3]), noun: m[2] || m[4], said: "", state: "used", place: false }));
      find(`(?<![#\\w])${N}(?: of them)?${NOUN}${BE} (${USED})(?![a-z])`, (m) => ({ kind: "used", part: n(m[1]), noun: m[2], said: m[3] }));
      find(`\\b(?:used|spent|sold|booked|filled|finished|completed|packed|assigned) (?:up )?${N}(?: of them)?${NOUN}(?= *[.,;:|(\u2014]| and\\b| so\\b)`, (m) => ({ kind: "used", part: n(m[1]), noun: m[2], said: "used" }));
      find(`(?<![#\\w])${N}(?: more)?${NOUN}(?: (?:are|is))?(?: still)? ${LEFT}${END}`, (m) => ({ kind: "left", part: n(m[1]), noun: m[2] }));
      find(`(?<![#\\w])${N} (?:free|open|remaining|unused|available|empty|spare) ([a-z]+)${END}`, (m) => ({ kind: "left", part: n(m[1]), noun: m[2] }));
      find(`\\b(?:leaves|leaving|leaves you|leaving you|leaves you with|leaving you with) (?:only |just )?${N}(?: more)?${NOUN}(?: ${LEFT})?(?:${END}|(?= (?:on|in|at|for|with|waiting|still)\\b))`, (m) => ({ kind: "left", part: n(m[1]), noun: m[2], leaves: true }));
      find(`\\b(?:add|invite|book|sell|use|seat|fit|take|order|borrow|assign|spend|upload|send|room for|space for) (?:another )?${N} more${NOUN}${END}`, (m) => ({ kind: "left", part: n(m[1]), noun: m[2] }));
      find(`(?:^|[.,;:|(] |(?:^|[.,;:|(] )of (?:the |your )?|\\b(?:covers?|allows?|offers?|has|have|had|includes?|with|for|holds?|gives you|comes with|got|are|a total of|all) )${N}${NOUN}(?: (?:in total|in all|altogether|included|on (?:this|your|the) plan))?(?= *[.,;:|(\u2014])`, (m) => (last(m[2]) || nums[m[1]].unit ? { kind: "whole", part: n(m[1]), noun: m[2] } : null));
      find(`\\b(?:room for|space for|holds|seats|fits|sleeps|capacity(?: of|:| is)?) (?:up to )?${N}(?= *(?:[.,;:|(\u2014]|and\\b))`, (m) => ({ kind: "whole", part: n(m[1]), noun: "" }));
      find(`(?<![#\\w])${N}${NOUN} (?:in all|in total|altogether)(?![a-z])`, (m) => ({ kind: "whole", part: n(m[1]), noun: m[2] }));
      return got;
    };
    const sameThing = (a, b, t) => !last(a) || (!last(b) && SPOTS.test(last(a))) || (last(b) ? last(a) === last(b) || (SPOTS.test(last(a)) && SPOTS.test(last(b))) : words(t).filter((w) => stem(w) === last(a)).length > 1);
    /** What does not add up in one text, or null. */
    const wrongIn = (text, bar) => {
      const { t, nums } = facts(text);
      if (nums.length < 2 || nums.length > 8) return null;
      const all = statements(t, nums), are = (kind) => all.filter((x) => x.kind === kind);
      const between = (a, b) => (a.end <= b.start ? t.slice(a.end, b.start) : t.slice(b.end, a.start));
      const near = (...k) => k.flatMap((x) => (x.kind === "of" ? [x.part.i, x.whole.i] : [x.part.i])).sort((x, y) => x - y).every((v, i, s) => !i || v === s[i - 1] + 1);
      const sure = (...k) => { const from = Math.min(...k.map((x) => x.start)); return !UNSURE.test(/(?:[a-z']+ ){0,2}$/.exec(t.slice(0, from))[0] + t.slice(from, Math.max(...k.map((x) => x.end)))); };
      const joined = (a, b) => (b.leaves && a.end <= b.start) || LINK.test(between(a, b));
      const apart = (a, b) => a.end <= b.start || b.end <= a.start;
      // Used and left of a whole. A third amount that makes it right is a part of it that has another name.
      const check = (whole, used, left, noun, state, own, rest) => {
        const units = new Set([whole, used, left].map((x) => x.unit).filter(Boolean));
        if (units.size > 1 || (left.unit && !whole.unit && !used.unit) || used.v > whole.v) return null;
        const gap = used.v + left.v - whole.v, slack = whole.unit || !Number.isInteger(gap) ? used.half + left.half : 0;
        if (Math.abs(gap) < 1e-6 || Math.abs(gap) < slack - 1e-6 || (!Number.isInteger(used.v + left.v + whole.v) && Math.abs(gap) <= slack + 1e-6)) return null;
        if (nums.some((x, i) => ![whole.i, used.i, left.i].includes(i) && (Math.abs(gap + x.v) < 1e-6 || Math.abs(gap - x.v) < 1e-6))) return null;
        // "3 of 12 sold, 4 available" and "3 of 5 done, 1 left today" may leave some out. More than there is to have cannot be right.
        if (gap < 0 && ((/\b(free|available|open|empty|unused|spare)\b/.test(own) && !/^(used|used up|in use|taken|filled|full|spent)$/.test(state)) || /^ *(today|now|this|to|in|on|at|for|with|until|by|waiting|still)\b/.test(rest))) return null;
        return { check: "left-off", detail: `${used.said} of ${whole.said}${noun || ""} leaves ${show(whole.v - used.v, /[$€£¥]/.test(whole.unit) ? whole.unit : "")}, not ${left.said}` };
      };
      const around = (x) => [t.slice(x.start, x.end), t.slice(x.end)];
      for (const of of are("of")) {
        if (of.place) continue;
        const loose = !(bar ? /^ *($|[#.,;:)|(\u2014\u2013\u00b7])/ : /^ *($|[.,;:)|(\u2014\u2013\u00b7])/).test(t.slice(of.end)) && !of.state;
        for (const one of [...are("left"), ...are("used")]) {
          if (loose || !apart(of, one) || !near(of, one) || !joined(of, one) || !sure(of, one) || !sameThing(one.noun, of.noun, t)) continue;
          if (one.kind === (of.state || "used")) continue;
          const said = of.state === "left" ? check(of.whole, one.part, of.part, of.noun, "used", ...around(of)) : check(of.whole, of.part, one.part, of.noun, of.said, ...around(one));
          if (said) return said;
        }
        // "12 of 40 (30%)", "30% done, 12 of 40 lessons". The percent may also be of the rest.
        for (const m of t.matchAll(new RegExp(`${N}(?: ${USED}| (?:used|left|remaining|of (?:them|the total)))?(?= *(?:$|[.,;)|(\u00b7\u2013\u2014]${bar ? "|#" : ""}))`, "g"))) {
          const pct = { ...nums[m[1]], i: Number(m[1]) }, it = { kind: "pct", part: pct, start: m.index, end: m.index + m[0].length };
          if (loose || pct.unit !== "%" || of.part.unit === "%" || !apart(of, it) || !near(of, it) || !sure(of, it) || !of.whole.v || of.part.v > of.whole.v) continue;
          const gap = between(of, it), first = it.start < of.start;
          if (!(/^ *(\(|,|\||\u00b7|:|\u2013|\u2014|,? or) *$/.test(gap) || (bar && !gap.trim())) || (first && !/(^|[.,;:|(]|\b(is|at|are|was)) *$/.test(t.slice(0, it.start)))) continue;
          const known = bar || /\b(progress|complete|completed|done)\b/.test(t);
          // Two marks side by side may be about two things, unless nothing but the count and the percent is there.
          if (/[|,]/.test(gap) && last(of.noun) && !of.state && m[0] === `#${m[1]}` && !known) continue;
          if (/\|/.test(gap) && nums.length === 3 && !of.state && !known && words(t.replace(/#\d+/g, "")).some((w) => w !== "of")) continue;
          if (of.part.unit !== of.whole.unit && of.part.unit) continue;
          const is = (100 * of.part.v) / of.whole.v, slack = 2 * pct.half + (of.whole.unit || !Number.isInteger(of.part.v + of.whole.v) ? (100 * (of.part.half + of.whole.half * (of.part.v / of.whole.v))) / of.whole.v : 0);
          if (Math.abs(is - pct.v) < slack - 1e-6 || Math.abs(100 - is - pct.v) < slack - 1e-6) continue;
          return { check: "share-off", detail: `${of.part.said} of ${of.whole.said} is ${show(Math.round(is * 10) / 10, "%")}, not ${pct.said}` };
        }
      }
      // "25 seats. 18 are taken, so you can invite 7 more", or "9 done, 6 to go, 15 in all".
      for (const whole of are("whole")) for (const used of are("used")) for (const left of are("left"))
        if (used.end <= left.start && (whole.end <= used.start ? joined(whole, used) : left.end <= whole.start && joined(left, whole)) && near(whole, used, left) && joined(used, left) && sure(whole, used, left) && sameThing(used.noun, whole.noun, t) && sameThing(left.noun, whole.noun, t)) {
          const said = check(whole.part, used.part, left.part, whole.noun, used.said, ...around(left));
          if (said) return said;
        }
      // "72% used, 28% left"
      for (const used of are("used")) for (const left of are("left"))
        if (used.part.unit === "%" && left.part.unit === "%" && nums.filter((x) => x.unit === "%").length === 2 && !last(used.noun) && !last(left.noun) && apart(used, left) && near(used, left) && joined(used, left) && sure(used, left) && Math.abs(used.part.v + left.part.v - 100) >= 2 * (used.part.half + left.part.half) - 1e-6)
          if (Math.abs(used.part.v + left.part.v - 100) > used.part.half + left.part.half + 1e-6) return { check: "share-off", detail: `${used.part.said} used and ${left.part.said} left come to ${show(used.part.v + left.part.v, "%")}` };
      return null;
    };
    /** "Paid 40, unpaid 12, all 52": a word, its opposite and all of them, three counts and no more. */
    const OPPOSITE = { open: "closed", online: "offline", on: "off", enabled: "disabled", connected: "disconnected", "in stock": "out of stock" };
    const opposites = (a, b) => [`un${a}`, `in${a}`, `not ${a}`, `not yet ${a}`, `non-${a}`].includes(b) || OPPOSITE[a] === b;
    const wrongWhole = (text) => {
      const { t, nums } = facts(text), bare = squash(t.replace(/[.,;:|()\u00b7\u2013\u2014]|\band\b/g, " ")), L = "([a-z][a-z' -]{1,24}?)";
      if (nums.length !== 3 || nums.some((x) => x.unit || !Number.isInteger(x.v)) || UNSURE.test(t)) return null;
      const m = new RegExp(`^${L} #0 ${L} #1 ${L} #2$`).exec(bare) || new RegExp(`^#0 ${L} #1 ${L} #2 ${L}$`).exec(bare);
      if (!m) return null;
      // The thing counted may be said each time: "paid invoices, unpaid invoices".
      const names = m.slice(1).map((s) => s.trim()), tail = names.map((s) => s.split(" ").pop()), bareName = names.map((s) => (tail.filter((x) => x === s.split(" ").pop()).length > 1 && s.includes(" ") ? s.split(" ").slice(0, -1).join(" ") : s));
      const whole = names.findIndex((s) => /^(all|total|in all|altogether|in total)( (?!time|day|year|week)[a-z]+)?$/.test(s)), [a, b] = [0, 1, 2].filter((i) => i !== whole);
      if (whole === -1 || !(opposites(bareName[a], bareName[b]) || opposites(bareName[b], bareName[a])) || nums[a].v + nums[b].v === nums[whole].v) return null;
      return { check: "total-off", detail: `${names[a]} ${nums[a].said} and ${names[b]} ${nums[b].said} make ${show(nums[a].v + nums[b].v, "")}, and ${names[whole]} says ${nums[whole].said}` };
    };
    /** The text of `el` with a bar between the boxes in it, so that two labels side by side do not run into one sentence. */
    const spoken = (el) => {
      const boxed = /flex|grid/.test(cs(el).display);
      let t = "";
      for (const n of el.childNodes) {
        if (n.nodeType === 3) t += seen(el) ? n.nodeValue : "";
        else if (n.nodeType === 1 && !/^(script|style|template|noscript|svg)$/i.test(n.localName) && seen(n)) t += n.localName === "br" ? " | " : boxed || !/^(inline|contents)$/.test(cs(n).display) ? ` | ${spoken(n)} | ` : ` ${spoken(n)} `;
      }
      return squash(t).replace(/(\| ?)+/g, "| ").replace(/^\| |\| ?$/g, "").trim();
    };
    const told = [];
    const small = new Set();
    for (const el of english ? all : []) {
      if (!/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|\w+teen|\w+ty|eleven|twelve)\b/i.test(ownText(el)) || el.closest("table, pre, code, blockquote, q, svg, select, [contenteditable]")) continue;
      for (let a = el, i = 0; i < 5 && a && a !== doc.body && words(readable(a)).length <= 60; a = a.parentElement, i++) small.add(a);
    }
    // The smallest box that says it, once.
    for (const el of [...small].map((e) => [e, e.querySelectorAll("*").length]).sort((a, b) => a[1] - b[1]).map(([e]) => e)) {
      if (!seen(el) || told.some((o) => el.contains(o)) || /^(inline|contents)/.test(cs(el).display) && el.parentElement && ownText(el.parentElement)) continue;
      const text = spoken(el);
      const wrong = (!el.closest("nav, button") && wrongIn(text, !!el.querySelector("progress, meter, [role=progressbar], [role=meter]"))) || wrongWhole(text);
      if (!wrong) continue;
      told.push(el);
      add(wrong.check, el, `${quote(text)}: ${wrong.detail}`);
    }
    // The same in a list of facts, a label to each: "Seats 25, Used 18, Left 7", or "In use 18 of 25, Left 7".
    const labelled = (s, names) => { const m = new RegExp(`^(?:([a-z]+(?: [a-z]+)?) )?(?:${names})(?: ([a-z]+))?$`, "i").exec(squash(s).replace(/:$/, "")); return m && { noun: m[1] || m[2] || "" }; };
    const lists = new Set(english ? doc.querySelectorAll("dl, ul, ol, table") : []);
    for (const el of english ? all : []) {
      if (!labelled(ownText(el), LEFT_NAME) || el.closest(`${plain}, dl, ul, ol, button`)) continue;
      let row = el;
      while (row.parentElement && row.parentElement !== doc.body && pair(row).none && words(readable(row.parentElement)).length <= 40) row = row.parentElement;
      if (row.parentElement) lists.add(row.parentElement);
    }
    for (const list of lists) {
      const facing = list.localName === "table";
      if (!seen(list) || told.some((o) => o.contains(list) || list.contains(o)) || (facing ? list.parentElement : list).closest(plain) || (facing && [...list.rows].some((r) => r.cells.length !== 2))) continue;
      const rows = facing ? [...list.rows].filter((r) => r.querySelector("td")).map((r) => { const [a, b] = [...r.cells], v = amount(figureText(b)); return { el: r, label: readable(a), text: readable(r), ...(v && !v.blank ? { value: figureText(b), at: b } : { none: true }) }; }) : pairs(list), left = rows.filter((r) => r.value !== undefined && labelled(r.label, LEFT_NAME));
      if (left.length !== 1 || rows.some((r) => r.bad)) continue;
      const noun = last(labelled(left[0].label, LEFT_NAME).noun), l = amount(left[0].value);
      const of = rows.filter((r) => r.none).map((r) => ({ r, m: /(?:^|[ :])(\S+) (?:of|\/) (\S+)$/.exec(r.text) })).filter(({ r, m }) => m && labelled(r.label, USED_NAME) && (!noun || !labelled(r.label, USED_NAME).noun || last(labelled(r.label, USED_NAME).noun) === noun));
      const used = rows.filter((r) => r.value !== undefined && labelled(r.label, USED_NAME)), whole = rows.filter((r) => r.value !== undefined && r !== left[0] && !used.includes(r) && (labelled(r.label, "total|capacity|limit|budget|included|allowance|quota|on hand|in stock|purchased") || (noun && last(r.label) === noun && words(r.label).length === 1)));
      // Three facts and no more: the one that is neither taken nor left is the whole.
      if (!whole.length && rows.length === 3 && used.length === 1 && rows[0].value !== undefined && rows[0] !== used[0] && rows[0] !== left[0] && !UNSURE.test(rows[0].label.toLowerCase())) whole.push(rows[0]);
      const cap = of.length === 1 && !used.length ? amount(of[0].m[2]) : whole.length === 1 && used.length && !of.length ? amount(whole[0].value) : null;
      const gone = of.length === 1 && !used.length ? [amount(of[0].m[1])] : used.map((r) => amount(r.value));
      if (!cap || !l || gone.some((x) => !x) || [cap, l, ...gone].some((x) => x.blank || x.free) || !oneUnit([cap, l, ...gone]) || inexact(list)) continue;
      const gap = gone.reduce((n, x) => n + x.v, l.v) - cap.v, rest = rows.filter((r) => ![left[0], ...used, ...whole, ...of.map((o) => o.r)].includes(r)).map((r) => amount(r.value || "x")).filter((x) => x && !x.blank);
      if (Math.abs(gap) < 1e-6 || (!Number.isInteger(gap) && Math.abs(gap) <= gone.reduce((n, x) => n + x.half, l.half) + 1e-6) || rest.some((x) => Math.abs(Math.abs(gap) - x.v) < 1e-6) || rows.some((r) => /\b(held|hold|pending|reserved|committed|scheduled|blocked)\b/i.test(r.label) && !used.includes(r)) || UNSURE.test(rows.map((r) => r.label).join(" ").toLowerCase())) continue;
      add("left-off", left[0].at, `${quote(left[0].label)} says ${quote(left[0].value)}, and ${show(cap.v, "")} less ${gone.map((x) => show(x.v, "")).join(" and ")} is ${show(cap.v - gone.reduce((n, x) => n + x.v, 0), "")}`);
    }

    // One large figure and the first sentence under it, which speaks of "the 18" where the figure says 21. "The" points at a number the reader has
    // seen, and that number is nowhere else on the page.
    for (const el of english ? all : []) {
      if (!/^\d[\d,]*$/.test(ownText(el)) || el.children.length || el.closest(`${plain}, ${CONTROLS}`) || !seen(el)) continue;
      const big = Number(ownText(el).replace(/,/g, "")), size = parseFloat(cs(el).fontSize);
      let card = el, said = null;
      for (let i = 0; i < 6 && !said && card.parentElement && card !== doc.body && !card.matches("section, article, [role=region]") && card.parentElement.localName !== "main"; i++) {
        card = card.parentElement;
        said = [...card.querySelectorAll("*")].find((p) => el.compareDocumentPosition(p) & 4 && ownText(p) && !/^(inline|contents)/.test(cs(p).display) && words(readable(p)).length >= 6 && /[.!]$/.test(readable(p)) && seen(p));
      }
      if (!said || said.closest(plain) || size < 1.5 * parseFloat(cs(said).fontSize) || [...card.querySelectorAll("*")].filter((e) => /\d/.test(ownText(e)) && seen(e) && parseFloat(cs(e).fontSize) >= 0.75 * size).length !== 1) continue;
      const { t, nums } = facts(readable(said).split(/(?<=[.!?])\s/)[0]);
      const m = new RegExp(`^(?:so far,? |today,? )?(?:${N} (?:of|out of) the ${N} (?:are|were|have|had|came|is|was)\\b|of the ${N},? ${N} (?:are|were|have|had|came|is|was)\\b)`).exec(t);
      if (!m || UNSURE.test(m[0])) continue;
      const [part, whole] = m[1] ? [nums[m[1]], nums[m[2]]] : [nums[m[4]], nums[m[3]]];
      if (whole.unit || part.unit || [whole.v, part.v, whole.v - part.v].includes(big) || part.v > whole.v) continue;
      // Every other number between the figure and the sentence may be how it moved: 21, up 3 from the 18 this morning.
      const page = readable(doc.body), count = (n, s) => facts(s).nums.filter((x) => x.v === n).length;
      if (count(whole.v, page) > count(whole.v, readable(said)) || facts(readable(card).replace(readable(said), "")).nums.some((x) => Math.abs(big - x.v) === whole.v || big + x.v === whole.v)
        || (readable(card).replace(readable(said), "").match(/\d+/g) || []).some((x) => Math.abs(big - x) === whole.v || big + Number(x) === whole.v)) continue;
      add("figure-off", said, `${quote(readable(said))} speaks of the ${whole.said}, and the figure over it says ${ownText(el)}`);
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
    const SCORES = /\b(scores?|scoreboard|standings|leaderboard|match(es)?|fixtures|games?|rounds?|innings|calendar|prices|price list|pricing|plans|menu)\b/i;
    for (const row of all) {
      if (!seen(row) || row.closest("table, svg, .os-tally")) continue; // .os-tally: the strip an Artifact page has for this
      if (wrapped(row)) continue;
      if (row.children.length < TILES) continue;
      const kids = [...row.children].filter(seen);
      const line = kids.filter((k) => Math.abs(box(k).top - box(kids[0]).top) <= 4);
      if (line.length < TILES) continue;
      const found = line.map(tile);
      if (found.includes(null)) continue;
      const nums = found.map((f) => f.n);
      if (scale(found, nums)) continue;
      add(artifact ? "tile-grid" : "tile-row", row, `${nums.length} small numbers of one size in a row (${nums.slice(0, 5).join(", ")}): say the one that matters, and put the rest in a list or a table`);
    }

    /**
     * The same tiles on more than one line: five or more, or three and one. Four in two lines of two are left alone, and so are pictures,
     * scores (two numbers of one size in a tile, or a title that says so) and a single column, which is a list.
     */
    function wrapped(grid) {
      let kids = [...grid.children].filter(seen);
      // Two rows of three, each in a box of its own.
      if (kids.length > 1 && kids.length < TILES && kids.every((k) => k.children.length > 1 && [...k.children].every((c) => !seen(c) || tile(c)))) kids = kids.flatMap((k) => [...k.children].filter(seen));
      if (kids.length < TILES) return false;
      const lines = [];
      for (const k of kids) {
        const line = lines.find((l) => Math.abs(l.top - box(k).top) <= 4);
        if (line) line.n++;
        else lines.push({ top: box(k).top, n: 1 });
      }
      const across = Math.max(...lines.map((l) => l.n));
      if (lines.length < 2 || across < 2 || (kids.length === TILES && across < 3)) return false;
      const found = kids.map(tile);
      if (found.includes(null) || found.some((f) => f.twice || f.size !== found[0].size) || kids.some((k) => k.querySelector("img, picture, video, canvas, meter, progress"))) return false;
      const nums = found.map((f) => f.n), section = grid.closest("section, article, [aria-label], [aria-labelledby]") || grid.parentElement;
      const title = [grid, section].map((e) => `${e.getAttribute("aria-label") || ""} ${byIds(e.getAttribute("aria-labelledby")).map(readable).join(" ")}`).join(" ") + readable(section.querySelector("h1, h2, h3, h4") || grid);
      if (scale(found, nums) || SCORES.test(title)) return false;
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
    const LOOK = ["backgroundImage", "backgroundPosition", "fontWeight", "fontStyle", "fontSize", "fontVariationSettings", "letterSpacing", "textDecorationLine", "textDecorationThickness", "textTransform", "textShadow", "fontFamily", "opacity", "transform", "scale", "translate", "rotate", "filter", "clipPath", "maskImage", "strokeDashoffset", "animationName", "listStyleType", "marginTop", "marginBottom", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];
    /** The solid color behind the words of `el`: its fill over those of the boxes it stands in. Null behind a picture, or a color this cannot read. */
    const grounds = new Map();
    const ground = (el) => {
      if (!el) return /dark/.test(cs(root).colorScheme || "") ? null : [255, 255, 255];
      if (!grounds.has(el)) {
        const s = cs(el), own = paint(s.backgroundColor);
        grounds.set(el, !own || (s.backgroundImage && s.backgroundImage !== "none") ? null : over(own, ground(el.parentElement)));
      }
      return grounds.get(el);
    };
    const near = (a, b) => (a.ink && b.ink) || (a.raw === b.raw && !a.is) || (Boolean(a.is && b.is) && faint(a.is, b.is));
    /**
     * What an item looks like apart from its words and their color: a list of parts, each with what has to be equal and the colors that have
     * to be close. Only what is drawn counts: a check mark kept invisible in the others is a difference. A line too faint to see is none.
     */
    const looks = (el) => {
      const one = (e, pseudo) => {
        const s = cs(e, pseudo), paints = [], out = pseudo ? ground(e) : ground(e.parentElement);
        if (pseudo && (!s.content || /^(none|normal)$/.test(s.content) || s.display === "none")) return { key: "", paints };
        const own = paint(s.backgroundColor), within = pseudo ? own && over(own, out) : ground(e);
        const color = (c, on) => { const p = paint(c); paints.push({ raw: c, ink: c === s.color, is: p && over(p, on) }); };
        color(s.backgroundColor, out);
        const line = (width, style, c) => {
          const p = paint(c), is = p && over(p, within);
          if (!parseFloat(width) || /^(none|hidden)$/.test(style) || clear(c) || (is && within && out && faint(is, within) && faint(is, out))) return "";
          color(c, within);
          return `${width} ${style}`;
        };
        const drawn = s.textDecorationLine && s.textDecorationLine !== "none" ? (s.textDecorationColor === s.color ? "ink" : clear(s.textDecorationColor) && s.textDecorationColor ? "clear" : s.textDecorationColor) : "";
        const lines = ["Top", "Right", "Bottom", "Left"].map((d) => line(s[`border${d}Width`], s[`border${d}Style`], s[`border${d}Color`]));
        lines.push(line(s.outlineWidth || "1px", s.outlineStyle || "none", s.outlineColor || "ink"));
        // The four corners of a joined row differ from button to button: the roundest one says the shape.
        const round = Math.max(...["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => parseFloat(s[`border${c}Radius`]) || 0));
        const shadow = (s.boxShadow || "none").split(/,(?![^(]*\))/).filter((layer) => {
          const c = /rgba?\([^)]*\)|color\([^)]*\)/.exec(layer)?.[0], p = c && paint(c), blur = parseFloat((layer.replace(c, "").match(/-?[\d.]+px/g) || [])[2]) || 0;
          return !/\bnone\b/.test(layer) && !(c && clear(c)) && !(p && !blur && within && out && faint(over(p, within), within) && faint(over(p, out), out));
        }).map((layer) => layer.trim().replace(s.color, "ink")).join();
        const extra = pseudo ? [s.content, s.display, s.height, /^0(px)?$/.test(s.width), s.color === cs(e).color ? "ink" : s.color] : [];
        return { key: [drawn, ...lines, round, shadow, ...LOOK.map((k) => (s[k] === s.color ? "ink" : s[k])), ...extra].join("|"), paints };
      };
      const icon = (e) => (e.namespaceURI === "http://www.w3.org/2000/svg" ? [cs(e).fill, cs(e).stroke, cs(e).strokeWidth].map((v) => (v === cs(e).color ? "ink" : v)).join("|") : "");
      // An icon counts by its paint: every item has another drawing.
      const parts = [el, ...el.querySelectorAll("*")].filter((e) => !e.parentElement?.closest("svg") && seen(e));
      const paints = (svg) => [...new Set([svg, ...svg.querySelectorAll("*")].map(icon))].sort().join(" ");
      // A mark with no words has a size of its own: a radio's dot at nothing and at 8px.
      const size = (e) => (readable(e) ? "" : `${Math.round(box(e).height)}x${box(e).width > 24 ? "wide" : Math.round(box(e).width)}`);
      // A sign beside the words: "\u2022 Home".
      const signs = readable(el).replace(/[\p{L}\p{N}\s.,:;()&/'"-]/gu, "");
      return [...parts.flatMap((e) => {
        const it = one(e);
        return [{ key: `${/^(a|button|span)$/.test(e.localName) ? "" : e.localName}${e.localName === "svg" ? paints(e) : ""}${size(e)}${it.key}`, paints: it.paints }, one(e, "::before"), one(e, "::after")];
      }), { key: signs, paints: [] }];
    };
    const alike = (a, b) => a.length === b.length && a.every((p, i) => p.key === b[i].key && p.paints.length === b[i].paints.length && p.paints.every((x, k) => near(x, b[i].paints[k])));
    /** The strongest difference between two that are alike: 1 when they are the same, up to FAINT for a tint. */
    const tint = (a, b) => Math.max(1, ...a.flatMap((p, i) => p.paints.map((x, k) => { const y = b[i].paints[k]; return x.raw === y.raw || !x.is || !y.is ? 1 : ratio(x.is, y.is); })));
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
    /** What is left to see of the mark on `mine`, or null when something plain tells it from most of `others`. `around` is where a bar of its own may stand. */
    const unmarked = (mine, others, group, around, shade) => {
      const items = [mine, ...others], look = (e) => looks(upTo(e, items, group)), own = look(mine);
      const same = others.filter((o) => alike(look(o), own));
      // A "Get started" as bold as the current page is one look-alike; the mark is missing when most of them are.
      if (same.length * 2 <= others.length) return null;
      // Or a bar of its own that moves to the item: under it, over it or down its side.
      const bars = [...around.querySelectorAll("*")].filter((e) => !readable(e) && !items.some((i) => i.contains(e) || e.contains(i)) && seen(e) && box(e).width > 0 && box(e).height > 0);
      // Placed by a clip or a transform, its box does not say where it is drawn: taken on trust.
      if (bars.some((e) => (cs(e).clipPath && cs(e).clipPath !== "none") || (cs(e).transform && cs(e).transform !== "none"))) return null;
      const mid = (e) => { const r = box(e); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
      const gap = (e, i) => Math.hypot(mid(e)[0] - mid(i)[0], mid(e)[1] - mid(i)[1]);
      if (bars.some((e) => box(e).width <= box(mine).width + 8 && box(e).height <= box(mine).height + 8 && others.every((o) => gap(e, mine) < gap(e, o)))) return null;
      const apart = inkGap(upTo(mine, items, group), upTo(same[0], items, group)), tinted = tint(own, look(same[0]));
      if (tinted > 1.005) return apart < SAME_INK ? `is told from the others by a fill or a line of ${tinted.toFixed(2)}:1, too faint to see` : null;
      return apart < shade ? (apart < 1.05 ? "looks like every other" : `only a shade of its text says so (${apart.toFixed(1)}:1 from the others)`) : null;
    };
    const CRUMBS = "[aria-label*=breadcrumb i], [class*=breadcrumb i], ol";
    const off = (e) => e.disabled || e.getAttribute("aria-disabled") === "true";
    for (const group of doc.querySelectorAll("nav, [role=navigation], [role=tablist]")) {
      if (!seen(group) || group.closest("footer")) continue;
      const tabs = group.matches("[role=tablist]");
      const items = [...group.querySelectorAll(tabs ? "[role=tab]" : "a[href], button, [aria-current]")].filter((e) => seen(e) && readable(e) && !e.closest(CRUMBS) && !e.querySelector("[aria-current]"));
      let now = items.filter((e) => (tabs ? e.getAttribute("aria-selected") === "true" : /^(page|true|location|step)$/.test(e.getAttribute("aria-current") || "")));
      const said = now.length;
      if (!tabs && !said && !doc.querySelector("[aria-current]")) now = titled(group, items);
      if (now.length !== 1) continue;
      const mine = now[0], others = items.filter((e) => e !== mine && (e.localName === mine.localName || !/^(a|button)$/.test(mine.localName)) && !off(e));
      if (!others.length) continue;
      const left = unmarked(mine, others, group, (tabs && group.parentElement) || group, said ? MARK_CONTRAST : SAME_INK);
      if (left) add("current-mark", mine, said ? `${quote(readable(mine))} is the current one, and ${left}` : `this page is ${quote(readable(mine))} by its title, and the main menu does not mark it`);
    }
    /**
     * The link of a main menu that names this page: the words of the one h1, letter for letter, in a menu labelled Main or Primary that leads to
     * other pages. A menu on a page it does not list (a landing page) says nothing wrong by marking nothing. The link home may be the logo.
     */
    function titled(menu, items) {
      const label = squash(menu.getAttribute("aria-label") || byIds(menu.getAttribute("aria-labelledby")).map((e) => e.textContent).join(" "));
      const heads = [...doc.querySelectorAll("h1")].filter(seen), links = items.filter((e) => e.localName === "a");
      if (!/^(main|primary)( (menu|nav|navigation))?$/i.test(label) || heads.length !== 1 || links.length < 3) return [];
      const elsewhere = links.every((a) => { const h = a.getAttribute("href").trim(); return h && !/^(#|javascript:)/i.test(h); });
      return elsewhere ? links.filter((a) => readable(a).toLowerCase() === readable(heads[0]).toLowerCase() && !/^(\/|\.\/|https?:\/\/[^/]+\/?)$/i.test(a.getAttribute("href").trim())) : [];
    }

    // ---------- a choice that says which one is on, and does not show it
    const leaves = (el) => [el, ...el.querySelectorAll("*")].filter((e) => ownText(e) && seen(e)).map(ownText);
    const drawings = (el) => [el, ...el.querySelectorAll("*")].filter((e) => /^(svg|img|canvas|video|picture)$/.test(e.localName) && seen(e)).map((e) => (e.localName === "svg" ? e.innerHTML : e.getAttribute("src") || e.localName)).join("\n");
    const nameOf = (e) => readable(e) || squash(e.getAttribute("aria-label") || byIds(e.getAttribute("aria-labelledby")).map((x) => x.textContent).join(" ") || e.getAttribute("title") || "");
    // Words that say which one is on, beside the name of the option.
    const CHOSEN = /\b(selected|current(ly)?|active|chosen|picked|on|default|applied|enabled|added|saved|your|now|viewing|showing|playing|in use|you|check(ed)?|check_\w+|done|radio_\w+)\b/i;
    // Buttons whose icon, or whose word, is swapped when they are on: a crossed-out microphone, an eye, a filled star.
    const SWAPS = /\b(mute|unmute|hide|show|play|pause|lock|unlock|mic|microphone|camera|video|sound|audio|volume|speaker|favou?rite|star|like|love|save|bookmark|follow|watch|expand|collapse|full ?screen|notifications?|alerts?|stop|start|turn|captions?|hand|record|pin|unpin|visib\w*|share|sharing)\b/i;
    /**
     * Whether what the options hold says which one is on, so that equal styles prove nothing: a word ("Following" among "Follow", "Pro, your
     * plan"), a drawing the others share and this one lacks, a line beside the group ("Sorted by newest"), stars up to the fourth.
     */
    const toldInside = (mine, others, items, group) => {
      const at = (e) => upTo(e, items, group), [own, rest] = [leaves(at(mine)), others.map((o) => leaves(at(o)))];
      const [art, arts] = [drawings(at(mine)), others.map((o) => drawings(at(o)))];
      const name = nameOf(mine), names = others.map(nameOf);
      const odd = (x, list) => list.length > 1 && new Set(list).size === 1 && list[0] !== x;
      if (own.some((t, i) => odd(t, rest.map((r) => r[i])))) return true;
      if (own.slice(1).some((t) => words(t).length <= 3 && CHOSEN.test(t)) || (own.length === 1 && CHOSEN.test(own[0]) && words(own[0]).length > 1)) return true;
      // "Follow" and "Following", "Mute" and "Unmute", "Show" and "Hide": one button's two words, not two options.
      const bare = (t) => (words(t)[0] || "").replace(/^(un|dis|de|en)(?=\w{3})/, "").slice(0, 4);
      if (own.some((t, i) => rest.some((r) => r[i] && words(r[i])[0] !== words(t)[0] && bare(r[i]) === bare(t) && bare(t))) || (others.length === 1 && /^(on|off|show|hide|play|pause)$/i.test(name))) return true;
      if (new Set(names).size > 1 && new Set([name, ...names]).size < items.length) return true;
      if (art !== arts[0] || new Set(arts).size > 1) {
        if (arts.length === 1 || new Set([art, ...arts]).size < items.length || SWAPS.test(name)) return true;
      } else if (art && !readable(mine) && mine.matches("[role=radio], label")) return true; // stars, all of them filled
      // A scale: everything up to the chosen one is filled.
      const k = items.indexOf(mine), like = (e) => alike(looks(at(e)), looks(at(mine)));
      if (k && items.length > 3 && (!readable(mine) || items.every((e) => /^\d+$/.test(readable(e)))) && items.slice(0, k).every(like) && !items.slice(k + 1).some(like)) return true;
      // "Color: navy" beside the swatches.
      const said = words(name).join(" ");
      for (let a = group, i = 0; said && a && i < 3 && !a.matches("body, main"); i++, a = a.parentElement)
        for (const e of [a, ...a.querySelectorAll("*")]) {
          if (!ownText(e) || items.some((x) => at(x).contains(e)) || e.closest(CONTROLS) || !seen(e)) continue;
          const t = words(e.contains(mine) ? ownText(e) : readable(e));
          if (t.length <= 4 && ` ${t.join(" ")}`.endsWith(` ${said}`)) return true;
        }
      return false;
    };
    const choice = (items, isOn, group) => {
      const on = items.filter((e) => isOn(e)), rest = items.filter((e) => !isOn(e) && !off(e));
      if (!on.length || !rest.length || items.length > MANY || on.some(off) || items.some((a) => items.some((b) => a !== b && a.contains(b)))) return;
      // Side by side: the options of one question, not two buttons at two ends of a page.
      if (new Set(items.map((e) => upTo(e, items, group).parentElement)).size > 1) return;
      const around = group.parentElement && !group.parentElement.matches("body, main, html") ? group.parentElement : group;
      const left = on.map((e) => (toldInside(e, rest, [e, ...rest].sort((a, b) => items.indexOf(a) - items.indexOf(b)), group) ? null : unmarked(e, rest, group, around, SAME_INK)));
      if (left.every(Boolean)) add("current-mark", on[0], `${nameOf(on[0]) ? quote(nameOf(on[0])) : "one of these"} is the chosen one, and ${/^only/.test(left[0]) ? "looks like the others" : left[0].replace("every other", "the others")}`);
    };
    for (const attr of ["aria-pressed", "aria-checked", "aria-selected"]) {
      const done = new Set();
      for (const on of doc.querySelectorAll(`[${attr}=true]`)) {
        // A switch moves its thumb, and tabs are read above.
        if (on.matches("[role=switch], [role=tab], input") || !seen(on) || on.closest('[aria-hidden="true"], [inert]')) continue;
        const kin = (e) => e.localName === on.localName && e.getAttribute("role") === on.getAttribute("role") && /^(true|false)$/.test(e.getAttribute(attr)) && seen(e);
        let group = on.parentElement;
        while (group && ![...group.querySelectorAll(`[${attr}=false]`)].some(kin)) group = group.parentElement;
        if (!group || done.has(group)) continue;
        done.add(group);
        const items = [...group.querySelectorAll(`[${attr}]`)].filter(kin);
        // A box to tick that the browser draws shows its own state.
        if (items.some((e) => [...upTo(e, items, group).querySelectorAll("input")].some(seen))) continue;
        choice(items, (e) => e.getAttribute(attr) === "true", group);
      }
    }
    // Radio buttons drawn as something else: the button itself hidden, its label the option.
    const sets = new Map();
    for (const r of doc.querySelectorAll("input[type=radio][name]")) {
      const key = `${[...doc.forms].indexOf(r.form)} ${r.name}`;
      sets.set(key, [...(sets.get(key) || []), r]);
    }
    for (const set of sets.values()) {
      const labels = set.map((r) => (r.labels || [])[0]).filter((l) => l && seen(l));
      if (set.length < 2 || labels.length < set.length || new Set(labels).size < set.length || set.some((r) => seen(r) && box(r).right > 0)) continue;
      // The label holds its button, or the two stand in a row with nothing else that could be the mark.
      if (!set.every((r, i) => labels[i].contains(r) || [...labels[i].parentElement.children].every((c) => c.matches("input, label, legend")))) continue;
      let group = labels[0].parentElement;
      while (group && !labels.every((l) => group.contains(l))) group = group.parentElement;
      choice(labels, (l) => set[labels.indexOf(l)].checked, group);
    }
    // A list outside a nav that marks its open item: a mailbox, a settings menu in an aside.
    for (const mine of doc.querySelectorAll("[aria-current=page], [aria-current=true], [aria-current=location]")) {
      if (!seen(mine) || !readable(mine) || mine.closest(`nav, [role=navigation], footer, table, [role=grid], [aria-hidden="true"], ${CRUMBS}`)) continue;
      const group = mine.closest("ul, menu, aside, [role=list], [role=group], [role=menu]");
      if (!group || !group.contains(mine.parentElement)) continue;
      const others = [...group.querySelectorAll(mine.localName)].filter((e) => e !== mine && seen(e) && readable(e) && !off(e) && !e.contains(mine) && !mine.contains(e));
      const items = [mine, ...others];
      if (others.length < 2 || others.length > MANY || others.some((e) => /^(page|true|location)$/.test(e.getAttribute("aria-current") || "")) || new Set(items.map((e) => upTo(e, items, group).parentElement)).size > 1) continue;
      const left = toldInside(mine, others, items, group) ? null : unmarked(mine, others, group, group, SAME_INK);
      if (left) add("current-mark", mine, `${quote(readable(mine))} is the current one, and ${/^only/.test(left) ? "looks like every other" : left}`);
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
  // What a list or a column calls the part that is taken and the part that is not.
  const USED_NAME = "used|in use|taken|filled|booked|sold|spent|claimed|assigned|allocated|reserved|occupied|redeemed|on loan|checked out";
  const LEFT_NAME = "left|remaining|available|free|unused|left over";
  const SIGN = "[A-Z]{1,3}\\$|[$€£¥₹₩₪]|(?:USD|EUR|GBP|CAD|AUD|CHF|SEK|NOK|DKK|INR|JPY)(?![A-Za-z])|kr(?![a-z])";
  // Thousands in groups, and the mark before the decimals: 1,280.50 or 1.280,50. "1.280" is a number either way, so a column is read both ways.
  const DIGITS = { point: ["\\d{1,3}(?:,\\d{2,3})*,\\d{3}|\\d{1,3}(?:[ \u00a0\u202f'\u2019]\\d{3})+|\\d+", "\\."], comma: ["\\d{1,3}(?:[. \u00a0\u202f'\u2019]\\d{3})+|\\d+", ","] };
  const AMOUNT = Object.fromEntries(Object.entries(DIGITS).map(([mark, [whole, point]]) => [mark, new RegExp(`^(\\()?([-+]?) ?(${SIGN})? ?([-+]?)(${whole})?(?:${point}(\\d+))?(?:(k|K|mn|m|M|bn|b|B)(?!\\p{L}))? ?(${SIGN}|%|\\p{L}+)?(\\))?$`, "u")]));
  /**
   * An amount as { v, half, unit }, `half` being half a unit of the precision it is shown in. An empty cell or a dash is { blank }, "Free" is 0,
   * and anything else is null: a date, a range, "~20", "12 of 20", "$5/mo", "3rd".
   */
  function amount(text, mark = "point") {
    const t = squash(text).replace(/[\u2212\u2013](?= ?[$€£¥\d.])/g, "-");
    if (/^[-\u2013\u2014]?$/.test(t)) return { blank: true };
    if (/^(free|included|waived|no charge)$/i.test(t)) return { v: 0, half: 0, unit: "", free: true };
    const clock = /^(\d+) ?h(?:(?:ou)?rs?)? ?(\d{1,2}) ?m(?:in(?:ute)?s?)?$|^(\d+):([0-5]\d)$/i.exec(t);
    if (clock) return { v: 60 * Number(clock[1] ?? clock[3]) + Number(clock[2] ?? clock[4]), half: 0.5, unit: "h:m" };
    const m = AMOUNT[mark].exec(t);
    if (!m || (m[5] === undefined && m[6] === undefined) || !m[1] !== !m[9] || (m[2] && m[4])) return null;
    const money = m[3] || (m[8] && new RegExp(`^(?:${SIGN})$`).test(m[8]) ? m[8] : ""), word = m[8] && m[8] !== money ? m[8].toLowerCase() : "";
    if (/^(am|pm|st|nd|rd|th|x|of|to|hundred|thousand|million|billion|dozen|each)$/.test(word) || (word && word !== "%" && (m[1] || m[3])) || (word === "%" && m[3])) return null;
    const lower = /^[mb]$/.test(m[7] || "") && !money, times = m[7] && !lower ? { k: 1e3, m: 1e6, b: 1e9 }[m[7][0].toLowerCase()] : 1;
    const v = Number(`${(m[5] || "0").replace(/\D/g, "")}.${m[6] || 0}`) * times;
    return { v: m[1] || m[2] === "-" || m[4] === "-" ? -v : v, half: 0.5 * 10 ** -(m[6] || "").length * times, unit: money || (lower ? m[7] : word.replace(/s$/, "")) };
  }
  /** Amounts that can be added: one unit, or some with none beside it. Hours and minutes are made minutes. Null for two units. */
  function oneUnit(rows) {
    const say = (r) => (r.blank || r.free ? "" : r.unit);
    let units = new Set(rows.map(say).filter(Boolean));
    if (units.has("h:m")) {
      if (rows.some((r) => !r.blank && !r.free && r.v && !/^(h:m|h|hr|hour|m|min|minute)$/.test(r.unit))) return null;
      rows = rows.map((r) => (/^h(r|our)?$/.test(r.unit || "") ? { ...r, v: 60 * r.v, half: 0.5 } : r));
      units = new Set(["h:m"]);
    }
    const unit = [...units][0] || "";
    return units.size > 1 || (unit === "%" && rows.some((r) => !r.blank && r.unit !== "%")) ? null : { rows, unit };
  }
  /**
   * What `rows` come to when that is not `sum`: { sum }, the nearest way to add them up. Null when some way makes it. A total may be of
   * every row, of the rows since the last total, of that total and the rows after it, or of the totals, or be the first total less the others; a row that is itself the sum of its
   * neighbors may stand for them.
   */
  function makes(rows, sum, exact) {
    const live = rows.map((r) => ({ ...r, ways: [...r.ways] }));
    for (let i = 0; i < live.length; i++)
      for (const step of [1, -1])
        for (let k = i + step, n = 0, h = live[i].half, count = 0; live[k] && !live[k].total && !live[i].total; k += step) {
          if (live[k].blank || live[i].blank) continue;
          n += live[k].v; h += live[k].half;
          if (++count > 1 && Math.abs(n - live[i].v) <= (exact ? 0 : h) + 1e-6 && !live[i].ways.includes(0)) live[i].ways.push(0);
        }
    const totals = live.flatMap((r, i) => (r.total && !r.blank ? [i] : [])), at = totals[totals.length - 1];
    const starts = [{ from: 0, base: [] }, ...totals.flatMap((i, k) => [{ from: i + 1, base: [] }, { from: i + 1, base: [live[i]] }, { from: at + 1, base: totals.slice(k).map((j) => live[j]) }, { from: at + 1, base: totals.slice(k).map((j) => live[j]), less: true }])];
    const gap = live.some((r) => r.blank);
    // The last rows alone, under a heading of their own, or one row that is the whole with its parts under it.
    const near = (n, h) => Math.abs(n - sum.v) <= (exact ? 0 : h + sum.half) + 1e-6;
    for (let i = live.length - 1, n = 0, h = 0; i >= 0; i--) {
      if (live[i].blank) continue;
      n += live[i].v; h += live[i].half;
      if ((i < live.length - 1 && near(n, h)) || (live.length > 2 && near(live[i].v, live[i].half))) return null;
    }
    let best = null;
    for (const { from, base, less } of starts) {
      const parts = live.slice(from).filter((r) => !r.total && !r.blank);
      if (!parts.length && !base.length) continue;
      if (parts.reduce((n, r) => n * r.ways.length, 1) > 4096) return null;
      const slack = exact ? 0 : [...parts, ...base, sum].reduce((n, r) => n + r.half, 0);
      let sums = [base.reduce((n, r, i) => n + (less && i ? -r.v : r.v), 0)];
      for (const r of parts) sums = sums.flatMap((n) => r.ways.map((w) => n + w * r.v));
      for (const n of sums) {
        if (Math.abs(n - sum.v) <= slack + 1e-6 || (gap && n < sum.v)) return null;
        if (parts.length + base.length > 1 && (best === null || Math.abs(n - sum.v) < Math.abs(best - sum.v))) best = n;
      }
    }
    return best === null ? null : { sum: best };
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
    return ratio(a, b) < FAINT && Math.max(...moved) - Math.min(...moved) <= 8;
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
