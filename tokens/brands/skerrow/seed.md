## Brand seed 4: a maritime signal flag chart

Product: a phone app for booking a bunk on night ferries. World: going places.

The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.

- **Reference**: a maritime signal flag chart. Borrow: one bold flag per letter, a grid of flags with names, primary colours only.
- **Display type**: geometric sans. Try Jost, Urbanist or Lexend.
- **Body and mono**: Overpass for UI; Ubuntu Mono for mono.
- **Ground**: cool light: light page in OKLCH L 0.95 to 0.99, C 0.005 to 0.03, h 200 to 260.
- **Accent hue**: blue sector, OKLCH h 240 to 270.
- **Corners**: square: radius 0 to 2px everywhere.
- **Density**: regular: 16px card inset.
- **Page structure**: a grid of equal frames.
- **Signature component, pick one**: a meaning caption under each tile; or a hoist: a vertical stack of tiles that reads as one message.
- **Data shown as**: stacked blocks, one block per part.
- **Composition (signature.json)**: density regular, hierarchy grid-led, grid even-grid, surface ruled, numbers stack. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.
- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and `origin.signature` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.
- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.

Avoiding (tokens/checks/defaults.json): a display face from Fraunces, Newsreader, Instrument Serif, Playfair Display, EB Garamond, Cormorant; the warm paper ground (light page L 0.93 and up, C 0.005 to 0.05, h 45 to 115); an overused UI and mono pair (Inter, Inter Tight, Instrument Sans, Hanken Grotesk, Schibsted Grotesk, Figtree, DM Sans, Geist, Space Grotesk, Manrope, Plus Jakarta Sans, Bricolage Grotesque, Work Sans, Public Sans, JetBrains Mono, DM Mono, IBM Plex Mono, Fragment Mono, Martian Mono, Space Mono, Source Code Pro).

Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed 4 --product "a phone app for booking a bunk on night ferries"
