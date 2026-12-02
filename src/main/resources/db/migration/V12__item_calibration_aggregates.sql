ALTER TABLE assessment_item_telemetry ADD COLUMN calibration_counted BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX idx_item_telemetry_calibration ON assessment_item_telemetry(calibration_counted, question_id);

CREATE TABLE item_calibration_bins (
    question_id VARCHAR(80) NOT NULL REFERENCES adaptive_questions(id) ON DELETE CASCADE,
    theta_bucket INT NOT NULL CHECK (theta_bucket BETWEEN 0 AND 32),
    responses BIGINT NOT NULL CHECK (responses > 0),
    correct BIGINT NOT NULL CHECK (correct BETWEEN 0 AND responses),
    theta_sum DOUBLE PRECISION NOT NULL,
    theta_square_sum DOUBLE PRECISION NOT NULL,
    correct_theta_sum DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (question_id, theta_bucket)
);

CREATE VIEW item_statistics_rates AS
SELECT question_id, responses,
       100.0 * correct / NULLIF(responses, 0) AS percent_correct,
       1.0 * pick_0 / NULLIF(responses, 0) AS pick_0_rate,
       1.0 * pick_1 / NULLIF(responses, 0) AS pick_1_rate,
       1.0 * pick_2 / NULLIF(responses, 0) AS pick_2_rate,
       1.0 * pick_3 / NULLIF(responses, 0) AS pick_3_rate,
       avg_response_ms, point_biserial, updated_at
FROM item_statistics;
