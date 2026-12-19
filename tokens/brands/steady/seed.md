## Brand seed 703: a marathon race bib

Product: personal health app for sleep, heart and activity. World: health and body.

The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.

- **Reference**: a marathon race bib. Borrow: one huge number, pin corners, a sponsor band.
- **Display type**: rounded sans. Try Varela Round, M PLUS Rounded 1c or Nunito.
- **Body and mono**: Mulish for UI; Cousine for mono.
- **Ground**: tinted strong: light page in OKLCH L 0.88 to 0.95, C 0.06 to 0.12: the ground itself carries the colour.
- **Accent hue**: cyan sector, OKLCH h 210 to 240.
- **Corners**: soft: radius 8 to 12px panels, 6 to 8px controls.
- **Density**: airy: 24px and up card inset, few items per screen.
- **Page structure**: stacked full-width bands, each one job.
- **Signature component, pick one**: a tear-off timing strip along the bottom; or a bib card: one huge number with pin corners.
- **Data shown as**: a ring or dial.
- **Composition (signature.json)**: density airy, hierarchy grid-led, grid full-bleed, surface layered, numbers ring. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.
- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and `origin.signature` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.
- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.

Avoiding (tokens/checks/defaults.json): a display face from Fraunces, Newsreader, Instrument Serif, Playfair Display, EB Garamond, Cormorant; the warm paper ground (light page L 0.93 and up, C 0.005 to 0.05, h 45 to 115); an overused UI and mono pair (Inter, Inter Tight, Instrument Sans, Hanken Grotesk, Schibsted Grotesk, Figtree, DM Sans, Geist, Space Grotesk, Manrope, Plus Jakarta Sans, Bricolage Grotesque, Work Sans, Public Sans, JetBrains Mono, DM Mono, IBM Plex Mono, Fragment Mono, Martian Mono, Space Mono, Source Code Pro).

Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed 703 --product "personal health app for sleep, heart and activity"
