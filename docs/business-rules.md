# BlockLab business rules

This file lists the rules BlockLab follows today, and the ones already approved but not built. Each rule names its source: a requirement ID in [requirements.md](requirements.md) or an Accepted row in [DECISIONS.md](DECISIONS.md) (written as "Goal N"). Facts were checked in `static/routes.js`, `SecurityConfig.java`, `home.js` and `progress.js`.

- **Today** means the code does it now.
- **Planned (Goal N)** means the Operator approved it but it is not built. Do not rely on it.

## Access

A guest is a visitor who is not signed in. The browser route decides what a guest can open (`accessDecision` and `PROTECTED_ROUTES` in `session.js`, Goal 21). A guest who opens a protected route is sent to the sign-in page `#entrar?proximo=<route>`; that history entry is replaced, and after sign-in the learner lands on the route, if it is allowed (`safeReturnRoute`), or on the default page. The server decides what the API returns (`SecurityConfig.java`).

| Route | Guest | Signed-in learner | Source |
| --- | --- | --- | --- |
| Home (`#inicio`) | Opens | Opens | Goal 12 |
| Profile quiz (`#comecar`) | Opens and completes it | Opens | ACC-01, Goal 4 |
| First diagnostic (`#primeiro-diagnostico`, and the old `#diagnostico-inicial`) | Opens the Home page section. Starting needs sign-in | Runs it on Home | Goal 14 |
| Answer review (`#diagnostico-revisao`) | Sent to `#entrar`, then back | Only the owner of a completed first diagnostic; otherwise "not available" | ASM-08, Goal 23 |
| Adaptive diagnostic (`#diagnostico-adaptativo`) | Sent to `#entrar`, then back | Needs the first diagnostic done | Goal 12, Goal 14, Goal 21 |
| Lab (`#laboratorio`, the six `#lab-*` workshops and the old `#hash`, `#block`, `#chain`) | Opens and uses every simulator | Opens, with or without the first diagnostic | Goal 19, ACC-03, Operator #1121 |
| Lesson 1 (`#aula-1`) | Opens and does every step | Opens, with or without the first diagnostic | Goal 19, ACC-02, Operator #1121 |
| Assessments (`#avaliacoes`) | Sent to `#entrar`, then back | Needs the first diagnostic done | Goal 12, Goal 14, ASM-01, Goal 21 |
| Career (`#carreira`) | Opens (an empty page for now) | Opens | UX-16, Goal 23 |
| Privacy, sign-in (`#entrar`), password reset | Opens | Opens | Goal 12, Goal 21 |
| Profile (`#configuracoes`, opened from the header nickname) | Sent to `#entrar`, then back | Opens | Goal 3, Goal 21, ACC-14 |
| Admin panel (`#painel`) | Sent to `#entrar`, then back | Only Admins and Devs; a User sees a restricted-access page, and the API returns `403` | Goal 12, Goal 20, Goal 21 |
| Swagger UI (`http://localhost:8088/swagger-ui`) | Opens on this computer only; protected calls need a token | Same | Goal 20, API-01 |

Server side, `/api/auth/**`, the simulator API `/api/rea/**` and a few public endpoints are open, `/api/admin/**` needs an Admin or Dev token (`POST /api/admin/devs` needs an Admin), and every other `/api/**` call needs a signed-in user (Goal 12, Goal 19, ASM-01).

- **Simulator API limits (PLT-07, Goal 19):** request bodies are capped at 12 blocks, 6 peers, 50 transactions per block, 5,000 characters of hash text and 2,000 of block data (`400` above that). Each client address gets 40 mining calls and 1,200 other `POST /api/rea/**` calls a minute; over that the API answers `429` with `Retry-After: 60` and the Lab shows a wait message.
- **Finishing a class (Goal 19):** at the end of a class a guest is invited to sign in and a learner without the first diagnostic is invited to take it. Neither sends anything to `/api/lab-classes/**`, and Lab missions are not credited until both are done.

**Planned (diagnostic-intro goal, not yet numbered):** visitors see only the diagnostic introduction and sign in to start. Operator #1123.

**Planned (About-page goal, not yet numbered):** a public About (Sobre) page in the main menu, with placeholders for the Operator's text.

## Profile quiz

- The profile quiz has four steps on its own route, `#comecar`. Finishing or cancelling returns to Home (Goal 4).
- Anyone can take it without an account (ACC-01).
- The answers are stored as the learner's `onboarding` progress, in the browser and, when signed in, in the account (Goal 4).
- The Home button says "Take my profile quiz" when no profile is saved and "Retake my profile quiz" when one is saved (Goal 13). Goal 18 narrows who sees Retake (see the Home table).

## Progress and merge

