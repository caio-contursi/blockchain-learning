-- Goal 23 (ASM-07): a new first diagnostic serves 12 questions picked from a stable
-- pool of 40 candidates. The pool's question IDs are stored per run. Runs started
-- before this migration keep NULL here and their original 40-question length.
ALTER TABLE assessment_runs ADD COLUMN candidate_pool_json TEXT;
