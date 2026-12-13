# Goal 22: Design cleanup (Operator's 29 annotations)

- **Covers:** UX-01, UX-03, UX-04, UX-05 (changed), UX-06 (changed), PLT-05, PLT-06, ACC-02, ACC-03, LAB-03
- **Operator request (2026-12-13):** the Goal 22 prompt "Design cleanup (Operator's 29 annotations)". The Operator approved the prompt as this brief. Items A1 to F below are quoted from it.
- **Risk:** Green to Amber. Front end only: no change to login, JWT, security config, endpoints or migrations. No new library.
- **Reverses Accepted decisions (approved by the Operator in the prompt):**
  - Goal 21 carousel row: the caption, previous/next, pause/play and dot controls go; the six images become the hero background.
  - Goal 21 motion: the page fade and the Home <-> Laboratory slide go; changes are instant for everyone.
  - Goal 15 class template: the step-by-step class panel goes; "Finish class" moves to the end of the page (C1).
  - Goal 21 menu underline goes.
  - One new Goal 22 row in `docs/DECISIONS.md` names what it replaces; the replaced rows become `Superseded by 22` (in part where only part is replaced). The row is written at close-out, after G4 approves.
- **Branch:** `goal/22-design-cleanup`, based on `goal/21-site-design` at `c11d4b6` (also `origin/main`).
- **Baseline at `c11d4b6`:** `node --test` 70/70, req-coverage passes, git clean. Java baseline in the plan post.

## Requirement changes

- **UX-05:** User input stops programmatic scrolling; route and panel changes are instant for everyone; the hero carousel holds on hover, focus inside the hero and a hidden tab, and under reduced motion shows one still image and never rotates.
- **UX-06:** Slow content shows a skeleton that reserves its space; the hero carousel has no controls, and its images are decorative (`alt=""`, `aria-hidden`, out of the tab order).
- Tests that prove them: `src/test/javascript/motion.test.mjs` (plus a new `hero-carousel.test.mjs`) and `src/test/e2e/goal21-journeys.cjs`.

All static files are in `src/main/resources/static/`.

## A. Header
- **A1.** Remove the underline under the menu items (active, hover, focus): `.navigation .nav-item::after` in `motion.css`. Keep the pill highlight, `aria-current` and a visible focus outline.
- **A2.** One click anywhere on the PT/EN pill (`.lang-switch`, built in `onboarding.js`, handler in `app.js` near line 855) switches language. One `<button>` whose accessible name says what it does ("Switch to English" / "Mudar para português"). Keep the PT/EN visual state and the error message on failure. The theme switch `#theme-toggle` toggles on a click anywhere in its pill; its whole visible area is the hit area.
- **A3.** The logo `.brand` is always a link to `#inicio` with an accessible name. On Home a click reloads the page (`location.reload()`); elsewhere it goes Home.
- **A4.** Signed-in header: nickname text centred in `.user-chip`; "Account settings" button the same height as the chip, matching vertical padding and font size, at least 24 x 24 px (WCAG 2.5.8). Header stays on one row at 1024, 1280 and 1440 px in both languages (UX-01).

