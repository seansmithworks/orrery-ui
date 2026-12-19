## Brand seed 701: a transit map

Product: code hosting for pull requests and code review. World: developer tools.

The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.

- **Reference**: a transit map. Borrow: colour-coded lines, round stop markers, one disciplined sans.
- **Display type**: grotesque sans. Try Archivo, Albert Sans or Familjen Grotesk.
- **Body and mono**: Chivo for UI; Cousine for mono.
- **Ground**: neutral white: light page in OKLCH L 0.97 to 1, C under 0.004.
- **Accent hue**: orange sector, OKLCH h 60 to 90.
- **Corners**: soft: radius 8 to 12px panels, 6 to 8px controls.
- **Density**: regular: 16px card inset.
- **Page structure**: single column, one measure wide.
- **Signature component, pick one**: an interchange marker where two flows meet; or a route strip: the steps as stops on a coloured line.
- **Data shown as**: values placed on a diagram of the thing itself.
- **Composition (signature.json)**: density regular, hierarchy single-hero, grid inset-column, surface layered, numbers diagram. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.
- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and `origin.signature` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.
- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.

Avoiding (tokens/checks/defaults.json): a display face from Fraunces, Newsreader, Instrument Serif, Playfair Display, EB Garamond, Cormorant; the warm paper ground (light page L 0.93 and up, C 0.005 to 0.05, h 45 to 115); an overused UI and mono pair (Inter, Inter Tight, Instrument Sans, Hanken Grotesk, Schibsted Grotesk, Figtree, DM Sans, Geist, Space Grotesk, Manrope, Plus Jakarta Sans, Bricolage Grotesque, Work Sans, Public Sans, JetBrains Mono, DM Mono, IBM Plex Mono, Fragment Mono, Martian Mono, Space Mono, Source Code Pro).

Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed 701 --product "code hosting for pull requests and code review"
