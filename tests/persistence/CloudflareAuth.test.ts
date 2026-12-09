import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../worker/auth';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../worker/db';
import { handleApiRequest, type WorkerEnv } from '../../worker/index';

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
}

interface MemState {
  user_id: string;
  state_json: string;
  updated_at: number;
}

function createInMemoryD1(): D1DatabaseLike {
  const users = new Map<string, MemUser>();
  const sessions = new Map<string, MemSession>();
  const states = new Map<string, MemState>();

  return {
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
              if (u.username.toLowerCase() === target) {
                return u as unknown as T;
              }
            }
            return null;
          }
          if (query.includes('FROM users WHERE id')) {
            return (users.get(String(args[0])) ?? null) as unknown as T;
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
            });
          } else if (query.startsWith('DELETE FROM sessions')) {
            sessions.delete(String(args[0]));
          } else if (query.startsWith('INSERT INTO player_states')) {
            states.set(String(args[0]), {
              user_id: String(args[0]),
              state_json: String(args[1]),
              updated_at: Number(args[2]),
            });
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

describe('Cloudflare Worker Auth & D1 Persistence', () => {
  it('hashes and verifies passwords with PBKDF2-SHA256', async () => {
    const hash = await hashPassword(
      'hunter2secure',
      '0123456789abcdef0123456789abcdef',
    );
    expect(hash).toHaveLength(64);
    expect(
      await verifyPassword('hunter2secure', '0123456789abcdef0123456789abcdef', hash),
    ).toBe(true);
    expect(
      await verifyPassword('wrongpass', '0123456789abcdef0123456789abcdef', hash),
    ).toBe(false);
  });

  it('registers, migrates guest state, logs in, saves/loads state, and logs out via D1', async () => {
    const env: WorkerEnv = { DB: createInMemoryD1() };
    const guestState = {
      id: 'guest-1',
      combatLevel: 3,
      loadout: { username: 'ZezimaLobby', armorTrim: 'dragon' },
      inventory: {
        yew_logs: {
          itemId: 'yew_logs',
          noted: true,
          quantity: 12,
          totalAcquisitionMs: 43200,
        },
      },
    };

    // 1. Register with guest state migration
    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'ZezimaLobby',
          password: 'password123',
          initialState: guestState,
        }),
      }),
      env,
    );
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as {
      user: { id: string; username: string };
      token: string;
    };
    expect(regData.user.username).toBe('ZezimaLobby');
    expect(regData.token).toHaveLength(64);

    // 2. Duplicate username rejected
    const dupRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'zezimalobby', password: 'password123' }),
      }),
      env,
    );
    expect(dupRes.status).toBe(409);

    // 3. Load migrated player state via Bearer token
    const loadRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
    );
    expect(loadRes.status).toBe(200);
    const loadData = (await loadRes.json()) as { state: typeof guestState };
    expect(loadData.state.inventory.yew_logs.quantity).toBe(12);

    // 4. Logout invalidates token
    const logoutRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
    );
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
    );
    expect(meAfterLogout.status).toBe(401);

    // 5. Login succeeds with correct password and fails with wrong password
    const badLogin = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'ZezimaLobby', password: 'nope' }),
      }),
      env,
    );
    expect(badLogin.status).toBe(401);

    const goodLogin = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'ZezimaLobby', password: 'password123' }),
      }),
      env,
    );
    expect(goodLogin.status).toBe(200);
    const loginData = (await goodLogin.json()) as { token: string };

    // 6. Save updated player state
    const putRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginData.token}`,
        },
        body: JSON.stringify({
          state: {
            ...guestState,
            loadout: { username: 'ZezimaLobby', armorTrim: 'saradomin' },
          },
        }),
      }),
      env,
    );
    expect(putRes.status).toBe(200);
  });

  it('rejects unauthenticated requests, expired sessions, invalid credentials, and malformed payloads (sad path)', async () => {
    const env: WorkerEnv = { DB: createInMemoryD1() };

    // 1. Unauthenticated access to protected routes
    for (const [method, path] of [
      ['GET', '/api/auth/me'],
      ['GET', '/api/player/state'],
      ['PUT', '/api/player/state'],
    ] as const) {
      const res = await handleApiRequest(
        new Request(`https://lobby.workers.dev${path}`, { method }),
        env,
      );
      expect(res.status).toBe(401);
    }

    // 2. Invalid registration credentials
    const shortUser = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'ab', password: 'password123' }),
      }),
      env,
    );
    expect(shortUser.status).toBe(400);

    const invalidChars = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'bad@user!', password: 'password123' }),
      }),
      env,
    );
    expect(invalidChars.status).toBe(400);

    const shortPass = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'ValidUser', password: '123' }),
      }),
      env,
    );
    expect(shortPass.status).toBe(400);

    // 3. Malformed JSON bodies
    const badRegJson = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{broken',
      }),
      env,
    );
    expect(badRegJson.status).toBe(400);

    const badLoginJson = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{broken',
      }),
      env,
    );
    expect(badLoginJson.status).toBe(400);

    // 4. Register valid user without initialState, then test empty state, bad PUT, and expired session
    const t0 = 1_700_000_000_000;
    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'EmptyStateUser', password: 'password123' }),
      }),
      env,
      t0,
    );
    expect(regRes.status).toBe(201);
    const { token } = (await regRes.json()) as { token: string };

    // No saved state yet -> { state: null }
    const emptyStateRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      t0 + 1000,
    );
    expect(emptyStateRes.status).toBe(200);
    expect(await emptyStateRes.json()).toEqual({ state: null });

    // Missing/non-object state in PUT -> 400
    const badPut = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ state: 'not-an-object' }),
      }),
      env,
      t0 + 1000,
    );
    expect(badPut.status).toBe(400);

    // Unknown authenticated route -> 404
    const notFoundRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/unknown/route', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      t0 + 1000,
    );
    expect(notFoundRes.status).toBe(404);

    // Expired session (> 30 days later) -> 401
    const expiredRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      t0 + 1000 * 60 * 60 * 24 * 31,
    );
    expect(expiredRes.status).toBe(401);
  });
});
