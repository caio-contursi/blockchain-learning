-- V1__init_schema.sql
-- Esquema relacional do Bloco Lab no PostgreSQL

CREATE TABLE concepts (
    id VARCHAR(32) PRIMARY KEY,
    title VARCHAR(100) NOT NULL,
    activity_title VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    card_summary TEXT NOT NULL,
    detail TEXT NOT NULL,
    goal TEXT NOT NULL,
    display_order INT NOT NULL UNIQUE
);

CREATE TABLE concept_prerequisites (
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    prerequisite_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    PRIMARY KEY (concept_id, prerequisite_id)
);

CREATE TABLE questions (
    id VARCHAR(64) PRIMARY KEY,
    category VARCHAR(20) NOT NULL CHECK (category IN ('PRE', 'POST', 'CHALLENGE')),
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    option_0 TEXT NOT NULL,
    option_1 TEXT NOT NULL,
    option_2 TEXT NOT NULL,
    correct_index INT NOT NULL CHECK (correct_index BETWEEN 0 AND 2),
    explanation TEXT NOT NULL,
    review_hint TEXT NOT NULL,
    display_order INT NOT NULL
);

CREATE INDEX idx_questions_category_order ON questions(category, display_order);
CREATE INDEX idx_questions_concept_order ON questions(concept_id, display_order);

CREATE TABLE perception_items (
    id VARCHAR(32) PRIMARY KEY,
    label TEXT NOT NULL,
    display_order INT NOT NULL UNIQUE
);

CREATE TABLE blockchain_seed_blocks (
    block_index INT PRIMARY KEY,
    data VARCHAR(500) NOT NULL,
    nonce BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE learner_sessions (
    id UUID PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE session_quiz_answers (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    question_id VARCHAR(64) NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    assessment_type VARCHAR(10) NOT NULL CHECK (assessment_type IN ('PRE', 'POST')),
    selected_option INT NOT NULL CHECK (selected_option BETWEEN 0 AND 2),
    is_correct BOOLEAN NOT NULL,
    answered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_session_quiz_answer UNIQUE (session_id, question_id, assessment_type)
);

CREATE INDEX idx_quiz_answers_session ON session_quiz_answers(session_id);

CREATE TABLE session_experiments (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    completed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_session_experiment UNIQUE (session_id, concept_id)
);

CREATE INDEX idx_experiments_session ON session_experiments(session_id);

CREATE TABLE session_challenge_attempts (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES learner_sessions(id) ON DELETE CASCADE,
    question_id VARCHAR(64) NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    concept_id VARCHAR(32) NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    selected_option INT NOT NULL CHECK (selected_option BETWEEN 0 AND 2),
    is_correct BOOLEAN NOT NULL,
    attempted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_session_challenge_question UNIQUE (session_id, question_id)
);

CREATE INDEX idx_challenge_attempts_session_time ON session_challenge_attempts(session_id, attempted_at, id);

CREATE TABLE session_perceptions (
    session_id UUID PRIMARY KEY REFERENCES learner_sessions(id) ON DELETE CASCADE,
    clarity INT NOT NULL CHECK (clarity BETWEEN 1 AND 5),
    ease INT NOT NULL CHECK (ease BETWEEN 1 AND 5),
    usefulness INT NOT NULL CHECK (usefulness BETWEEN 1 AND 5),
    confidence INT NOT NULL CHECK (confidence BETWEEN 1 AND 5),
    note VARCHAR(1200) NOT NULL DEFAULT '',
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
