-- V4__users_and_auth.sql
-- Autenticação de usuários (usuário/e-mail + senha com hash BCrypt) e tokens de sessão no PostgreSQL

CREATE TABLE app_users (
    id UUID PRIMARY KEY,
    username VARCHAR(32) NOT NULL,
    username_lower VARCHAR(32) NOT NULL UNIQUE,
    email VARCHAR(160) NOT NULL,
    email_lower VARCHAR(160) NOT NULL UNIQUE,
    display_name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(120) NOT NULL,
    learner_session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_app_users_session ON app_users(learner_session_id);

CREATE TABLE auth_tokens (
    token VARCHAR(128) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_auth_tokens_user ON auth_tokens(user_id);
CREATE INDEX idx_auth_tokens_expires ON auth_tokens(expires_at);
