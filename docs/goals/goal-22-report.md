# Goal 22 report: design cleanup (the Operator's 29 annotations)

- **Branch:** `goal/22-design-cleanup` (from `goal/21-site-design` at `c11d4b6`)
- **Brief:** [goal-22-design-cleanup.md](goal-22-design-cleanup.md), G2 approved by the Reviewer (#162)
- **Build on :8080:** container created 2026-12-13T22:46:23Z from `8f547f4` (rounds 1 and 2)
- **Tasks:** P1 strings #163 (Content Writer), P2 hero #164 and P3 quiz #165 (Helper, merged), P4 to P8 #166 to #170 (Lead); round 2 plan G2 #172 (Reviewer), R1 to R3 in #170 (Lead)

Status per item: **done** = as the brief says; **changed** = done, with a difference explained.

## A. Header

| Item | Status | What changed |
| --- | --- | --- |
| A1 | done | `.navigation .nav-item::after` and its timing removed. The current item keeps its pill, `aria-current` and the focus outline. |
| A2 | done | The PT/EN pill is one `<button id="lang-toggle">`; a click anywhere on it switches language. Its name says what it does and is written in the target language: "Switch to English" (`lang="en"`) in pt-BR, "Mudar para português" (`lang="pt-BR"`) in en. On failure it keeps its state and shows the error. The theme pill was already one button covering the whole visible pill (44 px tall); a journey now clicks its four edges. |
| A3 | done | `.brand` is always `href="#inicio"` with the name "BlockLab, go to Home" / "BlockLab, ir para o Início". On Home a click calls `location.reload()`; elsewhere it goes Home. |
| A4 | done | The nickname chip and the Account settings button share one 32 px height, padding (0 .8rem) and font size (.82rem); the nickname is centred. Above WCAG 2.5.8's 24 x 24 px. At 1280 and 1440 px the signed-in header stays on one row in both languages with a 20-character nickname. At 1024 px the header is the logo and the menu button (the controls live in the open menu, as since Goal 21); the chip and button are checked there too. |

## B. Home hero

| Item | Status | What changed |
| --- | --- | --- |
| B1 | done | Caption, previous/pause/next buttons and dots removed (Helper, `43a8d26`). |
| B2 | done | The six images are a full-width background layer (`.hero-bg`) behind the headline and buttons, crossfading with `TIMINGS` (5 s, 1200 ms). A dark gradient overlay keeps the text readable: worst measured ratio 9.20:1 for white text (tokens image, 1440 px), buttons opaque (8.35 to 13.06:1), same in light and dark ([P2 report](coral://artifacts/31615c7a2bbef23a42db961e15994ba3e492f47d373b7040d651b7393fee688e)). Images are `alt=""`, `aria-hidden`, not focusable. Holds on hover, on focus inside the hero and on a hidden tab; under reduced motion one still image, no timer. Credits stay on the privacy page and in `docs/CREDITS.md`. Checked at 320 and 375 px (no sideways scroll, title fits). |
| B3 | done | `#home-title` has no animation. |

## C. Laboratory class pages

| Item | Status | What changed |
| --- | --- | --- |
| C1 | done | The step panel is gone from Lesson 1 and the six simulators. The simulator shows at once, then one compact Finish bar ("Done with this class?" / "Terminou esta aula?") with the same states: Finish class (PUT `/api/lab-classes/{id}/completion`, then "Class finished"), "Sign in to save this class" for a guest (returns with `?step=finish`), "Take the diagnostic" before the diagnostic, and the `role="status"` message. |
| C2 | done | `?step=<id>` opens the class page; `?step=finish` focuses the bar and scrolls to it once the simulator is mounted. A first-visit Lab tour no longer opens over a `?step=finish` link (it took the focus from the bar); its replay button still opens it. |
| C3 | done | Removed `labClass.step`, `labClass.concepts`, `labClass.finishTitle`, the `.lab-class-panel` CSS and `lab-class-curriculum.js` (no user left). `labCurriculum.*` stays: test results still use the step titles. No tour stop pointed at the panel. |

## D. Page animations

| Item | Status | What changed |
| --- | --- | --- |
| D1 | changed | The animation the Operator saw on page changes was the 600 ms outline-and-background highlight that `app.js` played on the new page's first element after every route change; `transitionPage()` was never called. Both are removed, with `.page-exit`, `.page-enter`, `@keyframes mov-page-enter` and their timings. In-page section jumps (menu, footer, skip link) keep their Goal 13 highlight. |
| D2 | changed | Instant for every navigation except menu clicks, which slide again since round 2 (G2, approved by the Operator). `slideTrack` keeps `inert`, focus, URL and history. |
| D3 | done | Route indicator and skeletons unchanged. |

## E. Profile quiz

| Item | Status | What changed |
| --- | --- | --- |
| E1 | done | The confidence question is gone. The API field is optional (`FirstDiagnosticService.java:309`, no `@NotNull`) and a missing value is read as `MEDIUM` (`AdaptiveAiAssessmentService.java:1443-1448`), the old default answer, so the request no longer sends it and scoring sees no change (Helper, `df8a026`). The adaptive assessments keep their own confidence chips. |
| E2 | done | The Pause link is gone; Submit stays. |

## F. Footer

| Item | Status | What changed |
| --- | --- | --- |
| F | done | Logo and tagline ("Hands-on blockchain lessons in Portuguese and English."), then Main menu, More and Privacy as single vertical lists with even spacing, then a divider row: "© 2026 BlockLab" (the year comes from the clock) and "Lab based on Blockchain Demo by Anders Brownworth (MIT)". `h2` + `aria-labelledby`, 44 px targets, focus outline and dark band kept. Stacked below 640 px, two columns to 1024 px, four above. |

## Round 2: steady header and sliding menu pages

| Item | Status | What changed |
| --- | --- | --- |
| G1 | done | Menu items and the Sign in / Account settings / Log out buttons hold both language labels in one grid cell (`steadyLabel` in `onboarding.js`, which also loads the other language's file). The inactive label is `visibility: hidden` and `aria-hidden="true"`, so only the active one is read out. No pixel widths. A language change moves no menu item at all (0 px) in 36 combinations. The theme switch never changed width. Signing in still moves the menu left at 1280 and 1440 px, because the signed-in controls do not fit the right column. The Operator kept this (#1412, option a). Drawer below 1280 px checked. |
| G2 | done | Clicks in the header menu, the drawer and the footer's Main menu, and Back/Forward between menu pages, slide `main` sideways in menu order Home, Laboratory, Assessments: 500 ms `cubic-bezier(.22, 1, .36, 1)` (`TIMINGS.menuSlideMs` / `menuSlideEasing`, read via `--mov-slide*`). Home <-> Laboratory animates the existing `.trilho`. Other menu pages, including the sign-in page Assessments sends a guest to, slide an inert, `aria-hidden` copy of the old page out while the new page comes in. The two pages move together with no gap. Header and footer stay still; the page clips sideways. Focus goes to the new `h1` when the new page appears (at the start of the slide), as before. The current page's item does nothing (it used to jump to the top). A second click mid-slide ends the slide and starts from the page at rest. Reduced motion, links inside pages, lab cards, the logo and the Finish bar are instant. Back/Forward use the Navigation API; a browser without it changes pages instantly. |

## Decisions and requirements

- UX-05 and UX-06 reworded in `docs/requirements.md` to the brief; UX-03 and UX-05 again for the round 2 menu slide.
- `docs/DECISIONS.md`: a new Accepted Goal 22 row (with the menu-slide exception). The Goal 21 carousel row is marked `Superseded by 22`, and the Goal 15 class template row `Superseded by 22 in part` (completion, tours and next-class suggestions stay).

## Tests

On `:8080` built from `8f547f4` (2026-12-13T22:46:23Z) unless noted:

| Check | Result |
| --- | --- |
| `mvn -B -ntp test` | 93/93, BUILD SUCCESS |
| `node --test 'src/test/javascript/*.test.mjs'` | 74/74 |
| `node scripts/req-coverage.mjs` | passed |
| `goal22-journeys.cjs` (round 2: G1 and G2) | 9/9 |
| `goal22-cleanup.cjs` (A to F) | 22/22 |
| `goal21-journeys.cjs` | 12/12 |
| `goal21-viewports.cjs` | not finished: the Operator closed the goal while it ran. The earlier `:8080` run (before round 2) failed only on its footer alignment check, which measured the old first footer column; the check now measures `.footer-about` and was not rerun. |
| `public-lab-smoke.cjs`, `a11y-smoke.cjs` | not rerun after round 2. The earlier run failed on the Lab credits summary (21 px tall, now 44 px) and on tabbing to the Finish bar invitation from the top of a long simulator (the test now starts from the bar). Both fixes are in `4a2fcd2`; the `?step` and Finish bar journeys pass in `goal22-cleanup.cjs`. |
| `tour-smoke.cjs` | fails, on `main` too (see Notes): not from Goal 22 |
| G4 (Lead Developer, #171) | not run: the Operator closed the goal before G4 |

## Screenshots

In `src/test/e2e/target/e2e/` (ignored by git), from the runs above: header signed in at 1280 (`goal22-header-signed-in-*`), hero (`goal22-home-hero-*`), Lesson 1 and simulators with the Finish bar (`goal22-*-finish-*`), profile quiz (`goal22-profile-quiz-*`), footer (`goal22-footer-*`), hero contrast frames (`goal22-contrast-*`), round 2 headers at 1280 signed out and in, pt-BR and en, menu at the same x per state (`goal22-r2-header-*`), and one mid-slide frame Home to Laboratory (`goal22-r2-mid-slide-home-to-lab-en-1280.png`). The sign-in, Assessments and signed-out header shots (`goal22-shots.cjs`) were not taken: the run was stopped when the goal closed.

## Notes for later (backlog candidates, not done here)

- The guest Finish bar keeps the existing text "You finished the class. Sign in…", which reads as past tense before the learner has finished. A copy tweak could follow.
- `tour-smoke.cjs` fails on `main` too: in current Chrome, Shift+Tab from the tour dialog's first button leaves the modal dialog (focus goes to `body`), but the test expects it to wrap to the last button. This is not from Goal 22; a fix would trap focus in `lab-tour.js`.
- Signed in, the menu sits further left than signed out at 1280 and 1440 px, because the signed-in controls (594 px with a 20-character nickname) are wider than the right column. The Operator chose to keep this (#1412, option a).