- **Browser progress:** a guest's profile, lessons, quiz scores and streak live in `localStorage`. Clearing local data or deleting the account clears the browser markers (Goal 4, Goal 5).
- **Account progress:** a signed-in learner's progress is saved on the server and read back on any device, before or after the first diagnostic (Goal 4, Goal 19, ACC-04).
- **Merge at sign-in:** guest progress is sent to `/api/progress/merge` and combined with the account's progress, so the learner keeps it, whether or not the account has taken the diagnostic. After a successful merge the browser's guest copy is cleared, so a second account on the same device gets no copy (ACC-09; Goal 3, Goal 19). Only data that exists is sent (`hasGuestProgress`).
- **Continue card:** removed in Goal 23 for every account state (BIZ-02 amendment). That includes the card that showed only a recommendation after a diagnostic. Goal 4 showed it to guests, Goal 13 limited it to after learning started, and Goal 18 limited it to signed-in learners. Saved progress, the guest merge, resume inside activities and the workshop recommendation (diagnostic report and the Lab's badge) stay.
- **Class completion:** saved per learner in `class_completions`, kept across reloads and devices (Goal 15).

## Lab and class unlocks

- **First diagnostic gate:** Assessments, the adaptive diagnostic, class completion, class tests and Lab mission credit stay locked until the learner has a completed `FIRST_DIAGNOSTIC` run. The alert links to Home. Those APIs answer `403` with `FIRST_DIAGNOSTIC_REQUIRED` (Goal 14). The Lab, Lesson 1 and saved progress are open before it (Goal 19, Operator #1121).
- **Classes:** there are seven classes (Goal 15). Since Goal 22 they have no step panel; one Finish bar follows the simulator. Finishing a class is saved and suggests the next class (Goal 15, Goal 22).
- **Class tests:** finishing a class unlocks its 15-question adaptive test. The test can pause and resume. The results link to the exact class steps (Goal 16).
- **Recommended workshop:** the diagnostic report recommends a workshop, shown on Home and in the Lab (Goal 6).

## Assessments

- All assessment APIs need a signed-in session. Without a token the answer is `401` (ASM-01, Goal 12).
- The first diagnostic has 12 questions, two per topic (ASM-07, Goal 23). It replaces Goal 6's 40 questions and six to eight per topic.
- A new run first draws a pool of 40 candidates from the active bank. The pool covers every topic and a range of levels, with at least one level 2 or 3 question per topic. It is stored with the run. The 12 questions are chosen adaptively from the pool. The bank stays intact.
- A run started before Goal 23 keeps its 40 questions and its old per-topic limits, and its report and review show its original count (ASM-07).
- Ability per topic uses IRT 3PL (ASM-02). Mastery per topic uses Bayesian Knowledge Tracing (ASM-03). The report shows levels 1 to 5 per topic (ASM-05).
- The current question is saved, so a signed-in learner resumes after signing out (Goal 6).
- Optional Gemini advice only chooses among eligible questions. Without a key the statistical selector runs (Goal 6).
- Answer time, answer changes and confidence feed BKT guess and slip. No test proves it yet (ASM-04, Not checked).
- The answer key appears only after the run is complete. It sits on its own protected page, `#diagnostico-revisao`, opened with "Review your answers" from the results (ASM-08, Goal 23). Goal 6 showed it inline in the report.
- The page lists the owner's questions in order. Each one shows their answer, the correct answer, Correct or Incorrect, the explanation and the practice tip. Back to results returns to the report.
- Before the run is complete, for another account, or signed out, there is no review.

## Accounts and sign-in

- Sign-up asks for nickname and password by default. Email login and email sign-up sit behind `BLOCKLAB_EMAIL_LOGIN_ENABLED` (off by default) (ACC-05, ACC-10, Goal 12).
- GitHub sign-in sits behind `BLOCKLAB_GITHUB_LOGIN_ENABLED` (off by default). Both flags are listed in `.env.example`.
- The account works at once, with no email confirmation (ACC-06, Goal 7).
- Nickname: 3 to 20 ASCII letters, digits, underscores or hyphens, case-insensitive and unique (Goal 3). The header shows it (ACC-08), and from Goal 23 the nickname is the one header button that opens the profile, `#configuracoes` (ACC-14).
- **Profile (Goal 23, ACC-14):** the owner changes their full name, nickname, password, an optional email and a profile photo. Every endpoint uses the signed-in account only, with no user id in the path.
  - Email: `PATCH /api/account/email` with the current password. A blank email removes it. Setting a new email needs `BLOCKLAB_EMAIL_LOGIN_ENABLED`; when it is off the screen says email is not available on this copy.
  - A taken email is refused as `email.taken`. The screen shows a neutral message that does not say whose email it is.
  - A change cancels pending password-reset links.
  - Photo: `PUT`, `GET` and `DELETE /api/account/photo`. PNG, JPEG or WebP, checked by content, up to 1 MB. Only the owner can read it (`no-store`).
  - An Admin listed in `BLOCKLAB_ADMIN_NICKNAMES` can only change the upper and lower case of their nickname. This keeps the Admin list matching.
- Password: 10 or more characters, upper and lower case, a digit and a symbol, not a common password, not containing the nickname or email part, at most 72 UTF-8 bytes. Stored with BCrypt cost 12 (ACC-07, Goal 3).
- **Browser session (Goal 21, UX-08 to UX-10):** on load the stored token is checked with `/api/auth/me`. A `401` signs out and sends protected routes to `#entrar`; a `403` shows the restricted-access page; a network error shows a retry page and keeps the token. Signing out clears private data from the page and replaces the entry with `#entrar`, so Back does not show the account. Each sign-in and sign-out bumps a session version, and answers that arrive for an older version are dropped.
- Wrong credentials give one generic error. Five failed attempts in 15 minutes lock the sign-in with `Retry-After` (Goal 3).
- Changing the password by email recovery ends every session. Changing it while signed in keeps only the current session (Goal 3).
- There are three roles (Goal 20, ACC-11, ACC-12):
  - **User:** any account created by sign-up. This is the default stored role.
  - **Admin:** an account whose nickname is listed in `BLOCKLAB_ADMIN_NICKNAMES`. Admin is never stored, so the list is the only way to become one, and the role is checked again on every request. A listed nickname is reserved, so the account has to be registered before its nickname goes on the list.
  - **Dev:** stored on the account (V21). Only an Admin creates one, with `POST /api/admin/devs` (201). A User or Dev token gets 403 there, and no token gets 401. The same nickname and password rules as sign-up apply, and the new Dev can log in at once.
- What an Admin can do: reset another account's password, read class progress and run a clean slate, which asks for confirmation (Goal 12, Goal 15).
- A Dev can do the same, except two things, so that a Dev cannot raise its own rights:
  - create Devs
  - reset an Admin's password
- Admins and Devs are staff:
  - They are not counted in class totals.
  - The clean slate keeps their accounts.
- `/api/auth/me` and the login response show the role: `USER`, `DEV` or `ADMIN`.
- Swagger UI and the OpenAPI spec are served only on port 8088, which Docker publishes on 127.0.0.1. They list the auth, admin and Lab endpoints, and the Authorize button takes a JWT from login. On port 8080 those paths answer 404, and port 8088 serves only Swagger and `/api/**` (Goal 20, API-01).
- The app will not start without a 32-byte `BLOCKLAB_JWT_SECRET` (Goal 17, PLT-03).

## Data handling

- Collect only what is needed. Never ask learners for seed phrases, private keys, real balances, CPF or phone (PLT-04, `AGENTS.md`). PLT-04 is Not checked.
- Secrets live only in `.env`. `.env.example` lists them without values (PLT-03, Partly met).
- Deleting an account removes its credentials, diagnostic runs, responses, selection decisions and profile photo. Per-question aggregates stay, with no link to the person (Goal 3, Goal 6, Goal 23).
- The profile photo is stored only to show it to its owner. It is never shown to other learners (ACC-14).
- Tutorial and Continue markers stay in the browser, not on the server (Goal 4, Goal 5).
- The diagnostic explains its telemetry before it starts: answers, response times and answer changes. The first diagnostic does not ask for confidence (Goal 6, Goal 23).
- Visitor progress and browsing history are not sent to the server until the learner signs in (Goal 4).

## Home visibility (Goal 18, Goal 23)

Operator #1122, amended by Goal 23. Take stays public. Retake needs a signed-in learner with a completed profile. Home has no Continue card.

| State | Take quiz | Retake quiz | Source |
| --- | --- | --- | --- |
| Guest (even after a prior visit) | Shown | Hidden | BIZ-02, ACC-01, Operator #1122 |
| Signed in, empty account | Shown | Hidden | BIZ-02, Operator #1122 |
| Signed in, profile only | Hidden | Shown | BIZ-02, Goal 13 |
| Signed in, learning only | Shown | Hidden | BIZ-02, Goal 23 |
| Signed in, both | Hidden | Shown | BIZ-02, Goal 23 |

- Signing out, or switching to an account without a profile, shows Take again (BIZ-02).
- A guest profile synced at sign-in counts as a saved profile (BIZ-02, ACC-09).
- Both labels exist in pt-BR and English and are reachable by keyboard and screen reader. Hidden actions are not focusable (PLT-05, PLT-06).
- "How it works" shows once, on the Home landing view (`#inicio`) only; it is hidden with no spacing or focus targets on `#diagnostico`, its aliases and every other page (UX-15, Goal 23).

**Before Goal 23:** Goal 18 showed a Continue card to a signed-in learner with saved lesson, Lab or diagnostic activity, or with a diagnostic recommendation. **Before Goal 18:** `home.js` showed Retake whenever the browser held an `onboarding` profile and built Continue for guests too.

## Known gaps

| Gap | Detail | Source |
| --- | --- | --- |
| Legacy endpoints | The old `/api/sessions/{sid}/` endpoints for answers, experiments, attempts and perception lack the first-diagnostic gate. The front end no longer calls them | ASM-06 (Not met), Goal 14 |
| Lab test count | The repo has 7 classes with adaptive tests, not 18 practical tests | LAB-02 (Not checked) |
| Local DB password | The local database password has a default value | PLT-03 (Partly met) |
