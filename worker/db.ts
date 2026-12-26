export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<{
    success: boolean;
    results?: T[];
    meta?: { changes?: number };
  }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  password_salt: string;
  created_at: number;
  github_id?: number | null;
  github_login?: string | null;
  avatar_url?: string | null;
}

export interface CreateGithubUserInput {
  id: string;
  username: string;
  githubId: number;
  githubLogin: string;
  avatarUrl: string | null;
  nowMs: number;
}

export interface SessionJoinRow {
  token_hash: string;
  user_id: string;
  username: string;
  expires_at: number;
  github_login?: string | null;
  avatar_url?: string | null;
}

export interface PlayerStateRow {
  user_id: string;
  state_json: string;
  updated_at: number;
}

export async function findUserByUsername(
  db: D1DatabaseLike,
  username: string,
): Promise<UserRow | null> {
  return db
    .prepare(
      'SELECT id, username, password_hash, password_salt, created_at, github_id, github_login, avatar_url FROM users WHERE username = ?1',
    )
    .bind(username)
    .first<UserRow>();
}

export async function findUserByGithubId(
  db: D1DatabaseLike,
  githubId: number,
): Promise<UserRow | null> {
  return db
    .prepare(
      'SELECT id, username, password_hash, password_salt, created_at, github_id, github_login, avatar_url FROM users WHERE github_id = ?1',
    )
    .bind(githubId)
    .first<UserRow>();
}

export async function createUser(db: D1DatabaseLike, user: UserRow): Promise<void> {
  await db
    .prepare(
      'INSERT INTO users (id, username, password_hash, password_salt, created_at) VALUES (?1, ?2, ?3, ?4, ?5)',
    )
    .bind(
      user.id,
      user.username,
      user.password_hash,
      user.password_salt,
      user.created_at,
    )
    .run();
}

export async function createGithubUser(
  db: D1DatabaseLike,
  input: CreateGithubUserInput,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (id, username, password_hash, password_salt, created_at, github_id, github_login, avatar_url)
       VALUES (?1, ?2, '', '', ?3, ?4, ?5, ?6)`,
    )
    .bind(
      input.id,
      input.username,
      input.nowMs,
      input.githubId,
      input.githubLogin,
      input.avatarUrl,
    )
    .run();
}

export async function countUsers(db: D1DatabaseLike): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS count FROM users')
    .first<{ count: number }>();
  return typeof row?.count === 'number' && Number.isFinite(row.count) ? row.count : 0;
}

export async function deleteUserById(
  db: D1DatabaseLike,
  userId: string,
): Promise<void> {
  await db.prepare('DELETE FROM users WHERE id = ?1').bind(userId).run();
}

export async function createSession(
  db: D1DatabaseLike,
  tokenHash: string,
  userId: string,
  expiresAt: number,
  createdAt: number,
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)',
    )
    .bind(tokenHash, userId, expiresAt, createdAt)
    .run();
}

export async function findValidSession(
  db: D1DatabaseLike,
  tokenHash: string,
  nowMs: number,
): Promise<SessionJoinRow | null> {
  return db
    .prepare(
      `SELECT s.token_hash, s.user_id, u.username, u.github_login, u.avatar_url, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(tokenHash, nowMs)
    .first<SessionJoinRow>();
}

export async function deleteSession(
  db: D1DatabaseLike,
  tokenHash: string,
): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(tokenHash).run();
}

export async function deleteSessionsByUserId(
  db: D1DatabaseLike,
  userId: string,
): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(userId).run();
}

const CREATE_SNAPSHOTS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS player_state_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  state_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`;

export async function ensureSnapshotsTable(db: D1DatabaseLike): Promise<void> {
  try {
    await db.prepare(CREATE_SNAPSHOTS_TABLE_SQL).run();
  } catch {
    // Lightweight mock DBs or read-only replicas may ignore DDL
  }
}

export async function getLatestSnapshotTime(
  db: D1DatabaseLike,
  userId: string,
): Promise<number> {
  try {
    await ensureSnapshotsTable(db);
    const row = await db
      .prepare(
        'SELECT created_at FROM player_state_snapshots WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 1',
      )
      .bind(userId)
      .first<{ created_at?: number }>();
    return typeof row?.created_at === 'number' && Number.isFinite(row.created_at)
      ? row.created_at
      : 0;
  } catch {
    return 0;
  }
}

export async function savePlayerSnapshot(
  db: D1DatabaseLike,
  userId: string,
  reason: string,
  stateJson: string,
  nowMs: number,
  maxKeep = 5,
): Promise<void> {
  try {
    await ensureSnapshotsTable(db);
    const id = `${userId}:${nowMs}:${crypto.randomUUID().slice(0, 8)}`;
    await db
      .prepare(
        `INSERT INTO player_state_snapshots (id, user_id, reason, state_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`,
      )
      .bind(id, userId, reason.slice(0, 64), stateJson, nowMs)
      .run();
    await db
      .prepare(
        `DELETE FROM player_state_snapshots
         WHERE user_id = ?1
           AND id NOT IN (
             SELECT id FROM player_state_snapshots
             WHERE user_id = ?1
             ORDER BY created_at DESC
             LIMIT ?2
           )`,
      )
      .bind(userId, Math.max(1, Math.floor(maxKeep)))
      .run();
  } catch {
    // Snapshot writes are best-effort safety nets and must never break primary saves
  }
}

export async function getPlayerStateRow(
  db: D1DatabaseLike,
  userId: string,
): Promise<PlayerStateRow | null> {
  return db
    .prepare(
      'SELECT user_id, state_json, updated_at FROM player_states WHERE user_id = ?1',
    )
    .bind(userId)
    .first<PlayerStateRow>();
}

export async function getPlayerStateJson(
  db: D1DatabaseLike,
  userId: string,
): Promise<string | null> {
  const row = await getPlayerStateRow(db, userId);
  return row ? row.state_json : null;
}

export async function insertPlayerStateJsonIfAbsent(
  db: D1DatabaseLike,
  userId: string,
  stateJson: string,
  updatedAt: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO player_states (user_id, state_json, updated_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(user_id) DO NOTHING`,
    )
    .bind(userId, stateJson, updatedAt)
    .run();
}

export async function upsertPlayerStateJson(
  db: D1DatabaseLike,
  userId: string,
  stateJson: string,
  updatedAt: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO player_states (user_id, state_json, updated_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(user_id) DO UPDATE SET
         state_json = excluded.state_json,
         updated_at = excluded.updated_at`,
    )
    .bind(userId, stateJson, updatedAt)
    .run();
}

export async function upsertPlayerStateJsonIfUnchanged(
  db: D1DatabaseLike,
  userId: string,
  stateJson: string,
  updatedAt: number,
  expectedUpdatedAt: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE player_states
       SET state_json = ?2, updated_at = ?3
       WHERE user_id = ?1 AND updated_at = ?4`,
    )
    .bind(userId, stateJson, updatedAt, expectedUpdatedAt)
    .run();
  if (result.meta && typeof result.meta.changes === 'number') {
    return result.meta.changes > 0;
  }
  return result.success;
}
