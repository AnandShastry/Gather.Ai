BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL,
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 001

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
    id VARCHAR(36) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password TEXT NOT NULL,
    role VARCHAR(20) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (email)
);

CREATE TABLE sessions (
    token_hash VARCHAR(64) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (token_hash),
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE settings (
    id SERIAL NOT NULL,
    value JSON NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE templates (
    id VARCHAR(36) NOT NULL,
    name VARCHAR(160) NOT NULL,
    prompt TEXT NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE meetings (
    id VARCHAR(36) NOT NULL,
    owner_id VARCHAR(36) NOT NULL,
    title VARCHAR(240) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consent_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consent_text TEXT NOT NULL,
    filename VARCHAR(260) NOT NULL,
    status VARCHAR(30) NOT NULL,
    progress INTEGER NOT NULL,
    error TEXT,
    duration FLOAT NOT NULL,
    language VARCHAR(30),
    summary JSON NOT NULL,
    speakers JSON NOT NULL,
    processing_config JSON NOT NULL,
    template_prompt TEXT NOT NULL,
    attempts INTEGER NOT NULL,
    lease_until TIMESTAMP WITH TIME ZONE,
    deleted BOOLEAN NOT NULL,
    revision INTEGER NOT NULL,
    summary_stale BOOLEAN NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(owner_id) REFERENCES users (id)
);

CREATE INDEX ix_meetings_owner_id ON meetings (owner_id);

CREATE INDEX ix_meetings_status ON meetings (status);

CREATE TABLE segments (
    id VARCHAR(36) NOT NULL,
    meeting_id VARCHAR(36) NOT NULL,
    ordinal INTEGER NOT NULL,
    start FLOAT NOT NULL,
    "end" FLOAT NOT NULL,
    text TEXT NOT NULL,
    speaker VARCHAR(80) NOT NULL,
    embedding VECTOR,
    embedding_model VARCHAR(120),
    PRIMARY KEY (id),
    FOREIGN KEY(meeting_id) REFERENCES meetings (id) ON DELETE CASCADE
);

CREATE INDEX ix_segments_meeting_id ON segments (meeting_id);

CREATE TABLE actions (
    id VARCHAR(36) NOT NULL,
    meeting_id VARCHAR(36) NOT NULL,
    text TEXT NOT NULL,
    owner VARCHAR(240) NOT NULL,
    deadline VARCHAR(240) NOT NULL,
    segment_id VARCHAR(36) NOT NULL,
    quote TEXT NOT NULL,
    completed BOOLEAN NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY(meeting_id) REFERENCES meetings (id) ON DELETE CASCADE,
    FOREIGN KEY(segment_id) REFERENCES segments (id) ON DELETE CASCADE
);

CREATE INDEX ix_actions_meeting_id ON actions (meeting_id);

INSERT INTO alembic_version (version_num) VALUES ('001') RETURNING alembic_version.version_num;

-- Running upgrade 001 -> 002

ALTER TABLE meetings ADD COLUMN capture_metadata JSON DEFAULT '{}' NOT NULL;

ALTER TABLE meetings ALTER COLUMN capture_metadata DROP DEFAULT;

UPDATE alembic_version SET version_num='002' WHERE alembic_version.version_num = '001';

COMMIT;
