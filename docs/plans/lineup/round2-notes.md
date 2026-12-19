# Lineup round 2: build notes

Four brands rebuilt from consecutive seeds 701 to 704 (`npm run brand:new`, marked generated), each with a `signature.json`. Screens: `example/lineup/{code,chat,health,invest}[-settings].html`. The "without" control screens are round 1's, unchanged. Round results: `eval/results/logo-off/round2/`.

## Hatchway (code hosting, seed 701, a transit map)

- Hero: the checks drawn as stations on one line into main, with merge blocked at the failed stop.
- Demoted: the reviewer sidebar becomes ruled rows under the hero. Description and history move into one route.
- Untypical move: CI status as a route map with the values on the diagram, not as a list box.
- Route line (both): product, the conversation runs down a thick orange line with a ringed stop per event, and the checks strip is the same line. Settings, the four notification rows hang from it, one stop each.
- Interchange marker (both): product, `main` and `maya/webhook-retries` joined in one capsule in the subtitle. Settings, the Both delivery option is the Email and Push stops in one capsule.
- Line roundels (product): T, L, TC and IN roundels on the checks strip. Settings is excluded by `where`.

## Parley (AI chat, seed 702, a radio dispatcher's log)

- Hero: the answer's table, with the key row ruled heavy.
- Demoted: the table and code block sit side by side, so the whole exchange fits one screen.
- Untypical move: no bubbles; the conversation is a ruled log with a call-sign column.
- Status code chips (both): product, Off beside Search the web, None beside Sources, Plus on the account. Settings, On, Off or Locked before each switch.
- Call-sign column (both): product, Ana and Assistant in a narrow condensed column. Settings, each row's label in the same column.
- Log rules (both): full-width hairlines between messages and between Settings rows; no boxes.

## Steady (personal health, seed 703, a marathon race bib)

- Hero: readiness 82 as a ring dial in a pinned bib card.
- Demoted: the weekly trend moves into the Heart card; the reminder becomes a pale strip between cards.
- Untypical move: every card is a pinned bib with one huge rounded figure.
- Pin holes (both): four holes in the corners of each white card on both screens.
- Bib numerals (both): product, 82, 7h 24m and 54 bpm. Settings, quiet hours 22:00 to 07:00, placed above the fold.
- Ring dials (product): readiness, steps, energy and exercise. Settings is excluded by `where`.

## Foothold (investing, seed 704, an auction catalogue)

- Hero: total value set in serif, with the day and all-time change written as a sentence.
- Demoted: buying power becomes one ruled line; the dividend note sits under Holdings in italic.
- Untypical move: holdings read as catalogue lots, numbered in large serif figures.
- Lot numbers (both): product, holdings 1 to 5 and watchlist 1 to 3. Settings, the four notification rows 1 to 4.
- Double rules (both): a heavy line over a thin one between the sections of both screens.
- Figures in prose (product): "Up $412.88 today, or +0.86%; up $9,104.50 all time, or +23.22%." Settings is excluded by `where`.

## P1 lint and P2 critic

`npm run rules:check -- --brand <brand>` is clean on every page. The P2 critic (GPT, shown only the screenshot) argued each screen was generic. Fixed:

- Radio controls on Parley and Foothold drew as squares: `radius-round` is back to round, and chips take `radius-tick` through `kit.radius-chip`.
- Hatchway's "not reached" step read green; it is muted now, and the interchange shows its merge direction.
- Parley's key table row looked selectable; it is now ruled heavy, with no fill.
- Steady's pins looked like resize handles; they are larger punched holes. The reminder no longer outweighs the hero.
- Foothold's double rules were heavier than the headings; they are thinner now, and the section list fits one line.

Rebutted: the critics named the expected layout for each category (PR sidebar, chat history rail, bottom tab bar). These are what users of the space expect (`briefs/common.md`). The critics also read signature moves as noise: the route line implying a sequence, lot numbers implying a ranking. Those moves are the brand's, and they stay.
