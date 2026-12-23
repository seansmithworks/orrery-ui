# Orrery page checker

Decides whether an HTML page is an Orrery page, whatever its layout. Judges what renders (computed styles), not the markup. Tokens: `snapshot/tokens.json`.

```
node check/check.mjs <file.html|url> [...] [--json] [--theme light|dark|both] [--widths 375,1280] [--tokens tokens.json] [--brand brand.tokens.json]
node check/test.mjs        # kitchen-sink + mutations + non-Orrery page; exits 0 when all behave
```
With no browser, `npm test` (in the repo) runs `core.test.ts`, each rule's edges in jsdom, `screen.test.ts`, the finished-screen checks, and `check.test.ts` and `load.test.ts`, what the runner makes of a page that does not load, draws nothing or fails in one window.

Baseline: token VALUES from `snapshot/tokens.json` (or `--tokens`, e.g. a Tuner export, so a declared hued preset is legal), never the page's own `:root`. Defaults: both themes (emulated `colorScheme`), widths 375 and 1280. Playwright is resolved from `ORRERY_PLAYWRIGHT`, then `import('playwright')`.

Brand: `--brand` takes a brand file, and the baseline becomes head.py's output for it, so the brand accent is legal on `.os-button` and the focus ring and nowhere else. An invalid brand (bad file, locked path, accent that fails contrast) exits 2 with head.py's error line.

Exit codes: 0 all pages pass, 1 any page fails or fails to load, 2 bad usage. A page fails to load when the browser cannot open it, the server answers with an error status, or nothing is drawn on it.

## Rules
- `token-colors`: every resolved `:root` color token equals the baseline for the active theme, and every rendered color (text, background, visible borders and outlines, svg fill/stroke) equals a baseline token. Transparent and img/video/canvas/iframe content ignored. A hued accent passes if it is a token.
- `literal-values`: page-local `<style>` and `style=""` hold no color literals (hex, rgb, hsl, oklch, named) and no `box-shadow` other than `none` or `var()`. Only a block identical to head.py's output for the baseline (comments and whitespace aside) is skipped; a marker or padding does not exempt anything.
- `one-shadow`: at most one real shadow (box-shadow, text-shadow, `filter: drop-shadow`), on `.os-decisions.os-lift`; none in dark. Only a zero-offset zero-blur spread of 2px or less in the `--line` color (panel hairline) is exempt.
- `muted-on-layer2`: no `--text-muted` text on a `--layer-2` background.
- `contrast`: 4.5:1 for text (3:1 at 24px, or 18.66px bold), semi-transparent layers composited; text on gradients/images is skipped. The runner also Tabs through up to 40 stops: each focus ring needs 3:1 against the surface around it (worst of four sides).
- `fits-window`: at 375 no horizontal scroll. The runner clicks every `[aria-haspopup]`, `[aria-expanded=false]`, `summary` (up to 40) and plain `button` (up to 25, not form submits), reloading after any click that changed the page; also fails when html/body clip x-overflow while content sits past the edge; newly visible fixed/absolute elements, `[popover]`, `dialog[open]`, `[role=menu|listbox]` must sit 8px inside the viewport (sides; top and bottom for fixed), at both widths.
- `no-edge-bands`: no 2px+ left or right border whose other borders are at most half as wide (or transparent); horizontal gradient bars with a hard stop within 6px; best-effort 2-6px absolutely positioned bars pinned to a side (including `::before`/`::after`).
- `no-emoji-icons`: no `\p{Extended_Pictographic}` (arrows and (c)/(r)/tm are allowed), no `<i class*=icon>`, no icon fonts; svg `<text>` and `alt`/`aria-label`/`title` are scanned too. Inline svg inside a button or link is a warning only.

Judged by `screen.js`, which eval lane 2 runs on every drawn build and `gen/loop/screen.mjs` on every drawn tree. Those get all of it; a page here is not held to `tile-row`, `nested-cards` (a stat strip and a panel of options are Artifact parts) or the last three. Each stays silent when it cannot tell:

