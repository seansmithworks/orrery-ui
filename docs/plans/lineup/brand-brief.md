# Brand brief: <brand name>

Start with `npm run brand:new -- <name> --seed <n> --product "<one line>"`: it scaffolds `tokens/brands/<name>/`, already marked generated, with the seed card in `seed.md` and placeholder fonts and colors that fail `tokens:build` until you replace them. Then fill this in before choosing any value. A blank line or a line that names no part of the reference means the brief is not done.

**Recognisable with the logo removed because:** <one line: the one thing on screen nobody else in the round has>

## Seed card

<paste `tokens/brands/<name>/seed.md` (the output of `npm run brand:seed -- --seed <n> --product "<one line>"`); one round of brands takes consecutive seeds>

## Defaults this brand avoids

- **Display face**: <the default it would have reached for, from tokens/checks/defaults.json, and what it uses instead>
- **Ground**: <the warm paper ground it is not on, and where its page sits in OKLCH instead>
- **UI and mono pair**: <the overused pair it is not using, and its pair instead>

## Reference

- **Reference**: <from the card>
- **What it borrows**: <two or three concrete features of the real object, as seen, not as mood>

## Token choices, each traced to the reference

One line per choice: the value, then the part of the reference it comes from.

- **Display face**: <family> from <part of the reference>
- **UI and mono faces**: <families> from <part>
- **Page and layers**: <OKLCH> from <part>
- **Text and lines**: <OKLCH> from <part>
- **Accent**: <OKLCH, in the card's sector> from <part>
- **Status (positive, negative, caution, each with its on- pair)**: <OKLCH, kept apart from the accent> from <part>
- **Corners**: <radii> from <part>
- **Density**: <card inset, row height> from <part>
- **Border and elevation**: <line width, how levels are drawn> from <part>

## Composition, traced the same way

- **Page structure**: <from the card> from <part>
- **Signature component**: <one of the card's two options, as this brand draws it> from <part>
- **Data shown as**: <from the card> from <part>

## Signature (`signature.json`)

A product is recognisable by owned moves repeated across screens. In order of weight: the signature moves, then composition and density, then shape, type and colour. Tokens reach only the last three, so the first two live in `tokens/brands/<name>/signature.json` (schema `tokens/checks/signature.schema.json`, worked example `tokens/checks/signature.example.json`). `npm run brand:new` writes it with the seed card's composition proposal and placeholder moves; `tokens:build` fails until they are filled.

- **Origin**: the reference id and the one signature component of it you picked, verbatim from the card.
- **Moves**: 2 or 3. Each has a name; what it is, in one concrete sentence; where it must appear (`product`, `settings` or `both`); and how a reviewer sees it in a screenshot. Builders must show every `both` move on the product screen and on Settings.
- **Composition**: density, hierarchy, grid, surface and number treatment, each one value. Keep the card's proposal or change it from the reference. `npm run brand:new` has already set the base grid to match (the `kit.layout-*` tokens in `brand.tokens.json`); if you change `grid`, change those too, or `tokens:build` stops.

Good: "Rows that belong together are joined by a thin square bracket drawn in the right gutter of the list" (where `both`; see: a bracket in the right gutter ties Daily summary with Mentions and replies in Settings). A reviewer can point at it on both screens.

Bad, and rejected by the build:

- "A sense of calm through generous spacing": a mood, not a move; nobody can point at it.
- "Every row carries a 3px accent stripe on its left edge": an edge band or left stripe on blocks and rows.
- "A small uppercase mono label above each heading names the section": an eyebrow, in decorative mono caps.
- "Figures are set in monospace so columns align": mono outside code. Use the sans with tabular numerals.

## Checks before hand-off

- **Generated marker**: `npm run brand:new` sets `"generated": true` in the brand's `brand.tokens.json`; without it the anti-default gate skips the brand, and `brand:round` rejects it.
- **Signature**: `npm run tokens:build` passes with no `signature:` or `placeholder: ... signature.json` line, and each screen's report carries one line per move saying where it landed.
- **Anti-default gate**: `npm run tokens:build` passes with no `anti-default:` line, or each waiver has a reason.
- **Round check**: `npm run brand:round -- <every brand folder in this round>` passes.
- **Logo-off test**: the line at the top still holds on the built screen with the name and logo hidden.
