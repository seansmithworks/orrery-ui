## Brand seed 22: a herbarium sheet

Product: a desktop tool a seed vault uses to run germination tests. World: health and body.

The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.

- **Reference**: a herbarium sheet. Borrow: one pressed specimen on a large sheet, a typed label block, linen tape.
- **Display type**: humanist sans. Try Overpass, Source Sans 3 or Alegreya Sans.
- **Body and mono**: Red Hat Text for UI; Anonymous Pro for mono.
- **Ground**: mid-tone: light page in OKLCH L 0.78 to 0.88: a grey or tinted mid ground, text drawn dark on it.
- **Accent hue**: lime sector, OKLCH h 120 to 150.
- **Corners**: square: radius 0 to 2px everywhere.
- **Density**: airy: 24px and up card inset, few items per screen.
- **Page structure**: split: two panes side by side.
- **Signature component, pick one**: a tape strip that pins an item to its sheet; or a typed label block in the lower corner.
- **Data shown as**: values placed on a diagram of the thing itself.
- **Composition (signature.json)**: density airy, hierarchy split, grid asymmetric, surface ruled, numbers diagram. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.
- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and `origin.signature` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.
- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.

Avoiding (tokens/checks/defaults.json): a display face from Fraunces, Newsreader, Instrument Serif, Playfair Display, EB Garamond, Cormorant; the warm paper ground (light page L 0.93 and up, C 0.005 to 0.05, h 45 to 115); an overused UI and mono pair (Inter, Inter Tight, Instrument Sans, Hanken Grotesk, Schibsted Grotesk, Figtree, DM Sans, Geist, Space Grotesk, Manrope, Plus Jakarta Sans, Bricolage Grotesque, Work Sans, Public Sans, JetBrains Mono, DM Mono, IBM Plex Mono, Fragment Mono, Martian Mono, Space Mono, Source Code Pro).

Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed 22 --product "a desktop tool a seed vault uses to run germination tests"
