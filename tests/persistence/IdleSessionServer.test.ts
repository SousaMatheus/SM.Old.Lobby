import { describe, expect, it, vi } from 'vitest';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../worker/db';
import { SESSION_IDLE_LIMIT_MS } from '../../worker/db';
import { handleApiRequest, type WorkerEnv } from '../../worker/index';
import {
  LobbyRoom,
  WS_CLOSE_SESSION_IDLE,
  type DurableObjectStateLike,
  type HibernatableWebSocketLike,
} from '../../worker/lobbyRoom';
import { IDLE_WARNING_MS, IdleSession } from '../../src/idleSession';

interface MemUser {
  id: string;
  username: string;
  password_hash: string;
  password_salt: string;
  created_at: number;
}

interface MemSession {
  token_hash: string;
  user_id: string;
  expires_at: number;
  created_at: number;
  last_activity_at: number | null;
}

interface MemState {
  user_id: string;
  state_json: string;
  updated_at: number;
}

function createActivityAwareD1(): {
  db: D1DatabaseLike;
  sessions: Map<string, MemSession>;
} {
  const users = new Map<string, MemUser>();
  const sessions = new Map<string, MemSession>();
  const states = new Map<string, MemState>();

  const db: D1DatabaseLike = {
    prepare(query: string): D1PreparedStatementLike {
      let args: unknown[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          args = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          if (query.includes('FROM users WHERE username')) {
            const target = String(args[0]).toLowerCase();
            for (const u of users.values()) {
              if (u.username.toLowerCase() === target) return u as unknown as T;
            }
            return null;
          }
          if (query.includes('FROM sessions s')) {
            const tokenHash = String(args[0]);
            const nowMs = Number(args[1]);
            const s = sessions.get(tokenHash);
            if (!s || s.expires_at <= nowMs) return null;
            const u = users.get(s.user_id);
            if (!u) return null;
            return { ...s, username: u.username } as unknown as T;
          }
          if (query.includes('FROM player_states')) {
            return (states.get(String(args[0])) ?? null) as unknown as T;
          }
          return null;
        },
        async run() {
          if (query.startsWith('INSERT INTO users')) {
            users.set(String(args[0]), {
              id: String(args[0]),
              username: String(args[1]),
              password_hash: String(args[2]),
              password_salt: String(args[3]),
              created_at: Number(args[4]),
            });
          } else if (query.startsWith('INSERT INTO sessions')) {
            sessions.set(String(args[0]), {
              token_hash: String(args[0]),
              user_id: String(args[1]),
              expires_at: Number(args[2]),
              created_at: Number(args[3]),
              last_activity_at:
                typeof args[4] === 'number' ? Number(args[4]) : Number(args[3]),
            });
          } else if (query.startsWith('UPDATE sessions SET last_activity_at')) {
            const s = sessions.get(String(args[0]));
            if (s) {
              s.last_activity_at = Number(args[1]);
            }
          } else if (query.startsWith('DELETE FROM sessions WHERE user_id')) {
            const uid = String(args[0]);
            for (const [k, s] of sessions.entries()) {
              if (s.user_id === uid) sessions.delete(k);
            }
          } else if (query.startsWith('DELETE FROM sessions')) {
            sessions.delete(String(args[0]));
          } else if (query.startsWith('INSERT INTO player_states')) {
            const userId = String(args[0]);
            if (query.includes('DO NOTHING') && states.has(userId)) {
              return { success: true, meta: { changes: 0 } };
            }
            states.set(userId, {
              user_id: userId,
              state_json: String(args[1]),
              updated_at: Number(args[2]),
            });
          } else if (query.startsWith('UPDATE player_states')) {
            const userId = String(args[0]);
            const existing = states.get(userId);
            if (existing && existing.updated_at === Number(args[3])) {
              states.set(userId, {
                user_id: userId,
                state_json: String(args[1]),
                updated_at: Number(args[2]),
              });
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };

  return { db, sessions };
}

function createFakeSocket(initialAttachment: unknown = null) {
  let attachment = initialAttachment;
  const sent: string[] = [];
  const closed: Array<{ code?: number; reason?: string }> = [];
  const ws: HibernatableWebSocketLike = {
    send: (m: string) => sent.push(m),
    close: (code?: number, reason?: string) => closed.push({ code, reason }),
    serializeAttachment: (v: unknown) => {
      attachment = v;
    },
    deserializeAttachment: () => attachment,
  };
  return { ws, sent, closed, getAttachment: () => attachment };
}

describe('Authoritative Server Idle Session (35 minutes)', () => {
  it('enforces exact 35m boundary (34m59.999s valid, 35m00s & 35m01s expired) and refreshes on POST /api/session/activity', async () => {
    const { db } = createActivityAwareD1();
    const env: WorkerEnv = { DB: db };
    const t0 = 1_750_000_000_000;

    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'IdleTester', password: 'password123' }),
      }),
      env,
      t0,
    );
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as { token: string; idleExpiresAt: number };
    expect(regBody.idleExpiresAt).toBe(t0 + SESSION_IDLE_LIMIT_MS);
    const authHeader = { Authorization: `Bearer ${regBody.token}` };

    // 34m59.999s -> still active
    const justBefore = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/me', { headers: authHeader }),
      env,
      t0 + SESSION_IDLE_LIMIT_MS - 1,
    );
    expect(justBefore.status).toBe(200);

    // Valid interaction at 34m -> resets idle clock
    const t34 = t0 + IDLE_WARNING_MS;
    const actRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/session/activity', {
        method: 'POST',
        headers: authHeader,
      }),
      env,
      t34,
    );
    expect(actRes.status).toBe(200);
    const actBody = (await actRes.json()) as { idleExpiresAt: number };
    expect(actBody.idleExpiresAt).toBe(t34 + SESSION_IDLE_LIMIT_MS);

    // Original t0 + 35m is now valid because user interacted at t34
    const afterRefresh = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        headers: authHeader,
      }),
      env,
      t0 + SESSION_IDLE_LIMIT_MS,
    );
    expect(afterRefresh.status).toBe(200);

    // Exact t34 + 35m00s -> expired & session deleted
    const atExactLimit = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        headers: authHeader,
      }),
      env,
      t34 + SESSION_IDLE_LIMIT_MS,
    );
    expect(atExactLimit.status).toBe(401);
    const errBody = (await atExactLimit.json()) as { code?: string };
    expect(errBody.code).toBe('session_idle_expired');

    // Subsequent call at t34 + 35m01s -> rejected
    const afterLimit = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/me', { headers: authHeader }),
      env,
      t34 + SESSION_IDLE_LIMIT_MS + 1000,
    );
    expect(afterLimit.status).toBe(401);
  });

  it('expires suspended tab after 50 minutes without trusting client state', async () => {
    const { db } = createActivityAwareD1();
    const env: WorkerEnv = { DB: db };
    const t0 = 1_750_000_000_000;

    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'SleepTab', password: 'password123' }),
      }),
      env,
      t0,
    );
    const { token } = (await regRes.json()) as { token: string };

    const res50 = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      t0 + 50 * 60_000,
    );
    expect(res50.status).toBe(401);
    expect(((await res50.json()) as { code?: string }).code).toBe(
      'session_idle_expired',
    );
  });

  it('LobbyRoom expires idle WebSocket via alarm without extending on ping/state_update, and scopes logout kick by tokenHash', async () => {
    vi.useFakeTimers();
    const t0 = 1_750_000_000_000;
    vi.setSystemTime(t0);

    const sockets: HibernatableWebSocketLike[] = [];
    const store = new Map<string, unknown>();
    let scheduledAlarm: number | null = null;
    const ctx: DurableObjectStateLike = {
      acceptWebSocket: (ws) => sockets.push(ws),
      getWebSockets: () => sockets,
      storage: {
        get: async <T = unknown>(k: string) => store.get(k) as T | undefined,
        put: async (k: string, v: unknown) => {
          store.set(k, v);
        },
        setAlarm: async (ts: number) => {
          scheduledAlarm = ts;
        },
      },
    };
    const room = new LobbyRoom(ctx);

    const s1 = createFakeSocket({
      authUserId: 'u1',
      authUsername: 'Alpha',
      sessionTokenHash: 'hash-old',
      lastActivityAt: t0,
      idleExpiresAt: t0 + SESSION_IDLE_LIMIT_MS,
    });
    sockets.push(s1.ws);

    // Join
    await room.webSocketMessage(
      s1.ws,
      JSON.stringify({
        type: 'join',
        player: {
          id: 'u1',
          combatLevel: 3,
          loadout: {
            username: 'Alpha',
            armorTrim: 'none',
            amulet: 'none',
            cape: 'none',
            heldTool: 'bronze_axe',
          },
          position: { x: 0, y: 0, z: 4, rotationY: 0 },
          activeAction: { type: 'woodcutting', startedAt: t0, elapsedSkillMs: 0 },
          lastSeenAt: t0,
        },
      }),
    );
    expect(scheduledAlarm).toBe(t0 + SESSION_IDLE_LIMIT_MS);

    // Ping & auto-gathering state_update at 34m must NOT extend idleExpiresAt
    vi.setSystemTime(t0 + 34 * 60_000);
    await room.webSocketMessage(
      s1.ws,
      JSON.stringify({ type: 'ping', clientNowMs: Date.now() }),
    );
    await room.webSocketMessage(
      s1.ws,
      JSON.stringify({
        type: 'state_update',
        position: { x: 0, y: 0, z: 4, rotationY: 0 },
        activeAction: { type: 'woodcutting', startedAt: t0, elapsedSkillMs: 2_040_000 },
        loadout: {
          username: 'Alpha',
          armorTrim: 'none',
          amulet: 'none',
          cape: 'none',
          heldTool: 'bronze_axe',
        },
      }),
    );

    // Alarm fires at exact 35m -> socket closed with WS_CLOSE_SESSION_IDLE (4010)
    vi.setSystemTime(t0 + SESSION_IDLE_LIMIT_MS);
    await room.alarm();
    expect(s1.closed).toHaveLength(1);
    expect(s1.closed[0].code).toBe(WS_CLOSE_SESSION_IDLE);
    expect(s1.sent.some((m) => m.includes('session_idle_expired'))).toBe(true);

    // Verify tokenHash-scoped kick does not kick a newer session of the same user
    const sNew = createFakeSocket({
      authUserId: 'u1',
      authUsername: 'Alpha',
      sessionTokenHash: 'hash-new',
      lastActivityAt: Date.now(),
      idleExpiresAt: Date.now() + SESSION_IDLE_LIMIT_MS,
    });
    sockets.length = 0;
    sockets.push(sNew.ws);
    const kickRes = await room.fetch(
      new Request('https://lobby.internal/internal/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'u1',
          reason: 'Old session logout',
          tokenHash: 'hash-old',
        }),
      }),
    );
    expect(((await kickRes.json()) as { kicked: number }).kicked).toBe(0);
    expect(sNew.closed).toHaveLength(0);

    vi.useRealTimers();
  });

  it('triggers 34-minute warning before 35-minute expiry in client IdleSession', () => {
    const idle = new IdleSession();
    const t0 = 10_000;
    idle.start('u-warn', t0);
    expect(idle.warningDue(t0 + IDLE_WARNING_MS - 1)).toBe(false);
    expect(idle.warningDue(t0 + IDLE_WARNING_MS)).toBe(true);
    expect(idle.expired(t0 + IDLE_WARNING_MS)).toBe(false);
    idle.touch(t0 + IDLE_WARNING_MS + 5000);
    expect(idle.warningDue(t0 + IDLE_WARNING_MS + 5000)).toBe(false);
    expect(idle.expired(t0 + IDLE_WARNING_MS + 5000 + SESSION_IDLE_LIMIT_MS)).toBe(
      true,
    );
  });
});
