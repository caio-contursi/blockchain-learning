# BlockLab requirements

This file lists what BlockLab must do, with one ID per requirement. Goals, tasks, tests and reviews refer to these IDs, so every requirement can be traced from the goal that delivers it to the test that proves it.

- **Priority:** Must comes from the project description. Should comes from an earlier decision.
- **Check:** Test means an automated test must carry the ID. Manual means the Reviewer checks it by hand at every goal.
- **Status:** Met, Partly met, Not met or Not checked. The Lead updates it when a goal closes.

`node scripts/req-coverage.mjs` fails when a Must requirement with Check `Test` and Status `Met` has no test carrying its ID.

| ID | Requirement | Priority | Check | How to check | Status | Note |
| --- | --- | --- | --- | --- | --- | --- |
| ACC-01 | Visitors take the initial profile quiz without an account | Must | Test | Open `#comecar` in a private window | Met | Goal 4 |
| ACC-02 | Visitors open Lesson 1 without an account | Must | Test | Open Lesson 1 in a private window | Met | Goal 19, Operator decision #1121 |
| ACC-03 | Visitors use the six simulators without an account | Must | Test | Open each `#lab-*` route and `/api/rea/**` without a token | Met | Goal 19, Operator decision #1121 |
| ACC-04 | Visitor progress is saved in the browser | Must | Test | Finish a step as a visitor, reload, progress is still there | Met | Goal 19 |
| ACC-05 | Sign-up asks for email, full name, nickname and a strong password | Must | Test | The sign-up form shows the four fields | Partly met | Nickname and password by default, email behind a flag |
| ACC-06 | The account works at once, without email confirmation | Must | Test | Sign up, then sign in right away | Met | Goal 7 |
| ACC-07 | Strong password: 10 or more characters, upper and lower case, digit, symbol, not a common password | Must | Test | Automated test | Met | Goal 3 |
| ACC-08 | The header shows the nickname | Must | Manual | Sign in and look at the header | Met | Goal 3; Goal 23 makes it the profile link (ACC-14) |
| ACC-09 | Visitor progress merges into the account at sign-in | Must | Test | Make progress as a visitor, sign in, progress is kept | Met | Goal 19; progress saves before the first diagnostic |
| ACC-10 | Sign in with email and password | Must | Test | Sign in with an email address | Partly met | Off by default (`BLOCKLAB_EMAIL_LOGIN_ENABLED`) |
| ACC-11 | A Dev account has the same rights as an Admin, stored with the account; a Dev cannot create Devs or reset an Admin's password | Must | Test | Dev token: 200 on the class report and on a User password reset, 403 on create-Dev and on an Admin reset; `/api/auth/me` shows `DEV` | Met | Goal 20 |
| ACC-12 | Only an Admin creates Dev accounts | Must | Test | `POST /api/admin/devs`: Admin 201, User or Dev 403, no token 401, weak password or taken nickname 400 | Met | Goal 20 |
| ACC-14 | One nickname button in the header opens the learner's profile, where the owner changes nickname, optional email, password and photo | Must | Test | Change each field, sign in again, check the header; try another account's data and a bad photo | Not met | Goal 23 |
| LAB-01 | Six workstations: SHA-256 hash, block and PoW mining, 5-block chain, peers A, B and C, tokens, coinbase and balances | Must | Manual | Open each workstation | Met | Works, but behind sign-in. Goal 5 |
| LAB-02 | 18 practical tests across the workstations | Must | Manual | Count the practical tests in the Lab | Not checked | The repo has 7 classes with adaptive tests |
| LAB-03 | Credit and MIT license notice for Anders Brownworth's Blockchain Demo | Must | Manual | README and `docs/CREDITS.md` carry the credit and the license notice | Met | Goal 19, verbatim MIT notice in `docs/CREDITS.md` |
| ASM-01 | Adaptive assessments need a signed-in session | Must | Test | Call the assessment API without a token and get `401` | Met | Goal 12 |
| ASM-02 | 3PL IRT estimates ability from right and wrong answers | Must | Test | Unit test of the estimator | Met | Goal 6 |
| ASM-03 | Bayesian Knowledge Tracing tracks mastery per topic | Must | Test | Unit test | Met | Goal 6 |
| ASM-04 | Assessments use answer time, answer changes and confidence | Must | Test | Unit test with each signal | Not checked | The signals reach BKT guess and slip; no test proves the effect |
| ASM-05 | Progression from Level 1 to Level 5 | Must | Test | The report shows a level from 1 to 5 per topic | Met | Goal 6 |
| ASM-06 | Every protected API checks that the first diagnostic is done | Must | Test | Call the old `/api/sessions/{sid}/` endpoints before the diagnostic and get `403` | Not met | Open since Goal 14 |
| ASM-07 | A new first diagnostic serves exactly 12 distinct questions, picked adaptively from a stable pool of 40 candidates that covers the six topics, and completes once on answer 12 | Must | Test | Start a new run: counter, progress, API, scoring and report all say 12; no question 13; older runs keep their totals | Not met | Goal 23 |
| ASM-08 | Questions, results and answer review are readable: a gap above Confirm answer, compact results headings with coordinated colours, and the answer key on a separate screen only for the owner of a completed run | Should | Test | Open Review from a finished report; try early access, another account and signed out | Not met | Goal 23 |
| PLT-01 | Java 21, Spring Boot 3.4, PostgreSQL 16 | Must | Manual | `pom.xml` and `docker-compose.yml` | Met | Spring Boot 3.4.3 |
| PLT-02 | `docker compose up` starts the whole app | Must | Manual | Fresh clone, then run it | Met | Rechecked by following the README in Goal 17 |
| PLT-03 | Secrets live only in `.env` and are listed without values in `.env.example` | Must | Manual | Read `.env.example` | Partly met | The local database password has a default value |
| PLT-04 | LGPD: collect only what is needed, and never ask for seed phrases, private keys, CPF or phone | Must | Manual | Review every form and the data stored | Not checked | |
| PLT-05 | All text in Portuguese and English | Should | Manual | Switch the language on each page | Met | Goals 3 to 16 |
| PLT-06 | Keyboard and screen-reader support | Should | Manual | The a11y smoke check in `src/test/e2e` | Met | Goal 5 |
| PLT-07 | The public simulator API validates request size and limits request rate per client | Must | Test | Oversized `/api/rea/**` body gets 400; a burst over the limit gets 429 | Met | Goal 19: 400 on oversized bodies, 40 mines and 1,200 other POSTs per address per minute |
| API-01 | Swagger UI and the OpenAPI spec are served only on 127.0.0.1:8088, list the auth, admin and Lab endpoints and accept a bearer JWT | Must | Test | `/v3/api-docs` 200 on 8088 with `bearerAuth`; `/swagger-ui` and `/v3/api-docs` 404 on 8080 | Met | Goal 20, springdoc on 127.0.0.1:8088 |
| BIZ-01 | Project business rules are documented in `docs/business-rules.md` and traceable to requirements and Accepted decisions | Must | Manual | Compare access, progress and assessment rules to their sources and check the Home visibility table | Met | Goal 18, Operator request |
| BIZ-02 | Home shows Retake (completed profile) only to the signed-in learner who has it, and shows no Continue card in any account state | Must | Test | Guest, empty account, profile-only, learning-only, both, sign-out and account switch | Met | Goal 18, Operator decision #1122; Continue removed in Goal 23 |
| DOC-01 | The README explains, in pt-BR and English, how to run BlockLab with Docker on Windows, macOS and Linux, with copy-paste commands | Should | Manual | Fresh clone, follow the README for your system, `/actuator/health` returns `UP` | Met | Goal 17. #130 fresh clone on Windows, Linux `.env` step in Debian, #131 approved |
| DOC-02 | The README lists, in pt-BR and English, the commands per OS to start the stack, open Swagger, register a User, log in as Admin, authorize and create a Dev | Should | Manual | Follow the README: Dev created with 201, the User's token gets 403 | Met | Goal 20. #151/#153 ran the Windows cmd and PowerShell walkthrough |
| UX-01 | Pages fit 320 to 1440 px and 200% zoom with one aligned container and no sideways scroll | Should | Test | `goal21-viewports.cjs` at 320, 375, 768, 1024, 1280, 1440 px and around each breakpoint | Met | Goal 21 (T01): `goal21-viewports.cjs` full matrix, 5 pages x 16 viewports (320 to 1440 px, ±1 px at 640, 768, 1024, 1280, 200% zoom) x 2 languages, on 1297259; short matrix and the signed-in header journey on `1bff913` |
| UX-02 | The mobile menu opens and closes from the keyboard, Escape returns focus, and a section lands just below the sticky header | Should | Test | Keyboard through the menu, then resize with it open | Met | Goal 21 (T02): `goal21-journeys.cjs` on :8080 build 2026-12-13T03:08Z (`54bf8ae`); `navigation.test.mjs` |
| UX-03 | Home and the Laboratory are two panels of one sliding track; a menu click slides the page in menu order (Home, Laboratory, Assessments); URL, panel, menu, focus and history always agree | Should | Test | Direct link, reload, Back and Forward on `#laboratorio` | Met | Goal 21 (T03): `goal21-journeys.cjs`; `navigation.test.mjs`, `motion.test.mjs` |
| UX-04 | Every navigation has an id and start, complete, cancel or error; a late older event never hides the newest screen or indicator | Should | Test | Start A, B, C with B delayed past C | Met | Goal 21 (T04): `goal21-journeys.cjs` on `1bff913` (build 03:43:26Z), including the slow-route indicator and its translated status; `navigation.test.mjs`, `motion.test.mjs` |
| UX-05 | User input stops programmatic scrolling; route and panel changes are instant except menu clicks and Back/Forward between menu pages, and instant for everyone under reduced motion; on Home, the next hero video waits on hover and on a focused link or button in the hero, the videos pause at once on a hidden tab or out of view, and reduced motion shows one still with no video download | Should | Test | Wheel, touch or key during a scroll; change routes and panels; hover, focus and hide the tab on Home; repeat with reduced motion | Met | Goal 21 (T05): `goal21-journeys.cjs`; `navigation.test.mjs`, `motion.test.mjs`; Goal 24: `goal24-hero-videos.cjs`, `hero-carousel.test.mjs` |
| UX-06 | Slow content shows a skeleton that reserves its space; the hero videos have no controls or sound and are decorative (`alt=""` on the still, `aria-hidden`, out of the tab order) | Should | Test | Delay a list; Tab through the Home hero and read its background with a screen reader | Met | Goal 21 (T06): `goal21-journeys.cjs`; `motion.test.mjs` (skeletons); Goal 24: `goal24-hero-videos.cjs`, `hero-carousel.test.mjs` |
| UX-07 | A protected route sends a visitor to `#entrar?proximo=…`; after sign-in only an allowed internal route is opened, and Back skips sign-in | Must | Test | `#configuracoes` signed out on a phone, then an external and a looping `proximo` | Met | Goal 21 (T07): `goal21-journeys.cjs`; `session.test.mjs` |
| UX-08 | The sign-in form focuses the first invalid field, links each error to its field, sends one request per attempt and keeps the nickname after a rejection | Must | Test | Empty submit, double click, wrong password | Met | Goal 21 (T08): `goal21-journeys.cjs`; `session.test.mjs` |
| UX-09 | Session restore tells network failure (retry), 403 (session kept, restricted) and 401 (back to sign-in) apart | Must | Test | Simulate each during session restore | Met | Goal 21 (T09): `goal21-journeys.cjs`; `session.test.mjs` |
| UX-10 | After sign-out, Back shows no private content, and late responses from an older session version are ignored | Must | Test | Sign out, Back; switch account with a pending request | Met | Goal 21 (T10): `goal21-journeys.cjs`; `session.test.mjs` |
| UX-12 | The Home hero plays five credited background videos in order | Should | Test | Watch Home from the first video until it starts again, break one file, and read the credits | Partly met | Goal 24: the videos play and are tested; the credits wait for the Operator (#2742) |
| UX-13 | The full menu shows on one row from 768 px up; a drawer is used only below 768 px | Should | Test | 767, 768, 1024, 1211 x 849 and 1440 px, both languages, signed in and out | Not met | Goal 23 |
| UX-14 | The footer is compact, aligned to the page grid, without the tagline and without link underlines | Should | Manual | Look at the footer in both themes and languages at 375 and 1280 px | Not met | Goal 23 |
| UX-15 | "How it works" shows once, only on the Home landing view | Should | Test | Every other route and diagnostic state, direct load, refresh, Back and Forward | Not met | Goal 23 |
| UX-16 | Career / Carreira is a public, empty page after Assessments in the menus | Should | Test | Menu, drawer and footer link; direct load, refresh, Back and Forward; menu slide order | Not met | Goal 23 |

## Backlog

Ideas that came up during a goal and wait for their own goal. Give each one a proposed ID when it is added.

- TST-01 (proposed): `src/test/e2e/home-actions-smoke.cjs` registers 8 accounts per run, so a rerun within 15 minutes hits the 12-per-IP sign-up limit. Reuse the 4 accounts across both languages. From the Goal 18 G4 review (#137).
- TST-02 (proposed): seven older Lab smoke checks (`a11y`, `cards`, `chain-network`, `layout`, `ledgers`, `tour`, `workshops` in `src/test/e2e/`) run as a visitor, so they stopped at the sign-in wall from Goal 12 to Goal 18. Now that the Lab is public they run again and fail on later changes: renamed copy ("transação" became "transferência"), the Goal 15 class template and tour flow. Update them to the current Lab. From Goal 19 verification.
- PLT-08 (proposed): on a 375px screen the class "Concepts" and "Credits and license" toggles (`<summary>`) are 21px tall, under the 44px touch target. Found by `a11y-smoke.cjs` during Goal 19.
- ACC-13 (proposed): an Admin can demote a Dev back to User or delete a Dev account. Today a Dev can only delete its own account. From Goal 20.
- UX-11 (proposed): on a phone the Home carousel crops the left and right edges of the workshop images (`object-fit: cover` in a taller frame). Show the whole image (`contain` or a phone aspect ratio). From Goal 21. Goal 24 replaced those images with videos, so only the crop of the videos on a phone is left to judge.
- PLT-09 (proposed): `styles.css` still has the old header and gutter rules (about lines 964 to 1060) that `layout.css` overrides. Delete them once Goal 21 is merged. From the Goal 21 LAY handoff.
