# Planted flaws

Which mistakes do Orrery's checks catch, and which get through? This plants known flaws, runs the checks that apply to each, and counts. Latest numbers: [`results/RESULTS.md`](results/RESULTS.md).

![Caught and missed, one square per flaw](results/chart.svg)

## Run it

- `npm run eval:faults`: every check that needs no browser, in throwaway copies of the repo. Narrow it with `--layer brand` or `--only <id,id>`; `--jobs 4` sets how many run at once.
- `npm run eval:faults -- --rendered`: the browser checks. It plants flaws in this checkout and puts it back with git, so it refuses to start on a tree with changes; do not edit files there while it runs (a separate `git worktree` is safest). A full run is hours of browser time on one machine.
- `npm run eval:faults -- --swift`: the Swift package's tests, on a Mac, in place too.
- The `planted flaws` workflow runs all three in shards. Start it by hand, or change the flaw set or its runner in a pull request.
- `node eval/faults/clean.mjs`: the finished-screen checks on work nobody planted anything in: the 54 saved lane 2 builds, the example trees, the kit's own pages. It prints what they say; a person has to say whether each is a real mistake or a false alarm. Needs a browser.
- `npm run eval:faults:report`: joins the runs into `results/`. Give it a folder to read results downloaded from the workflow.
- `npm run eval:faults -- --materialize <id> <dir>`: one flaw's finished files with no answer in them, for testing a reviewer (a person or an agent) on the same flaws.

## What is in it

- `flaws/<layer>.json`: the flaws and controls, as small edits. Layers: `primitive` (tokens/base), `component` (kit), `product` (finished screens), `brand` (tokens/brands), `check` (the evals and lint rules themselves).
- `builds/`: four finished screens the product flaws are planted in. Not spotless: two checks report something on the unplanted dashboard (a small sort button, and a catalog false alarm), and a flaw is only credited with what is new. `settings` is an unedited lane 2 build; `dashboard`, `page` and `screen` were made for this.
- `verdicts.json`: for each entry, whether it is a fair flaw, who it hurts, and which check's own written statement says it covers that case. Written before any check ran.
- `accidents.json`: checks that failed on a flaw for a reason that has nothing to do with it. Written after, and never counted as a catch.
- `by-design.json`, in a set's folder: clean look-alikes that a check reports on purpose. They still count as false alarms, and the report says why beside each. Six look-alikes rewrite a brand's `$description` (two in `fresh/`, four in `unseen/`) and change nothing in `tokens/test-promises.mjs`, so `tokens/test.mjs` reports them until the promise there is updated or a skip is declared.

- `fresh/`: a second set, 36 flaws and 35 clean look-alikes in the families of the last flaws that got through, with verdicts and results of its own (`FAULTS_SET=fresh` in front of any command here). The checks were finished before it was run once, so its count says how well they do on mistakes they were not written for. A check changed after reading its results makes it one more set to pass, not a fair count.
- `unseen/`: a third set, 36 flaws and 35 clean look-alikes, written and judged the same way after the checks had been widened from what the second one showed (`FAULTS_SET=unseen`). Its results are of commit d3e7304, before anyone read them: 19 of 36 caught, against 14 with the checks below that change. Three look-alikes were flagged: one the judge had already ruled out (its text runs too long), one by a color word that was read too narrowly, one by a test that was tied to a brand's own words. The color word is read since. The test is not gone: it now asks for the brand's promise to be updated or a skip declared (below), so that look-alike is still reported. This makes the set, too, one more to pass.
- `fourth/`: a fourth set, 36 flaws and 35 clean look-alikes, written and judged the same way after the third one had been read (`FAULTS_SET=fourth`). Its results are of commit cea7c88: 18 of 36 caught, against 16 with the checks below that change, and one look-alike flagged, by a line-length check both have. Every flaw in the kinds wide text, brand menus and brand words but one is caught; none of four borrowed signatures, four sums and three colors is, though the checks had just been widened for those kinds. Written rules get few of the next ones: these want a reader.

## How it is kept fair

- The flaws were written by agents who were told not to open the checks, tests, specs or backlog. The brand and primitive authors read `tokens/README.md`, which describes the token gates, so those two layers are less blind. The `check` author had to read the checks, but not their tests.
- A separate agent judged every entry before any check ran.
- A catch is a finding the check does not also report on the clean repo. A check that fails is run a second time and has to fail again; the token build and the static scoring of a finished screen are run once, since they give the same answer each time. For a browser check the same Playwright tests also have to pass on the clean tree afterwards. A check that crashes or times out is neither a catch nor a miss, and the report refuses to add up until it has run. It also refuses results of different commits, or of another version of the planted set. `--partial` adds up anyway and says on the chart what is missing.
- Generated files are rebuilt after each edit, so "you forgot to rebuild" never counts as a catch. That includes the page checker's own test pages, which carry the tokens' CSS.
- Two checks report that something changed, not that something is wrong: the kit look baseline and the Artifact contract copy (the runner updates the copy, as someone who meant the change would). They trip on good changes too, so they are listed beside a result and never counted.
- Controls are good changes of the same size. One that gets flagged is a false alarm. Two of them (`primitive-control-ring-three`, `primitive-control-tracking-wide-06`) were added after the first runs, to show what happens to a good change of a value that a test has typed in.

## What it cannot see

- One set of flaws, mostly by one family of models. The catch rate describes this set, not every mistake anyone could make.
- No judge that needs a model runs here: not the logo-off match and craft judges, not the critic. Taste flaws such as card soup are theirs to catch.
- The rendered suites run in Chromium, and only the kit specs that name a changed component run for it.
- `verdicts.json` reads a check's statement literally. A check can be claimed too narrowly or too widely.
