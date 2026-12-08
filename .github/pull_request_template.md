## Goal
<!-- Link the goal brief in docs/goals/ and say what changes for learners. -->

## Requirements covered
<!-- One row per requirement ID in the goal. The Reviewer fills Result at gate G4. -->

| ID | Check | Result | Build time |
| --- | --- | --- | --- |
| | | | |

## Changes outside the goal's files
<!-- CI, Docker, AGENTS.md, migrations, new libraries, security config. Write "none" if none. -->

## Risk
<!-- Green, Yellow or Red, and why. Red needs the Operator's OK before merge. -->

## Checks
- [ ] `mvn -B -ntp test` passes
- [ ] `node --test 'src/test/javascript/*.test.mjs'` passes
- [ ] `node scripts/req-coverage.mjs` passes
- [ ] `docs/requirements.md` statuses and `docs/DECISIONS.md` rows are updated
