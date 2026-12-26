import { describe, expect, it } from 'vitest';
import { createDefaultPlayerState } from '../../src/persistence';
import { xpForLevel } from '../../src/engine/xpTable';
import { CURRENT_ECONOMY_VERSION, type PlayerState } from '../../src/types/contracts';
import { hashPassword, verifyPassword } from '../../worker/auth';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../worker/db';
import {
  handleApiRequest,
  resetAuthRateLimiterForTests,
  type WorkerEnv,
} from '../../worker/index';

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

interface MemSnapshot {
  id: string;
  user_id: string;
  reason: string;
  state_json: string;
  created_at: number;
}

function createInMemoryD1(): {
  db: D1DatabaseLike;
  snapshots: MemSnapshot[];
  setRawState: (userId: string, state: PlayerState, updatedAt: number) => void;
} {
  const users = new Map<string, MemUser>();
  const sessions = new Map<string, MemSession>();
  const states = new Map<string, MemState>();
  const snapshots: MemSnapshot[] = [];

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
          } else if (query.startsWith('DELETE FROM sessions WHERE user_id')) {
            const targetUserId = String(args[0]);
            for (const [k, s] of sessions.entries()) {
              if (s.user_id === targetUserId) {
                sessions.delete(k);
              }
            }
          } else if (query.startsWith('DELETE FROM sessions')) {
            sessions.delete(String(args[0]));
          } else if (query.startsWith('INSERT INTO player_state_snapshots')) {
            snapshots.push({
              id: String(args[0]),
              user_id: String(args[1]),
              reason: String(args[2]),
              state_json: String(args[3]),
              created_at: Number(args[4]),
            });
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

  return {
    db,
    snapshots,
    setRawState: (userId, state, updatedAt) => {
      states.set(userId, {
        user_id: userId,
        state_json: JSON.stringify(state),
        updated_at: updatedAt,
      });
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

  it('registers unarmored v2 accounts, enforces ownership/coins on PUT, and persists legitimate progression', async () => {
    const env: WorkerEnv = { DB: createInMemoryD1().db };
    const t0 = 1_700_000_000_000;
    const tamperedGuestState = createDefaultPlayerState('guest-1', 'ZezimaLobby', t0);
    tamperedGuestState.loadout.armorTrim = 'dragon';
    tamperedGuestState.loadout.bodyType = 'female';
    tamperedGuestState.loadout.hairColor = '#eab308';
    tamperedGuestState.inventory.yew_logs = {
      itemId: 'yew_logs',
      noted: true,
      quantity: 999_999,
      totalAcquisitionMs: 0,
      lastUnitAcquisitionMs: 0,
      firstAcquiredAt: t0,
      lastAcquiredAt: t0,
    };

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
    expect(regData.state.coins).toBe(0);
    expect(regData.state.economyVersion).toBe(CURRENT_ECONOMY_VERSION);
    expect(regData.state.loadout.armorTrim).toBe('none');
    expect(regData.state.loadout.amulet).toBe('none');
    expect(regData.state.loadout.cape).toBe('none');
    expect(regData.state.loadout.heldTool).toBe('bronze_axe');
    expect(regData.state.loadout.bodyType).toBe('female');
    expect(regData.state.loadout.hairColor).toBe('#eab308');

    // Duplicate username rejected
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

    // Load clean state via Bearer token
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

    // Logout invalidates token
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

    // Bad & good login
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

    // Save legitimate progression; server ignores spoofed coins, ownedEquipment, and locked armor/cape
    const nextState: PlayerState = {
      ...loadData.state,
      coins: 999_999_999,
      ownedEquipment: {
        armors: ['none', 'dominion_sovereign'],
        amulets: ['none', 'amulet_of_torture'],
        capes: ['none', 'max_cape'],
        tools: ['none', 'terran_cutter'],
      },
      loadout: {
        ...loadData.state.loadout,
        armorTrim: 'saradomin',
        cape: 'woodcutting_cape',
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
    expect(reloadedData.state.coins).toBe(0);
    expect(reloadedData.state.ownedEquipment.armors).toEqual(['none']);
    expect(reloadedData.state.loadout.armorTrim).toBe('none');
    expect(reloadedData.state.loadout.cape).toBe('none');
    expect(reloadedData.state.loadout.bodyType).toBe('female');
    expect(reloadedData.state.loadout.hairColor).toBe('#eab308');
  });

  it('auto-resets legacy economyVersion accounts on GET /api/player/state while preserving avatar identity', async () => {
    const store = createInMemoryD1();
    const env: WorkerEnv = { DB: store.db };
    const t0 = 1_700_000_000_000;

    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'LegacyPlayer', password: 'password123' }),
      }),
      env,
      t0,
    );
    const { user, token, state } = (await regRes.json()) as {
      user: { id: string };
      token: string;
      state: PlayerState;
    };

    const legacyState: PlayerState = {
      ...state,
      economyVersion: 1,
      coins: 500_000,
      loadout: {
        ...state.loadout,
        armorTrim: 'dragon',
        cape: 'fire_cape',
        bodyType: 'female',
        skinColor: '#c68642',
        hairColor: '#b91c1c',
      },
      skills: {
        ...state.skills,
        mining: { skill: 'mining', level: 99, xp: xpForLevel(99) },
      },
    };
    store.setRawState(user.id, legacyState, t0);

    const loadRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/player/state', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      t0 + 5_000,
    );
    expect(loadRes.status).toBe(200);
    const loaded = (await loadRes.json()) as { state: PlayerState };
    expect(loaded.state.economyVersion).toBe(CURRENT_ECONOMY_VERSION);
    expect(loaded.state.coins).toBe(0);
    expect(loaded.state.skills.mining).toEqual({ skill: 'mining', level: 1, xp: 0 });
    expect(loaded.state.loadout.armorTrim).toBe('none');
    expect(loaded.state.loadout.cape).toBe('none');
    expect(loaded.state.loadout.bodyType).toBe('female');
    expect(loaded.state.loadout.skinColor).toBe('#c68642');
    expect(loaded.state.loadout.hairColor).toBe('#b91c1c');
  });

  it('supports authoritative /api/shop/sell and /api/shop/buy with GP and Lv 99 Skillcape locks', async () => {
    const store = createInMemoryD1();
    const env: WorkerEnv = { DB: store.db };
    const t0 = 1_700_000_000_000;

    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'MerchantTester', password: 'password123' }),
      }),
      env,
      t0,
    );
    const { user, token, state } = (await regRes.json()) as {
      user: { id: string };
      token: string;
      state: PlayerState;
    };

    // Seed legitimate inventory resources directly in D1
    store.setRawState(
      user.id,
      {
        ...state,
        inventory: {
          yew_logs: {
            itemId: 'yew_logs',
            noted: true,
            quantity: 10,
            totalAcquisitionMs: 36_000,
            lastUnitAcquisitionMs: 3_600,
            firstAcquiredAt: t0,
            lastAcquiredAt: t0,
          },
          rich_mineral_ore: {
            itemId: 'rich_mineral_ore',
            noted: true,
            quantity: 2,
            totalAcquisitionMs: 12_000,
            lastUnitAcquisitionMs: 6_000,
            firstAcquiredAt: t0,
            lastAcquiredAt: t0,
          },
        },
      },
      t0,
    );

    // 1. Sell 4 yew_logs (4 * 85 = 340 GP)
    const sellSingle = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/sell', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ itemId: 'yew_logs', quantity: 4 }),
      }),
      env,
      t0 + 1_000,
    );
    expect(sellSingle.status).toBe(200);
    const s1 = (await sellSingle.json()) as { gpDelta: number; state: PlayerState };
    expect(s1.gpDelta).toBe(340);
    expect(s1.state.coins).toBe(340);
    expect(s1.state.inventory.yew_logs?.quantity).toBe(6);

    // 2. Sell all remaining (6 * 85 + 2 * 245 = 510 + 490 = 1,000 GP)
    const sellAll = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/sell', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sellAll: true }),
      }),
      env,
      t0 + 2_000,
    );
    expect(sellAll.status).toBe(200);
    const s2 = (await sellAll.json()) as { gpDelta: number; state: PlayerState };
    expect(s2.gpDelta).toBe(1_000);
    expect(s2.state.coins).toBe(1_340);
    expect(s2.state.inventory).toEqual({});

    // 3. Buy iron_axe (600 GP) succeeds and auto-equips
    const buyOk = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopItemId: 'iron_axe', autoEquip: true }),
      }),
      env,
      t0 + 3_000,
    );
    expect(buyOk.status).toBe(200);
    const b1 = (await buyOk.json()) as { gpDelta: number; state: PlayerState };
    expect(b1.gpDelta).toBe(-600);
    expect(b1.state.coins).toBe(740);
    expect(b1.state.ownedEquipment.tools).toContain('iron_axe');
    expect(b1.state.loadout.heldTool).toBe('iron_axe');

    // 4. Buying expensive armor without enough GP -> 400
    const buyTooExpensive = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopItemId: 'dominion_sovereign' }),
      }),
      env,
      t0 + 4_000,
    );
    expect(buyTooExpensive.status).toBe(400);

    // 5. Buying Lv 99 skillcape without Lv 99 -> 400
    store.setRawState(user.id, { ...b1.state, coins: 10_000_000 }, t0 + 5_000);
    const buyWcCapeLocked = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopItemId: 'woodcutting_cape' }),
      }),
      env,
      t0 + 6_000,
    );
    expect(buyWcCapeLocked.status).toBe(400);

    const buyMaxCapeLocked = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopItemId: 'max_cape' }),
      }),
      env,
      t0 + 7_000,
    );
    expect(buyMaxCapeLocked.status).toBe(400);

    // 6. Grant Lv 99 Woodcutting -> woodcutting_cape succeeds, max_cape still locked
    store.setRawState(
      user.id,
      {
        ...b1.state,
        coins: 10_000_000,
        skills: {
          ...b1.state.skills,
          woodcutting: { skill: 'woodcutting', level: 99, xp: xpForLevel(99) },
        },
      },
      t0 + 8_000,
    );
    const buyWcCapeOk = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopItemId: 'woodcutting_cape', autoEquip: true }),
      }),
      env,
      t0 + 9_000,
    );
    expect(buyWcCapeOk.status).toBe(200);
    const bCape = (await buyWcCapeOk.json()) as { state: PlayerState };
    expect(bCape.state.ownedEquipment.capes).toContain('woodcutting_cape');
    expect(bCape.state.loadout.cape).toBe('woodcutting_cape');
    expect(bCape.state.coins).toBe(10_000_000 - 99_000);
  });

  it('prevents cross-account item theft/modification and rejects malicious item/XP tampering (sad path)', async () => {
    const env: WorkerEnv = { DB: createInMemoryD1().db };
    const t0 = 1_700_000_000_000;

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
    const env: WorkerEnv = { DB: createInMemoryD1().db };

    for (const [method, path] of [
      ['GET', '/api/auth/me'],
      ['GET', '/api/player/state'],
      ['PUT', '/api/player/state'],
      ['POST', '/api/shop/sell'],
      ['POST', '/api/shop/buy'],
    ] as const) {
      const res = await handleApiRequest(
        new Request(`https://lobby.workers.dev${path}`, { method }),
        env,
      );
      expect(res.status).toBe(401);
    }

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

    const notFoundRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/unknown/route', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      t0 + 1000,
    );
    expect(notFoundRes.status).toBe(404);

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

  it('enforces single active session per account, restricts CORS, sets Secure cookie, rate-limits auth, and snapshots >=100k purchases', async () => {
    resetAuthRateLimiterForTests();
    const store = createInMemoryD1();
    const kickCalls: string[] = [];
    const env: WorkerEnv = {
      DB: store.db,
      LOBBY_ROOM: {
        idFromName: () => ({ toString: () => 'oakbridge' }),
        get: () => ({
          fetch: async (req: Request) => {
            kickCalls.push(await req.text());
            return new Response(JSON.stringify({ ok: true }), { status: 200 });
          },
        }),
      },
    };
    const t0 = 1_700_000_000_000;

    // 1. Register on HTTPS with same-origin -> Secure cookie + CORS allowed
    const regRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://lobby.workers.dev',
        },
        body: JSON.stringify({ username: 'SingleDevice', password: 'password123' }),
      }),
      env,
      t0,
    );
    expect(regRes.status).toBe(201);
    expect(regRes.headers.get('Set-Cookie')).toContain('Secure');
    expect(regRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://lobby.workers.dev',
    );
    expect(regRes.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    const regData = (await regRes.json()) as {
      user: { id: string };
      token: string;
      state: PlayerState;
    };

    // 2. Untrusted third-party Origin does NOT receive ACAO or ACAC
    const evilRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/health', {
        method: 'GET',
        headers: { Origin: 'https://evil.example' },
      }),
      env,
      t0,
    );
    expect(evilRes.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(evilRes.headers.get('Access-Control-Allow-Credentials')).toBeNull();
    expect(evilRes.headers.get('Vary')).toBe('Origin');

    // 3. Logging in from Device 2 revokes Device 1 token and sends WS kick
    const login2 = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'SingleDevice', password: 'password123' }),
      }),
      env,
      t0 + 1_000,
    );
    expect(login2.status).toBe(200);
    const login2Data = (await login2.json()) as { token: string };
    expect(kickCalls.length).toBeGreaterThanOrEqual(2);

    const oldTokenCheck = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regData.token}` },
      }),
      env,
      t0 + 1_500,
    );
    expect(oldTokenCheck.status).toBe(401);

    const newTokenCheck = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${login2Data.token}` },
      }),
      env,
      t0 + 1_500,
    );
    expect(newTokenCheck.status).toBe(200);

    // 4. High-value purchase (>= 100,000 GP) creates an automatic D1 backup snapshot
    store.setRawState(
      regData.user.id,
      { ...regData.state, coins: 200_000 },
      t0 + 2_000,
    );
    const buyRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/shop/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${login2Data.token}`,
        },
        body: JSON.stringify({ shopItemId: 'adamant_axe' }),
      }),
      env,
      t0 + 2_500,
    );
    expect(buyRes.status).toBe(200);
    expect(store.snapshots.some((s) => s.reason === 'buy:adamant_axe')).toBe(true);

    // 5. Auth rate limiter returns 429 after 25 attempts from same IP
    resetAuthRateLimiterForTests();
    let lastStatus = 0;
    for (let i = 0; i < 26; i += 1) {
      const r = await handleApiRequest(
        new Request('https://lobby.workers.dev/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.77',
          },
          body: JSON.stringify({ username: 'Nobody', password: 'wrongpassword' }),
        }),
        env,
        t0 + 3_000 + i,
      );
      lastStatus = r.status;
    }
    expect(lastStatus).toBe(429);
    resetAuthRateLimiterForTests();
  });
});
