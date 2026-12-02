ALTER TABLE adaptive_questions ADD COLUMN prompt_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN option_0_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN option_1_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN option_2_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN option_3_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN explanation_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN remediation_tip_en TEXT;
ALTER TABLE adaptive_questions ADD COLUMN guessing_c DOUBLE PRECISION NOT NULL DEFAULT 0.25
    CHECK (guessing_c >= 0 AND guessing_c < 1);
ALTER TABLE adaptive_questions ADD COLUMN status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'FLAGGED', 'RETIRED'));
ALTER TABLE adaptive_questions ADD COLUMN calibrated_at TIMESTAMP WITH TIME ZONE;

CREATE TABLE item_statistics (
    question_id VARCHAR(80) PRIMARY KEY REFERENCES adaptive_questions(id) ON DELETE CASCADE,
    responses BIGINT NOT NULL DEFAULT 0 CHECK (responses >= 0),
    correct BIGINT NOT NULL DEFAULT 0 CHECK (correct >= 0),
    pick_0 BIGINT NOT NULL DEFAULT 0 CHECK (pick_0 >= 0),
    pick_1 BIGINT NOT NULL DEFAULT 0 CHECK (pick_1 >= 0),
    pick_2 BIGINT NOT NULL DEFAULT 0 CHECK (pick_2 >= 0),
    pick_3 BIGINT NOT NULL DEFAULT 0 CHECK (pick_3 >= 0),
    avg_response_ms DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (avg_response_ms >= 0),
    point_biserial DOUBLE PRECISION,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- The old inline CHECK has a database-generated name. Copy the column so the
-- replacement CHECK has the same explicit name in PostgreSQL and H2.
ALTER TABLE assessment_runs ADD COLUMN assessment_type_v9 VARCHAR(24);
UPDATE assessment_runs SET assessment_type_v9 = assessment_type;
ALTER TABLE assessment_runs ALTER COLUMN assessment_type_v9 SET NOT NULL;
ALTER TABLE assessment_runs DROP COLUMN assessment_type;
ALTER TABLE assessment_runs RENAME COLUMN assessment_type_v9 TO assessment_type;
ALTER TABLE assessment_runs ADD CONSTRAINT ck_assessment_runs_type
    CHECK (assessment_type IN ('DIAGNOSTIC', 'LEVEL_PROGRESSION', 'FIRST_DIAGNOSTIC'));

-- The first diagnostic appends to questions_json as items are served.
-- Keep the stored snapshots for the existing assessment modes.
ALTER TABLE assessment_runs ADD COLUMN per_topic_results_json TEXT;

CREATE TABLE ai_item_decisions (
    run_id UUID NOT NULL REFERENCES assessment_runs(id) ON DELETE CASCADE,
    position INT NOT NULL CHECK (position >= 0),
    candidates TEXT NOT NULL,
    chosen_id VARCHAR(80) NOT NULL,
    chosen_by VARCHAR(5) NOT NULL CHECK (chosen_by IN ('AI', 'STATS')),
    reason TEXT,
    latency_ms BIGINT NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
    PRIMARY KEY (run_id, position)
);
