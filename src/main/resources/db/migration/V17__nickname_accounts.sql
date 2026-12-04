-- Goal 12: an account can exist with only a nickname and a password.
-- The unique index on email_lower stays, so two accounts cannot share an email, but many may have none.
ALTER TABLE app_users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE app_users ALTER COLUMN email_lower DROP NOT NULL;
