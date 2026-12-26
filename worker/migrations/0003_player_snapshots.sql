-- SM.Old.Lobby — Automatic player state backup snapshots (D1 SQLite Free Tier)
-- Stores rolling snapshots (up to 5 per user) created periodically and on high-value shop purchases.

CREATE TABLE IF NOT EXISTS player_state_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  state_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshots_user_created
  ON player_state_snapshots(user_id, created_at DESC);
