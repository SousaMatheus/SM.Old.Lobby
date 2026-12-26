import { describe, expect, it, vi } from 'vitest';
import {
  PERSISTENCE_SCHEMA_VERSION,
  RemoteDatabasePlayerRepository,
  createDefaultPlayerState,
} from '../../src/persistence';
import { sanitizePlayerState } from '../../src/engine';
import type { PlayerRepository, PlayerState } from '../../src/types/contracts';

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

function createInMemoryRepository(): PlayerRepository {
  let stored: PlayerState | null = null;
  return {
    async loadPlayer() {
      return stored;
    },
    async savePlayer(state) {
      stored = state;
    },
    exportSnapshot(state) {
      return JSON.stringify({
        schemaVersion: PERSISTENCE_SCHEMA_VERSION,
        savedAt: Date.now(),
        state: { ...state, combatLevel: 3 },
      });
    },
  };
}

describe('RemoteDatabasePlayerRepository', () => {
  it('saves and loads via remote HTTP port with optional fallback repository', async () => {
    const fallback = createInMemoryRepository();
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

  it('degrades gracefully to fallback when remote endpoint is unreachable', async () => {
    const fallback = createInMemoryRepository();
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
    const fallback = createInMemoryRepository();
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
