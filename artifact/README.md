# Artifact house style

A design system for Claude Artifact pages: a white page, flat gray layers, the
answer first, no hue but status. Four layers: tokens, primitives, hard rules, and optional
examples. `SKILL.md` is the agent entry point; `snapshot/README.md` is the
primitives reference.

## Install as a Claude Code skill

Copy or symlink this folder to `$HOME/.claude/skills/artifact-house-style/`.

## Build a page

`python3 -I head.py` prints one `<style>` block from `snapshot/tokens.json`.
Put it in place of `<!--HEAD-->` in `template.html`, then write the page with
the `os-` primitives and `var(--name)` tokens.

## Brand a page

A client brand is a DTCG token file (`$value`, `$type`, `$extensions`) that sets `color.accent`, `color.on-accent` and `font.sans`. Start from `brands/example.tokens.json`, then run `python3 -I head.py --brand brands/<name>.tokens.json`.

## Check a page

`node check/check.mjs page.html` needs Playwright (`ORRERY_PLAYWRIGHT` or an
installed `playwright` with a browser). Exit 0 means every rule passes. Scoped
exemptions for user-supplied colors are in `check/README.md`.

MIT, per the repository LICENSE.
