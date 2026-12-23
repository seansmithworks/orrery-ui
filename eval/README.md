# Eval loop

Proves which instruction-layer files (`DESIGN.md`, the kit catalog, the rules registry) change what an agent builds with the Orrery kit.

- `npx vitest run eval artifact`: the scorers' and checkers' own logic, with no browser and no model.
- `npm run eval:selftest`: no model spend, needs a browser. Every scenario reference must score 1.00 on all five scorers, and each file in `eval/fixtures/bad/` must fail the scorer it is named for.
- `npm run eval -- --run <id> --grid smoke|lane1`: runs `claude -p` (subscription auth, no API key, never `--bare`) per cell in a temp workspace outside the repo (`EVAL_TMP` or the OS temp dir). The workspace is seeded from the repo with the ablated files removed. The run checks the repo is unchanged afterwards.
- `npm run eval:score -- <id>`: scores each cell, writes `scores.json`. `npm run eval:report -- <id> [--summary lane-1]`: tables, and the committed summary.

Scorers (0..1, deterministic): `kit-only` (imports and raw controls, AST), `literals` (`tokens/rules/check-source.mjs`), `typecheck` (tsc against the real kit), `catalog` (components, parts, props, enum values, required parts, nesting against `kit/catalog.json`), `render` (headless Chromium + axe under orrery-light, orrery-dark and solar, after the scenario's steps).

Ablations: `full`, `-design` (no `DESIGN.md`), `-catalog` (no `kit/catalog.json`, `kit/catalog/`, per-component catalog and example files), `-rules` (no `tokens/rules/`), `floor` (none of the three). The agent gets Read, Glob, Grep, Write, Edit only: it cannot run the source checker, so the rules registry reaches it as text.

Scenarios: `eval/scenarios/<id>.json` (prompt plus render steps) and `<id>/reference.tsx`. Solutions import the kit from `./kit`; scoring symlinks `kit` into each cell.

Results go to `eval/results/<runId>/` (gitignored); `eval/results/lane-1.md|json` are the committed summaries.

## Lane 2: with Orrery vs without

Lane 1 always had the kit installed, so it never measured "no Orrery". Lane 2 does, in `eval/lane2/`.

- Conditions (`eval/lane2/workspace.mjs`, fixtures in `eval/fixtures/conditions/`), one prompt for all: `orrery` (lane 1 `full`), `bare` (React + plain CSS + `brand.css`), `shadcn` (shadcn/ui on Radix + Tailwind v4, `brand.css` as the theme). `brand.css` is the generated token CSS of both brands, scoped by `data-brand`/`data-theme` (`node eval/lane2/build-brand.mjs` after `tokens:build`). The shadcn fixture's packages are installed once (`npm ci --legacy-peer-deps` in `eval/fixtures/conditions/shadcn`, no React of its own) and only used at scoring; no workspace holds `node_modules`.
- Host page (`eval/lane2/render/`): the same for every condition. Sets the brand attributes, loads `brand.css` and the condition's stylesheet, and mounts the solution as the whole page with no wrapper or background.
- `npm run eval:lane2 -- [--reps 3]` runs the grid (resumable); `--workspaces` builds, lists and deletes one workspace per condition (isolation evidence). `npm run eval:lane2:score` scores (thumbnails to `<run>/shots/`, full size to `L2_FULL`), `npm run eval:lane2:report` writes `eval/results/lane-2.md|json`, `node eval/lane2/compare.mjs` writes the blind `eval/results/lane-2/compare.html`.
- Headline scorers, fair to all conditions: `build`, `axe` (serious/critical, three brands, before and after the steps), `keyboard`, `hit-target`, `brand`. Lane 1's `kit-only`, `literals`, `catalog` are secondary columns for `orrery` only. `eval:selftest` also proves one positive control per condition at 1.00 and one bad fixture per new scorer, `screen` included (`eval/fixtures/lane2/`).
- `screen` is scored for every condition beside the headline five: `artifact/check/screen.js`, what a machine can judge about a finished screen without taste. At 1280 and 375, under reduced motion, before and after the steps: no sideways scroll or cut-off content at 375, no running text in a column under 160px whose lines hold under 14 characters at 375, no link to nowhere, a visible label on every field, nothing said on hover only, no status dot without a word, number columns aligned to the end with their header, no animation that moves on load. Score = the share of those eight with no finding. `artifact/check/README.md` lists what each one leaves alone.
- `screen` came after the committed runs, so it is **not in the total**: saved totals and new ones still compare. A committed run has no `screen` until it is scored again (`eval:lane2:score -- --force`); the report shows how many runs have it. Moving it into the total would change every total, so do that only with a full re-score.
- Lane 1's `catalog` scorer changed too: text between the tags now counts as `children`, and `Table.Row` may sit in `Table.Head`. It could only remove findings, so a saved lane 1 `catalog` score is the same or lower than it would be today.
- Every run's source, scores and thumbnails are committed under `eval/results/lane-2/<run>/`.

## Logo-off: can judges tell the brands apart, and is Orrery better made?

`eval/logo-off/`. Each brand has a product screen and a shared Settings screen (`docs/plans/lineup/briefs/settings.md`). Names and logos are blanked before any judge sees a screen.

- Match (headline): a judge sees a content crop of every product screen and of every Settings panel, each list shuffled, and pairs them. Score = % of product crops paired with their own Settings crop, per arm (`with` = built with Orrery, `without` = not). Crops (`eval/fixtures/logo-off/crops.json`) cut away nav, sidebars, tab bars, headers, breadcrumbs, avatars and repeated content, are about 390 CSS px square on every screen (one type scale), and are fitted into one square tile size, so neither shared chrome nor phone vs desktop format is a cue.
- Chrome match (secondary): the same task on full screens, kept so the effect of chrome is visible.
- Craft: per space, the with and without product screens side by side, order seeded; "which is better made?" (binary, one-line reason). Score = with-arm win %.
- Signature: for each lineup brand mapped in `eval/fixtures/logo-off/signatures.json` (`{ "<space>-<arm>": "tokens/brands/<name>/signature.json" }`; no file, no task), a judge sees the brand's signature moves (name, what, how to see it; not the claimed `where`) and its masked product and Settings screens, and answers per move, per screen, present or not (strict JSON, booleans). Score = share of moves present on both screens, per brand and pooled; `asClaimed` is the share present on every screen each move claims. Each mapped file must pass the build's signature check first. Reported on the scorecard, not part of the pass bar.
- Calibration: real anchor products (Linear, Stripe, Vercel, Notion) join the match pool. Arc and Revolut were replaced by Vercel and Notion: unreachable (Arc's site is a shutdown page and its help centre is behind a bot challenge; Revolut returns 403). Anchor screenshots are trimmed of docs frames. A judge pairing anchors under 90% in the crop match across its runs is void for the round and left out of pooled numbers.
- Judges: Claude (`claude -p`, lean flags, images inline over stream-json, subscription auth) and GPT (`codex exec -i`, ChatGPT plan login, read-only sandbox). Gemini joins when `GEMINI_API_KEY` and `GEMINI_MODEL` are set (REST call, not yet run live). Strict JSON, validated, one retry with the error on a bad reply. Before every call the images are copied to a fresh temp folder under neutral names (`A.png`, `B.png`, `P1.png`, `S1.png`), so no filename or folder reveals an arm or a space; the label-to-brand mapping lives only in the saved record. The Claude judge is pinned with `--model` (`CLAUDE_MODEL`, default `claude-opus-5-5`); the pin is saved in `round.json` and `results.json`. 3 runs per judge, each with its own seeded order.
- Pass bar: with ≥ 85% match and ≥ 20 points over without; craft ≥ 50% overall and no space under 35%.

Run:

- `node eval/logo-off/import.mjs <dir>` copies `{space}-{arm}.png` and `{space}-{arm}-settings.png` into `eval/fixtures/logo-off/screens/` (committed) and `anchor-{name}-{product|settings}.png` into `eval/results/.work-logo-off/anchors/` (local only: real products' UI, never committed). Missing anchors drop out of the pool and are reported.
- `eval/fixtures/logo-off/masks.json`: mask rectangles per screen as fractions of width/height. Each is painted with the median colour of the ring around it. Every screen also needs a crop in `crops.json`. Check the masked screens and tiles in `eval/results/.work-logo-off/<round>/masked/` and `tiles/` after adding screens (they are regenerated on every run).
- `npm run eval:logo-off -- --round <id> --estimate` prints the Claude call count and cost; `npm run eval:logo-off -- --round <id> [--scorecard <png>]` runs (resumable, `--max-usd 5` cap) and writes `eval/results/logo-off/<id>/raw/<judge>/<task>.json`, `results.json` and the scorecard PNG. `npm run eval:logo-off:score -- <id>` re-scores.
- `npm run eval:trace -- record|score|dispute` (`eval/logo-off/trace.mjs`): per-gate screenshots, `trace.json`, blind pairwise per-gate craft score (Claude + GPT, capped $0.50 Claude per brand) and the critic-veto dispute; the gate impact row lands on the scorecard. `npm run eval:trace:selftest`: stub judges, no spend.
- `npm run eval:logo-off:selftest`: no model spend; the whole pipeline end to end on a generated fixture with a stub judge, clean and with a first reply that is never valid JSON.
