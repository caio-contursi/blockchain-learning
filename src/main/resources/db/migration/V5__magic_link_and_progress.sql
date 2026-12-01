DELETE FROM learner_sessions
WHERE id IN (
    SELECT learner_session_id FROM app_users
    WHERE email_lower = 'estudante@blocolab.com'
        AND username_lower = 'estudante'
        AND display_name = 'Estudante Demo'
);

-- Require email verification before existing accounts get a new session.
DELETE FROM auth_tokens;

ALTER TABLE app_users DROP COLUMN password_hash;
ALTER TABLE app_users DROP COLUMN username_lower;
ALTER TABLE app_users DROP COLUMN username;
ALTER TABLE app_users ALTER COLUMN display_name DROP NOT NULL;
ALTER TABLE app_users ADD COLUMN notification_opt_in BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE magic_link_tokens (
    email VARCHAR(160) PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX idx_magic_link_expiry ON magic_link_tokens(expires_at);

CREATE TABLE user_progress (
    user_id UUID PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
    lesson_status TEXT NOT NULL,
    quiz_scores TEXT NOT NULL,
    onboarding_answers TEXT,
    streak_days INTEGER NOT NULL,
    streak_last_date DATE,
    longest_streak_days INTEGER NOT NULL
);
