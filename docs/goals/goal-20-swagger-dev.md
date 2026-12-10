# Goal 20: Admins create Dev accounts and developers test the API in Swagger

- **Covers:** ACC-11 (NEW), ACC-12 (NEW), API-01 (NEW), DOC-02 (NEW), BIZ-01, PLT-07, DOC-01
- **Operator decisions:** request of 2026-12-10 ("JWT endpoints for creating Dev and User profiles, validated in Swagger UI on port 8088, plus the commands to run"). Answers: Dev = same rights as Admin; only an Admin's token creates a Dev; Swagger on 8088, app stays on 8080. The Operator approved Coral goal #20, including the new library (springdoc-openapi) and the security configuration change.
- **Risk:** Red: new library, new migration, changes to JWT authorities and to `SecurityConfig`.
- **Reverses an Accepted decision:** none. It extends the admin model (env-listed nicknames, `AdminAccess`), which stays the only way to become an Admin.
- **Branch:** `goal/20-swagger-dev` (based on `goal/19-public-lab`)

## What should be true

- **ACC-11:**
  - Every account has a stored role: `USER` (today's learner, the default) or `DEV`. This is new migration `V21__account_roles.sql`, with a `role` column, default `USER` and a check constraint. Old migrations are untouched.
  - Admin stays as it is: an account whose nickname is listed in `BLOCKLAB_ADMIN_NICKNAMES`. It is not stored, so there is still one source of truth for Admin.
  - A Dev has the same rights as an Admin on every `/api/admin/**` endpoint, with two exceptions:
    - Only an Admin creates Devs (ACC-12).
    - A Dev cannot reset an Admin's password (403). Otherwise a Dev could take over an Admin and raise its own rights.
  - Dev accounts are left out of the class counts, like Admins (Decision 15), in both `ClassProgressReportService` and `ClassCompletionService.finishedLearnersByClass()`.
  - `/api/auth/me` and the login response include `role` (`USER`, `DEV` or `ADMIN`).
- **ACC-12:** `POST /api/admin/devs` with `{ "nickname", "password", "fullName"? }` creates a Dev account.
  - The same nickname and password rules as sign-up apply: reserved and taken nicknames get a 400 `FieldError`, like `/api/auth/register`.
  - It answers 201 with `{ id, nickname, role: "DEV" }`, and the activity log records `ADMIN_DEV_CREATED`.
  - A User or Dev token gets 403, and no token gets 401.
  - The new Dev can log in at once with `/api/auth/login` and gets a JWT.
- **User profile:**
  - `POST /api/auth/register` keeps today's behaviour: 202, and the account can log in right away.
  - `POST /api/auth/login` returns the JWT.
  - Register does not start returning a token. That would change the front end's sign-in contract, which is out of scope.
- **API-01:** springdoc-openapi serves Swagger UI at `/swagger-ui` and the spec at `/v3/api-docs`, only on a second Tomcat connector on port 8088 (`BLOCKLAB_SWAGGER_PORT`, default 8088).
  - On :8080 those paths answer 404.
  - On :8088 only Swagger, the spec and `/api/**` answer; the rest gives 404, so the site is not served twice.
  - Compose publishes the port as `127.0.0.1:8088:8088`, so only this computer can open it.
  - The spec lists the `/api/auth/**`, `/api/admin/**` and `/api/rea/**` endpoints, with request and response schemas for register, login, me and create-Dev.
  - A `bearerAuth` (HTTP bearer, JWT) scheme makes the Authorize button send `Authorization: Bearer <token>`. "Try it out" calls the API on the same port.
  - The PLT-07 rate limits and the sign-in rate limits apply on 8088 as on 8080.
- **DOC-02:** the README (pt-BR, then English) has a "Swagger / API" section with the exact commands for Windows cmd, Windows PowerShell, macOS and Linux:
  1. Start the stack.
  2. Open Swagger.
  3. Register two accounts: the future Admin (a nickname that is not reserved, so not `admin`) and a separate User.
  4. Put only the Admin's nickname in `BLOCKLAB_ADMIN_NICKNAMES` in `.env`, then run `docker compose up -d`.
  5. Log in as both and keep `<admin token>` and `<user token>`.
  6. Authorize in Swagger with the Admin token.
  7. Create a Dev with the Admin token (201).
  8. Make the same call with the User token (403).

  Two accounts are needed because Admin rights are read from `BLOCKLAB_ADMIN_NICKNAMES` on every request: an account promoted to Admin has no User token left to show the 403.

  It covers both the Swagger UI clicks and the terminal commands (`curl.exe` on cmd, `Invoke-RestMethod` on PowerShell, `curl` on macOS and Linux). DOC-01 still holds.
- **BIZ-01:** `docs/business-rules.md` has the role rules (User, Dev, Admin; who creates whom; the password-reset exception; Swagger on 127.0.0.1 only).

## Steps

- [ ] **Server roles:**
  - V21 migration and `AppUserEntity.role`.
  - `AdminAccess`:
    - `isAdmin`: env-listed, unchanged.
    - `isDev`.
    - `hasAdminRights`: Admin or Dev.
    - `require()` accepts Admin or Dev.
    - New `requireAdmin()` accepts only an Admin.
  - The JWT filter grants `ROLE_ADMIN` or `ROLE_DEV`.
  - `SecurityConfig`:
    - `POST /api/admin/devs` needs `hasRole("ADMIN")`.
    - The other `/api/admin/**` paths need `hasAnyRole("ADMIN","DEV")`.
  - The password-reset guard against Admin targets.
  - The class report leaves out Devs.
  - `role` in the profile DTO.
  - Tests: 201, 400, 401 and 403 cases; Dev reaches the class report and resets a User's password; Dev cannot reset an Admin; the new Dev can log in; the Dev is missing from the counts. (ACC-11, ACC-12)
- [ ] **Swagger:**
  - Add `org.springdoc:springdoc-openapi-starter-webmvc-ui` (2.8.x, for Boot 3.4).
  - OpenAPI config: title, version, `bearerAuth`, and the paths to match.
  - The second connector, plus a docs-port filter keyed on `request.getLocalPort()`, never the `Host` header. It sends 404 for `/swagger-ui`, `/swagger-ui.html`, `/swagger-ui/**`, `/v3/api-docs` and `/v3/api-docs/**` off 8088, and for non-docs paths on 8088.
  - Schema annotations on the four auth/Dev endpoints.
  - In compose: the port mapping and `BLOCKLAB_SWAGGER_PORT`. In `.env.example`: `SWAGGER_PORT`.
  - Tests:
    - `/v3/api-docs` on the docs port gives 200, with `bearerAuth` and the create-Dev path.
    - The same paths on the app port give 404.
    - `/` on the docs port gives 404.
    - `/api/status` on the docs port gives 200.

  (API-01)
- [ ] **Docs:** `docs/business-rules.md` role rules and a decisions row when the goal closes. The four new rows (ACC-11, ACC-12, API-01, DOC-02) are already in `requirements.md` as Not met (G2 #146). (BIZ-01)
- [ ] **README (Helper):** the DOC-02 section in both languages, from the endpoint shapes above. After the rebuild, the Helper runs the commands on its own OS (PowerShell and cmd) and reports the output, with no secrets. (DOC-02)
- [ ] **Verify:**
  - Rebuild :8080 and :8088.
  - In a browser, open `http://localhost:8088/swagger-ui`. Register a User, log in as the Admin, authorize and create a Dev (201).
  - The User's token gets 403, the Dev's token gets 403 on create-Dev and 200 on the class report, and no token gets 401.
  - `http://localhost:8080/swagger-ui` gives 404.
  - Delete the test accounts afterwards.

**Helper parallel work.** The Helper edits only `README.md` (the new Swagger/API section). I own everything else: Java, the migration, `SecurityConfig`, `pom.xml`, compose, `.env.example` and the docs.

## Out of scope

- Demoting or deleting a Dev (a backlog item).
- Making a stored `ADMIN` role.
- A UI for roles.
- Register returning a token.
- Serving Swagger in production, or on a public interface.
- The old `/api/sessions/**` endpoints (ASM-06).

## Done when

- **ACC-11:**
  - A Dev token gets 200 on `GET /api/admin/class-progress` and on resetting a User's password.
  - It gets 403 on resetting an Admin's password and on `POST /api/admin/devs`.
  - `/api/auth/me` shows `role: "DEV"`.
  - The Dev is not counted in the class report.
- **ACC-12:** the Admin token gets 201 on `POST /api/admin/devs`, a User token gets 403 and no token gets 401. A taken nickname or a weak password gets 400, and the new Dev logs in.
- **API-01:**
  - `http://localhost:8088/swagger-ui` shows the auth, admin and Lab endpoints. Authorize with a JWT, and "Try it out" on `/api/auth/me` returns the account.
  - `http://localhost:8080/swagger-ui` and `http://localhost:8080/v3/api-docs` give 404.
  - `docker compose ps` shows 8088 published on 127.0.0.1 only.
- **DOC-02:** following only the README's commands for the OS, a person goes from `docker compose up` to a Dev created with 201 and a User's token getting 403.
- **BIZ-01:** `docs/business-rules.md` role rules match the code.
- **PLT-07, DOC-01:** unchanged. The rate limits answer on 8088, and `/actuator/health` on 8080 is UP.
- **Tests:** `mvn -B -ntp test`, `node --test 'src/test/javascript/*.test.mjs'` and `node scripts/req-coverage.mjs` all pass.

## Requirement matrix (filled by the Reviewer at gate G4)

G4 by the Lead Developer (Operator moved it from the Reviewer): BLOCK #151 on README cleanup, APPROVE #153 at `4da7d42`. Reports: coral://artifacts/7ba6d86703256c883a8980834fadbc8ca396e944ea37afbf1715933da443ae03 and coral://artifacts/7ca8cf031f636335daa1899449b7a75c261d83569b1cc8dc94f076b655aa77f0

| ID | Check | Result | Build time |
| --- | --- | --- | --- |
| ACC-11 | Test | Met: Dev: class report 200, reset User 200, reset Admin 403, create-Dev 403, role DEV; not counted | 2026-12-10T03:18:25Z |
| ACC-12 | Test | Met: Admin 201, User 403, no token 401, taken or weak 400; new Dev logs in | 2026-12-10T03:18:25Z |
| API-01 | Test | Met: Swagger and spec only on 127.0.0.1:8088; 404 on 8080 (Host spoof too); Authorize and Try it out work | 2026-12-10T03:18:25Z |
| DOC-02 | Manual | Met: Windows cmd and PowerShell walkthrough 201/403; per-account cleanup 204 (after #151 block, fixed in 4da7d42) | 2026-12-10T03:18:25Z |
| BIZ-01 | Manual | Met: Role rules match the code | 2026-12-10T03:18:25Z |
| PLT-07 | Test | Met: On 8088: 13-block body 400, mining 429 with Retry-After 60, hash 200 | 2026-12-10T03:18:25Z |
| DOC-01 | Manual | Met: /actuator/health UP on 8080 | 2026-12-10T03:18:25Z |
