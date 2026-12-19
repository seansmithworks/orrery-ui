# Lineup round 3: build notes

Two fixes from round 2: the control arm is now true defaults, and each brand carries one structural move instead of two or three marks. Results: `eval/results/logo-off/round3/` (with vs defaults) and `eval/results/logo-off/round3-free/` (with vs round 2's free builder, reference only).

## Control

- `without` = shadcn/ui defaults: the stock v4 neutral theme, Inter, the default radius, stock components, and the obvious layout for each brief. Source: `eval/fixtures/logo-off/defaults/`.
- Round 2's free-builder screens moved to `eval/fixtures/logo-off/free/`, with their own masks and crops. They are judged as their own round, using `--screens`, `--masks` and `--crops`. `--masks` is a new CLI flag, covered by a selftest case.
- Masks and crops for every round 3 lineup screen are read at capture time from `[data-mask]` and `[data-crop]` elements.

## Moves (one structural move per brand, plus one type-only move because the schema needs two)

- Hatchway, State first: the merge state, its reason and its actions lead the PR, with the checks in one row below. On Settings, the Saved line and Save and Discard lead the panel. Second move: display-face headings.
- Parley, Speaker column: who speaks, or the setting's name, sits in a narrow left column and the words sit beside it, with no bubbles. Second move: condensed names.
- Steady, Figure first: each block opens on its figure, with the name and detail under it. On Settings, quiet hours lead. Second move: small units.
- Foothold, Catalogue lots: every list is a set of numbered lots, with the number in its own margin column. Second move: serif figures.

Removed: route line, roundels, interchange capsule, status code chips, pin holes, ring dials, double rules, and the grey and blue page washes.

## P2 critic (Claude, with vs free, blind order)

On the first pass the critic preferred free on 8 of 8 screens. Fixed:

- Hatchway: Re-run is now secondary, so there is one accent; the internal panel rule and the sidebar hairlines are gone; the nav selection is a tint; the avatar is neutral.
- Parley: no rules between turns or Settings rows; the selected thread is a light tint, not a black slab; the code caption bar is gone.
- Steady: no cards on a wash. It is one white ground with hairlines between sections, and the section chips have lighter weight.
- Foothold: the range chips are now plain text buttons with an underline; buying power sits inside the hero; Deposit and Discard are quiet; row titles are set at medium weight.

Rebutted, because these are the brand's moves:

- Parley's speaker column ("reads like a spreadsheet").
- Foothold's lot numbers ("imply a sequence").
- Steady's quiet hours above the toggles ("inverts hierarchy"). The move must show on Settings, in the first viewport.

## Result

- Against defaults: match is 100% with and 33% without (lift +67), and craft is 58%.
- The bar fails on the craft floor. Chat scored 0%: both judges preferred the centered shadcn chat column, the side-by-side table and code, and the cohesive single face.
- Against free: craft is 0%.
