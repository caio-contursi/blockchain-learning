# Goal 21 report: SocialTrade's motion, layout, navigation and sign-in patterns in BlockLab

## Execution mode and integrated revision

- **Integrated revision:** `1bff913` on `goal/21-site-design` (pushed). It includes the fixes for the G4 findings of rounds 1 and 2. Later commits are docs only. The branch is stacked on `goal/20-swagger-dev` and `goal/19-public-lab`. Nothing is merged to `main`.
- **Running build:** http://localhost:8080, image built at 2026-12-13T03:43:26Z from `1bff913`. Swagger stays on 127.0.0.1:8088 only.
- **Mode:** four workstreams on the shared v1 contracts in the brief (`docs/goals/goal-21-site-design.md`), each in its own git worktree and branch, then merged and integrated by the Orchestrator.
  - MOV: Helper.
  - AUTH: Lead Developer, at the same time as MOV.
  - NAV: Orchestrator. A separate navigation member could not be launched in this session.
  - LAY: Helper, after MOV. The Planner is read-only, so its task moved to the Helper. LAY therefore did not run fully in parallel.
  - The Reviewer approved the plan (G2, #159) and ran G4 round 1 (#160). The Reviewer hit a usage limit, so at the Operator's request the Lead Developer ran round 2 and runs round 3.
- **Scope kept:** no backend, JWT, security configuration, migration or new library changes. `git diff 1e47135..1bff913 -- src/main/java src/main/resources/db pom.xml` is empty.

## Workstreams

| Workstream | Owner | Files | What it delivers |
| --- | --- | --- | --- |
| MOV | Helper | `motion.js`, `motion.css`, `hero-carousel.js` | Route indicator with blur and spinner. It appears only for a wait over 150 ms on slow routes, and a 10 s safety timeout unblocks the page. Also: skeletons that reserve space, the 780 ms track slide, the page fade, the menu underline, and the Home carousel (5 s, 1200 ms crossfade). Reduced motion makes everything instant. |
| LAY | Helper | `layout.css`, `home.css`, `lab-home.css` | One container: 80rem max width, gutters of 1.25, 2 and 3rem, breakpoints at 40, 48, 64 and 80rem. Also: a sticky 72 px header with the menu centred, the hero, steps and footer grids, heading sizes, and the sign-in shell (40/60 on wide screens, one column on a phone). |
| NAV | Orchestrator | `navigation.js`, `anchors.js` | Every navigation gets an id, and start, complete, cancel and error events. A newer navigation cancels an older one. Smooth scroll stops on wheel, touch or key input, and lands below the header. Also: focus moves to the new heading, the Home and Laboratory panels switch with the hidden panel `inert`, redirects replace the history entry, and the mobile menu (Escape, focus return, closes on resize). |
| AUTH | Lead Developer | `session.js`, `auth-ui.js`, `auth.css`, `auth.js`, `validation.js` | The full-page sign-in at `#entrar?proximo=`, with sign-in, sign-up, forgot password and show-password. Also: the session provider with a version number, the access decision for each route, safe return routes, the separate offline, 403 and 401 handling, and sign-out to `#entrar`. |
| Integration | Orchestrator | `app.js`, `home.js`, `index.html`, `i18n/*.json`, tests, docs | Router wiring, the new Home hero and "How it works", the sliding Home/Laboratory track, i18n in both languages, the journey scripts, decisions and business rules. |

## Where things are configured

| What | Where |
| --- | --- |
| Timings (indicator, slide, fade, carousel, safety timeout) | `TIMINGS` in `src/main/resources/static/motion.js`. Smooth-scroll length is `SCROLL_MS` in `navigation.js`. |
| Routes that show the indicator | `initMotion({ overlayRoutes })` in `app.js` |
| Breakpoints, container, header height, anchor offset | `:root` and the `@media` blocks at the top of `layout.css` (`--largura`, `--margem`, `--topo`, `--deslocamento-ancora`, 40/48/64/80rem) |
| Width where the mobile menu takes over (1280 px) | `initMenu({ mobileQuery })` in `navigation.js`, matched by the 80rem rule in `layout.css` |
| Menu destinations | `DESTINATIONS` in `navigation.js`. Route names and aliases are in `routes.js`. |
| Protected routes, allowed return routes, session behaviour | `PROTECTED_ROUTES`, `RETURN_ROUTES`, `safeReturnRoute` and `accessDecision` in `session.js` |
| Carousel images | `HERO_SLIDES` in `hero-carousel.js` (the six `images/home/*.webp`) |

## Journeys T01 to T10

All runs used Chrome through `playwright-core`. Every journey that signs in uses two throwaway accounts, and the script deletes both at the end (`DELETE /api/account` → 204).

| ID | Status | Environment and evidence | Observed result | Outstanding work and owner |
| --- | --- | --- | --- | --- |
| T01 (UX-01) | passed | `goal21-viewports.cjs` covers 5 pages (Home, Laboratory, sign-in, Hash workshop, Lesson 1) in both languages. The short matrix (320, 375, 768, 1280, 1440 px and 200% zoom) ran on `1bff913`. The full matrix (16 viewports, ±1 px at each breakpoint) ran on `1297259`, before the phone sign-in and header fixes. A journey on :8080 checks the signed-in header at 1280 and 1440 px in both languages, with a 20-character nickname (the longest allowed). | No sideways scroll at any width. The header is 72 px, and the header, page and footer left edges line up. The menu button shows below 1280 px. When signed in, the controls stay on one row inside the header and do not overlap the menu or the progress row. The menu moves left of centre to make room. | None |
| T02 (UX-02) | passed | `goal21-journeys.cjs` on :8080 (`1bff913`, build 03:43:26Z), plus unit tests in `navigation.test.mjs` | The menu opens and closes from the keyboard, Escape returns focus to the button, and a section lands just below the sticky header. Resizing with the menu open unlocks the page. | None |
| T03 (UX-03) | passed | Same run, plus `navigation.test.mjs` and `motion.test.mjs` | A direct link to `#laboratorio`, reload, Back and Forward all keep the URL, panel, menu and focus in step. Each choice adds one history entry, and the hidden panel is out of the Tab order. | None |
| T04 (UX-04) | passed | Same run, plus unit tests | With A, then B (delayed past C), then C: only C completes, the indicator clears, and C is on screen. With every API answer delayed by 900 ms, opening `#configuracoes` shows the indicator with its translated status ("Carregando…" or "Loading…", also with reduced motion), and it clears once the page is ready. | None |
| T05 (UX-05) | passed | Same run, with reduced motion emulated | The panel switches at once and the carousel starts paused. A unit test shows wheel input stopping a programmatic scroll. Touch and key input use the same handler but have no test of their own. | Add touch and key cases to `navigation.test.mjs` (Orchestrator, small) |
| T06 (UX-06) | passed | Carousel: same browser run. Skeletons: unit tests in `motion.test.mjs` only (shape, reserved size, `aria-busy`). | Pause, next and resume all work from the keyboard. Slide buttons and the hidden-tab pause have unit tests. Swipe was not tested in the browser. | Add a browser check that delays the Assessments list and sees the skeleton, plus a swipe check (Orchestrator) |
| T07 (UX-07) | passed | Same run, 375 px phone | Opening `#configuracoes` signed out sends you to `#entrar?proximo=%23configuracoes`, with one column and no side panel. After sign-in you are back on Settings, and Back skips the sign-in page. External and looping `proximo` values fall back to the default page. | None |
| T08 (UX-08) | passed | Same run | An empty submit focuses the first invalid field, and each error is linked to its field (`aria-describedby`). A double click sends one request. After a wrong password the nickname is kept. | None |
| T09 (UX-09) | passed | Same run, with simulated failures during session restore | A network failure shows Retry, and Retry restores the session. A 403 keeps the session and shows a restricted-access page. A 401 returns to sign-in. | None |
| T10 (UX-10) | passed | Same run | After sign-out, Back shows nothing private. A late 401 or a late success from the previous account is ignored. | None |

**Other checks on the integration branch:**
- JavaScript unit tests: 70 of 70 pass.
- Java tests (`mvn -B -ntp test`): 93 of 93 pass. The goal changes no Java code.
- Requirement coverage passes.
- Journeys: 11 of 11 pass on :8080, including the two new checks.
- Of the older browser checks, `explain`, `home-actions`, `public-lab`, `swagger`, `tutorial` and `workshop-edits` pass. Three were updated to the new sign-in page, the hero's quiz button and the two-panel track.
- The other seven (`a11y`, `cards`, `chain-network`, `layout`, `ledgers`, `tour`, `workshops`) fail with the same assertions on the Goal 20 front end, so they were already failing before this goal. They are tracked as backlog item TST-02.

## Reviewer G4, round 1

The Reviewer blocked on two findings, both now fixed in `54bf8ae`. Each has a new journey, and both journeys failed on the old build and pass on the new one.

1. **Signed-in header at 1280 and 1440 px:** the controls wrapped to two rows and overlapped the progress row. The controls now stay on one row.
2. **Route indicator:** the indicator never appeared, because NAV sends `#avaliacoes` and the overlay list held `avaliacoes`. Both forms now match. The Settings, Privacy and Admin pages are now waited for before a navigation counts as complete.

## G4, round 2 (Lead Developer)

The Reviewer hit a usage limit, so the Operator moved round 2 to the Lead Developer. It confirmed both round 1 fixes and blocked on one new finding, now fixed in `1bff913`:

1. **Empty loading status:** the indicator appeared and cleared, but its `role="status"` text was empty in both languages, including with reduced motion. `motion.js` read the translations once at start-up, before the language files had loaded. It now reads them each time the indicator shows, which also follows a language switch. The slow-route journey now checks the text in pt-BR, in English and with reduced motion. It failed on the old build and passes on the new one.
2. **Low:** account B's nickname in `goal21-journeys.cjs` was 19 characters, not 20. It is now 20.

## Decisions that need your input

1. **Already answered:** you approved replacing three Goal 4 decisions in #1307: the 6 s carousel becomes 5 s, and the panoramic hero drawing is removed. DECISIONS now marks them "Superseded by 21". The carousel keeps its slide buttons, swipe and hidden-tab pause.
2. **Merge to `main`:** not done. I will ask this as a separate question once the Reviewer's G4 is in.

## Material differences from the reference (SocialTrade `a59082e`)

- Paths become hash routes. `/entrar` is `#entrar`, `proximo` holds an encoded hash route, and the protected area is a list of routes in `session.js` instead of `/painel/**`.
- No framework and no build step: plain ES modules, as in the rest of BlockLab.
- The "Explore" view is BlockLab's Laboratory, the second panel of the Home track.
- The route indicator's minimum display time is 0 instead of 1000 ms. It appears only after a 150 ms wait, so fast routes never flash it.
- BlockLab keeps its own brand, colours, text and both languages. The carousel shows the six Laboratory images, not SocialTrade's.
- Sign-in stays nickname and password; email and GitHub sign-in remain behind their existing flags. There are no account types, and the token storage and backend are unchanged.
- `#diagnostico` stays public because it opens Home's diagnostic section (Goal 14). Only `#diagnostico-adaptativo` needs sign-in.

## Follow-ups added to the backlog

- **UX-11:** on a phone the carousel crops the left and right edges of the images.
- **PLT-09:** delete the old header rules in `styles.css` that `layout.css` now overrides.
