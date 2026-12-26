import { describe, expect, it } from 'vitest';
import { createDefaultPlayerState } from '../../src/persistence';
import type { PlayerState } from '../../src/types/contracts';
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
          } else if (query.startsWith('DELETE FROM users')) {
            users.delete(String(args[0]));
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

  it('registers with clean state, logs in, saves/loads legitimate progression, and logs out via D1', async () => {
    const env: WorkerEnv = { DB: createInMemoryD1() };
    const t0 = 1_700_000_000_000;
    const tamperedGuestState = createDefaultPlayerState('guest-1', 'ZezimaLobby', t0);
    tamperedGuestState.loadout.armorTrim = 'dragon';
    tamperedGuestState.inventory.yew_logs = {
      itemId: 'yew_logs',
      noted: true,
      quantity: 999_999,
      totalAcquisitionMs: 0,
      lastUnitAcquisitionMs: 0,
      firstAcquiredAt: t0,
      lastAcquiredAt: t0,
    };

    // 1. Register: server ignores tampered guest items/XP and initializes clean D1 state
    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'ZezimaLobby',
          password: 'password123',
          initialState: tamperedGuestState,
        }),
      }),
      env,
      t0,
    );
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as {
      user: { id: string; username: string };
      token: string;
      state: PlayerState;
    };
    expect(regData.user.username).toBe('ZezimaLobby');
    expect(regData.token).toHaveLength(64);
    expect(regData.state.inventory).toEqual({});
    expect(regData.state.loadout.armorTrim).toBe('dragon');

    // 2. Duplicate username rejected
    const dupRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'zezimalobby', password: 'password123' }),
      }),
      env,
      t0 + 100,
    );
    expect(dupRes.status).toBe(409);

    // 3. Load clean player state via Bearer token
    const loadRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
      t0 + 200,
    );
    expect(loadRes.status).toBe(200);
    const loadData = (await loadRes.json()) as { state: PlayerState };
    expect(loadData.state.inventory).toEqual({});

    // 4. Logout invalidates token
    const logoutRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
      t0 + 300,
    );
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
      t0 + 400,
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
      t0 + 500,
    );
    expect(badLogin.status).toBe(401);

    const goodLogin = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'ZezimaLobby', password: 'password123' }),
      }),
      env,
      t0 + 600,
    );
    expect(goodLogin.status).toBe(200);
    const loginData = (await goodLogin.json()) as { token: string };

    // 6. Save legitimate gameplay progression (2 yew_logs earned over 7.2s)
    const nextState: PlayerState = {
      ...loadData.state,
      loadout: {
        ...loadData.state.loadout,
        armorTrim: 'saradomin',
        bodyType: 'female',
        hairColor: '#eab308',
      },
      skills: {
        ...loadData.state.skills,
        woodcutting: { skill: 'woodcutting', level: 4, xp: 350 },
      },
      inventory: {
        yew_logs: {
          itemId: 'yew_logs',
          noted: true,
          quantity: 2,
          totalAcquisitionMs: 7200,
          lastUnitAcquisitionMs: 3600,
          firstAcquiredAt: t0 + 3600,
          lastAcquiredAt: t0 + 7200,
        },
      },
    };
    const putRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginData.token}`,
        },
        body: JSON.stringify({ state: nextState }),
      }),
      env,
      t0 + 7500,
    );
    expect(putRes.status).toBe(200);

    const reloadedRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${loginData.token}` },
      }),
      env,
      t0 + 8000,
    );
    const reloadedData = (await reloadedRes.json()) as { state: PlayerState };
    expect(reloadedData.state.inventory.yew_logs?.quantity).toBe(2);
    expect(reloadedData.state.skills.woodcutting.xp).toBe(350);
    expect(reloadedData.state.loadout.bodyType).toBe('female');
    expect(reloadedData.state.loadout.hairColor).toBe('#eab308');
  });

  it('prevents cross-account item theft/modification and rejects malicious item/XP tampering (sad path)', async () => {
    const env: WorkerEnv = { DB: createInMemoryD1() };
    const t0 = 1_700_000_000_000;

    // Register User A and earn 1 yew_log legitimately
    const regA = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'VictimPlayer', password: 'password123' }),
      }),
      env,
      t0,
    );
    const dataA = (await regA.json()) as {
      user: { id: string };
      token: string;
      state: PlayerState;
    };

    const validAState: PlayerState = {
      ...dataA.state,
      skills: {
        ...dataA.state.skills,
        woodcutting: { skill: 'woodcutting', level: 3, xp: 175 },
      },
      inventory: {
        yew_logs: {
          itemId: 'yew_logs',
          noted: true,
          quantity: 1,
          totalAcquisitionMs: 3600,
          lastUnitAcquisitionMs: 3600,
          firstAcquiredAt: t0 + 3600,
          lastAcquiredAt: t0 + 3600,
        },
      },
    };
    await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataA.token}`,
        },
        body: JSON.stringify({ state: validAState }),
      }),
      env,
      t0 + 4000,
    );

    // Register User B (attacker)
    const regB = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'AttackerPlayer', password: 'password123' }),
      }),
      env,
      t0 + 4500,
    );
    const dataB = (await regB.json()) as {
      user: { id: string };
      token: string;
      state: PlayerState;
    };

    // Attack 1: Attacker tries to overwrite Victim's state by spoofing state.id = Victim's id
    const spoofIdState: PlayerState = {
      ...dataB.state,
      id: dataA.user.id,
      loadout: { ...dataB.state.loadout, armorTrim: 'guthix' },
    };
    await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({ state: spoofIdState }),
      }),
      env,
      t0 + 5000,
    );

    // Verify Victim's items are completely untouched
    const checkVictim = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${dataA.token}` },
      }),
      env,
      t0 + 5100,
    );
    const victimLoaded = (await checkVictim.json()) as { state: PlayerState };
    expect(victimLoaded.state.inventory.yew_logs?.quantity).toBe(1);

    // Attack 2: Attacker tries to inject 500 runite_ore in 1 second
    const massInject: PlayerState = {
      ...dataB.state,
      inventory: {
        runite_ore: {
          itemId: 'runite_ore',
          noted: true,
          quantity: 500,
          totalAcquisitionMs: 500 * 3600,
          lastUnitAcquisitionMs: 3600,
          firstAcquiredAt: t0,
          lastAcquiredAt: t0 + 6000,
        },
      },
    };
    const injectRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({ state: massInject }),
      }),
      env,
      t0 + 6000,
    );
    expect(injectRes.status).toBe(400);

    // Attack 3: Attacker tries to inject 1 item with 0 acquisition time
    const zeroTimeInject: PlayerState = {
      ...dataB.state,
      inventory: {
        yew_logs: {
          itemId: 'yew_logs',
          noted: true,
          quantity: 1,
          totalAcquisitionMs: 0,
          lastUnitAcquisitionMs: 0,
          firstAcquiredAt: t0,
          lastAcquiredAt: t0 + 6500,
        },
      },
    };
    const zeroTimeRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({ state: zeroTimeInject }),
      }),
      env,
      t0 + 6500,
    );
    expect(zeroTimeRes.status).toBe(400);

    // Attack 4: Attacker tries unknown item ID, noted: false, or combatLevel !== 3
    const badItemRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({
          state: {
            ...dataB.state,
            inventory: {
              partyhat: {
                itemId: 'partyhat',
                noted: true,
                quantity: 1,
                totalAcquisitionMs: 3600,
                lastUnitAcquisitionMs: 3600,
                firstAcquiredAt: t0,
                lastAcquiredAt: t0 + 7000,
              },
            },
          },
        }),
      }),
      env,
      t0 + 7000,
    );
    expect(badItemRes.status).toBe(400);

    // Attack 5: Firemaking XP without any yew_logs or woodcutting XP -> 400
    const fmNoLogsRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({
          state: {
            ...dataB.state,
            skills: {
              ...dataB.state.skills,
              firemaking: { skill: 'firemaking', level: 3, xp: 202.5 },
            },
          },
        }),
      }),
      env,
      t0 + 10_000,
    );
    expect(fmNoLogsRes.status).toBe(400);

    // Attack 6: Exhausting grace budget at elapsedMs=0 blocks immediate second burst -> 400
    const burst1Res = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({
          state: {
            ...dataB.state,
            skills: {
              ...dataB.state.skills,
              woodcutting: { skill: 'woodcutting', level: 4, xp: 350 },
            },
            inventory: {
              yew_logs: {
                itemId: 'yew_logs',
                noted: true,
                quantity: 2,
                totalAcquisitionMs: 7200,
                lastUnitAcquisitionMs: 3600,
                firstAcquiredAt: t0 + 10_000,
                lastAcquiredAt: t0 + 10_000,
              },
            },
          },
        }),
      }),
      env,
      t0 + 5100,
    );
    expect(burst1Res.status).toBe(200);

    // Immediate second burst at same timestamp (elapsedMs = 0) exceeds remaining budget
    const burst2Res = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${dataB.token}`,
        },
        body: JSON.stringify({
          state: {
            ...dataB.state,
            skills: {
              ...dataB.state.skills,
              woodcutting: { skill: 'woodcutting', level: 6, xp: 700 },
            },
            inventory: {
              yew_logs: {
                itemId: 'yew_logs',
                noted: true,
                quantity: 4,
                totalAcquisitionMs: 14400,
                lastUnitAcquisitionMs: 3600,
                firstAcquiredAt: t0 + 5100,
                lastAcquiredAt: t0 + 5100,
              },
            },
          },
        }),
      }),
      env,
      t0 + 5100,
    );
    expect(burst2Res.status).toBe(400);

    // Verify Attacker still only has the 2 yew_logs from burst1
    const checkAttacker = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${dataB.token}` },
      }),
      env,
      t0 + 5200,
    );
    const attackerLoaded = (await checkAttacker.json()) as { state: PlayerState };
    expect(attackerLoaded.state.inventory.yew_logs?.quantity).toBe(2);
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

    // 4. Register valid user, then test bad PUT, 404, and expired session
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
