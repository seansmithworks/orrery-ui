## Brand seed 702: a radio dispatcher's log

Product: AI chat assistant for conversations. World: conversation.

The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.

- **Reference**: a radio dispatcher's log. Borrow: unit call signs, status codes, a clock column, one line per transmission.
- **Display type**: condensed sans. Try Oswald, Barlow Condensed or Sofia Sans Condensed.
- **Body and mono**: Libre Franklin for UI; Red Hat Mono for mono.
- **Ground**: mid-tone: light page in OKLCH L 0.78 to 0.88: a grey or tinted mid ground, text drawn dark on it.
- **Accent hue**: green sector, OKLCH h 150 to 180.
- **Corners**: tight: radius 3 to 4px, panels and controls alike.
- **Density**: compact: 8 to 12px card inset, tight rows.
- **Page structure**: stacked full-width bands, each one job.
- **Signature component, pick one**: a unit board: every agent as a row with its current state; or a status code chip (10-4, en route, clear).
- **Data shown as**: a dense table.
- **Composition (signature.json)**: density dense, hierarchy grid-led, grid full-bleed, surface flat, numbers table. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.
- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and `origin.signature` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.
- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.

Avoiding (tokens/checks/defaults.json): a display face from Fraunces, Newsreader, Instrument Serif, Playfair Display, EB Garamond, Cormorant; the warm paper ground (light page L 0.93 and up, C 0.005 to 0.05, h 45 to 115); an overused UI and mono pair (Inter, Inter Tight, Instrument Sans, Hanken Grotesk, Schibsted Grotesk, Figtree, DM Sans, Geist, Space Grotesk, Manrope, Plus Jakarta Sans, Bricolage Grotesque, Work Sans, Public Sans, JetBrains Mono, DM Mono, IBM Plex Mono, Fragment Mono, Martian Mono, Space Mono, Source Code Pro).

Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed 702 --product "AI chat assistant for conversations"
