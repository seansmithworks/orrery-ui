# Screen as data

A screen is a JSON tree of kit components. A model writes the tree, `check.mjs` validates it against `kit/catalog.json`, and a renderer (not built yet) can turn a valid tree into the real components. The catalog stays the single source of truth: nothing here lists components itself.

## Shape

```json
{ "brand": "orrery",
  "root": { "type": "Stack", "props": { "gap": 16 }, "children": [
    { "type": "Figure", "props": { "value": 318, "label": "New accounts" } },
    { "type": "Button", "props": { "variant": "primary" }, "action": "send:Break down by region", "children": ["Break down by region"] }
  ]}}
```

- `brand`: a brand name. Brands differ through tokens only, so nothing else in the tree changes with it.
- `root`: one node.
- Node: `{ type, props?, children?, text?, action? }`.
  - `type`: a catalog component (`Stack`) or a part of a compound one (`DataList.Item`).
  - `props`: catalog props, JSON values only.
  - `children`: an array of nodes or plain strings.
  - `text`: a string, shorthand for text content.
  - `action`: `verb:payload`, verb one of `send`, `copy`, `retry`.

## Rules (`checkTree(tree, catalog)` returns `{ ok, errors: [{ path, rule, message }] }`)

1. R1: `type` exists in the catalog; compound components are used through their parts.
2. R2: every prop exists and its value matches the catalog (enum, type).
3. R3: required props and required parts are present.
4. R4: a part sits inside the parent its catalog entry names.
5. R5: no function or element props; chart `x` and `y` are field-name strings present in every `data` row.
6. R6: `action` uses an allowed verb.
7. R7: at most one `primary` Button per tree.
8. R8: no prop value that is a literal colour or size (`#ff0000`, `rgb(...)`, `12px`), no `className` or `style`. A prop with an enum may not contain one anywhere; a free-text prop (a title, label, alt, placeholder) may mention one in a sentence, as text children already may, but its whole value may not be one.
9. R9: nesting is at most 32 levels deep (the root is level 1); one error at the first node past the limit.
10. R10: a tree holds at most 2000 nodes, text children included; one error at the root, and nothing else is checked.
11. R11: a `Figure` `change` is a fraction unless `changeAs` is `"number"` (0.042 draws +4.2%), so `|change| > 5` (500%) is refused with the fix: divide by 100, or set `changeAs: "number"` for an absolute change such as -81. 500% passes real growth figures and refuses the absolute deltas and whole percents models write. It is a small explicit rule in `check.mjs`, not a catalog constraint: the catalog schema cannot say "unless `changeAs` is `number`".

12. R12: an address prop (any catalog prop marked `"format": "uri-reference"`: `Image` `src`, and `href` on `RowList.Row`, `NavList.Item`, `TabBar.Item`) must be a string of at most 2048 characters that is a relative reference, with no scheme and no host: `img/a.jpg`, `./a`, `../a`, `/orders/12`, `?page=2`, `#top`, optionally with a query and fragment. A link `href` may also be an absolute `https://host/path` address. An image `src` (marked `"x-loads": true`) is relative only, because the browser fetches it the moment the screen draws, so a remote image is a tracking beacon. Matching follows the URL parser: leading and trailing control characters and spaces are dropped, tabs and newlines are dropped anywhere, then anything that starts `letters:` is a scheme and is refused (`javascript:`, `data:`, `http:`, `mailto:`, `tel:`, `java<tab>script:` and `JaVaScRiPt:` alike; no scheme names are listed). Also refused: an empty string, `//host`, `/\host` and `\\host`, `https:` without `//` and a host (`https:example.com`, `https:/example.com`), user name or password in an https address, and a relative value that percent-decodes to a scheme or `//host`, or holds an entity such as `&colon;`. `HTTPS://Example.com` passes (schemes are case-insensitive), and so do internationalised and punycode hosts. `a/b:c` and `/a:b` pass; `a:b` does not, because it parses as scheme `a`. The catalog marks the props, so a new kit prop gets the check by carrying the same field, with no change to `check.mjs`.

Each message is one sentence: what is wrong, the JSON path, and the allowed values.

## Deliberately unsupported

- Functions and React elements (`formatX`, `onRemove`, `render`). A tree is data.
- Types the catalog does not contain fail R1.
- Literal colours, pixel sizes, `className`, `style`. Spacing and colour come from enum values and brand tokens.
- Streaming, flat id lists and a separate data model. The tree is nested and self-contained.

## A chat that draws

```
npm run chat:live
```

Opens nothing: it prints one address for a chat over a made-up kitchen, answered by the headless `claude` command on your own sign-in (`-- --model opus` for another model). The model answers in words and decides whether to add parts below them, one tree node a line in a fence marked `orrery`. Edit the facts beside it and the next answer changes. The files are in `gen/chat/`; `jobs/chat/blocks.ts` splits a reply.

## Use

```
npm run gen:check -- gen/examples/valid-summary.json
```

Exit 0 when valid, 1 otherwise; errors print as JSON lines. `gen/examples/` holds valid trees and one invalid tree per rule (`invalid-r1-...`). `npm test` runs them.
