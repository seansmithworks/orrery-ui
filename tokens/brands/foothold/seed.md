## Brand seed 704: an auction catalogue

Product: investing app for a stock portfolio. World: money.

The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.

- **Reference**: an auction catalogue. Borrow: lot numbers, an estimate range, a provenance paragraph.
- **Display type**: transitional serif. Try PT Serif, Source Serif 4 or Libre Baskerville.
- **Body and mono**: Source Sans 3 for UI; Courier Prime for mono.
- **Ground**: mid-tone: light page in OKLCH L 0.78 to 0.88: a grey or tinted mid ground, text drawn dark on it.
- **Accent hue**: indigo sector, OKLCH h 270 to 300.
- **Corners**: square: radius 0 to 2px everywhere.
- **Density**: airy: 24px and up card inset, few items per screen.
- **Page structure**: split: two panes side by side.
- **Signature component, pick one**: a provenance note in small capitals; or a lot number set large beside each item.
- **Data shown as**: a sentence: the number written into prose.
- **Composition (signature.json)**: density airy, hierarchy split, grid asymmetric, surface ruled, numbers sentence. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.
- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and `origin.signature` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.
- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.

Avoiding (tokens/checks/defaults.json): a display face from Fraunces, Newsreader, Instrument Serif, Playfair Display, EB Garamond, Cormorant; the warm paper ground (light page L 0.93 and up, C 0.005 to 0.05, h 45 to 115); an overused UI and mono pair (Inter, Inter Tight, Instrument Sans, Hanken Grotesk, Schibsted Grotesk, Figtree, DM Sans, Geist, Space Grotesk, Manrope, Plus Jakarta Sans, Bricolage Grotesque, Work Sans, Public Sans, JetBrains Mono, DM Mono, IBM Plex Mono, Fragment Mono, Martian Mono, Space Mono, Source Code Pro).

Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed 704 --product "investing app for a stock portfolio"
