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

## Checks before hand-off

- **Generated marker**: `npm run brand:new` sets `"generated": true` in the brand's `brand.tokens.json`; without it the anti-default gate skips the brand, and `brand:round` rejects it.
- **Anti-default gate**: `npm run tokens:build` passes with no `anti-default:` line, or each waiver has a reason.
- **Round check**: `npm run brand:round -- <every brand folder in this round>` passes.
- **Logo-off test**: the line at the top still holds on the built screen with the name and logo hidden.
