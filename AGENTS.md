# BlockLab: rules for AI agents

BlockLab is a bilingual (pt-BR, en) blockchain learning platform: Java 21, Spring Boot 3.4, PostgreSQL 16, Flyway, Docker, and a static front end in `src/main/resources/static`.

## Before you start
- Read `docs/requirements.md` (requirement IDs and status) and the Accepted rows of `docs/DECISIONS.md`.
- Work only from an approved goal brief in `docs/goals/`. Work on branch `goal/NN-short-name`, never on `main`.
- If a task conflicts with an Accepted decision, stop and ask the Operator. Do not work around it.

## Commands
- Java tests (H2 in PostgreSQL mode, no database needed): `mvn -B -ntp test`
- One Java test class: `mvn -B -ntp test -Dtest=PasswordPolicyTest`
- JS unit tests (Node 22+): `node --test 'src/test/javascript/*.test.mjs'`
- Requirement coverage: `node scripts/req-coverage.mjs`
- Browser smoke checks: `src/test/e2e/` (see `TESTING.md`); screenshots go to `target/e2e/`
- Run the app: `docker compose up -d --build`, then http://localhost:8080 (set `BLOCKLAB_JWT_SECRET` in `.env` first)

## Requirement IDs
- Every new test name starts with the requirement ID it proves, for example `ACC-02 visitor opens Lesson 1 without signing in`.
- An existing test can carry a `Covers: ACC-07` comment instead.
- A Must requirement marked Met in `docs/requirements.md` needs at least one test with its ID, or CI fails.
- New ideas during a goal go to the Backlog section of `docs/requirements.md`, not into the running goal.

## Conventions
- Never edit an existing Flyway migration in `src/main/resources/db/migration`. Add a new `V` file.
- Update `static/i18n/en.json` and `static/i18n/pt-BR.json` together.
- In `static/routes.js`, alias old routes. Never rename them.
- Keep keyboard and screen-reader support for every control.
- Secrets live only in `.env`. List new ones in `.env.example` without values. Never commit `.env`, keys or tokens.
- LGPD: collect only what is needed. Never ask learners for seed phrases, private keys, real balances, CPF or phone.
- Credit Anders Brownworth's Blockchain Demo (MIT) when you change the Lab.

## Needs the Operator's OK first
Login, JWT or security config; deleting data; editing an old migration; a new library; reversing an Accepted decision; anything published outside the repo; merging to `main`.

## Gotchas
- A fix on disk is not a fix on `:8080`: rebuild the container after your last edit and post the build time.
- The old `/api/sessions/{sid}/` endpoints are still live but the front end no longer calls them (see ASM-06).
- Assessment code has its own rules: read the `blocklab-assessment` skill or `docs/question-guide.md` first.
