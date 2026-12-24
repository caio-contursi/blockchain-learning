# Goal 23 report: navigation, profiles and the first diagnostic

- **Branch:** `goal/23-blocklab-experience`
- **Brief:** [goal-23-approved-brief.md](goal-23-approved-brief.md); plan in [goal-23-blocklab-experience.md](goal-23-blocklab-experience.md)
- **G4:** blocked at `eb1db67` on ASM-07 and ASM-08 (#184, #1543). Both were fixed in `8b29f73` and approved by the Lead Developer in the second check (#365).
- **Build on :8080:** done without Docker, on `goal/24-hero-videos`, which contains this branch. The Operator turned the Windows hypervisor off on purpose and asked for another method (#2759), so Docker is not used. `857fb8d` was packaged as the jar the Dockerfile also builds (2026-12-24 17:25:15 BRT) and runs on `:8080` against a new, empty PostgreSQL 16.11, where all 21 migrations applied. The container itself was not rebuilt: the image and Compose were not tested, and neither was the data in the old Docker volume.

## The 14 comments

| Comment | Requirement | Result | What the learner sees |
| --- | --- | --- | --- |
| 1 | UX-12 | replaced | The six photographs were dropped. The Operator asked for five videos instead, in Goal 24. |
| 2 | UX-13 | pass | The full menu shows from 768 px, on one row at 1024, 1211 and 1440 px. |
| 3 | UX-14 | pass | The footer has no tagline. |
| 4 | UX-14 | pass | The footer is compact and aligned to the page grid. |
| 5 | UX-14 | pass | Footer links have no underline and keep a focus ring. |
| 6 | ASM-07 | pass after the fix | 12 questions, two per topic, always from the run's own 40 candidates. |
| 7 | ASM-08 | pass | 20 px above Confirm answer on every question. |
| 8 | UX-15 | pass | "How it works" shows once, on Home only. |
| 9 | ASM-08 | pass | Compact results headings, one shade per section. |
| 10 | ACC-14 | pass | The nickname opens the profile: nickname, email, password and photo. |
| 11 | ASM-08 | pass after the fix | The answers open on their own screen. The answer key is sent only when that screen asks for it. |
| 12 | BIZ-02 | pass | No Continue card in any account state. |
| 13 | UX-15 | pass | "How it works" is gone from the other pages, on direct loads, Back and Forward too. |
| 14 | UX-16 | pass | Career / Carreira after Assessments, with an empty page. |

"Pass" is the Lead Developer's G4 result at `eb1db67` (#1544). The optional email is editable only while email sign-in is switched on (`BLOCKLAB_EMAIL_LOGIN_ENABLED`, off by default).

## The two G4 fixes
1. **ASM-07.** When flagged items left a run's pool short, the next question could come from the rest of the bank. Now a run never leaves its 40 candidates. An item flagged or retired after the run started is avoided while its topic has enough active ones, and used otherwise. A run does not start if the bank cannot supply 40 active candidates; with 120 items that needs more than 80 of them out of use.
2. **ASM-08.** The last answer and the results already carried the answer key. It now comes only from the new `GET /api/assessments/first-diagnostic/review`, for the signed-in owner of a completed run; anyone else gets 401 or 404.

No migration, login, JWT or security-config change. Runs started before Goal 23 keep their 40 questions.

## Tests after the fixes
| Check | Result |
| --- | --- |
| `mvn -B -ntp test` | 103/103, three of them new |
| `node --test 'src/test/javascript/*.test.mjs'` | 83/83 |
| `node scripts/req-coverage.mjs` | passed |
| `goal23-diagnostic.cjs` | 6/6 on 2026-12-24 with PostgreSQL 16. The sixth check, an older 40-question report in the browser, was skipped before because it needed Docker; it can now use a local `psql` (`PSQL`). |
| `goal23-journeys.cjs` | 14/14 |
| `goal23-profile.cjs` | 11/11 |

Apart from the diagnostic row, this table is the run made after the fixes, on this code started from Maven on port 8090 with the in-memory test database. The three Goal 23 browser suites passed again on 2026-12-24 on the packaged build with PostgreSQL 16. The older suites last passed at `eb1db67`, and again on `goal/24-hero-videos`, which has the same page code apart from the review loader.

## Still open
- The Docker image and Compose were not tested with this code, because Docker is off on this PC.
