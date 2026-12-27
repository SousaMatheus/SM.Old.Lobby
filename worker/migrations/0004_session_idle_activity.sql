-- SM.Old.Lobby — Authoritative 35-minute idle session tracking (D1 SQLite Free Tier)
-- Additive migration: records last verified human interaction timestamp per session.
-- Existing sessions without last_activity_at fall back to created_at once.

ALTER TABLE sessions ADD COLUMN last_activity_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_sessions_last_activity ON sessions(last_activity_at);
