import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserPlayerRepository,
  PERSISTENCE_SCHEMA_VERSION,
  RemoteDatabasePlayerRepository,
  createDefaultPlayerState,
} from '../../src/persistence';
import { sanitizePlayerState } from '../../src/engine';
import type { PlayerState } from '../../src/types/contracts';

function createRichPlayerState(): PlayerState {
  const base = createDefaultPlayerState('player-test-1', 'ZezimaJr', 1_700_000_000_000);
  base.loadout.armorTrim = 'saradomin';
  base.loadout.cape = 'fire_cape';
  base.skills.woodcutting = { skill: 'woodcutting', level: 75, xp: 1_210_421 };
  base.inventory.yew_logs = {
    itemId: 'yew_logs',
    noted: true,
    quantity: 42,
    totalAcquisitionMs: 126_000,
    lastUnitAcquisitionMs: 3_000,
    firstAcquiredAt: 1_700_000_000_000,
    lastAcquiredAt: 1_700_000_126_000,
  };
  return base;
}

describe('BrowserPlayerRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves and loads PlayerState via IndexedDB', async () => {
    const repo = new BrowserPlayerRepository({
      dbName: `sm-test-db-${Math.random().toString(36).slice(2)}`,
      localStorageKey: `sm-test-ls-${Math.random().toString(36).slice(2)}`,
    });
    const state = createRichPlayerState();

    await repo.savePlayer(state);
    const loaded = await repo.loadPlayer();

    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe('player-test-1');
    expect(loaded?.combatLevel).toBe(3);
    expect(loaded?.loadout.armorTrim).toBe('saradomin');
    expect(loaded?.inventory.yew_logs?.quantity).toBe(42);
    expect(loaded?.inventory.yew_logs?.noted).toBe(true);
  });

  it('falls back to versioned localStorage when IndexedDB is unavailable', async () => {
    const lsKey = `sm-test-fallback-${Math.random().toString(36).slice(2)}`;
    const originalIndexedDB = globalThis.indexedDB;

    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      const repo = new BrowserPlayerRepository({ localStorageKey: lsKey });
      const state = createRichPlayerState();

      await repo.savePlayer(state);
      expect(localStorage.getItem(lsKey)).not.toBeNull();

      const loaded = await repo.loadPlayer();
      expect(loaded).not.toBeNull();
      expect(loaded?.loadout.username).toBe('ZezimaJr');
      expect(loaded?.skills.woodcutting.level).toBe(75);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDB,
        configurable: true,
        writable: true,
      });
    }
  });

  it('exports and imports versioned JSON snapshots', () => {
    const repo = new BrowserPlayerRepository();
    const state = createRichPlayerState();

    const json = repo.exportSnapshot(state);
    const parsed = JSON.parse(json) as { schemaVersion: number };
    expect(parsed.schemaVersion).toBe(PERSISTENCE_SCHEMA_VERSION);

    const imported = repo.importSnapshot(json);
    expect(imported).not.toBeNull();
    expect(imported?.id).toBe(state.id);
    expect(imported?.inventory.yew_logs?.totalAcquisitionMs).toBe(126_000);
    expect(repo.importSnapshot('{invalid-json')).toBeNull();
  });

  it('returns null on corrupted localStorage JSON, wrong schemaVersion, or invalid PlayerState (sad path)', async () => {
    const lsKey = `sm-test-corrupt-${Math.random().toString(36).slice(2)}`;
    const originalIndexedDB = globalThis.indexedDB;

    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      const repo = new BrowserPlayerRepository({ localStorageKey: lsKey });

      // Corrupted JSON
      localStorage.setItem(lsKey, '{not-valid-json');
      expect(await repo.loadPlayer()).toBeNull();

      // Wrong schemaVersion
      const state = createRichPlayerState();
      localStorage.setItem(
        lsKey,
        JSON.stringify({ schemaVersion: 999, savedAt: Date.now(), state }),
      );
      expect(await repo.loadPlayer()).toBeNull();
      expect(
        repo.importSnapshot(
          JSON.stringify({ schemaVersion: 999, savedAt: Date.now(), state }),
        ),
      ).toBeNull();

      // Invalid PlayerState (combatLevel !== 3)
      const invalidState = { ...state, combatLevel: 99 };
      localStorage.setItem(
        lsKey,
        JSON.stringify({
          schemaVersion: PERSISTENCE_SCHEMA_VERSION,
          savedAt: Date.now(),
          state: invalidState,
        }),
      );
      expect(await repo.loadPlayer()).toBeNull();
      expect(
        repo.importSnapshot(
          JSON.stringify({
            schemaVersion: PERSISTENCE_SCHEMA_VERSION,
            savedAt: Date.now(),
            state: invalidState,
          }),
        ),
      ).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDB,
        configurable: true,
        writable: true,
      });
    }
  });

  it('throws when no browser storage backend is available (sad path)', async () => {
    const originalIndexedDB = globalThis.indexedDB;
    const originalLocalStorage = globalThis.localStorage;

    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      const repo = new BrowserPlayerRepository();
      await expect(repo.savePlayer(createRichPlayerState())).rejects.toThrow(
        'No browser storage backend available',
      );
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDB,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true,
      });
    }
  });

  it('still persists via IndexedDB when localStorage.setItem throws QuotaExceededError (sad path)', async () => {
    const repo = new BrowserPlayerRepository({
      dbName: `sm-test-quota-${Math.random().toString(36).slice(2)}`,
      localStorageKey: `sm-test-quota-ls-${Math.random().toString(36).slice(2)}`,
    });
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    try {
      const state = createRichPlayerState();
      await expect(repo.savePlayer(state)).resolves.toBeUndefined();
      const loaded = await repo.loadPlayer();
      expect(loaded?.inventory.yew_logs?.quantity).toBe(42);
    } finally {
      setItemSpy.mockRestore();
    }
  });

  it('sanitizes persisted items: preserves valid noted stacks and drops corrupted quantities', () => {
    const state = createRichPlayerState();
    state.inventory.runite_ore = {
      itemId: 'runite_ore',
      noted: false as unknown as true,
      quantity: 5,
      totalAcquisitionMs: -100,
      lastUnitAcquisitionMs: 2_000,
      firstAcquiredAt: 1_700_000_000_000,
      lastAcquiredAt: 1_700_000_002_000,
    };
    state.inventory.raw_lobster = {
      itemId: 'raw_lobster',
      noted: true,
      quantity: Number.NaN,
      totalAcquisitionMs: 1000,
      lastUnitAcquisitionMs: 1000,
      firstAcquiredAt: 1_700_000_000_000,
      lastAcquiredAt: 1_700_000_000_000,
    };
    state.inventory.lobster = {
      itemId: 'lobster',
      noted: true,
      quantity: -3,
      totalAcquisitionMs: 1000,
      lastUnitAcquisitionMs: 1000,
      firstAcquiredAt: 1_700_000_000_000,
      lastAcquiredAt: 1_700_000_000_000,
    };

    const sanitized = sanitizePlayerState(state);
    expect(sanitized.inventory.yew_logs?.quantity).toBe(42);
    expect(sanitized.inventory.runite_ore?.noted).toBe(true);
    expect(sanitized.inventory.runite_ore?.totalAcquisitionMs).toBe(0);
    expect(sanitized.inventory.raw_lobster).toBeUndefined();
    expect(sanitized.inventory.lobster).toBeUndefined();
  });
});

