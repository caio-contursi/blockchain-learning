# BlockLab | Operator feedback from 14 browser annotations

Proposed goal brief from the Planner, queued by the Orchestrator. Nothing starts until the Operator approves it. The numbers in the layout choices and the diagnostic pool design are proposals.

Orchestrator, use this as the proposed goal brief. The numbered comments below refer to the Operator's screenshots. Treat the changes as a proposal pending approval. Read AGENTS.md, docs/requirements.md, the Accepted rows of docs/DECISIONS.md and docs/question-guide.md. Check the Goal 22 baseline, reserve the next available goal number and use the approved docs/goals/ brief on goal/NN-blocklab-experience.

**Covers** ACC-07, ACC-08, ACC-09, ACC-14, ASM-01, ASM-02, ASM-03, ASM-05, ASM-07, ASM-08, BIZ-01, BIZ-02, LAB-03, PLT-01, PLT-02, PLT-03, PLT-04, PLT-05, PLT-06, UX-01, UX-02, UX-03, UX-05, UX-06, UX-10, UX-12, UX-13, UX-14, UX-15, UX-16.

**Name (62/70)**

```text
Refresh BlockLab navigation, profiles and the first diagnostic
```

**What should be true (1910/2000)**

```text
[PLT-01/PLT-02] Update the existing BlockLab project built with Google Antigravity in place. Keep Java 21, Spring Boot 3.4, PostgreSQL 16 and Docker Compose working.
[PLT-05/PLT-06] Deliver every change in pt-BR and English, both themes, with keyboard and screen-reader support.
[UX-12/UX-13/UX-14] Home uses photographic scenes, navigation stays visible above mobile widths, and the footer is compact.
[ASM-07/ASM-08/ACC-14] Learners answer 12 questions, open review on demand and manage their profile through their nickname.

[UX-12/UX-05/UX-06] [ ] 1. Replace all six hero backgrounds with sharp, realistic workshop scenes.
[UX-13/UX-01/UX-02] [ ] 2. Collapse the header only on mobile. Show the full menu at 1211 px.
[UX-14/LAB-03] [ ] 3. Redesign the footer, removing its tagline and every link underline.
[UX-15] [ ] 4. Show “How it works” once on Home only, including after navigation.
[BIZ-02/ACC-09] [ ] 5. Remove “Continue where you left off” while preserving progress and Retake.
[UX-16/UX-03] [ ] 6. Add a blank Career / Carreira page to the main menu.
[ASM-07/ASM-02/ASM-03] [ ] 7. Select 12 distinct first-diagnostic questions adaptively from 40 candidates.
[ASM-08/UX-01] [ ] 8. Space every Confirm answer button below the last option.
[ASM-08/ASM-05] [ ] 9. Use smaller result headings and coordinated colors for each section.
[ASM-08/ASM-01] [ ] 10. Open the completed answer review on a separate protected screen.
[ACC-08/ACC-14] [ ] 11. Merge nickname and Account settings into one nickname link to the profile.
[ACC-14/ACC-07/UX-10] [ ] 12. Support nickname, email, password and photo changes for the account owner.
[BIZ-01/PLT-02] [ ] 13. Update approved rules, test the flows and verify the rebuilt app on :8080.
[PLT-03/PLT-04] Keep secrets in .env and list names only in .env.example. Minimize data under LGPD. Never request seed phrases, private keys, real balances, CPF, IDs or phone.
```

**Done when (220/300)**

```text
[UX-13/UX-16/ACC-14/ASM-07/ASM-08] At 1211 px a learner sees Career in the top menu, opens their profile by nickname, finishes the first diagnostic at question 12 of 12 and sees the answer key only after choosing Review.
```

## Design and acceptance details

**1. UX-12 | Proposed Should, Manual | Hero photography**

Replace the six illustration-style backgrounds in .home-hero with sharp, high-resolution photographic scenes grounded in the workshops. Examples include a person checking a digest on a laptop, a mining rig with real cooling hardware, linked records on a desk, network cables and switches, a token transfer on a device and a simulated ledger. Use natural lighting, believable textures and consistent grading. Avoid neon diagrams, floating coins, fake lettering and upscaled blurry art. Use licensed or original assets, record credits and serve optimized sizes for phones and high-density desktops. Keep the subject clear of the headline and both actions. Inspect all six slides at 375, 1049, 1211 and 1440 px. Keep the decorative crossfade, readable overlay, hover/focus/hidden-tab pause and reduced-motion still image.

**2. UX-13 | Proposed Should, Test | Responsive menu**

Replace the current 1280 px collapse threshold. Propose a drawer below 768 CSS px and visible top navigation from 768 px up. Allow a compact second row for utilities on tablets if needed. At 1024, 1211 and 1440 px, show the full header on one row without a hamburger. Test the exact 1211 x 849 case, both languages, signed in and out, long nicknames and resizing with the drawer open. Keep menu positions stable on translation, keyboard access, Escape, focus return and accurate expanded state.

**3-5. UX-14 | Proposed Should, Manual | Footer**

