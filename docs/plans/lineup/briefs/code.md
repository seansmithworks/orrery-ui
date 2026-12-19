# Space: code hosting. Product: Hatchway
Viewport: 1440x900 desktop web.
Screen: one pull request page, Conversation tab.

- Header: workspace `tidal`, repository `ledger-sync`, a Public tag, Watch 41, Star 1.2k, Fork 87. Repo tabs: Code, Pull requests 23, Issues 112, Actions, Settings.
- PR title: "Retry webhook deliveries with exponential backoff". Number #482. State: Open. "maya-okafor wants to merge 6 commits into main from maya/webhook-retries".
- PR tabs: Conversation 9, Commits 6, Checks 4, Files changed 11 (+418 −96).
- Description, by maya-okafor 2 days ago: "Failed webhook deliveries were dropped after one attempt. This adds a retry queue with exponential backoff (1s, 4s, 16s, 64s, then give up) and a dead-letter table so support can replay them. Closes #455."
- Timeline:
  1. Commit list: "Add retry queue with backoff schedule" (a3f91c2), "Add dead_letter_deliveries table" (7be2d40), "Replay endpoint for support" (c19e8aa).
  2. Review by jonas-lindqvist, 1 day ago, Requested changes: "Backoff should have jitter, otherwise every failed delivery for an outage retries in lockstep."
  3. Inline comment on src/queue/retry.ts line 42, jonas-lindqvist: "Use full jitter here: random(0, base * 2^attempt)." Reply by maya-okafor: "Good call, pushed in 5d02b7e."
  4. Commit 5d02b7e "Add full jitter to backoff".
  5. Review by priya-raman, 3 hours ago, Approved: "Dead-letter replay works locally. Nice."
- Checks box: 4 checks. test (passed, 3m 12s), lint (passed, 41s), typecheck (passed, 58s), integration (failed, 6m 40s, "2 tests failed in webhooks.spec.ts"). Merge is blocked: "Required check integration failed." Buttons: Merge pull request (disabled), Re-run failed jobs.
- Comment box at the bottom with Write/Preview and a Comment button.
- Sidebar: Reviewers jonas-lindqvist (changes requested), priya-raman (approved). Assignees: maya-okafor. Labels: webhooks, reliability. Milestone: Q1 reliability. Linked issue #455 "Webhooks silently dropped on 5xx".