- `dead-link`: no link whose address is empty, `#`, a script, or an anchor that is not on the page. `#top`, `#/route`, links to other pages and the views of a `nav` that marks its current one are left alone; nothing is fetched.
- `hidden-label`: every visible field has a label a person can see. A placeholder, `title`, `aria-label` or a visually hidden label is not one. Left alone: a search or filter box, a field in a table cell or toolbar, a message box with a Send or Stop button, a quantity between its buttons, a checkbox or switch beside words, a list outside a form that shows its own choice, a unit beside a labelled amount, fields that share one question under a visible group title, and a field whose name stands in the text beside it.
- `hover-only`: no `title` that is the only place on the page to say something, and nothing with text or a control that CSS shows on `:hover` with no `:focus` rule that shows it too. Left alone: a `title` that names an icon button, `abbr`, `time`, `iframe`, `role=tooltip`. Hover done in script is not seen.
- `status-dot`: no mark up to 20px in the positive, negative or caution role that stands with no word beside it, or whose name only a screen reader gets. A sign (check, cross, arrow) and any other color are left alone, and so is a dot beside text, or in the box or cell next to one with text, when it has no name of its own. A dot under a column title such as Status is the value, and is judged.
- `status-swap`: nothing named or worded as a good result (`data-tone="positive"`, `badge--success`, "Paid") is drawn in the negative color, nor a bad one in the positive color. The whole text has to be the word: "0 failed", "Down 12%" and any other color are left alone, and so is a page without the status roles.
- `number-clash`: two numbers about one thing do not contradict each other. A percent on its own mark that is a hundred times the one in a sentence about the same thing (a fraction read as a whole number); a sentence in the present that names one row of a table and gives a count under a column's name that the cell does not. Left alone: another time ("had", "last month"), a bound ("over 5"), a sentence that names two rows or none.
- `long-lines`: at 1280 no running text (20 words or more) has over 100 characters on a line. The 100 is the check's own choice; WCAG 1.4.8 stops at 80. Table cells, code, links and controls are left alone.
- `tile-row`: no row of four or more small number tiles, each a number over or under a label in smaller type (kit/figure: use a DataList). Left alone: three or fewer, a grid that wraps, numbers no larger than their words (a DataList), days in a row, cards with a control or more than 14 words.
- `nested-cards`: boxes inside boxes: a box in a box in a box, or two boxes or more that hold three boxes or more between them. A box is a border on all four sides, a shadow, or a fill other than what is under it. One panel with cards in it is left alone, and so are fields, notes, quotes, code, tables, dialogs and lists.
- `current-mark`: in a `nav` or tab list, the item marked current looks different from the others by more than a shade of its text (under 3:1 between the two text colors). Any other difference passes: a fill, a weight, a line, a sign, a bar of its own under it (a bar placed by a clip or a transform is taken on trust). A menu that marks nothing in its markup is not judged.
- `reduced-motion`: under reduced motion, which the runner asks for, no running CSS animation moves or scales anything. A duration under 10ms, the usual reset, is not movement.
- `sideways-scroll`: at 375 the page does not scroll sideways and no words or controls are cut off at the edge. Left alone: a scroller of its own, a picture, a small clipped box, text that ends in an ellipsis, a panel parked off the screen.
- `squeezed-text`: at 375 no running text (8 words or more) stands in a column under 160px whose lines hold under 14 characters. Short labels, code and large headlines are left alone.
- `number-align`: amounts in a table column line up at its end, and so does the column's title. Left alone: dates, phone numbers, digits that name a thing (order, room, seat, port), numbers of one width, a column that mixes words and numbers, tables with merged cells.

Exemption: `data-orrery-exempt="token-colors literal-values contrast"` plus `data-orrery-why` (15+ non-space chars, 3+ words) excludes that element and its descendants from the named rules (for user-supplied colors such as a swatch). Only those three rules are exemptable; inline styles only, never page-local `<style>`, never the `:root` token check. Max 5 hosts; html, body, main, article, `.os-doc/.os-front/.os-evidence` or any host over half the viewport is refused. A refused exemption is a failing item; accepted ones are listed as pass-true items with the reason.

`core.js` and `screen.js` are browser-only (`globalThis.orreryCheck(document, opts)`, `globalThis.orreryScreen(document, { phone })`), so the Tuner can load them against an iframe document. `fixtures/build-*.py` regenerate the kitchen sink and mutations.
