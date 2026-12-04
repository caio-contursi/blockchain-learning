# MySQL 8 migration audit (V1–V13)

This is an audit of `src/main/resources/db/migration/V1__*.sql` through `V13__*.sql` as they currently exist. “Portable” below means the statement shape works on MySQL 8 after the listed type substitutions; it does not mean the PostgreSQL migration files can be run unchanged. The MySQL profile should use a separate translated Flyway location, as described in `docs/goal8-plan.md`.

## Translation rules used by the per-migration inventory

| PostgreSQL construct | MySQL 8 translation / handling |
| --- | --- |
| `UUID` columns and their FK counterparts | Use `CHAR(36)` consistently (or `BINARY(16)` only if every writer/reader is adapted); preserve primary/foreign-key widths and nullability. |
| `TIMESTAMP WITH TIME ZONE` | MySQL has no equivalent zoned type. Use `DATETIME(6)` and persist UTC by application convention; `TIMESTAMP` is also possible but has server/session timezone conversion and a narrower range. |
| `BIGSERIAL PRIMARY KEY` | `BIGINT AUTO_INCREMENT PRIMARY KEY`. |
| `DOUBLE PRECISION` | `DOUBLE` (MySQL accepts `DOUBLE PRECISION` as a synonym, but use `DOUBLE` in translated DDL). |
| `BOOLEAN` / `TRUE` / `FALSE` | MySQL `BOOLEAN` is an alias for `TINYINT(1)` and boolean literals work. No conversion is required; check Java/JDBC mappings. |
| `TEXT` | MySQL `TEXT` is supported for these columns. Keep it out of indexed keys and do not add a default (MySQL 8 restrictions vary by type/version). |
| `CHECK (...)` | Supported and enforced starting in MySQL 8.0.16. If an earlier 8.0 release must be supported, the checks are parsed but not enforced; add application enforcement or triggers. |
| `ALTER TABLE ... ALTER COLUMN c DROP NOT NULL` | MySQL uses `ALTER TABLE t MODIFY c <full-column-definition> NULL`; retain the existing type, default, and other attributes. |
| `ALTER TABLE ... ALTER COLUMN c SET NOT NULL` | MySQL uses `ALTER TABLE t MODIFY c <full-column-definition> NOT NULL`; backfill nulls first and retain type/default/attributes. |
| `ALTER TABLE ... RENAME COLUMN old TO new` | Supported by MySQL 8.0. Rename only after verifying the exact target minor version if supporting early 8.0 releases. |
| `CREATE INDEX`, ordinary `INSERT`/`UPDATE`/`DELETE`, PK/FK/unique constraints, `CURRENT_TIMESTAMP`, and `NULLIF` | Supported in the forms used here. Keep FK column definitions identical, including type/length and collation. |

No `JSONB`, `ILIKE`, PostgreSQL `ON CONFLICT`, `RETURNING`, array, `::` cast, or procedural PostgreSQL block was found in V1–V13. JSON-named fields in these migrations are `TEXT`, not PostgreSQL `JSONB`.

## Per-migration classification

