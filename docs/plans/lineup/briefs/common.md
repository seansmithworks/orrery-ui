# Lineup rules (both arms)

This is an internal comparison of one product space built twice from the same brief. The product, its name and its content are fictional. Never use a real company's name, logo, mascot, icon set or trade dress, and never reproduce a real product's layout pixel for pixel. Meet what users of this kind of product expect, but in your own design.

- Build exactly ONE screen. Every item in the brief must appear, and you invent nothing beyond it. Small extras like an avatar initial are fine.
- The brief's bullet order is NOT the layout (round 2 onward). You decide the hierarchy: pick one hero, demote, merge, group or move items (below the fold, into a secondary area, inline in a sentence), and choose how each number is shown. Before building, write three lines: the hero, what you demoted and why, and the one move a typical product in this space would not make.
- With Orrery, when the brand has `tokens/brands/<brand>/signature.json`: read it before the three lines. Its composition axes (density, hierarchy, grid, surface, numbers) set the layout, and every move must show on the screens its `where` names; a `both` move must show on the product screen and on Settings. After the three lines, write one line per move saying where it landed on this screen (or, for a move this screen does not carry, that its `where` excludes it).
- Viewport: as stated in the brief. Light appearance only.
- No placeholder text, no lorem ipsum, no "SAMPLE" badges.
- Deliver a screenshot at that viewport with deviceScaleFactor 2 to the path you are given, as PNG, first viewport only (not full page). Playwright is preinstalled: `require('playwright')` works if you set NODE_PATH=/Users/seansmith/Code/orrery-ui/node_modules, or use a local install.
- In your final report give: the files you made, the screenshot path, and three lines on what makes the design its own.
- Gate trace: after P0, P1, P2 and the final screen, run `npm run eval:trace -- record ...` as `docs/plans/lineup/briefs/phases.md` says. Without it the round has no gate impact row.
- Critic veto: a P2 critic finding that names clutter, ornament or noise (pin holes, double rules, busy, decorative) cannot be rebutted by you alone. Fix it, or run `npm run eval:trace -- dispute` (the screen with the element against the screen without it, blind judges) and keep the element only if the judges prefer it. The outcome goes in `trace.json`.
