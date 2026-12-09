# Mold-break audit: what in the kit fixes the Orrery look

**Answer.** Colour, type and corner radius can now change a lot. Brand riot breaks the mold completely. Launch, ledger and console read as different products, but each keeps Orrery's skeleton. Six things hold that skeleton in place, ranked below. Four kit literals became tokens (`kit.*`), and brand orrery renders byte-for-byte as before. The rest are findings: they would need a rule change, a token-pipeline feature, or a motion decision.

- Evidence: `docs/plans/mold-break/contact-sheet.png` has the 4 worlds as before/after pairs in light and dark. `contact-sheet-after.png` shows the after column only, for the stranger test. Each of the 16 captures is in `docs/plans/mold-break/`.
- Page: `example/worlds.html`. It shows the gallery; `?screen=<world>&brand=<orrery|world>&theme=<light|dark>` shows one frame.
- Control: the markup is identical in each pair. The rendered DOM of before and after (page plus held-open frames, with generated ids removed) hashes the same for all 8 pairs. Differences that came from markup: **zero**.

## What homogenises the look, ranked

| # | Fixed thing | Where | Effect | Status |
|---|---|---|---|---|
| 1 | Every control is drawn 44px tall | `kit/button/button.css:21`, `kit/field/field.css:41`, `kit/select/select.css:27`, `kit/tabs/tabs.css:52`, `kit/menu/menu.css:57`, `kit/select/select.css:152`, `kit/textarea/textarea.css:12` | Every world has the same vertical rhythm. A dense tool can't be dense: console still has 44px rows. | Still fixed (policy) |
| 2 | Control fills are `--page` | `kit/field/field.css:46`, `kit/select/select.css:32`, `kit/checkbox/checkbox.css:27`, `kit/radio/radio.css:56`, `kit/switch/switch.css:35`, `kit/textarea/textarea.css:17`, `kit/floating.css:17` | Inputs and popups take the page colour even inside a white card (riot has yellow inputs in white boxes). No brand can set a field fill. | Finding, needs a role |
| 3 | Selected and highlighted states are text-on-page | `kit/control.css:22-23`, `kit/floating.css:22-23`, `kit/tabs/tabs.css:82` | Checked boxes, on switches, the tab bar and the menu highlight all invert to ink in every brand. A pink checkbox is impossible. | Rule `accent-primary-and-ring-only` (DESIGN.md:30) |
| 4 | No depth other than a hairline | `kit/floating.css:20` (`--orr-floating-shadow: none`); `tokens/lib/system.mjs:102,133` (the `shadow` elevation drawing stops the build; the `-shadow` hook is always `none`) | Every world is flat with outlined boxes. Hard brutalist offsets, soft marketing lift and floating menus with shadows are all out of reach. | Finding, emitter not built |
| 5 | Kit-wide spacing inside components | `kit/button/button.css:23` (padding 16), the field and select insets, the card gap (16) and the dialog padding (24) | Proportions are the same everywhere; only Card's inset moved (now `kit.card-padding`). | Partly tokenised |
| 6 | Motion and press feel | `kit/kit.css:34-44` (`--orr-dur`, `--orr-ease`, `--orr-press-scale`, `--orr-hover-mix`, `--orr-press-mix`, `--orr-enter-scale`, `--orr-scrim-mix`) | Every brand moves the same: no bouncy consumer spring, no instant pro-tool snap. | Off-limits (Tuner, DESIGN.md §4) |
| 7 | Weights | were `font-weight: 500` and `600` in 8 rules | Every world had Orrery's medium labels and semibold titles. | **Tokenised**: `kit.weight-label`, `kit.weight-title` |
| 8 | Title face | titles inherited `--font-sans` | No display face for titles. | **Tokenised**: `kit.font-display` (riot sets Archivo Black, console sets Plex Mono) |
| 9 | Title size 17 | `kit/card/card.css:34`, `kit/dialog/dialog.css:68`, `kit/popover/popover.css:48` | Card and dialog titles stay small in every world. | Still fixed (rule clash, see below) |
| 10 | Control strokes and marks | input, select, checkbox, radio and switch borders all use `--text-muted` (for example `kit/field/field.css:44`); the glyph `strokeWidth={1.5}` in `kit/select/Select.tsx:38,54`, `kit/menu/Menu.tsx:39,63`, `kit/dialog/Dialog.tsx:168`; `--orr-checkbox-mark-width: 2` at `kit/checkbox/checkbox.css:14`; switch `36px` and `2px` at `kit/switch/switch.css:15,17` | Icons and marks stay the same weight when borders go to 3px (riot's chevron and tick look thin). | Finding |
| 11 | Focus ring style | `outline: var(--ring-width) solid var(--accent)` with offset `--ring-width` in every component (for example `kit/button/button.css:101`) | Width and colour follow the brand; the shape (solid, offset) does not. | Minor finding |
| 12 | Neutral and invert defaults in brand orrery | DESIGN.md:29 `brand-orrery-neutral` | Not a kit lock: new brands set hue freely. Listed so nobody hunts for it. | No action |

Already reachable through brand tokens (no kit change): radius (`radius.*`, including `radius-round: 0` for square radios and switches), stroke and ring width (`border.*`), fonts with web-font imports (`font.*` and its `fonts` list), every colour role, and the elevation fill and line per level.

## Kit change made (orrery unchanged)

- `tokens/base/kit.tokens.json`: a new system group `kit` with `font-display` (default `{font.sans}`), `weight-title` (600), `weight-label` (500) and `card-padding` (`{spacing.space-24}`). `lib/system.mjs` writes these into `<brand>.system.css` as `--kit-*`. A gate rejects an alias that is not a font or a contract dimension.
- The kit reads them in `card.css`, `dialog.css`, `popover.css` (titles), `button.css`, `field.css`, `tabs.css`, `menu.css` and `select.css` (labels), and `card.css` (inset).
- `rules/check-source.mjs`: `font-family-token` also accepts `--kit-font-*`, its rule statement and test are updated, and contract outputs (`tokens.json`, `orrery.css`, `solar.css`, Swift) are byte-identical. The only generated change for orrery and solar is the 4 added lines in each `*.system.css`.
- Proof: kit, kit-text and kit-baseline specs (see the report). The baseline compares computed styles, and those are unchanged.

## Brands

- `launch` (marketing): lilac and indigo, violet accent, Plus Jakarta 800 titles, 20/10 radii, 32 card inset.
- `ledger` (fintech): mint-grey, bank green, Manrope with JetBrains Mono figures, 12/8 radii, 20 inset.
- `console` (dev tool): graphite, lime, Plex Sans with Plex Mono titles, 4/3 radii, 16 inset.
- `riot` (loud brutalist): signal yellow, black 3px rules, link blue (pink in dark), Archivo Black display, zero radius everywhere.
- All pass the contrast gate in both modes. No opt-outs.

## Still fixed

- **Control height (44px)**: the `hit-target-rendered` floor. Button and Select could draw smaller with their `::after` hit area, but `<input>` takes no pseudo-element. A dense Field needs a wrapper hit area, which means a component change. Decision for Sean: allow a drawn height under the floor where a pseudo-element carries the hit area?
- **Title size**: `type-line-height-pair` and `type-role-size` accept only `var(--type-size-<step>)` beside its own line height. A `--kit-title-size` hook would fail both, so it needs either a rule that knows about hooks or a step-valued token type.
- **Selected and highlight colour**: Foundations say the accent marks only the ring and the primary fill. Colouring selection means a new role (for example `color.selected`) and a rule change, which is Sean's call.
- **Control fill**: no role means "field background". `page` stands in for it. It needs a new role, `color.field`, defaulting to `{color.page}`.
- **Shadow depth**: the `shadow` elevation drawing exists in the schema but stops the build (`tokens/lib/system.mjs:102`). Building it is a token-pipeline feature with a Swift side, out of this scope.
- **Motion**: the kit timing is un-dialled, and DESIGN.md §4 says it waits for the Tuner. A per-brand spring needs a spring token the kit reads, which the Tuner owns.
- **Text transform and tracking** (uppercase labels, tracked buttons): DTCG has no keyword type, and adding `letter-spacing` with a `0` default changes computed `normal` to `0px`, which would break the baseline.
- **Glyph stroke**: SVG `strokeWidth` attributes are in the TSX. They could read `var(--kit-glyph-stroke)` through CSS `stroke-width`, a small follow-up.
