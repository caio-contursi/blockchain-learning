# Goal 19: Visitors can use Lesson 1 and all six Lab simulators

- **Covers:** ACC-02, ACC-03, ACC-04, ACC-09, LAB-03, PLT-07 (NEW), BIZ-01, BIZ-02, PLT-05, PLT-06
- **Operator decisions:** draft set approved 2026-12-09 (artifact goals-18-24-drafts.md); #1121 approved Lab access for guests and for signed-in learners before the first diagnostic; the Operator approved Goal 19 on 2026-12-10, including the security configuration change.
- **Risk:** Red, because public simulator access changes server authorization and the first-diagnostic gate.
- **Reverses an Accepted decision:** Goal 12 requires sign-in for the Laboratory. Goal 14 requires a completed first diagnostic for Laboratory access. This goal exempts the Lab index, Lesson 1 and the six simulators for guests and signed-in learners. Class completion, class tests, the adaptive diagnostic, reports and admin keep their account and diagnostic rules (Goals 14, 15, 16). Saved progress (`/api/progress`, `/api/progress/merge`) loses its first-diagnostic gate and keeps sign-in, so a pre-diagnostic learner's Lab work is saved to their own account (G2 #139).
- **Branch:** `goal/19-public-lab` (based on `goal/18-home-progress-rules`)

## What should be true

- ACC-02, ACC-03: A guest, and a signed-in learner who has not finished the first diagnostic, can open `#laboratorio`, Lesson 1 (`#aula-1`) and the six workstations (`#lab-hash`, `#lab-block`, `#lab-chain`, `#lab-distributed`, `#lab-tokens`, `#lab-coinbase`, plus the old `#hash`, `#block`, `#chain` aliases) by menu, link or direct route, and see the result of a simulator action. `/api/rea/**` answers without a token. Every other `/api/**` route keeps its rule: account endpoints answer 401 signed out, and diagnostic-gated endpoints answer 403 `FIRST_DIAGNOSTIC_REQUIRED` before the first diagnostic.
- ACC-02: At the end of a class, “Finish class” invites a guest to sign in and a pre-diagnostic learner to take the diagnostic, instead of failing. Nothing is sent to `/api/lab-classes/**` for them.
- ACC-04, ACC-09, BIZ-02: Guest lesson and Lab progress survives reload. Signing in merges it into the account's existing progress once, whether or not that account has finished the diagnostic, including when synchronization retries. After the merge the browser's guest copy is cleared, so a second account on the same device gets no copy.
- PLT-07: The public simulator API cannot be used to make the server do unbounded work: request bodies are validated (block count, peer count, transactions per block, text and data length) with limits above what the Lab sends, and `POST /api/rea/**` is rate-limited per client address with a 429 problem response. Two budgets: mining (`/block/mine`, `/chain/mine`) is tight; hashing and evaluation, which the Lab sends on every keystroke, is loose enough that fast typing across all six workstations and the e2e checks never see 429.
- LAB-03: The Lab credits Anders Brownworth's Blockchain Demo, and the README and `docs/CREDITS.md` carry the credit and the MIT license notice.
- BIZ-01: `docs/business-rules.md` turns the Planned Goal 19 rules into current rules (access rows, `/api/rea/**`, PLT-07 limits, progress without the diagnostic gate) and updates Known gaps. The README API table already lists `/api/rea/**` as public.
- PLT-05, PLT-06: New messages exist in pt-BR and English; the new prompts are reachable by keyboard and announced.

## Steps

- [ ] Server: permit `/api/rea/**` in `SecurityConfig`; validate REA request bodies; add a small in-memory per-address rate limiter for `POST /api/rea/**` with the two budgets (same style as `AuthRequestRateLimiter`, no new library; 429 gets its own problem title, not "Acesso restrito"). Drop the first-diagnostic gate from `UserProgressController` (keep 401) and update the integration test that asserted it. Tests for public access, 401/403 on representative gated endpoints, progress 200 before the diagnostic, 400 on oversized bodies and 429 over the limit. (ACC-03, ACC-09, PLT-07)
- [ ] Front end: remove `laboratorio` from the login and diagnostic gates in `routes.js` (aliases unchanged); keep `avaliacoes` and `diagnostico-adaptativo` gated. In `lab-class.js`, “Finish class” shows a sign-in or diagnostic invitation for guests and pre-diagnostic learners. New i18n keys in both files. Unit tests for the route gates. (ACC-02, ACC-03, PLT-05, PLT-06)
- [ ] Progress: confirm guest lesson/Lab progress reloads and merges once at sign-in into a pre-diagnostic and a post-diagnostic account, on retry, survives a fresh session, and is not copied into a second account. Add tests where the current ones do not cover it. (ACC-04, ACC-09, BIZ-02)
- [ ] Docs: `docs/business-rules.md` Goal 19 rules become current; decisions row at close. (BIZ-01)
- [ ] Credits: MIT notice in `docs/CREDITS.md` and a README credit section; check the in-Lab credit is visible on every workstation. (LAB-03)
- [ ] Verify on a rebuilt `:8080`: browser smoke check for guest and pre-diagnostic learner on all eight Lab routes in both languages.

