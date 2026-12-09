import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserPlayerRepository,
  PERSISTENCE_SCHEMA_VERSION,
  RemoteDatabasePlayerRepository,
  createDefaultPlayerState,
} from '../../src/persistence';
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
});
