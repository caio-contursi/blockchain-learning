# Goal 23: Refresh BlockLab navigation, profiles and the first diagnostic

- **Approved brief:** `docs/goals/goal-23-approved-brief.md`. It is a verbatim copy of the Planner's brief, which the Operator approved on 2026-12-15 (coral://artifacts/46ab7eeb0bfe102591f2b2511d05d9e91393f64282292fc30ad9fbedc87c3a98). The item numbers (1 to 13) and the acceptance details come from it. This file adds only the plan, the owners and the open decisions.
- **Covers:** ACC-07, ACC-08, ACC-09, ACC-14, ASM-01, ASM-02, ASM-03, ASM-05, ASM-07, ASM-08, BIZ-01, BIZ-02, LAB-03, PLT-01 to PLT-06, UX-01, UX-02, UX-03, UX-05, UX-06, UX-10, UX-12 to UX-16.
- **New requirement IDs:** ASM-07, ASM-08, ACC-14 and UX-12 to UX-16 are now rows in `docs/requirements.md`, marked Not met. None of them collides with an existing ID; ACC-13 and UX-11 are still backlog proposals.
- **Done when:** at 1211 px a learner sees Career in the top menu, opens their profile by nickname, finishes the first diagnostic at question 12 of 12 and sees the answer key only after choosing Review.
- **Branch:** `goal/23-blocklab-experience`, based on `goal/22-design-cleanup` at `7eadd10`. Goal 22 is not on `main` yet, and merging it needs the Operator's OK.
- **Baseline at `7eadd10`:** `node --test` 74/74, req-coverage passes, git clean. `mvn` 93/93 at Goal 22 close.
- **Risk:** Amber. This goal changes the diagnostic engine and the account API, adds a migration and reverses Accepted decisions.

## Accepted decisions it reverses (approved with the brief)
- Goal 6: the 40-question first diagnostic with six to eight questions per topic. New runs take 12 questions, two per topic, from a 40-candidate pool. Runs started earlier keep their totals.
- Goal 18 (and the Continue parts of Goals 4 and 13): Home's Continue section goes. Retake stays.
- Goal 22: the hero image set changes to photographs, Career becomes the fourth menu item (menu order and slide: Home, Laboratory, Assessments, Career), and the nickname chip and Account settings button become one nickname button. The carousel behaviour and the footer structure stay.
- One Goal 23 row in `docs/DECISIONS.md` names what it replaces, and the replaced rows become `Superseded by 23` (in part where only part is replaced). The row is written at close-out, after G4.

## Decisions (answered by the Operator on 2026-12-15)
- **D1, hero photos (UX-12):** the team cannot take photographs. The proposal is to use free-licence stock photos (Unsplash or Pexels licence), with credits recorded, or the Operator's own pictures. **Answer (#1439): stock.**
- **D2, account changes (ACC-14):** changing nickname and password already exists (`PATCH /api/account/profile`, `POST /api/account/password`). New: changing the optional email, and a profile photo (upload, replace, remove) stored in a new `V22` migration table. There is no new library; `SecurityConfig` changes only if the photo GET needs a rule. This touches login and security. **Answer (#1438): yes.**

## Plan (tasks; each is tested before it is handed off)
- **G2 (Reviewer):** review this plan and the approved brief against `AGENTS.md`, the Accepted decisions and `docs/question-guide.md`.
- **P1 (Content Writer):** all new pt-BR and en strings: Career, the nickname button's accessible name, the profile page, the answer review screen, Back to results, the 12-question counter and introduction. Remove the footer tagline keys.
- **P2 (Lead Developer), items 7 and 10 on the server:** `NextItemSelector` and `FirstDiagnosticService` for new runs: a stable pool of 40 distinct candidates across six topics and difficulty bands, 12 picked adaptively (two per topic), completion once on answer 12, resume on the same item. Runs started earlier keep 40. A new migration if the pool must be stored. The review data (choice, key, status, explanation, tip) comes only to the owner of a completed run. Keep IRT 3PL, BKT and the selection fallback. Tests named `ASM-07 ...` and `ASM-08 ...`.
- **P3 (Lead Developer), item 12 on the server, after D2:** email change (optional, unique, compatible with nickname-only accounts and `BLOCKLAB_EMAIL_LOGIN_ENABLED`), photo upload, replace and remove (PNG, JPEG or WebP, checked by content, size limit), owner-only access, reserved and Admin nicknames still refused. Tests named `ACC-14 ...`.
- **P4 (Helper), items 2 to 6:** menu breakpoint at 768 px (UX-13); compact footer without the tagline or underlines (UX-14); "How it works" on Home only (UX-15); remove `#home-continue` (BIZ-02); public empty `#carreira` page added to `routes.js`, the menus, the footer and `MENU_ORDER` (UX-16). Journeys in `src/test/e2e/goal23-journeys.cjs`.
- **P5 (Orchestrator), items 8 to 10 in the front end:** the gap above Confirm answer, compact results headings with coordinated colours, and the separate review screen with Back to results.
- **P6 (Orchestrator), item 11 and the front end of 12:** the header nickname button, and the profile in `#configuracoes` (the route keeps its name).
- **P7 (Helper), item 1, after D1:** six photographs, optimised sizes, credits, the overlay contrast checked again.
- **P8 (Orchestrator), item 13:** integrate, run every check, rebuild `:8080` and post the build time, write the requirement rows and the DECISIONS row, write `docs/goals/goal-23-report.md`, and send screenshots and a pass/fail matrix for all 14 comments to the Operator for review.
- **G4 (Lead Developer):** verify on `:8080`.

## Rules
- Keyboard and screen-reader support for every control; pt-BR and en in step; both themes.
- New Flyway files only; alias old routes; no new library without the Operator's OK; secrets only in `.env`; LGPD: no CPF, ID, phone, seed phrase, private key or real balance.
- New tests start with their requirement ID. Run `mvn -B -ntp test`, `node --test 'src/test/javascript/*.test.mjs'`, `node scripts/req-coverage.mjs`, and the e2e checks `goal23-journeys.cjs`, `goal22-journeys.cjs`, `goal22-cleanup.cjs`, `goal21-journeys.cjs`, `goal21-viewports.cjs`, `public-lab-smoke.cjs` and `a11y-smoke.cjs`.
- Widths: 320, 375, 767, 768, 1024, 1049, 1211 (x 849), 1280 and 1440 px, plus 200% zoom.
- Rebuild with `docker compose up -d --build` after the last edit and post the build time.