describe('RemoteDatabasePlayerRepository', () => {
  it('saves and loads via remote HTTP port with local fallback caching', async () => {
    const fallback = new BrowserPlayerRepository({
      dbName: `sm-remote-fallback-${Math.random().toString(36).slice(2)}`,
      localStorageKey: `sm-remote-ls-${Math.random().toString(36).slice(2)}`,
    });
    const state = createRichPlayerState();

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      if (init?.method === 'PUT') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ state }), { status: 200 });
    });

    const remote = new RemoteDatabasePlayerRepository(
      {
        baseUrl: 'https://db.local.test/v1',
        playerId: state.id,
        fetchImpl: fetchMock,
      },
      fallback,
    );

    await remote.savePlayer(state);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const loaded = await remote.loadPlayer();
    expect(loaded?.id).toBe(state.id);
    expect(loaded?.combatLevel).toBe(3);

    const cachedLocally = await fallback.loadPlayer();
    expect(cachedLocally?.id).toBe(state.id);
  });

  it('degrades gracefully to local fallback when remote endpoint is unreachable', async () => {
    const fallback = new BrowserPlayerRepository({
      dbName: `sm-offline-fallback-${Math.random().toString(36).slice(2)}`,
      localStorageKey: `sm-offline-ls-${Math.random().toString(36).slice(2)}`,
    });
    const state = createRichPlayerState();
    await fallback.savePlayer(state);

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('Network offline'));

    const remote = new RemoteDatabasePlayerRepository(
      {
        baseUrl: 'https://unreachable.local.test/v1',
        playerId: state.id,
        fetchImpl: failingFetch,
      },
      fallback,
    );

    const loaded = await remote.loadPlayer();
    expect(loaded?.id).toBe(state.id);
    expect(loaded?.loadout.cape).toBe('fire_cape');
  });

  it('falls back on HTTP 500 on loadPlayer and throws on savePlayer HTTP 500 without fallback (sad path)', async () => {
    const fallback = new BrowserPlayerRepository({
      dbName: `sm-500-fallback-${Math.random().toString(36).slice(2)}`,
      localStorageKey: `sm-500-ls-${Math.random().toString(36).slice(2)}`,
    });
    const state = createRichPlayerState();
    await fallback.savePlayer(state);

    const errorFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Internal Server Error', { status: 500 }));

    const remoteWithFallback = new RemoteDatabasePlayerRepository(
      {
        baseUrl: 'https://db.local.test/v1',
        playerId: state.id,
        fetchImpl: errorFetch,
      },
      fallback,
    );
    const loaded = await remoteWithFallback.loadPlayer();
    expect(loaded?.id).toBe(state.id);

    const remoteNoFallback = new RemoteDatabasePlayerRepository({
      baseUrl: 'https://db.local.test/v1',
      playerId: state.id,
      fetchImpl: errorFetch,
    });
    await expect(remoteNoFallback.savePlayer(state)).rejects.toThrow(
      'Remote save failed with HTTP 500',
    );
  });
});