**Helper parallel work.** The Helper owns only the LAB-03 documentation: the MIT notice in `docs/CREDITS.md` and a "Créditos / Credits" section near the end of `README.md`. The Helper is the only one who edits `README.md` in this goal. The Lead owns everything else, including security configuration, routes and i18n.

## Out of scope

Scored diagnostic runs for guests, graded class tests, class completion for guests, public access to learner records, the ASM-06 legacy endpoints, and the diagnostic intro for visitors (Goal 20).

## Done when

- ACC-02: In a private window open Lesson 1 from the Lab and directly at `#aula-1`, perform a lesson step in each path, and reach “Finish class” to see the sign-in invitation. A signed-in learner before the diagnostic sees the diagnostic invitation instead. In both cases the network log shows zero requests to `/api/lab-classes/**`.
- ACC-03: Exercise one simulator action on each of the six workstations as a guest and as a signed-in learner before the diagnostic, and open the `#hash`, `#block` and `#chain` aliases. `/api/rea/**` works without a token; a representative account endpoint gives 401 signed out and a gated endpoint (class tests, class completion, assessments) gives 403 `FIRST_DIAGNOSTIC_REQUIRED`. `#avaliacoes` (and its aliases) and `#diagnostico-adaptativo` still show the sign-in wall to a guest and the diagnostic lock before the diagnostic.
- ACC-04: Save a guest lesson step and a Lab activity, reload, and find both progress markers on `#laboratorio`; reopen the class with its `?step=` link and land on the saved step.
- ACC-09: Use an account with prior work, add guest progress, sign in and repeat synchronization. Both sets survive a fresh session once. Repeat with an account that has not taken the diagnostic. In both cases a second account signed in afterwards on the same device receives no copy.
- PLT-07: An oversized chain body gets 400; a burst over the limit gets 429 and normal use of every workstation does not.
- LAB-03: Find the Brownworth credit in the Lab and the credit and MIT notice in the README and `docs/CREDITS.md`.
- BIZ-01: The Goal 19 rows in `docs/business-rules.md` read as current, match the built access table and PLT-07, and Known gaps no longer lists what this goal fixed.
- PLT-05: The two Finish-class invitations and the 429 message read correctly in pt-BR and English.
- PLT-06: Tab through the public Lab, a workstation and both Finish-class invitations; focus is visible, the invitation is announced, and its link or button works by keyboard.

## Requirement matrix (filled by the Reviewer at gate G4)

G4 APPROVE (#144) at `f1f245b`. Full report: coral://artifacts/85216d5011af7c132ca7ce75c685d9e5a8395cf52c9ea0917e374a95d390d3a1

| ID | Check | Result | Build time |
| --- | --- | --- | --- |
| ACC-02 | Test | Met: Lesson 1 opens without an account; invitations replace Finish class; 0 gated calls | 2026-12-10T02:21:23Z |
| ACC-03 | Test | Met: Six workstations and aliases as guest and pre-diagnostic; 401/403 kept elsewhere | 2026-12-10T02:21:23Z |
| ACC-04 | Test | Met: Step and workstation progress survive a reload | 2026-12-10T02:21:23Z |
| ACC-09 | Test | Met: Merges once, idempotent, cleared locally, no leak to a second account | 2026-12-10T02:21:23Z |
| PLT-07 | Test | Met: 14 invalid bodies get 400; mining burst 429, hash still 200; header spoofing does not bypass | 2026-12-10T02:21:23Z |
| LAB-03 | Manual | Met: CREDITS.md MIT notice, README credits, credit in all six workstations | 2026-12-10T02:21:23Z |
| BIZ-01 | Manual | Met: business-rules.md matches the code and decisions | 2026-12-10T02:21:23Z |
| BIZ-02 | Test | Met: Retake/Continue visibility unchanged after the guest merge | 2026-12-10T02:21:23Z |
| PLT-05 | Manual | Met: New copy present in pt-BR and en | 2026-12-10T02:21:23Z |
| PLT-06 | Manual | Met: Keyboard focus, accessible names and descriptions, live status | 2026-12-10T02:21:23Z |
