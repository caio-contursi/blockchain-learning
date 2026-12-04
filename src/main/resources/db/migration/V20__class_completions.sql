CREATE TABLE class_completions (
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    lab_class VARCHAR(24) NOT NULL,
    finished_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, lab_class)
);
