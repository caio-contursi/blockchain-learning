# Goal briefs

Each goal gets one file here, `goal-NN-short-name.md`, written by the Planner with the `new-goal` skill and approved by the Operator before work starts. Copy `TEMPLATE.md`.

A goal moves through these stages. Each gate must be all yes before the next stage starts.

| Stage | Who | Gate to pass |
| --- | --- | --- |
| 1. Goal | Planner, Operator approves | G1: it lists its requirement IDs, every Done-when line names an ID, 2 to 15 tasks, risk level set, any Accepted decision it reverses is named |
| 2. Plan | Lead, Reviewer checks | G2: every covered ID has at least one task and one named check |
| 3. Build | Lead, Helper for free tasks | G3: all tests pass locally and in CI, new test names start with their ID, app rebuilt |
| 4. Verify | Reviewer | G4: every covered ID is Met with evidence, Must requirements outside the goal still pass |
| 5. Accept | Coordinator, then Operator | G5: the Operator tries the Done-when and merges the pull request |
| 6. Close | Lead and Coordinator | Statuses in `docs/requirements.md` and rows in `docs/DECISIONS.md` updated |
