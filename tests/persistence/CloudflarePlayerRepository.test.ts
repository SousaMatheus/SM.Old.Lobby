import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserPlayerRepository,
  CloudflarePlayerRepository,
  createDefaultPlayerState,
} from '../../src/persistence';
import type { PlayerState } from '../../src/types/contracts';

function createPlayerWithItems(): PlayerState {
  const state = createDefaultPlayerState(
    'player-cf-1',
    'OakSkiller',
    1_700_000_000_000,
  );
  state.inventory.yew_logs = {
    itemId: 'yew_logs',
    noted: true,
    quantity: 25,
    totalAcquisitionMs: 75_000,
    lastUnitAcquisitionMs: 3_000,
    firstAcquiredAt: 1_700_000_000_000,
    lastAcquiredAt: 1_700_000_075_000,
  };
  state.inventory.lobster = {
    itemId: 'lobster',
    noted: true,
    quantity: 10,
    totalAcquisitionMs: 28_000,
    lastUnitAcquisitionMs: 2_800,
    firstAcquiredAt: 1_700_000_080_000,
    lastAcquiredAt: 1_700_000_108_000,
  };
  return state;
}

function createLocalRepo(): BrowserPlayerRepository {
  const suffix = Math.random().toString(36).slice(2);
  return new BrowserPlayerRepository({
    dbName: `sm-cf-test-db-${suffix}`,
    localStorageKey: `sm-cf-test-ls-${suffix}`,
  });
}

