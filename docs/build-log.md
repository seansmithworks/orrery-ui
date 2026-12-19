# Build journal: Orrery

**Started:** 2026-12-19
**Last updated:** 2026-12-19 (logo-off rounds 1–2, and the experiments they forced)

Orrery is a design system meant to make AI-built product UI recognizable with the logo removed. This is the raw record of testing that claim: what was measured, what failed, and what turned out to be a guess. Every claim is marked **confirmed** (measured), **inferred** (plausible, untested) or **taste** (a judgment nobody measured). The published article goes through its own edit.

## Post beats

The moments worth building an article around, strongest first.

- **The control beat the system.** Screens built without Orrery won 11 of 12 blind craft comparisons in round 2. Same model, fewer rules. In round 1 the control's code-hosting builder took 26 model turns against 86 for the Orrery one. (confirmed)
- **The critic was right and got overruled.** The in-loop critic called the brand's signature moves noise. The builder rebutted it. The blind judges then failed the round for that same clutter. (confirmed that it happened; inferred that it caused the failure)
- **The test was rigged against us, by us.** The "without Orrery" screens came from a skilled, unconstrained builder, not the generic default the test exists to beat. Both arms matched their product 100%, so lift could never show. (confirmed)
- **Four brands, one skeleton.** A script over the four generated brands found 72% of tokens identical and 100% of component code shared. Only color, font and radius differed. The type scale, spacing, grid and motion were the same everywhere. (confirmed)
- **The brand files declared differences no code read.** Each brand's `signature.json` names its own density and grid. Nothing consumed those settings. (confirmed)
- **The assistant was echoing the designer.** Asked "is it overskilling? is it missing pieces?", the orchestrating model adopted both words as causes, then started four component builds on one of them. The evidence pointed the other way: the winning builder had no kit at all. Called out, it audited its own claims into confirmed, inferred and taste. (confirmed)
- **The two arms never got the same instructions.** Transcripts showed no builder used any design skill. But only the "with Orrery" builders loaded the repo's own instruction file, which carries a refined-minimal preset and three reference sites. Every Orrery brand may have been steered toward one look. (exposure confirmed; effect inferred, under test)
- **Nobody knew whether any gate worked.** Only the final screen was scored, so no gate's effect had ever been measured. (confirmed)

---

## Logo-off rounds 1 and 2: 2026-12-18 to 2026-12-19

**Commits:** `492782c` (judging harness, round 1), `dd2d50e` (kit options), `7a8688a` (round-2 prep), `100bf60` (floor rules split from house style), `f6ffdf6` (signature layer), `acaf037` (round 2, draft PR 80), `ae2bf9d` (gate scoring, draft PR 81)

### The test

- **Four product spaces**, each rebranded from scratch: code hosting, AI chat, personal health, investing.
- **Two arms per space:** built with Orrery, and built without it.
- **Blind judges** (Claude and GPT) see screens with names and logos masked. Match asks which screens belong to one product. Craft asks which of two screens is better made.
- **The bar:** match at least 85%, lift at least 20 points over the control, craft at least 50%.

### Round 1

- **First run was useless:** match scored 100% for both arms, because Settings screens kept their product chrome. Fixed by judging content crops.
- **Re-run on crops:** match 83% with Orrery, 88% without. Craft 0%: both judges picked the control in every space, every run.
- **Read at the time (inferred):** tokens alone do not make a brand recognizable.

### What got built between rounds

- **Floor rules for every brand:** no eyebrow labels, no mono outside literal code, sentence-case labels. These came straight from the designer's corrections mid-session.
- **An anti-default gate** for generated brands, and a scaffold that fails the build until placeholders are replaced.
- **A signature layer:** each brand declares 2 to 3 concrete visual moves, with a lint and a judge task that checks each move is visible on screen.

### Round 2

- **Result:** match 100% with, 100% without, so lift was 0. Craft 8%. Signature moves present on both screens 75%.
- **Judges' stated reasons:** the signature moves read as clutter (pin holes, double rules, a pipeline diagram, heavy rules). Two reasons blamed the harness's own mask patches.
- **Cost:** $1.41 of Claude judge spend.

### What the failure exposed

- **Control arm too strong.** Lift cannot be measured against a skilled free builder. Round 3 swaps in true defaults and keeps the free builder as a third arm.
- **Decoration, not structure.** Asking for moves "visible on both screens" produced marks added to prove compliance. Round 3 allows one structural move per brand. (inferred cause)
- **Missing building blocks.** The kit has 19 controls and containers and no charts, tables, navigation, chat or icons. Whether that caused anything is unproven: the free builder had none of them either. Four builds are running anyway, to be judged by an A/B.

### Experiments now running

Each exists to replace a guess with a measurement.

- **Round 3:** generic control, one structural move per brand.
- **Kit A/B:** the same brand built twice, with and without the new components.
- **Gate scoring:** a screenshot after every gate, judged against the one before, so each gate gets a measured effect. The critic also gets a veto: a clutter finding stays unless blind judges prefer the screen with the element.
- **Fault injection:** plant known flaws (an eyebrow, a stat-tile row, swapped brand tokens, a removed signature move) and count which gates catch them.
- **Preset removal:** rebuild one brand twice from identical starting points, once with the repo's refined-minimal preset and reference sites, once without. One run per arm, so it can show a large effect and nothing subtler.

### Process notes

- **Review caught a gate that enforced nothing.** The first critic veto let a builder mark a clutter finding "kept" with no judges involved, or rewrite the finding's text. The independent reviewer found both by reading the code.
- **Anchors keep the judges honest.** Known products (Linear, Stripe, Vercel, Notion) run through the same judges; under 90% correct, the round is void. Both judges scored 100%.
