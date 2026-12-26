import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserPlayerRepository } from '../../src/persistence/BrowserPlayerRepository';
import { CloudflarePlayerRepository } from '../../src/persistence/CloudflarePlayerRepository';
import type { PlayerState } from '../../src/types/contracts';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../worker/db';
import { handleApiRequest, type WorkerEnv } from '../../worker/index';

interface MemUser {
  id: string;
  username: string;
  password_hash: string;
  password_salt: string;
  created_at: number;
  github_id: number | null;
  github_login: string | null;
  avatar_url: string | null;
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

function createGithubInMemoryD1(): {
  db: D1DatabaseLike;
  users: Map<string, MemUser>;
  sessions: Map<string, MemSession>;
  states: Map<string, MemState>;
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
          if (query.includes('SELECT COUNT(*) AS count FROM users')) {
            return { count: users.size } as unknown as T;
          }
          if (query.includes('FROM users WHERE username')) {
            const target = String(args[0]).toLowerCase();
            for (const u of users.values()) {
              if (u.username.toLowerCase() === target) {
                return u as unknown as T;
              }
            }
            return null;
          }
          if (query.includes('FROM users WHERE github_id')) {
            const target = Number(args[0]);
            for (const u of users.values()) {
              if (u.github_id === target) {
                return u as unknown as T;
              }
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
            return {
              ...s,
              username: u.username,
              github_login: u.github_login,
              avatar_url: u.avatar_url,
            } as unknown as T;
          }
          if (query.includes('FROM player_states')) {
            return (states.get(String(args[0])) ?? null) as unknown as T;
          }
          return null;
        },
        async run() {
          if (query.includes('github_id, github_login, avatar_url')) {
            users.set(String(args[0]), {
              id: String(args[0]),
              username: String(args[1]),
              password_hash: '',
              password_salt: '',
              created_at: Number(args[2]),
              github_id: Number(args[3]),
              github_login: String(args[4]),
              avatar_url: args[5] === null ? null : String(args[5]),
            });
          } else if (query.startsWith('INSERT INTO users')) {
            users.set(String(args[0]), {
              id: String(args[0]),
              username: String(args[1]),
              password_hash: String(args[2]),
              password_salt: String(args[3]),
              created_at: Number(args[4]),
              github_id: null,
              github_login: null,
              avatar_url: null,
            });
          } else if (query.startsWith('INSERT INTO sessions')) {
            sessions.set(String(args[0]), {
              token_hash: String(args[0]),
              user_id: String(args[1]),
              expires_at: Number(args[2]),
              created_at: Number(args[3]),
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
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };

  return { db, users, sessions, states };
}

describe('GitHub OAuth Device Flow & /api/stats', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 503 on /api/auth/github/start when GITHUB_CLIENT_ID is missing', async () => {
    const { db } = createGithubInMemoryD1();
    const env: WorkerEnv = { DB: db, GITHUB_CLIENT_ID: '' };

    const res = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/github/start', {
        method: 'POST',
      }),
      env,
    );
    expect(res.status).toBe(503);
    const data = (await res.json()) as { error: string };
    expect(data.error).toMatch(/not configured/i);
  });

  it('starts Device Flow and returns deviceCode/userCode/verificationUri when configured', async () => {
    const { db } = createGithubInMemoryD1();
    const env: WorkerEnv = { DB: db, GITHUB_CLIENT_ID: 'Iv1.testclientid' };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        expect(String(input)).toBe('https://github.com/login/device/code');
        return new Response(
          JSON.stringify({
            device_code: 'dev-code-123',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            expires_in: 900,
            interval: 5,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );

    const res = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/github/start', {
        method: 'POST',
      }),
      env,
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      deviceCode: string;
      userCode: string;
      verificationUri: string;
      expiresIn: number;
      interval: number;
    };
    expect(data).toEqual({
      deviceCode: 'dev-code-123',
      userCode: 'ABCD-1234',
      verificationUri: 'https://github.com/login/device',
      expiresIn: 900,
      interval: 5,
    });
  });

  it('returns pending and slow_down statuses while waiting for GitHub authorization', async () => {
    const { db } = createGithubInMemoryD1();
    const env: WorkerEnv = { DB: db, GITHUB_CLIENT_ID: 'Iv1.testclientid' };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'authorization_pending' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'slow_down', interval: 10 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const pendingRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/github/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceCode: 'dev-code-123' }),
      }),
      env,
    );
    expect(pendingRes.status).toBe(200);
    expect(await pendingRes.json()).toEqual({ status: 'pending' });

    const slowRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/github/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceCode: 'dev-code-123' }),
      }),
      env,
    );
    expect(slowRes.status).toBe(200);
    expect(await slowRes.json()).toEqual({ status: 'slow_down', interval: 10 });
  });

  it('creates GitHub user on first poll, handles username collision, sets cookie, and preserves player_states on subsequent login', async () => {
    const { db, users, states } = createGithubInMemoryD1();
    const env: WorkerEnv = { DB: db, GITHUB_CLIENT_ID: 'Iv1.testclientid' };
    const t0 = 1_700_000_000_000;

    // Seed an existing password user with the same login to test collision handling
    users.set('existing-1', {
      id: 'existing-1',
      username: 'octocat',
      password_hash: 'abc',
      password_salt: 'def',
      created_at: t0 - 1000,
      github_id: null,
      github_login: null,
      avatar_url: null,
    });

    const mockFetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://github.com/login/oauth/access_token') {
        return new Response(JSON.stringify({ access_token: 'gho_test_token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://api.github.com/user') {
        const headers = init?.headers as Record<string, string>;
        expect(headers['User-Agent']).toBe('SM.Old.Lobby');
        return new Response(
          JSON.stringify({
            id: 4242,
            login: 'octocat',
            avatar_url: 'https://avatars.githubusercontent.com/u/4242?v=4',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal('fetch', mockFetch);

    // 1. First GitHub login creates a new user (collision -> octocat_2) and clean player_states
    const firstRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/github/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceCode: 'dev-code-ok' }),
      }),
      env,
      t0,
    );
    expect(firstRes.status).toBe(200);
    expect(firstRes.headers.get('Set-Cookie')).toContain('sm_old_lobby_session=');

    const firstData = (await firstRes.json()) as {
      ok: boolean;
      status: string;
      token: string;
      user: { id: string; username: string; githubLogin: string; avatarUrl: string };
      state: PlayerState;
    };
    expect(firstData.ok).toBe(true);
    expect(firstData.status).toBe('ok');
    expect(firstData.token).toHaveLength(64);
    expect(firstData.user.username).toBe('octocat_2');
    expect(firstData.user.githubLogin).toBe('octocat');
    expect(firstData.state.inventory).toEqual({});

    // Simulate earned progress in player_states
    const updatedState: PlayerState = {
      ...firstData.state,
      inventory: {
        yew_logs: {
          itemId: 'yew_logs',
          noted: true,
          quantity: 12,
          totalAcquisitionMs: 24_000,
          lastUnitAcquisitionMs: 2_000,
          firstAcquiredAt: t0,
          lastAcquiredAt: t0 + 24_000,
        },
      },
      updatedAt: t0 + 24_000,
    };
    states.set(firstData.user.id, {
      user_id: firstData.user.id,
      state_json: JSON.stringify(updatedState),
      updated_at: updatedState.updatedAt,
    });

    // 2. Password login for GitHub-only user safely returns 401
    const pwAttempt = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'octocat_2', password: 'anypassword' }),
      }),
      env,
      t0 + 25_000,
    );
    expect(pwAttempt.status).toBe(401);

    // 3. Second GitHub login reuses same user and preserves existing player_states
    const secondRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/auth/github/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceCode: 'dev-code-ok-2' }),
      }),
      env,
      t0 + 30_000,
    );
    expect(secondRes.status).toBe(200);
    const secondData = (await secondRes.json()) as {
      user: { id: string; username: string };
      state: PlayerState;
    };
    expect(secondData.user.id).toBe(firstData.user.id);
    expect(secondData.state.inventory.yew_logs?.quantity).toBe(12);

    // 4. GET /api/stats returns total registered users without PII
    const statsRes = await handleApiRequest(
      new Request('https://lobby.workers.dev/api/stats', { method: 'GET' }),
      env,
      t0 + 31_000,
    );
    expect(statsRes.status).toBe(200);
    expect(await statsRes.json()).toEqual({ ok: true, registeredUsers: 2 });
  });

  it('supports startGithubDeviceFlow and pollGithubDeviceFlow on CloudflarePlayerRepository', async () => {
    const repo = new CloudflarePlayerRepository({
      localRepo: new BrowserPlayerRepository(),
      apiBaseUrl: 'https://lobby.workers.dev',
    });

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              deviceCode: 'dc-1',
              userCode: 'WXYZ-9876',
              verificationUri: 'https://github.com/login/device',
              expiresIn: 900,
              interval: 5,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: 'pending' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              ok: true,
              status: 'ok',
              token: 'tok-gh-123',
              user: { id: 'u-1', username: 'octocat', githubLogin: 'octocat' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
    );

    const start = await repo.startGithubDeviceFlow();
    expect(start.ok).toBe(true);
    expect(start.userCode).toBe('WXYZ-9876');

    const pending = await repo.pollGithubDeviceFlow('dc-1');
    expect(pending).toEqual({ ok: true, status: 'pending' });

    const done = await repo.pollGithubDeviceFlow('dc-1');
    expect(done.ok).toBe(true);
    expect(done.status).toBe('ok');
    expect(done.user?.username).toBe('octocat');
    expect(repo.isAuthenticated()).toBe(true);
  });
});
