CREATE TABLE anonymous_event_counts (
    event_name VARCHAR(40) PRIMARY KEY,
    event_count BIGINT NOT NULL DEFAULT 0
);

INSERT INTO anonymous_event_counts (event_name) VALUES
    ('onboarding_completed'),
    ('lesson_1_completed'),
    ('lab_opened');
