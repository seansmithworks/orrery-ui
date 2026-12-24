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
    "number-align",
    "reduced-motion",
  ];
  // Running text squeezed past reading: lines this short, in a box this narrow, on text long enough for its lines to mean
  // something. The width keeps out a large headline, whose lines are short in characters and not in pixels.
  const SHORT_LINE = 14;
  const NARROW = 160;
  const MIN_LINES = 4;
  const MIN_WORDS = 8;
  const DOT_MAX = 20; // px each way: a status mark, not a badge or a bar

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
