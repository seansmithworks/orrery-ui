# The generative loop

prompt -> the model writes a screen as a JSON tree -> `checkTree` -> on errors, the model gets its tree and the error list back and writes a corrected tree (at most 2 repairs) -> the real renderer draws it.

## Run

```
npm run gen:loop -- --model sonnet --out /tmp/gen-sonnet        # all 20 prompts
npm run gen:loop -- --model haiku --only fig-uptime,tempt-map --out /tmp/gen-haiku
NODE_PATH=<a node_modules with playwright> node gen/loop/shoot.mjs --out /tmp/gen-sonnet
```

- `run.mjs` flags: `--out <dir>`, `--model <alias>` (default `sonnet`), `--only <id>[,<id>]`. Concurrency is 4.
- The model is called through the `claude` CLI on your subscription, no API key. Each call uses the lean flag set (`--tools ""`, `--strict-mcp-config`, `--setting-sources ""`, `--no-session-persistence`, one turn): a bare `claude -p` loads about 500k tokens of context per call. Set `CLAUDE_BIN` to use another binary. A full run is 20 to 60 calls (one to three per prompt).
- `shoot.mjs` starts the example app on a free port, draws each valid tree under the brands orrery, ledger and riot (`example/gen/?tree=@post`, which checks the tree before drawing it) and writes `<out>/screens/<id>-<brand>.png` at 1440 wide.
- Output: `<out>/results.json`, `<out>/trees/<id>.json` (valid final trees only), `<out>/summary.md`.
- Model output is parsed as JSON and never evaluated.

## Files

- `prompts.json`: 20 prompts, `{ id, prompt, data? }`. 5 single figures, 5 charts, 4 tables and lists, 3 mixed answers, 3 that tempt bad output (a hex colour, 500 rows, a map and a calendar).
- `system.mjs`: builds the model instructions from `kit/catalog.json` at run time, plus the tree format, the ten rules and one example. Add a component to the kit and it appears on the next run.
- `loop.mjs`: the loop itself, with the model call injected, so `loop.test.ts` runs it against a stub.

## What the numbers mean

- **valid first time**: the first tree passed `checkTree`.
- **valid after repair**: the first tree failed, a later one (within 2 repairs) passed.
- **never valid**: still failing after 2 repairs. A reply that is not one JSON object (prose around it, a second object) counts as a failure with rule `parse`; a failed CLI call counts as `call`.
- **rules hit**: the `R1` to `R10` ids in `gen/README.md`, per attempt. The first-attempt count says what the prompt and the kit fail to teach; later attempts say what repair could not fix.
- A tree that passes the checker is shaped correctly. It is not proof that the answer is good: read the screenshots.
