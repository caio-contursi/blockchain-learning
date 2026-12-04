-- Goal 16: per-class adaptive tests are stored as assessment runs of type CLASS_TEST;
-- focus_concept holds the lab class id (lesson1, hash, block, chain, distributed, tokens, coinbase).
ALTER TABLE assessment_runs DROP CONSTRAINT ck_assessment_runs_type;
ALTER TABLE assessment_runs ADD CONSTRAINT ck_assessment_runs_type
    CHECK (assessment_type IN ('DIAGNOSTIC', 'LEVEL_PROGRESSION', 'FIRST_DIAGNOSTIC', 'CLASS_TEST'));
CREATE INDEX idx_assessment_runs_class_test ON assessment_runs(session_id, assessment_type, focus_concept, created_at);
