-- Goal 23 (ACC-14): one optional profile photo per account, visible only to its owner.
-- Deleting the account (or its learner session, which removes the account) removes the photo.
CREATE TABLE profile_photos (
    user_id UUID PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
    content_type VARCHAR(16) NOT NULL,
    data BYTEA NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
