-- Goal 7: accounts are active at sign-up; no email confirmation step remains.
UPDATE app_users SET email_verified_at = CURRENT_TIMESTAMP WHERE email_verified_at IS NULL;
DELETE FROM account_tokens WHERE purpose = 'CONFIRM_EMAIL';
