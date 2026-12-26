/* check-app's part inside the page: it runs screen.js, crowding.js and axe, and says for each finding which element it is on and
 * what a person would call that element. It reads the page and changes nothing on it. Load screen.js and crowding.js first. */
(() => {
  if (globalThis.checkApp) return;
  const squash = (s) => (s || "").replace(/\s+/g, " ").trim();
  const els = [];
  const ids = new Map();
  const hold = (el) => {
    if (!ids.has(el)) ids.set(el, els.push(el) - 1);
    return ids.get(el);
  };

  // screen.js and crowding.js name an element by asking orreryScreen.selector, at the moment they report it.
  const readableSelector = globalThis.orreryScreen.selector;
  globalThis.orreryScreen.selector = (el) => `#check-app:${hold(el)}`;

  /** The control a person would point at: the word inside a button is the button. */
  const owner = (el) => el.closest("button, a[href], summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=option]") || el;

  const KINDS = { a: "link", button: "button", summary: "disclosure", select: "list", textarea: "field", img: "picture", svg: "drawing", table: "table", td: "table cell", th: "column heading", li: "list item", label: "label", p: "text", h1: "heading", h2: "heading", h3: "heading", h4: "heading", h5: "heading", h6: "heading" };
  const ROLES = { button: "button", link: "link", tab: "tab", switch: "switch", checkbox: "checkbox", radio: "option", combobox: "list", menuitem: "menu item", option: "option", dialog: "dialog", menu: "menu" };
  const kindOf = (el) => {
    if (el === document.body || el === document.documentElement) return "page";
    if (el.localName === "input") return /^(button|submit|reset|image)$/.test(el.type) ? "button" : /^(checkbox|radio)$/.test(el.type) ? el.type.replace("radio", "option") : "field";
    return ROLES[el.getAttribute("role")] || KINDS[el.localName] || (squash(el.textContent) ? "text" : "box");
  };
  const textOf = (el) => squash(el.innerText ?? el.textContent);
  const wordsOf = (el) => {
    if (el === document.body || el === document.documentElement) return "";
    const byIds = squash((el.getAttribute("aria-labelledby") || "").split(" ").map((id) => document.getElementById(id)?.textContent || "").join(" "));
    const field = el.matches("input, select, textarea");
    return (
      squash(el.getAttribute("aria-label")) || byIds || (field ? squash([...(el.labels || [])].map(textOf).join(" ")) : textOf(el)) ||
      squash(el.getAttribute("alt") || el.getAttribute("placeholder") || el.getAttribute("title") || (/^(button|submit|reset)$/.test(el.type) ? el.value : "") || el.querySelector("img[alt]")?.getAttribute("alt"))
    ).slice(0, 80);
  };
  const nearOf = (el) => {
    for (let a = el.parentElement, i = 0; a && i < 4 && a !== document.body; i++, a = a.parentElement) {
      const t = textOf(a);
      if (t) return t.split(/(?<=[.?!])\s|\n/)[0].slice(0, 60);
    }
    return "";
  };

  /* The component's name, when the page says it: Orrery's class, shadcn's data-slot, or in a React development build the
   * function that drew the element. A minified name says nothing, so a short or odd one is left out. */
  const pascal = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
  const WRAPPERS = /^(Primitive|Slot|Comp|Component|Anonymous|Root|Provider|Consumer|Fragment|Render|Element|Box)|(Provider|Context|Boundary|Router|Wrapper|Impl|Handler)$/;
  const componentOf = (el) => {
    for (let a = el, i = 0; a && i < 2; i++, a = a.parentElement) {
      const orr = /(?:^| )orr-([a-z]+(?:-[a-z]+)*)(?: |__|$)/.exec(a.getAttribute("class") || "");
      if (orr) return pascal(orr[1]);
      const slot = a.getAttribute("data-slot") || a.getAttribute("data-component");
      if (slot && /^[a-z][a-z0-9-]*$/i.test(slot)) return pascal(slot);
    }
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber"));
    for (let f = key && el[key]._debugOwner, i = 0; f && i < 4; i++, f = f._debugOwner) {
      const name = f.type?.displayName || f.type?.name || f.name;
      if (name && /^[A-Z][a-z]+[A-Za-z]*$/.test(name) && name.length >= 4 && !WRAPPERS.test(name)) return name;
    }
    return "";
  };

  /** One element, apart from every other: the same in another window as long as the page is built the same. */
  const keyOf = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement)
      parts.unshift(`${e.localName}:${e.parentElement ? [...e.parentElement.children].indexOf(e) : 0}`);
    return parts.join("/") || "body";
  };
  /** What alike things share: ten rows' buttons have one shape. */
  const shapeOf = (el) => {
    const parts = [];
    for (let e = el, i = 0; e && e !== document.body && i < 4; i++, e = e.parentElement) parts.unshift(`${e.localName}.${[...e.classList].sort().join(".")}${e.getAttribute("role") || ""}`);
    return `${kindOf(el)} ${parts.join(">")}`;
  };
  const describe = (el) => ({ key: keyOf(el), shape: shapeOf(el), kind: kindOf(el), words: wordsOf(el), near: wordsOf(el) ? "" : nearOf(el), component: componentOf(el), selector: el === document.documentElement ? "html" : readableSelector(el) });

  /** A link that a script on the page may be handling: its address says nothing about what a click does. */
  const handled = (el) => {
    if (el.matches("[role], [aria-expanded], [aria-controls], [aria-haspopup], [data-toggle], [data-bs-toggle], [data-action], [data-target]")) return true;
    const up = [];
    for (let e = el; e; e = e.parentElement) up.push(e);
    const listens = (e) => !!e.onclick || !!globalThis.checkAppListens?.has(e);
    // React hears every click at its root, so there only a handler it was given counts.
    const props = (e) => e[Object.keys(e).find((k) => k.startsWith("__reactProps"))];
    if (props(el)) return listens(el) || up.some((e) => props(e)?.onClick);
    // Elsewhere one listener far up often serves many links. Not on the window: the browser driver has its own there.
    return [...up, document].some(listens);
  };

  /* Where screen.js is right for an Artifact page and wrong for an app, it is left out here. */
  const CONTROL = "button, a[href], summary, [role=button], [role=tab], [role=switch], [role=menuitem]";
  const shown = (el) => !el.checkVisibility || el.checkVisibility({ visibilityProperty: true });
  /** A menu that shows on hover and also opens when its button is pressed. */
  const pressable = (el) => {
    for (let e = el, i = 0; e && i < 3; i++, e = e.parentElement) if (e.parentElement?.querySelector(":scope > [aria-expanded], :scope > [aria-haspopup]")) return true;
    return false;
  };
  const needless = (el, check, detail) => {
    // A link nobody sees now is not on the screen.
    if (check === "dead-link") return !shown(el);
    if (check === "hidden-label")
      // A list drawn as a button, outside a form, shows its own choice ("Admin" in a member's row), as a native one does.
      // A box drawn see-through is a button in disguise, and what is drawn in its place says what it is.
      return (el.matches("button") && !el.closest("form") && squash(el.textContent) !== "") || (el.matches("[type=checkbox], [type=radio]") && getComputedStyle(el).opacity === "0");
    if (check !== "hover-only") return false;
    if (!/^the title /.test(detail)) return pressable(el);
    // In a control it is the control's name, or adds to it: a shortcut, a longer explanation.
    if (el.closest(CONTROL)) return true;
    const title = el.getAttribute("title") || "";
    return (
      // Round a control, it is the control's name over again. With nothing drawn, or written for a machine, it is data.
      !!el.querySelector(CONTROL) || !squash(el.textContent) && el.getBoundingClientRect().width < 8 || /\w=[^ ]*&/.test(title)
    );
  };

  const found = (el, rule, data = {}) => ({ rule, data, el: hold(el), thing: describe(el) });

  // Rules of the Artifact page's own taste stay out: boxes in boxes, rows of tiles, and a frame drawn twice over.
  const TASTE = new Set(["tile-row", "tile-grid", "nested-cards", "needless-layer"]);

  globalThis.checkApp = {
    hold,
    describe,
    el: (id) => els[id],
    /** screen.js and crowding.js, with each finding on its element. */
    screen(phone) {
      const out = [...globalThis.orreryScreen(document, { phone }), ...globalThis.orreryCrowding(document)];
      return out.flatMap(({ check, selector, detail }) => {
        const el = els[Number(selector.split(":")[1])];
        if (!el || TASTE.has(check) || needless(el, check, detail)) return [];
        const page = check === "sideways-scroll" && /^the page scrolls sideways/.test(detail);
        const data = { detail };
        if (check === "dead-link") data.handled = handled(el);
        const one = found(page ? document.body : owner(el), check, data);
        // The number goes where the trouble starts, not round the whole page.
        if (page) one.el = hold(el === document.documentElement ? document.body : el);
        return [one];
      });
    },
    /** axe's violations, contrast with its numbers. Frames are someone else's page. */
    async axe() {
      const { violations } = await globalThis.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, iframes: false, resultTypes: ["violations"] });
      return violations.flatMap((v) =>
        v.nodes.flatMap((node) => {
          let el = null;
          try {
            el = node.target.length === 1 && typeof node.target[0] === "string" ? document.querySelector(node.target[0]) : null;
          } catch {
            /* a selector the page cannot read back */
          }
          // The browser's own tick box and radio button, with their labels, are exempt from the size rule.
          if (el && v.id === "image-alt" && (el.getBoundingClientRect().width < 3 || el.getBoundingClientRect().height < 3)) return [];
          if (!el || (v.id === "target-size" && el.matches("input[type=checkbox], input[type=radio]"))) return [];
          const contrast = node.any.find((c) => c.id === "color-contrast")?.data;
          const data = contrast ? { ratio: Number(contrast.contrastRatio), need: parseFloat(contrast.expectedContrastRatio) } : { help: v.help };
          return [found(owner(el), v.id, data)];
        }),
      );
    },
    /** Whether the page has a tag that fits it to a phone. */
    viewport: () => (document.querySelector('meta[name="viewport" i]') ? [] : [found(document.body, "error-viewport")]),
    /** Where each held element is on the whole page now, or null when it draws nothing. */
    rects: (list) =>
      list.map((id) => {
        const el = els[id];
        if (!el?.isConnected) return null;
        if (el === document.body || el === document.documentElement) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || (el.checkVisibility && !el.checkVisibility())) return null;
        // Scrolled or cut out of sight inside a box of its own: a number there would point at nothing.
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        let fixed = false;
        for (let a = el; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          const s = getComputedStyle(a);
          fixed ||= s.position === "fixed";
          if (a === el || (s.overflowX === "visible" && s.overflowY === "visible")) continue;
          const b = a.getBoundingClientRect();
          if (x < b.left || x > b.right || y < b.top || y > b.bottom) return null;
        }
        if (fixed && (y < 0 || y > innerHeight)) return null;
        return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height };
      }),
  };
})();
