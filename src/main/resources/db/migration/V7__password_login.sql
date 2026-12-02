ALTER TABLE app_users ADD COLUMN password_hash VARCHAR(120);
ALTER TABLE app_users ADD COLUMN full_name VARCHAR(100);
ALTER TABLE app_users ADD COLUMN nickname VARCHAR(20);
ALTER TABLE app_users ADD COLUMN nickname_lower VARCHAR(20);
ALTER TABLE app_users ADD COLUMN email_verified_at TIMESTAMP WITH TIME ZONE;

UPDATE app_users
SET full_name = display_name,
    nickname = 'user_' || SUBSTRING(CAST(id AS VARCHAR(36)), 1, 8),
    nickname_lower = 'user_' || SUBSTRING(CAST(id AS VARCHAR(36)), 1, 8),
    email_verified_at = CURRENT_TIMESTAMP;

ALTER TABLE app_users ALTER COLUMN nickname_lower SET NOT NULL;
ALTER TABLE app_users ADD CONSTRAINT uq_app_users_nickname_lower UNIQUE (nickname_lower);

CREATE TABLE account_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('CONFIRM_EMAIL', 'RESET_PASSWORD')),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_account_tokens_user ON account_tokens(user_id);
CREATE INDEX idx_account_tokens_expiry ON account_tokens(expires_at);
