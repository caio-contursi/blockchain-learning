# Goal 17: README has a Docker run tutorial for Windows, macOS and Linux

- **Covers:** DOC-01 (NEW), PLT-02
- **Risk:** Green, because it changes documentation only, with no code, configuration, migration or security change
- **Reverses an Accepted decision:** none
- **Branch:** `goal/17-docker-readme`

## What should be true
- DOC-01: `README.md` has a section, in pt-BR followed by English, that takes a fresh clone to a running BlockLab with Docker. It gives copy-paste commands for Windows (PowerShell), macOS and Linux: prerequisites, clone, `.env` with a generated `BLOCKLAB_JWT_SECRET`, start, health check, logs, stop, update and reset, plus common problems.
- PLT-02: `docker compose up` still starts the whole app from a fresh clone, now proven by following the README.

## Steps
- [x] Add DOC-01 to `docs/requirements.md` and write this brief (DOC-01)
- [x] Write the tutorial in `README.md`, pt-BR then English (DOC-01)
- [x] Follow the README on a fresh clone: Windows PowerShell on the host, Linux commands in a Debian container for the `.env` step; record the health result and build time (DOC-01, PLT-02)

## Out of scope
- Changes to `Dockerfile`, `docker-compose.yml`, `.env.example` or application code. Problems found there go to the Backlog.
- Translating the rest of the README.
- Running BlockLab without Docker.

## Done when
DOC-01: on a fresh clone, running only the README commands for your system, `http://localhost:8080/actuator/health` returns `{"status":"UP"}`, and the section exists in pt-BR and English.
PLT-02: the same run starts `app`, `postgres` and `mailpit`, and `docker compose ps` shows `app` and `postgres` as healthy.

## Requirement matrix (filled by the Reviewer at gate G4)

| ID | Check | Result | Build time |
| --- | --- | --- | --- |
| DOC-01 | README pt-BR and English sections against the repo config; #130 fresh clone; live `/actuator/health` | Met | 2026-12-09T18:56:01Z |
| PLT-02 | #130 fresh clone and live `docker compose ps`: `app`, `postgres`, `mailpit` healthy; HTTP 200 on :8080 and :8025 | Met | 2026-12-09T18:56:01Z |
