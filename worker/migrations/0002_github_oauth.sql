-- SM.Old.Lobby — Add GitHub OAuth Device Flow columns to users table
-- Existing player_states remains keyed by user_id (zero data loss for items, skills, and loadout).

ALTER TABLE users ADD COLUMN github_id INTEGER;
ALTER TABLE users ADD COLUMN github_login TEXT;
ALTER TABLE users ADD COLUMN avatar_url TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_github_id
  ON users(github_id)
  WHERE github_id IS NOT NULL;
