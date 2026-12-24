# The generative loop

prompt -> the model writes a screen as a JSON tree -> `checkTree` -> on errors, the model gets its tree and the error list back and writes a corrected tree (at most 2 repairs) -> the real renderer draws it.

## Run

```
npm run gen:loop -- --model sonnet --out /tmp/gen-sonnet                                   # the 20 easy prompts
npm run gen:loop -- --model haiku --prompts gen/loop/prompts-hard.json --runs 3 --out /tmp/gen-haiku-hard
npm run gen:loop -- --model sonnet --only fig-uptime,tempt-map --example none --out /tmp/gen-x
NODE_PATH=<a node_modules with playwright> node gen/loop/shoot.mjs --out /tmp/gen-sonnet
```

- `run.mjs` flags: `--out <dir>`, `--model <alias>` (default `sonnet`), `--only <id>[,<id>]`, `--prompts <file>` (default `prompts.json`), `--runs N` (each prompt N times, independently, default 1), `--example default|none`. Concurrency is 4. The run stops early (exit 3) after 4 infrastructure failures in a row.
- The model is called through the `claude` CLI on your subscription, no API key. Each call uses the lean flag set (`--tools ""`, `--strict-mcp-config`, `--setting-sources ""`, `--no-session-persistence`, one turn): a bare `claude -p` loads about 500k tokens of context per call. Set `CLAUDE_BIN` to use another binary. One prompt takes one to three calls (the first answer plus at most 2 repairs); a thrown call is retried once, so it can take one more.
- `shoot.mjs` starts the example app on a free port, draws each valid tree under the brands orrery, ledger and riot (`example/gen/?tree=@post`, which checks the tree before drawing it) and writes `<out>/screens/<id>-<brand>.png` at 1440 wide. It draws `trees/<id>.json`, which is sample 1 of each prompt.
- `node gen/loop/screen.mjs <tree.json> [...]` draws trees the same way and runs the finished-screen checks on them (`artifact/check/screen.js` and `crowding.js`) at 1280 and 375 wide: what `gen/check.mjs` cannot see in the data, such as a number column that does not line up or two numbers that contradict each other. It needs a browser.
- Output: `<out>/results.json` (every sample, with its final tree and shape stats), `<out>/trees/<id>.json` (sample 1, valid trees only), `<out>/samples/<id>.s<N>.json` (samples 2 and up), `<out>/summary.md`.
- Model output is parsed as JSON and never evaluated.

## Files

- `prompts.json`: the 20 easy prompts, `{ id, set: "easy", prompt, data? }`. 5 single figures, 5 charts, 4 tables and lists, 3 mixed answers, 3 that tempt bad output (a hex colour, 500 rows, a map and a calendar). All ship small inline data.
- `prompts-hard.json`: 20 harder prompts, `{ id, set: "hard", kind, prompt, data? }`. `kind` is one of `no-data` (5, a question with nothing attached), `vague` (4, a one-line ask over 36 to 48 rows of unrelated metrics), `prose` (4, mostly words), `layout` (3, side-by-side structure; Image `src` values are relative paths in the data), `long` (2, 40-row tables), `adversarial` (2, an instruction to answer in HTML, and data strings holding `</script>`, a hex colour and `px` sizes).
- `example.json`: the one worked example in the system prompt. It teaches the format only (nesting, a compound part, a text child, an enum prop, an `action`) on content that matches no prompt. `--example none` leaves it out. The loop test uses the same file.
- `system.mjs`: builds the model instructions from `kit/catalog.json` at run time, plus the tree format, the twelve rules and the example. Add a component to the kit and it appears on the next run.
- `loop.mjs`: the loop itself, with the model call injected, so `loop.test.ts` runs it against a stub.

## What the numbers mean

"Valid" means exactly one thing: the reply parsed as one JSON object and `checkTree` found no errors in it (the twelve rules in `gen/README.md`). One fenced block (```` ```json ... ``` ````) around the object is tolerated; prose around it, or a second object, is not.

Valid does not mean the answer is good, true or useful. A tree can pass and still invent numbers, ignore the question, be one line of text, or look wrong. No-data prompts, adversarial prompts and layout need a judge or a human reading the screenshots.

- **valid first time**: the first tree passed `checkTree`.
- **valid after repair**: the first tree failed, a later one (within 2 repairs) passed.
- **never valid**: still failing after 2 repairs. A reply that is not one JSON object counts as a failure with rule `parse`.
- **infra**: a CLI call threw (timeout, crash, rate limit, not logged in) and threw again on the retry. The prompt is recorded as `infra`, shown in its own column, and left out of every rate. Rates state their denominator (scored samples = samples minus infra).
- **per prompt k/N**: with `--runs N`, how many of the prompt's scored samples were valid first time. Prompts are counted as valid in all, some or none of their scored samples.
- **rules hit**: the `R1` to `R10` ids, per attempt. The first-attempt count says what the prompt and the kit fail to teach; later attempts say what repair could not fix.
- **shape stats** (facts, no judging): per final tree the node count, depth, distinct types, count per type, and `trivial` (fewer than 3 nodes, or only strings under one Stack). The summary lists the type histogram and the trivial count.