describe('CloudflarePlayerRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('happy path', () => {
    it('registers an account with initial items, persists token, and restores session via checkSession', async () => {
      const state = createPlayerWithItems();
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input) => {
          const url = String(input);
          if (url.endsWith('/api/auth/register')) {
            return new Response(
              JSON.stringify({
                user: { id: 'user-1', username: 'OakSkiller' },
                token: 'tok-abc-123',
              }),
              { status: 201, headers: { 'Content-Type': 'application/json' } },
            );
          }
          if (url.endsWith('/api/auth/me')) {
            return new Response(
              JSON.stringify({ user: { id: 'user-1', username: 'OakSkiller' } }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          return new Response('{}', { status: 404 });
        });

      const repo = new CloudflarePlayerRepository(
        createLocalRepo(),
        'https://api.test',
      );
      const reg = await repo.register('OakSkiller', 'secret123', state);

      expect(reg.ok).toBe(true);
      expect(reg.user?.username).toBe('OakSkiller');
      expect(repo.isAuthenticated()).toBe(true);
      expect(repo.isBackendAvailable()).toBe(true);
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBe('tok-abc-123');

      // New instance simulates page reload restoring session from localStorage token
      const reloadedRepo = new CloudflarePlayerRepository(
        createLocalRepo(),
        'https://api.test',
      );
      const user = await reloadedRepo.checkSession();
      expect(user).toEqual({ id: 'user-1', username: 'OakSkiller' });
      expect(reloadedRepo.isAuthenticated()).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('logs in, loads remote items into local cache, saves updated items remotely, and logs out', async () => {
      const remoteState = createPlayerWithItems();
      const localRepo = createLocalRepo();
      let savedRemoteBody: string | null = null;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith('/api/auth/login')) {
          return new Response(
            JSON.stringify({
              user: { id: 'user-1', username: 'OakSkiller' },
              token: 'tok-login-999',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/api/player/state') && init?.method === 'GET') {
          return new Response(JSON.stringify({ state: remoteState }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/player/state') && init?.method === 'PUT') {
          savedRemoteBody = String(init.body ?? '');
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/api/auth/logout')) {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      });

      const repo = new CloudflarePlayerRepository(localRepo, 'https://api.test');
      const loginRes = await repo.login('OakSkiller', 'secret123');
      expect(loginRes.ok).toBe(true);

      const loaded = await repo.loadPlayer();
      expect(loaded?.inventory.yew_logs?.quantity).toBe(25);
      expect(loaded?.inventory.lobster?.quantity).toBe(10);

      // Verify remote load mirrored into localRepo
      const cached = await localRepo.loadPlayer();
      expect(cached?.inventory.yew_logs?.quantity).toBe(25);

      // Update item quantity and save
      remoteState.inventory.yew_logs!.quantity = 30;
      await repo.savePlayer(remoteState);
      expect(savedRemoteBody).not.toBeNull();
      expect(JSON.parse(savedRemoteBody!).state.inventory.yew_logs.quantity).toBe(30);

      await repo.logout();
      expect(repo.isAuthenticated()).toBe(false);
      expect(repo.getCurrentUser()).toBeNull();
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBeNull();
    });
  });

  describe('sad path', () => {
    it('handles non-JSON static host responses gracefully without throwing', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('<html>404</html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        }),
      );

      const repo = new CloudflarePlayerRepository(
        createLocalRepo(),
        'https://pages.test',
      );
      expect(await repo.checkSession()).toBeNull();
      expect(repo.isBackendAvailable()).toBe(false);

      const regRes = await repo.register('OakSkiller', 'secret123');
      expect(regRes.ok).toBe(false);
      expect(regRes.error).toContain('not connected');

      const loginRes = await repo.login('OakSkiller', 'secret123');
      expect(loginRes.ok).toBe(false);
      expect(loginRes.error).toContain('not connected');
      expect(repo.isAuthenticated()).toBe(false);
    });

    it('rejects invalid login (401) and duplicate register (409) without storing session', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/api/auth/login')) {
          return new Response(
            JSON.stringify({ error: 'Invalid username or password.' }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }
        return new Response(JSON.stringify({ error: 'Username is already taken.' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const repo = new CloudflarePlayerRepository(
        createLocalRepo(),
        'https://api.test',
      );
      const loginRes = await repo.login('OakSkiller', 'wrongpass');
      expect(loginRes).toEqual({ ok: false, error: 'Invalid username or password.' });
      expect(repo.isAuthenticated()).toBe(false);
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBeNull();

      const regRes = await repo.register('OakSkiller', 'secret123');
      expect(regRes).toEqual({ ok: false, error: 'Username is already taken.' });
      expect(repo.isAuthenticated()).toBe(false);
    });

    it('degrades to local item cache when backend is unreachable or returns 500', async () => {
      const localRepo = createLocalRepo();
      const localState = createPlayerWithItems();
      await localRepo.savePlayer(localState);

      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input, init) => {
          const url = String(input);
          if (url.endsWith('/api/auth/login')) {
            return new Response(
              JSON.stringify({
                user: { id: 'user-1', username: 'OakSkiller' },
                token: 'tok-1',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          if (url.endsWith('/api/player/state') && init?.method === 'GET') {
            return new Response(JSON.stringify({ error: 'D1 down' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          throw new Error('Network offline');
        });

      const repo = new CloudflarePlayerRepository(localRepo, 'https://api.test');
      await repo.login('OakSkiller', 'secret123');

      // Remote GET 500 -> falls back to localRepo
      const loaded = await repo.loadPlayer();
      expect(loaded?.inventory.yew_logs?.quantity).toBe(25);

      // Remote PUT throws network error -> still saves locally without throwing
      localState.inventory.yew_logs!.quantity = 99;
      await expect(repo.savePlayer(localState)).resolves.toBeUndefined();
      const cachedAfterSave = await localRepo.loadPlayer();
      expect(cachedAfterSave?.inventory.yew_logs?.quantity).toBe(99);

      // Network failure on checkSession/register/logout -> graceful failure
      fetchSpy.mockRejectedValue(new Error('Network offline'));
      expect(await repo.checkSession()).toBeNull();
      expect(repo.isBackendAvailable()).toBe(false);
      expect((await repo.register('NewUser', 'secret123')).ok).toBe(false);
      await expect(repo.logout()).resolves.toBeUndefined();
      expect(repo.isAuthenticated()).toBe(false);
    });
  });
});