Remove the sentence “Hands-on blockchain lessons in Portuguese and English.” and its pt-BR equivalent. In #site-footer, align the logo and three link groups to the page grid. Tighten excess vertical space, use clear group headings and consistent link spacing, and keep a subtle divider above copyright and the Anders Brownworth Blockchain Demo (MIT) credit. Stack groups neatly on phones and retain privacy and account access. Remove text underlines from every footer link and button in all states. Use contrasting hover/active treatments and visible keyboard focus rings. Verify both themes and languages.

**8 and 13. UX-15 | Proposed Should, Test | Home-only content**

Show the three “How it works” cards exactly once on the Home landing view (#inicio). Hide the entire #como-funciona section, including its spacing and focus targets, on every other view. Check diagnostic introduction, questions, results and review, Lab, lessons, assessments, sign-in, profile and Career. #diagnostico and its aliases reuse Home internally, so test the actual route and active diagnostic state, direct loads, refresh, Back and Forward. Preserve the existing Home-based diagnostic.

**12. BIZ-02 | Proposed amendment, Must, Test | Remove Continue**

Remove the complete #home-continue section for every account state, including the recommendation-only card shown after a diagnostic. Verify it stays gone after a reload or account switch. Keep saved progress, guest merge, resume within activities, profile quiz Take/Retake rules and the workshop recommendation in the diagnostic report and Lab.

**14. UX-16 | Proposed Should, Test | Career**

Append Career / Carreira after Assessments in desktop and mobile navigation and mirror it in the footer’s Main menu. Propose a public #carreira route. Show only the shared site header and footer around an empty main area. Give it a translated document title, accessible page name, active menu state and working direct links, refresh, Back and Forward. Preserve menu-order transitions and reduced motion. Leave the page free of placeholder copy, cards and calls to action.

**6. ASM-07 | Proposed Must, Test | First diagnostic**

The current 40 is the run length. The documented bank contains 120 bilingual items. For each new first diagnostic, build a stable pool of 40 distinct eligible candidates from that bank, covering all six topics and a range of difficulty levels. Adaptively select exactly 12 distinct items from that pool. Propose two per topic. Treat translations as the same question. Preserve IRT 3PL, BKT and selection fallback. Keep scoring and completion authoritative on the server. Verify the introduction, counter, progress bar, API, scoring and report agree on 12. Resume on the same item after reload or sign-in. Complete exactly once on answer 12, with no question 13. Preserve earlier runs and their original totals, including in-progress runs, and the separate 15-question class tests.

**7, 9 and 11. ASM-08 | Proposed Should, Test | Questions, results and review**

- 7. Leave a consistent gap, proposed at 16-24 CSS px, between the final answer row and “Confirm answer” on every question. Check wrapped text, selected and focused choices, mobile stacks and desktop grids.
- 9. Use a compact results heading and smaller subsection headings. Give the summary, topic levels, strengths, practice gaps and recommendation distinct related shades such as plum, violet, indigo, lavender and periwinkle. Keep labels, levels, precision and progress bars legible in both themes. Convey meaning with text as well as color.
- 11. Replace the inline question list with one “Review your answers” action. It opens a separate screen for the signed-in owner of a completed run. Show only that run's questions in order, the learner’s choice, correct answer, explicit correct/incorrect status, explanation and available practice tip. Provide “Back to results” and support browser Back without restarting. Test early access, another account, sign-out and an older report with its original count.

**10. ACC-14 | Proposed Must, Test | Personal profile**

Replace the signed-in nickname chip and adjacent Account settings button with one button showing only the current nickname. Its accessible name should explain that it opens the profile. Keep Log out separate. Extend protected #configuracoes as the profile or retain it as an alias. Let the owner edit their username (nickname), optional email and password, and add, replace or remove a profile photo. Keep existing account controls. Show validation, success and failure feedback and refresh the header immediately after saving. Verify persistence after signing in again. Reject duplicate, reserved and Admin-listed nicknames, protect existing Admin access and preserve roles and progress. Keep optional email compatible with nickname-only accounts and current login settings. Enforce the existing password and session rules, validate image type and size and prevent cross-account access. Keep unspecified extra fields for a future decision.

## Decisions and delivery

1. ASM-07 replaces Goal 6's 40-question run and six-to-eight-per-topic rule. Confirm the proposed 40-candidate pool and two-per-topic allocation. The bank stays intact.
2. BIZ-02 reverses Goal 18's Continue rule and the related Continue behavior from Goals 4 and 13. Update the Home visibility table and tests after approval.
3. UX-12 and UX-16 amend Goal 22's hero asset choice and three-destination menu order. ACC-14 supersedes the separate controls in the Goal 22 brief. Keep its carousel behavior and footer structure. Obtain Operator approval for affected Accepted decisions and any login, JWT or security changes. Preserve Goal 20's nickname-based Admin rules.
4. Follow the repository's approval process. Preserve old routes via aliases and use new Flyway migrations only. Update both translations together. Keep the new IDs provisional until the Lead checks for collisions. Tie each test and manual check to its requirement.
5. Run Java tests, Node tests, requirement coverage and focused browser journeys. Check 320, 375, 767, 768, 1024, 1049, 1211, 1280 and 1440 CSS px plus 200% zoom. Rebuild after the last edit, post the :8080 build time and share screenshots and a pass/fail matrix for all 14 comments. Flag any outstanding decisions before implementation.
