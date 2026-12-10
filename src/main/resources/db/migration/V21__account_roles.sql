-- Goal 20: a stored account role. USER is today's learner; DEV has the same rights as an Admin.
-- Admin itself stays env-listed (BLOCKLAB_ADMIN_NICKNAMES) and is not stored here.
ALTER TABLE app_users ADD COLUMN role VARCHAR(8) NOT NULL DEFAULT 'USER';
ALTER TABLE app_users ADD CONSTRAINT app_users_role_check CHECK (role IN ('USER', 'DEV'));