| Migration | Classification and MySQL 8 equivalent |
| --- | --- |
| **V1 `init_schema`** | `learner_sessions.id`, all session foreign keys, and `session_perceptions.session_id` use `UUID` → `CHAR(36)`. `BIGSERIAL` IDs in `session_quiz_answers`, `session_experiments`, and `session_challenge_attempts` → `BIGINT AUTO_INCREMENT`. All `TIMESTAMP WITH TIME ZONE` columns → UTC `DATETIME(6)`. Remaining `CREATE TABLE`, `CREATE INDEX`, FK, `CHECK`, `TEXT`, `BOOLEAN`, and seed-independent DDL is supported; checks require MySQL 8.0.16+ for enforcement. |
| **V2 `seed_curriculum`** | All statements are multi-row `INSERT ... VALUES` into existing tables. Portable as written; no dialect-specific statement or conversion. |
| **V3 `rea_labs_and_adaptive_ai`** | `session_lab_missions.session_id`, mastery/session IDs, assessment/run/session IDs, and telemetry IDs use `UUID` → matching `CHAR(36)`. Three `BIGSERIAL` IDs → `BIGINT AUTO_INCREMENT`. `DOUBLE PRECISION` fields → `DOUBLE`. `TIMESTAMP WITH TIME ZONE` fields → UTC `DATETIME(6)`. Other table/index/FK/check DDL, `UPDATE`s, and multi-row `INSERT`s are supported; enforce checks on MySQL 8.0.16+. |
| **V4 `users_and_auth`** | `app_users.id`, `learner_session_id`, and `auth_tokens.user_id` use `UUID` → matching `CHAR(36)`. `created_at`, `last_login_at`, `expires_at` use `TIMESTAMP WITH TIME ZONE` → UTC `DATETIME(6)`. Remaining create-table/index/FK DDL is supported. |
| **V5 `magic_link_and_progress`** | `ALTER COLUMN display_name DROP NOT NULL` is PostgreSQL syntax; use `MODIFY display_name <existing type and attributes> NULL`. `notification_opt_in BOOLEAN` is supported (`TINYINT(1)` alias). `magic_link_tokens` timestamp columns → UTC `DATETIME(6)`; `user_progress.user_id UUID` → `CHAR(36)` matching `app_users.id`. `DELETE`, `DROP COLUMN`, and remaining create/index/FK DDL are supported. |
| **V6 `anonymous_event_counts`** | `CREATE TABLE` and multi-row `INSERT` use portable types and syntax; no MySQL-specific translation is needed. |
| **V7 `password_login`** | `email_verified_at`, account-token `user_id`, `expires_at`, and `used_at`: translate `TIMESTAMP WITH TIME ZONE` to UTC `DATETIME(6)` and `UUID` to matching `CHAR(36)`. `ALTER COLUMN nickname_lower SET NOT NULL` is PostgreSQL syntax; use `MODIFY nickname_lower VARCHAR(20) NOT NULL` (preserving any other attributes). Remaining add-column, unique constraint, create/index/FK, update, and check syntax is supported; checks require MySQL 8.0.16+. |
| **V8 `remove_passwordless_login`** | `DROP TABLE magic_link_tokens` is portable. |
| **V9 `question_bank_schema`** | `DOUBLE PRECISION` fields → `DOUBLE`; `calibrated_at` and `item_statistics.updated_at` timestamps with timezone → UTC `DATETIME(6)`; `ai_item_decisions.run_id UUID` → matching `CHAR(36)`. `ALTER COLUMN assessment_type_v9 SET NOT NULL` is PostgreSQL syntax; use `MODIFY assessment_type_v9 VARCHAR(24) NOT NULL`. `RENAME COLUMN` works on MySQL 8. Other add/drop column, checks, table/FK/PK DDL, and updates are supported; checks require 8.0.16+. |
| **V10 `seed_hash_block_chain_questions`** | Statements are `UPDATE adaptive_questions` and ordinary `INSERT ... VALUES`; portable as written. No `ON CONFLICT` upsert appears. |
| **V11 `seed_distributed_tokens_coinbase_questions`** | Statements are `UPDATE adaptive_questions` and ordinary `INSERT ... VALUES`; portable as written. No `ON CONFLICT` upsert appears. |
| **V12 `item_calibration_aggregates`** | `calibration_counted BOOLEAN` is supported as `TINYINT(1)` alias. `DOUBLE PRECISION` columns → `DOUBLE`. `CHECK` constraints require MySQL 8.0.16+ to enforce. `CREATE INDEX`, `CREATE TABLE`, and `CREATE VIEW` are supported; the view's `NULLIF` and arithmetic expressions are valid in MySQL. |
| **V13 `remove_email_confirmation`** | `UPDATE` with `CURRENT_TIMESTAMP`, `IS NULL`, and `DELETE` are portable as written. |

## Operational notes for the translated set

- V1–V13 are a migration history, not just a final schema. Preserve statement order, data cleanup, constraints, and seed contents in the MySQL translation; check that dependent FK columns use exactly the same translated type.
- MySQL DDL commonly commits implicitly. A failed Flyway migration may leave partial schema changes, so recovery should follow Flyway's MySQL guidance rather than assuming PostgreSQL-style transactional DDL rollback.
- The audit found no `ILIKE`, `jsonb`, `SERIAL` (the migrations use `BIGSERIAL`), `ON CONFLICT`, or other PostgreSQL upsert syntax. Ordinary SQL portability does not validate application query portability; audit runtime repository queries separately if MySQL support expands.
