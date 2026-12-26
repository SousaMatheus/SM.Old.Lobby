import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CloudflarePlayerRepository,
  PERSISTENCE_SCHEMA_VERSION,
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

describe('CloudflarePlayerRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('happy path', () => {
    it('registers an account returning clean server state and restores session via checkSession', async () => {
      const initialState = createPlayerWithItems();
      const cleanServerState = createDefaultPlayerState(
        'user-1',
        'OakSkiller',
        1_700_000_000_000,
      );
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input) => {
          const url = String(input);
          if (url.endsWith('/api/auth/register')) {
            return new Response(
              JSON.stringify({
                user: { id: 'user-1', username: 'OakSkiller' },
                token: 'tok-abc-123',
                state: cleanServerState,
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

      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://api.test' });
      const reg = await repo.register('OakSkiller', 'secret123', initialState);

      expect(reg.ok).toBe(true);
      expect(reg.user?.username).toBe('OakSkiller');
      expect(reg.state?.inventory).toEqual({});
      expect(repo.isAuthenticated()).toBe(true);
      expect(repo.isBackendAvailable()).toBe(true);
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBe('tok-abc-123');

      const reloadedRepo = new CloudflarePlayerRepository({
        apiBaseUrl: 'https://api.test',
      });
      const user = await reloadedRepo.checkSession();
      expect(user).toEqual({ id: 'user-1', username: 'OakSkiller' });
      expect(reloadedRepo.isAuthenticated()).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('uses D1 as the sole source of truth for authenticated load/save without storing player state in localStorage', async () => {
      const remoteState = createPlayerWithItems();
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

      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://api.test' });
      const loginRes = await repo.login('OakSkiller', 'secret123');
      expect(loginRes.ok).toBe(true);

      const loaded = await repo.loadPlayer();
      expect(loaded?.inventory.yew_logs?.quantity).toBe(25);
      expect(loaded?.inventory.lobster?.quantity).toBe(10);

      // Only the session token is stored in localStorage
      expect(localStorage.length).toBe(1);
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBe(
        'tok-login-999',
      );

      remoteState.inventory.yew_logs!.quantity = 30;
      await repo.savePlayer(remoteState);
      expect(savedRemoteBody).not.toBeNull();
      expect(JSON.parse(savedRemoteBody!).state.inventory.yew_logs.quantity).toBe(30);
      expect(localStorage.length).toBe(1);

      await repo.logout();
      expect(repo.isAuthenticated()).toBe(false);
      expect(repo.getCurrentUser()).toBeNull();
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBeNull();
    });

    it('exports a versioned JSON snapshot with combatLevel pinned to 3', () => {
      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://api.test' });
      const state = createPlayerWithItems();

      const parsed = JSON.parse(repo.exportSnapshot(state)) as {
        schemaVersion: number;
        savedAt: number;
        state: PlayerState;
      };
      expect(parsed.schemaVersion).toBe(PERSISTENCE_SCHEMA_VERSION);
      expect(typeof parsed.savedAt).toBe('number');
      expect(parsed.state.combatLevel).toBe(3);
      expect(parsed.state.inventory.yew_logs?.quantity).toBe(25);
    });
  });

  describe('sad path', () => {
    it('rejects unauthenticated loadPlayer and savePlayer without local fallback', async () => {
      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://api.test' });
      const state = createPlayerWithItems();

      await expect(repo.loadPlayer()).rejects.toThrow(
        'Authentication required to load account state.',
      );
      await expect(repo.savePlayer(state)).rejects.toThrow(
        'Authentication required to save account state.',
      );
      expect(localStorage.length).toBe(0);
    });

    it('handles non-JSON static host responses gracefully without mentioning Guest mode', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('<html>404</html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        }),
      );

      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://pages.test' });
      expect(await repo.checkSession()).toBeNull();
      expect(repo.isBackendAvailable()).toBe(false);

      const regRes = await repo.register('OakSkiller', 'secret123');
      expect(regRes.ok).toBe(false);
      expect(regRes.error).toContain('not connected');
      expect(regRes.error).not.toContain('Guest');

      const loginRes = await repo.login('OakSkiller', 'secret123');
      expect(loginRes.ok).toBe(false);
      expect(loginRes.error).toContain('not connected');
      expect(loginRes.error).not.toContain('Guest');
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

      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://api.test' });
      const loginRes = await repo.login('OakSkiller', 'wrongpass');
      expect(loginRes).toEqual({ ok: false, error: 'Invalid username or password.' });
      expect(repo.isAuthenticated()).toBe(false);
      expect(localStorage.getItem('sm-old-lobby:session-token:v1')).toBeNull();

      const regRes = await repo.register('OakSkiller', 'secret123');
      expect(regRes).toEqual({ ok: false, error: 'Username is already taken.' });
      expect(repo.isAuthenticated()).toBe(false);
    });

    it('surfaces errors when authenticated D1 load/save fails instead of falling back locally', async () => {
      const localState = createPlayerWithItems();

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
          if (url.endsWith('/api/player/state') && init?.method === 'PUT') {
            return new Response(
              JSON.stringify({ error: 'Impossible item gain rate' }),
              { status: 400, headers: { 'Content-Type': 'application/json' } },
            );
          }
          throw new Error('Network offline');
        });

      const repo = new CloudflarePlayerRepository({ apiBaseUrl: 'https://api.test' });
      await repo.login('OakSkiller', 'secret123');

      await expect(repo.loadPlayer()).rejects.toThrow(
        'Failed to load account state (HTTP 500).',
      );
      await expect(repo.savePlayer(localState)).rejects.toThrow(
        'Impossible item gain rate',
      );

      fetchSpy.mockRejectedValue(new Error('Network offline'));
      expect(await repo.checkSession()).toBeNull();
      expect(repo.isBackendAvailable()).toBe(false);
      expect((await repo.register('NewUser', 'secret123')).ok).toBe(false);
      await expect(repo.logout()).resolves.toBeUndefined();
      expect(repo.isAuthenticated()).toBe(false);
    });

    it('retries savePlayer on transient 503/network failures and succeeds when recovered', async () => {
      const state = createPlayerWithItems();
      let putAttempts = 0;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith('/api/auth/login')) {
          return new Response(
            JSON.stringify({
              user: { id: 'user-1', username: 'OakSkiller' },
              token: 'tok-retry',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/api/player/state') && init?.method === 'PUT') {
          putAttempts += 1;
          if (putAttempts === 1) {
            throw new Error('Network offline');
          }
          if (putAttempts === 2) {
            return new Response(JSON.stringify({ error: 'Service unavailable' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      });

      const repo = new CloudflarePlayerRepository({
        apiBaseUrl: 'https://api.test',
        maxSaveRetries: 2,
        retryDelayMs: 1,
      });
      await repo.login('OakSkiller', 'secret123');

      await expect(repo.savePlayer(state)).resolves.toBeUndefined();
      expect(putAttempts).toBe(3);
    });

    it('cancels savePlayer retries if session changes mid-retry and handles NaN retry options', async () => {
      const state = createPlayerWithItems();
      const repo = new CloudflarePlayerRepository({
        apiBaseUrl: 'https://api.test',
        maxSaveRetries: Number.NaN,
        retryDelayMs: 10,
      });

      let putAttempts = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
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
        if (url.endsWith('/api/player/state') && init?.method === 'PUT') {
          putAttempts += 1;
          await repo.logout();
          return new Response(JSON.stringify({ error: 'Temporary' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      await repo.login('OakSkiller', 'secret123');
      await expect(repo.savePlayer(state)).rejects.toThrow(
        'Session changed while saving account state.',
      );
      expect(putAttempts).toBe(1);
    });

    it('throws SessionRevokedError on 401, StateConflictError on 409 without retrying, and sends keepalive PUT', async () => {
      const state = createPlayerWithItems();
      const repo = new CloudflarePlayerRepository({
        apiBaseUrl: 'https://api.test',
        maxSaveRetries: 3,
        retryDelayMs: 1,
      });

      let callCount = 0;
      let capturedKeepalive: boolean | undefined;
      let nextStatus = 401;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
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
        if (url.endsWith('/api/player/state') && init?.method === 'PUT') {
          callCount += 1;
          capturedKeepalive = (init as RequestInit & { keepalive?: boolean }).keepalive;
          return new Response(JSON.stringify({ error: 'Rejected' }), {
            status: nextStatus,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      });

      await repo.login('OakSkiller', 'secret123');
      await expect(repo.savePlayer(state)).rejects.toThrow('Rejected');
      expect(callCount).toBe(1);

      nextStatus = 409;
      await expect(repo.savePlayer(state)).rejects.toThrow('Rejected');
      expect(callCount).toBe(2);

      nextStatus = 200;
      repo.savePlayerKeepalive(state);
      expect(capturedKeepalive).toBe(true);
    });
  });
});
