/* Finished-screen checks: what a machine can judge about a drawn page without taste. Pure in-page DOM code: no Node APIs.
 * Usage: globalThis.orreryScreen(document, { phone }) -> [{ check, selector, detail }], empty when nothing is wrong.
 * `phone` adds the two checks that are about a narrow window. Used by the page checker (check.mjs) and by eval lane 2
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
    "long-lines",
    "tile-row",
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

  const CONTROLS =
    'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="option"], [role="combobox"]';

  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const words = (s) => squash(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

  function orreryScreen(doc, { phone = false } = {}) {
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
        const c = resolve(el, role);
        if (c && paint.includes(c)) return role;
      }
      return null;
    };
    // A probe makes the browser style the whole page again, so each answer is kept. It turns
    // on what the probe inherits: the role's own value, and the color and scheme that value may refer to.
    const resolved = new Map();
    const resolve = (el, role) => {
      const at = (el.closest("svg") || el).parentElement, s = cs(at), value = s.getPropertyValue(`--${role}`).trim();
      const key = value && [value, s.color, s.colorScheme].join("|");
      if (key && resolved.has(key)) return resolved.get(key);
      const probe = doc.createElement("span");
      probe.style.cssText = `position:absolute;visibility:hidden;color:var(--${role})`;
      at.append(probe);
      const c = cs(probe).color;
      probe.remove();
      if (key) resolved.set(key, c);
      return c;
    };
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
      add("status-dot", el, `a ${role} dot${hidden ? ` for ${quote(hidden)}` : ""} with no word beside it: the color alone carries the status`);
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

    const clear = (c) => !c || c === "transparent" || /^(rgba|hsla)\(.*,\s*0(\.0+)?\)$|\/\s*0(\.0+)?%?\)$/.test(c);
    // ---------- a status in the color of its opposite
    // As the value of a data attribute any of these; as the end of a class name only the ones that name nothing but a status.
    const GOOD_NAME = /^(positive|success|successful|passed|ok|good)$/, BAD_NAME = /^(negative|danger|error|failed|failure|destructive|critical|bad)$/;
    const GOOD_CLASS = /^(positive|success)$/, BAD_CLASS = /^(negative|danger|error|failed|failure|critical)$/;
    // The mark says this and nothing else: "Paid", "Status: paid", "Payment failed", "2 errors". "Tax paid", "12% complete" and "Works offline" say more.
    const THING = "(?:(?:payment|build|deploy(?:ment)?|upload|sync|delivery|card|order|checks?|tests?|all|all tests|all checks|import|export|backup|request|job|run) )?";
    const GOOD_WORD = new RegExp(`^(?:${THING}(?:passed|passing|delivered|approved|succeeded)|paid|completed?|done|healthy|success|successful|resolved|on time|on track|up to date)$`);
    const BAD_WORD = new RegExp(`^(?:${THING}(?:failed|failing|declined|rejected)|[1-9]\\d* (?:errors?|failed|overdue)|errors?|overdue|past due|unpaid|not paid|expired|critical|outage|over budget)$`);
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
      // A class or tone called negative on "-0.4%" or "Down 4% from last month" may only mean the sign.
      if (!/\d/.test(readable(el))) says ||= named;
      if (!says || !seen(el)) continue;
      const [good, bad] = ["positive", "negative"].map((r) => resolve(el, r));
      if (!good || !bad || good === bad) continue;
      const wrong = says === "good" ? bad : good;
      if (!(text && s.color === wrong) && s.backgroundColor !== wrong && !(s.borderTopColor === wrong && parseFloat(s.borderTopWidth))) continue;
      add("status-swap", el, `${quote(readable(el) || [...names, ...classes].find((n) => GOOD_NAME.test(n) || BAD_NAME.test(n)))} says ${says} and is drawn in the ${says === "good" ? "negative" : "positive"} color`);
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
      return big && rest.length && rest.every((l) => l.size * 1.2 < big.size) ? { n: big.t, timed: rest.some((l) => TIME_LABEL.test(l.t)) } : null;
    };
    for (const row of all) {
      if (row.children.length < TILES || !seen(row) || row.closest("table, svg")) continue;
      const kids = [...row.children].filter(seen);
      const line = kids.filter((k) => Math.abs(box(k).top - box(kids[0]).top) <= 4);
      if (line.length < TILES) continue;
      const found = line.map(tile);
      if (found.includes(null)) continue;
      const nums = found.map((f) => f.n);
      // Along a row of days, hours or years the numbers are a scale or a clock; 1, 2, 3 are steps.
      if (found.filter((f) => f.timed).length >= found.length - 1 || nums.every((n) => /^(19|20)\d\d$/.test(n)) || nums.every((n, i) => !i || parseFloat(n) === parseFloat(nums[i - 1]) + 1)) continue;
      add("tile-row", row, `${nums.length} small numbers of one size in a row (${nums.slice(0, 5).join(", ")}): say the one that matters, and put the rest in a list or a table`);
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

    // ---------- the current page or the chosen tab
    const LOOK = ["backgroundColor", "backgroundImage", "fontWeight", "fontStyle", "fontSize", "textDecorationLine", "textDecorationThickness", "textTransform", "fontFamily", "outlineStyle", "boxShadow", "opacity", "transform", ...["Top", "Right", "Bottom", "Left"].flatMap((d) => [`border${d}Width`, `border${d}Style`, `border${d}Color`])];
    // What an item looks like apart from its words and their color.
    const looks = (el) => {
      const one = (e, pseudo) => { const s = cs(e, pseudo), drawn = s.textDecorationLine && s.textDecorationLine !== "none" ? (s.textDecorationColor === s.color ? "ink" : clear(s.textDecorationColor) && s.textDecorationColor ? "clear" : s.textDecorationColor) : ""; return drawn + LOOK.map((k) => (/^border.*Color$/.test(k) && !parseFloat(s[k.replace("Color", "Width")]) ? "" : s[k] === s.color ? "ink" : s[k])).join("|") + (pseudo ? s.content : ""); };
      const icon = (e) => (e.namespaceURI === "http://www.w3.org/2000/svg" ? [cs(e).fill, cs(e).stroke, cs(e).strokeWidth].map((v) => (v === cs(e).color ? "ink" : v)).join("|") : "");
      // An icon counts by its paint: every item has another drawing.
      const parts = [el, ...el.querySelectorAll("*")].filter((e) => !e.parentElement?.closest("svg"));
      const paints = (svg) => [...new Set([svg, ...svg.querySelectorAll("*")].map(icon))].sort().join(" ");
      // A sign beside the words: "\u2022 Home".
      const signs = readable(el).replace(/[\p{L}\p{N}\s.,:;()&/'"-]/gu, "");
      return parts.map((e) => `${/^(a|button|span)$/.test(e.localName) ? "" : e.localName}${e.localName === "svg" ? paints(e) : ""}${one(e)}${one(e, "::before")}${one(e, "::after")}`).join("\n") + signs;
    };
    for (const group of doc.querySelectorAll("nav, [role=navigation], [role=tablist]")) {
      if (!seen(group) || group.closest("footer")) continue;
      const tabs = group.matches("[role=tablist]");
      const items = [...group.querySelectorAll(tabs ? "[role=tab]" : "a[href], button, [aria-current]")].filter((e) => seen(e) && readable(e) && !e.closest("[aria-label*=breadcrumb i], [class*=breadcrumb i], ol") && !e.querySelector("[aria-current]"));
      const now = items.filter((e) => (tabs ? e.getAttribute("aria-selected") === "true" : /^(page|true|location|step)$/.test(e.getAttribute("aria-current") || "")));
      if (now.length !== 1) continue;
      const mine = now[0], others = items.filter((e) => e !== mine && (e.localName === mine.localName || !/^(a|button)$/.test(mine.localName)) && !(e.getAttribute("aria-disabled") === "true" || e.disabled));
      if (!others.length) continue;
      // The mark may be on a box around the link: the largest one that holds no other item.
      const up = (e) => { let a = e; while (a.parentElement !== group && ![mine, ...others].some((o) => o !== e && a.parentElement.contains(o))) a = a.parentElement; return a; };
      const same = others.filter((o) => looks(up(o)) === looks(up(mine)));
      // A "Get started" as bold as the current page is one look-alike; the mark is missing when most of them are.
      if (same.length * 2 <= others.length) continue;
      // Or a bar of its own that moves to the item: under it, over it or down its side.
      const bars = [...((tabs && group.parentElement) || group).querySelectorAll("*")].filter((e) => !readable(e) && ![mine, ...others].some((i) => i.contains(e) || e.contains(i)) && seen(e) && box(e).width > 0 && box(e).height > 0);
      // Placed by a clip or a transform, its box does not say where it is drawn: taken on trust.
      if (bars.some((e) => (cs(e).clipPath && cs(e).clipPath !== "none") || (cs(e).transform && cs(e).transform !== "none"))) continue;
      const mid = (e) => { const r = box(e); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
      const gap = (e, i) => Math.hypot(mid(e)[0] - mid(i)[0], mid(e)[1] - mid(i)[1]);
      if (bars.some((e) => box(e).width <= box(mine).width + 8 && box(e).height <= box(mine).height + 8 && others.every((o) => gap(e, mine) < gap(e, o)))) continue;
      const inks = [mine, same[0]].map((e) => rgb(cs([...e.querySelectorAll("*")].find((x) => ownText(x)) || e).color));
      // Blue against gray, or orange against blue, is a color of its own and not a shade of the text.
      if (inks[0] && inks[1] && ownColor(...inks)) continue;
      const apart = inks[0] && inks[1] ? ratio(...inks) : cs(mine).color === cs(same[0]).color ? 1 : Infinity;
      if (apart < MARK_CONTRAST) add("current-mark", mine, `${quote(readable(mine))} is the current one, and ${apart < 1.05 ? "looks like every other" : `only a shade of its text says so (${apart.toFixed(1)}:1 from the others)`}`);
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