## B. Home hero
- **B1.** Remove the carousel caption, previous/pause/next buttons and dots (`hero-carousel.js`, styles in `motion.css`).
- **B2.** The six images fill the full-width hero area (the hero's `::after` layer, about 1307 x 622 px) as a background behind the headline and buttons, crossfading with `TIMINGS` in `motion.js`. A dark gradient overlay gives WCAG AA contrast (4.5:1 text, 3:1 large text) for headline, lead and both buttons on every image, in light and dark themes. Images are decorative: `alt=""` / `aria-hidden="true"`, out of the tab order. Pause on hover, on focus inside the hero and on a hidden tab. Under `prefers-reduced-motion: reduce`, one still image, never rotating. Keep the image credits. Check 320 and 375 px (backlog UX-11).
- **B3.** Remove the animation on the Home title `#home-title`.

## C. Laboratory class pages (Lesson 1 and the six simulators)
- **C1.** Remove `.learning-panel.lab-class-panel` (step counter, title, instruction, Concepts, Back/Next) from Lesson 1 and all six simulators (`lab-class.js`, `app.js`). Keep one "Finish class" action at the end of each page, after the simulator, in a compact bar, with today's behaviour: `PUT /api/lab-classes/{id}/completion` saves it and unlocks that topic's test; a finished class shows "Finished"; a guest sees "Sign in to save this class" (returns with `?step=finish`); a learner before the diagnostic sees "Take the diagnostic". Keep the `role="status"` message.
- **C2.** `?step=<id>` links (from `class-tests.js` results) and `?step=finish` (after sign-in) open the class page without errors; `?step=finish` scrolls to and focuses the Finish bar.
- **C3.** Remove i18n keys and CSS nothing uses any more, in `i18n/en.json` and `i18n/pt-BR.json` together. Update the tours (`lab-tour.js`, `lab-tutorial.js`) if a stop pointed at the panel.

## D. Page animations
- **D1.** Remove the page change animation for everyone: `transitionPage()` in `motion.js` and `.page-exit` / `.page-enter` / `@keyframes mov-page-enter` in `motion.css` (Laboratory title, Lesson 1, simulator `.page-intro`, Assessments, sign-in `.auth-shell`).
- **D2.** Home <-> Laboratory is instant (`.trilho` / `.janela` transitions in `motion.css`). Keep the two-panel track, `inert` on the hidden panel, focus, URL and history (UX-03, UX-04).
- **D3.** Keep the route loading indicator and the skeletons.

## E. Profile quiz (Home diagnostic, `first-diagnostic.js`)
- **E1.** Remove the confidence question (`fieldset.first-diagnostic-confidence`). If the API's `confidence` is optional, stop sending it; if required, send `MEDIUM` and say so in the report. No backend change without the Operator's OK.
- **E2.** Remove the "Pause" link. Keep the other actions.

## F. Footer (`index.html` `#site-footer`, styles in `layout.css` near line 285)
- First column: BlockLab logo and a one-line tagline.
- Then Main menu (Home, Laboratory, Assessments), More (Account settings), Privacy (Privacy notice), each one vertical list with even spacing; no two-column wrap.
- Bottom row with a thin divider: "© 2026 BlockLab" and "Lab based on Blockchain Demo by Anders Brownworth (MIT)".
- Keep `h2` + `aria-labelledby`, 44 px link targets, visible focus and the dark background. Stack columns at 320 to 640 px. Every new string in both language files.

## Rules
- Keyboard and screen-reader support for every remaining control; pt-BR and en in step.
- No login, JWT, security config or migration change. No new library.
- New tests start with their requirement ID. Run `mvn -B -ntp test`, `node --test 'src/test/javascript/*.test.mjs'`, `node scripts/req-coverage.mjs` and the e2e checks `goal21-journeys.cjs`, `goal21-viewports.cjs`, `public-lab-smoke.cjs`, `a11y-smoke.cjs`, `tour-smoke.cjs`.
- Rebuild with `docker compose up -d --build` after the last edit and post the build time.
- Screenshots to `target/e2e/`: Home (hero, header signed in and out, footer), sign-in page, Lesson 1 with the Finish bar, one simulator, Assessments and the profile quiz, in pt-BR and en, at 375 and 1280 px.
- Report in `docs/goals/goal-22-report.md`: each item A1 to F as done / changed / blocked, plus test results.

## Plan (gate G2)

| Task | Owner | Items | Files | Check |
| --- | --- | --- | --- | --- |
| P1 Strings | Content Writer | A2, A3, F (and C1 bar copy) | none: a pt-BR/en string table as an artifact | Lead pastes it into both i18n files |
| P2 Hero | Helper, `goal/22-design-cleanup-helper` | B1, B2, B3 | `hero-carousel.js`, `home.js` (hero only), `home.css`, new `src/test/javascript/hero-carousel.test.mjs` | `UX-05`/`UX-06` unit tests; contrast measured on all six images, both themes |
| P3 Quiz | Helper, same branch, after P2 | E1, E2 | `first-diagnostic.js` only | quiz answers post without the confidence field (or with `MEDIUM`); API rule cited |
| P4 Header | Lead | A1 to A4 | `motion.css` (nav), `onboarding.js`, `app.js`, `index.html`, `layout.css`, `labs.css` (chip), i18n | one-row header at 1024/1280/1440 in both languages; keyboard + name checks |
| P5 Page motion | Lead | D1 to D3 | `motion.js`, `motion.css`, `navigation.js`, `motion.test.mjs` | `UX-03`/`UX-04`/`UX-05` unit tests, instant track |
| P6 Class pages | Lead | C1 to C3 | `lab-class.js`, `app.js`, `class-tests.js`, `lab-tour.js`, `lab-tutorial.js`, `labs.css`, i18n | `ACC-02` finish bar states; `?step=` links; tour smoke |
| P7 Footer | Lead, after P1 | F | `index.html`, `layout.css`, i18n | 320-640 px stacking, 44 px targets |
| P8 Integrate (G3) | Lead | all | merge Helper, drop dead carousel/confidence CSS, i18n keys, `motion.test.mjs` carousel tests, `goal21-journeys.cjs` | all test commands and e2e green, rebuild :8080, screenshots, report |
| G2 | Reviewer | plan | read only | approve or BLOCK |
| G4 | Lead Developer | verify | read only, :8080 frozen | approve or BLOCK |

The Helper never edits `motion.css`, `motion.js`, `motion.test.mjs`, `app.js`, `index.html`, `onboarding.css` or the i18n files; it lists the i18n keys and CSS rules its change leaves unused, and the Lead removes them in P8.

## Round 2 (Operator, 2026-12-13): steady header and sliding menu pages

The Operator approved changing item D for menu navigation only: a click on a menu item slides the page; every other navigation stays instant.

### G1. The menu does not move when the language changes
- Each menu item (`.navigation .nav-item`, from `DESTINATIONS` in `navigation.js`) keeps the width of its longer label in both languages: both labels sit in one grid cell, the inactive one has `visibility: hidden` and `aria-hidden="true"`. No pixel widths.
- The same for header buttons whose label changes with the language (Sign in, Account settings, Sign out), so the side columns of the `1fr auto 1fr` grid keep their width.
- The theme switch, signing in and signing out do not move the menu either, unless the controls no longer fit.
- e2e `UX-01 menu stays still when the language changes`: each menu item's `getBoundingClientRect()` before and after the switch, fail over 0.5 px; signed out and in; Home, Laboratory, Assessments; 1024, 1280, 1440 px; pt-BR to en and en to pt-BR. The drawer below 1280 px still works.

### G2. Menu clicks slide the page side to side
- Clicks on the header menu, the drawer menu and the footer's Main menu links slide `main` horizontally in menu order Home -> Laboratory -> Assessments: forward comes in from the right, backward from the left. Back and Forward use the same rule.
- One fluid slide, both pages moving together, about 500 ms `cubic-bezier(.22, 1, .36, 1)`, in `TIMINGS` (`motion.js`) and read through `--mov-*` variables. Reuse `.janela` / `.trilho` / `.painel`; header and footer stay still; no sideways scrollbar.
- A menu click that ends on sign-in (Assessments when signed out) slides to the sign-in page in the same direction. The current page's menu item does nothing.
- Other navigations stay instant: links inside pages, lab cards, the logo, the loading indicator, the Finish bar.
- The hidden page stays `inert`, focus goes to the new `h1`, screen readers hear one page; `prefers-reduced-motion: reduce` is instant. UX-03/UX-04 still hold; a second click mid-slide ends on the newest route.
- Tests: `motion.test.mjs` direction rule (Home->Lab right, Lab->Assessments right, Assessments->Home left, same route none, reduced motion instant); e2e `UX-03 menu click slides the page in menu order` with a fast double click (Laboratory then Assessments) and reduced motion.

### Round 2 plan

| Task | Owner | Items | Files | Check |
| --- | --- | --- | --- | --- |
| R1 Steady menu | Lead | G1 | `navigation.js`, `app.js` (auth buttons), `layout.css`, `styles.css`, new `src/test/e2e/goal22-journeys.cjs` | `UX-01` journey, 36 combinations |
| R2 Menu slide | Lead, after R1 | G2 | `motion.js`, `motion.css`, `app.js`, `navigation.js`, `motion.test.mjs`, `goal22-journeys.cjs` | `UX-03` unit and e2e, `UX-04` journeys |
| R3 Integrate | Lead | G1, G2 | DECISIONS row, report "Round 2", rebuild, screenshots | all test commands, header shots, mid-slide frame |
| G2 | Reviewer | round 2 plan | read only | approve or BLOCK |
| G4 | Lead Developer | rounds 1 and 2 | read only, :8080 frozen | approve or BLOCK |

The Lead does R1 and R2 alone because both change the header and `app.js`.
