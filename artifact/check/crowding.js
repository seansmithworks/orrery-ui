/* Two more checks on a drawn page: things packed too tight, and frames that hold nothing apart. Pure in-page DOM code: no Node APIs.
 * Usage: globalThis.orreryCrowding(document) -> [{ check, selector, detail }], empty when nothing is wrong. Load screen.js first (it
 * names the elements). Each stays silent when it cannot tell: README.md says what each one leaves alone. */
(() => {
  const CHECKS = ["crowding", "needless-layer"];
  const TOUCH = 4; // px: closer than this, two drawn controls read as one
  const RIM = 32; // px: a frame this close round another, on every side, has nothing of its own in it
  const FLOATS = "dialog, [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=tooltip], [popover]";
  const GROUPS = "[role=group], [role=radiogroup], [role=tablist], [role=toolbar], [role=menu], [role=listbox], [role=grid], table, nav, [aria-roledescription]";
  const FIELD = "input:not([type=checkbox], [type=radio], [type=hidden], [type=range], [type=submit], [type=button], [type=reset], [type=color]), select, textarea, [role=combobox], [role=textbox], [contenteditable=true]";
  const PICKS = "input[type=checkbox], input[type=radio], [role=checkbox], [role=radio], [role=switch]";
  const PRESS = "button, a[href], [role=button], input[type=submit], input[type=button]";
  const MEDIA = "img, picture, video, canvas, iframe, figure, object, embed";

  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const quote = (s) => `"${squash(s).slice(0, 48)}"`;

  function orreryCrowding(doc) {
    const win = doc.defaultView;
    const styles = new Map(), boxes = new Map();
    const cs = (el) => styles.get(el) ?? styles.set(el, win.getComputedStyle(el)).get(el);
    const box = (el) => boxes.get(el) ?? boxes.set(el, el.getBoundingClientRect()).get(el);
    const out = [];
    const add = (check, el, detail) => out.push({ check, selector: globalThis.orreryScreen?.selector(el) ?? el.localName, detail });
    const all = [...doc.body.querySelectorAll("*")].filter((e) => !/^(script|style|template|noscript|link|meta|br)$/i.test(e.localName) && !e.closest("svg *"));

    // display: contents draws no box: it hides nothing, frames nothing, and what it holds sits in the box around it.
    const boxless = (el) => cs(el).display === "contents";
    const up = (el) => { let p = el.parentElement; while (p && boxless(p)) p = p.parentElement; return p; };
    const kids = (el) => [...el.children].flatMap((c) => (boxless(c) ? kids(c) : [c]));
    const known = new Set(all), memo = new Map();
    const seen = (el) => {
      if (!el || el === doc.documentElement || el === doc.body) return true;
      if (memo.has(el)) return memo.get(el);
      const s = cs(el), r = box(el);
      // checkVisibility answers no for any element without a box, so a boxless one is as seen as what is around it.
      const ok = boxless(el) ? !/hidden|collapse/.test(s.visibility) && seen(el.parentElement) :
        (!el.checkVisibility || el.checkVisibility()) && s.display !== "none" && !/hidden|collapse/.test(s.visibility) && Number(s.opacity || 1) >= 0.1 &&
        !((r.width <= 2 || r.height <= 2) && s.overflow !== "visible") && !/inset\(\s*(50|100)%|(circle|ellipse)\(\s*0(px|%)?[\s)]/.test(s.clipPath || "") && seen(el.parentElement);
      memo.set(el, ok);
      return ok;
    };
    const clear = (c) => !c || c === "transparent" || /^(rgba|hsla)\(.*,\s*0(\.0+)?\)$|\/\s*0(\.0+)?%?\)$/.test(c);
    // A border in the color of its own fill is not a line anyone sees.
    const line = (el) => ["Top", "Right", "Bottom", "Left"].every((d) => parseFloat(cs(el)[`border${d}Width`]) > 0 && cs(el)[`border${d}Style`] !== "none" && !clear(cs(el)[`border${d}Color`]) && cs(el)[`border${d}Color`] !== cs(el).backgroundColor);
    // A shadow that lifts. An inset one, or one with neither blur nor offset, is a line; a framework's empty shadow is a list of clear ones.
    const layers = (el) => (cs(el).boxShadow || "").split(/,(?![^(]*\))/).map((l) => ({ ink: (/(rgba?|color|okl(?:ch|ab))\([^)]*\)|#\w+/.exec(l) || [""])[0], n: (l.replace(/(rgba?|color|okl(?:ch|ab))\([^)]*\)/, "").match(/-?[\d.]+(?=px)/g) || []).map(Number), inset: /inset/.test(l) })).filter((l) => l.n.length > 2 && !clear(l.ink));
    const lifted = (el) => layers(el).some((l) => !l.inset && l.n[2] > 0);
    const ringed = (el) => layers(el).some((l) => l.n[0] === 0 && l.n[1] === 0 && l.n[2] === 0 && l.n[3] > 0);
    const ground = (el) => { for (let a = up(el); a; a = up(a)) if (!clear(cs(a).backgroundColor)) return cs(a).backgroundColor; return "rgb(255, 255, 255)"; };
    const filled = (el) => /gradient\(/.test(cs(el).backgroundImage || "") || !clear(cs(el).backgroundColor) && cs(el).backgroundColor !== ground(el);
    const edged = (el) => line(el) || ringed(el);
    const framed = (el) => !boxless(el) && (edged(el) || lifted(el) || filled(el));
    /** The nearest thing round `el` that lies over the page: what is in one is not beside what is in another. */
    const floats = (el) => { for (let a = el; a && a !== doc.body; a = a.parentElement) if (a.matches(FLOATS) || (!boxless(a) && /fixed|absolute|sticky/.test(cs(a).position))) return a; return null; };

    const cuts = (a) => !/^(inline|contents)$/.test(cs(a).display) && /auto|scroll|hidden|clip/.test(`${cs(a).overflow} ${cs(a).overflowX} ${cs(a).overflowY}`);
    /** The boxes round `el` that cut it off: an absolute or fixed one escapes those that do not hold it. */
    const clips = (el) => {
      const found = [];
      let position = cs(el).position;
      for (let a = up(el); a && a !== doc.body && a !== doc.documentElement; a = up(a)) {
        const s = cs(a), turned = !!s.transform && s.transform !== "none";
        if (position === "fixed" ? !turned : position === "absolute" && !turned && (!s.position || s.position === "static")) continue;
        position = s.position;
        if (cuts(a)) found.push(a);
      }
      return found;
    };
    /** The part of `el`, or of the words `r` that `held` cuts, in view beside `other`, or null. What one scroller holds moves together,
     * so it cuts neither of the two. Every box the two comparisons below set side by side comes through here. */
    const view = (el, other, r = box(el), held = clips(el)) => {
      let { left, top, right, bottom } = r;
      for (const a of held) {
        const s = cs(a), r = box(a), x = s.overflowX || s.overflow, y = s.overflowY || s.overflow;
        if (a.contains(other) && /auto|scroll/.test(`${x} ${y}`)) break;
        const edge = (side) => parseFloat(s[`border${side}Width`]) || 0;
        if (x && x !== "visible") { left = Math.max(left, r.left + edge("Left")); right = Math.min(right, r.right - edge("Right")); }
        if (y && y !== "visible") { top = Math.max(top, r.top + edge("Top")); bottom = Math.min(bottom, r.bottom - edge("Bottom")); }
      }
      return right > left && bottom > top ? { left, top, right, bottom } : null;
    };

    // ---------- frames that hold nothing apart
    const CONTROLS = `${FIELD}, ${PICKS}, ${PRESS}, summary, [role=tab], [role=option], [role=menuitem], progress, meter, [role=progressbar], [role=slider]`;
    const isFrame = (el) => {
      if (!seen(el) || el.matches(`svg, ${MEDIA}, ${CONTROLS}, ${GROUPS}, body, main, tr, td, th, thead, tbody, li, code, kbd, mark`) || (el.matches("label") && !el.querySelector(PICKS)) || /^inline/.test(cs(el).display) || el.closest(`${MEDIA}, table, ${GROUPS}`)) return false;
      const r = box(el);
      return r.width >= 96 && r.height >= 32 && framed(el);
    };
    const frames = all.filter(isFrame);
    /** Everything drawn in `el`, outermost first: its own words, pictures, controls and frames. */
    const drawn = (el, found = []) => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && squash(n.nodeValue)) found.push(el);
        if (n.nodeType !== 1 || !known.has(n) || !seen(n)) continue;
        const r = box(n);
        if (!boxless(n) && n.matches(`svg, ${MEDIA}, table, ${CONTROLS}`) || (r.width > 0 && r.height > 0 && (framed(n) || ["Top", "Right", "Bottom", "Left"].some((d) => parseFloat(cs(n)[`border${d}Width`]) > 0 && !clear(cs(n)[`border${d}Color`]))))) found.push(n);
        else drawn(n, found);
      }
      return found;
    };
    const BUTTON = "button:not([role=switch], [role=checkbox], [role=radio]), [role=button], input[type=submit], input[type=button]";
    const told = new Set(), ids = new Map(), kinds = new Map();
    const idOf = (o) => ids.get(o) ?? ids.set(o, ids.size + 1).get(o);
    // Frames of one kind: the same class anywhere on the page, or with no class, the same tag in the same place.
    const kindOf = (el) => (el.className ? `${el.localName}.${el.className}` : `${el.localName} ${idOf(el.closest("ul, ol") ?? up(el))}`);
    for (const p of doc.querySelectorAll(PICKS)) for (let a = p.parentElement; a && a !== doc.body; a = a.parentElement) kinds.set(kindOf(a), (kinds.get(kindOf(a)) ?? new Set()).add(a));
    for (const outer of frames) {
      if (/auto|scroll/.test(cs(outer).overflowY) || outer.querySelector(MEDIA) || floats(outer)) continue;
      const items = drawn(outer), inner = items[0];
      if (items.length === 1 && inner !== outer && (isFrame(inner) || inner.matches("table")) && framed(inner) && (edged(outer) || lifted(outer) || edged(inner))) {
        const o = box(outer), i = box(inner);
        const rims = [i.left - o.left, o.right - i.right, i.top - o.top, o.bottom - i.bottom];
        // A fill that runs to the edge of its frame is that frame's own ground.
        const flush = !edged(inner) && !lifted(inner) && rims.every((g) => g <= 2);
        if (!flush && rims.every((g) => g >= 0 && g <= RIM)) { add("needless-layer", outer, "a frame whose only content is another frame: keep one"); told.add(inner); continue; }
      }
      // One tick box or switch with its words and nothing else, in a frame of its own. Several frames of one kind are a set of choices.
      const picks = edged(outer) ? [...outer.querySelectorAll(PICKS)].filter((p) => p.getAttribute("aria-hidden") !== "true") : [];
      if (picks.length === 1 && !picks[0].matches("input[type=radio], [role=radio]") && !outer.querySelector(`${BUTTON}, ${FIELD}, h1, h2, h3, h4`)) {
        const text = squash(outer.textContent), label = picks[0].closest("label") ?? picks[0].labels?.[0];
        const alone = kinds.get(kindOf(outer)).size === 1;
        if (alone && label && squash(label.textContent) === text && text.split(" ").length <= 16) { add("needless-layer", outer, `a frame round one choice, ${quote(text)}: the control has an edge of its own`); continue; }
      }
      if (edged(outer) && lifted(outer) && filled(outer) && !told.has(outer)) add("needless-layer", outer, "one edge drawn three times, as a fill, a line and a shadow: keep one");
    }

    // ---------- things packed too tight
    const press = all.filter((e) => e.matches(`${PRESS}, ${FIELD}`) && seen(e));
    // The drawn box of a control: a field often draws its edge on a wrapper.
    const shell = (el) => {
      if (framed(el)) return el;
      const p = up(el);
      return p && framed(p) && box(p).height <= box(el).height + 24 && [...p.querySelectorAll(FIELD)].filter(seen).length === 1 ? p : null;
    };
    const shells = [...new Set(press.map(shell).filter(Boolean))].filter((e) => box(e).height >= 24);
    // Joined on purpose: one corner is square and another is not, or all are and a neighbor or the box around them rounds the ends.
    // With square corners throughout, a brand's own look, only an edge shared whole says so: `flush` below.
    const radii = (el) => ["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map((c) => parseFloat(cs(el)[`border${c}Radius`]) || 0);
    const end = (el) => radii(el).includes(0) && radii(el).some((n) => n > 0);
    const ended = new Map();
    const byEnd = (p) => ended.get(p) ?? ended.set(p, kids(p).some(end)).get(p);
    const joined = (el) => end(el) || (radii(el).every((n) => !n) && ((/hidden|clip/.test(cs(up(el)).overflow) && radii(up(el)).some((n) => n > 0)) || byEnd(up(el))));
    // Three or more of one size in one box are a set: the days of a month, the keys of a pad, the photos of a grid.
    const sizes = new Map();
    const kind = (el) => { const p = el.closest("ul, ol") ?? up(el), m = sizes.get(p) ?? sizes.set(p, new Map()).get(p), k = `${Math.round(box(el).width)} ${Math.round(box(el).height)}`; return [m, k]; };
    for (const e of shells) { const [m, k] = kind(e); m.set(k, (m.get(k) ?? 0) + 1); }
    const ofSet = (el) => { const [m, k] = kind(el); return m.get(k) > 2; };
    const hit = new Set();
    /** Two square boxes drawn as one: side by side in one box with no gap and one height, or stacked with no gap and one width. */
    const flush = (a, b, m, n, dx, dy) => up(a) === up(b) && Math.max(dx, dy) <= 0.5 && [a, b].every((e) => radii(e).every((r) => !r)) &&
      (dx > dy ? Math.abs(m.top - n.top) <= 1 && Math.abs(m.bottom - n.bottom) <= 1 : Math.abs(m.left - n.left) <= 1 && Math.abs(m.right - n.right) <= 1);
    const rows = shells.map((el) => [el, box(el)]).sort((a, b) => a[1].top - b[1].top);
    rows.forEach(([a, p], i) => {
      for (let j = i + 1; j < rows.length && rows[j][1].top < p.bottom + TOUCH; j++) {
        const b = rows[j][0], m = view(a, b), n = view(b, a);
        if (!m || !n) continue;
        const dx = Math.max(m.left, n.left) - Math.min(m.right, n.right), dy = Math.max(m.top, n.top) - Math.min(m.bottom, n.bottom);
        // Side by side or one over the other, with a real length in common. Overlap is a layer, or a button set in a field.
        if (Math.max(dx, dy) < -0.5 || Math.max(dx, dy) >= TOUCH || Math.min(dx, dy) > -12) continue;
        if (hit.has(a) || hit.has(b) || a.contains(b) || b.contains(a) || floats(a) !== floats(b)) continue;
        if (a.closest(GROUPS) && a.closest(GROUPS) === b.closest(GROUPS)) continue;
        if (joined(a) || joined(b) || flush(a, b, m, n, dx, dy) || a.querySelector(MEDIA) || b.querySelector(MEDIA) || (ofSet(a) && ofSet(b))) continue;
        hit.add(a).add(b);
        add("crowding", b, `${quote(b.textContent || b.getAttribute("aria-label") || b.localName)} is ${Math.max(0, Math.round(Math.max(dx, dy)))}px from the control beside it: they read as one`);
      }
    });

    // A label nearer to the field above than to its own.
    const fields = [...new Set(press.filter((e) => e.matches(FIELD)).map((e) => shell(e) ?? e))];
    /** Where the words of `el` stand, without what is in its field and what is under `floor`. */
    const words = (el, not, floor, other) => {
      const rs = [], walk = doc.createTreeWalker(el, 4);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!squash(n.nodeValue) || not?.contains(n) || !seen(n.parentElement)) continue;
        const g = doc.createRange(), p = n.parentElement; g.selectNodeContents(n);
        // Its own element cuts words that run past it, as the boxes further out do.
        const held = cuts(p) ? [p, ...clips(p)] : clips(p);
        rs.push(...[...g.getClientRects()].filter((r) => r.width > 0 && r.height > 0).map((r) => view(p, other, r, held)).filter((r) => r && r.bottom <= floor + 1));
      }
      return rs.length ? { top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)) } : null;
    };
    for (const label of doc.querySelectorAll("label")) {
      const own = label.control ?? (label.htmlFor && doc.getElementById(label.htmlFor)) ?? label.querySelector(FIELD);
      if (!own || !own.matches(FIELD) || !seen(label) || !seen(own)) continue;
      const mine = shell(own) ?? own, f = view(mine, label), l = f && words(label, mine, f.top, mine);
      if (!l) continue;
      // The nearest field over the label, judged by what is in view of each beside the other.
      let above = Infinity;
      const over = fields.filter((e) => e !== mine && !e.contains(own) && floats(e) === floats(own)).map((e) => [e, view(e, label)]).filter(([, r]) => r && r.left < f.right && r.right > f.left && r.bottom <= f.top).sort((a, b) => b[1].bottom - a[1].bottom);
      for (const [e, r] of over) {
        const w = words(label, mine, f.top, e);
        if (w && r.bottom <= w.top + 1) { above = w.top - r.bottom; break; }
      }
      if (above > f.top - l.bottom) continue;
      // A hint between the two belongs to the label.
      const hint = label.parentElement.contains(mine) ? words(label.parentElement, mine, f.top, mine) : l;
      const below = f.top - Math.max(l.bottom, hint?.bottom ?? 0);
      if (above <= below) add("crowding", label, `${quote(label.textContent)} is ${Math.round(above)}px under the field above and ${Math.round(below)}px over its own: it reads as belonging to the wrong one`);
    }

    // A rounded card run into both sides of a wide window: the page has no margin.
    if (win.innerWidth >= 600)
      for (const el of frames) {
        const r = view(el, null);
        if (r && r.left < TOUCH && r.right > win.innerWidth - TOUCH && r.bottom - r.top >= 48 && parseFloat(cs(el).borderTopLeftRadius) >= 6 && parseFloat(cs(el).borderBottomRightRadius) >= 6 && !floats(el)) { add("crowding", el, "a rounded card run into both sides of the window: give the page a margin"); break; }
      }
    return out;
  }

  orreryCrowding.CHECKS = CHECKS;
  globalThis.orreryCrowding = orreryCrowding;
})();
