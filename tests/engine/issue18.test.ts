import { describe, it, expect } from 'vitest';
import {
  SHOP_ITEMS,
  ISSUE18_BUY_ITEMS,
  RESOURCE_SELL_PRICES,
  meetsEquipmentRequirements,
  getShopItemById,
} from '../../src/engine/shopCatalog';
import {
  GATHER_RECIPES,
  COOKING_RECIPES,
  FIREMAKING_RECIPES,
} from '../../src/engine/recipes';
import {
  runProgressionSimulation,
  ENDGAME_MIN_PLAYTIME_MS,
  getCookBurnChance,
} from '../../src/engine/progressionSimulator';
import {
  MALE_HAIR_STYLES,
  FEMALE_HAIR_STYLES,
  BEARD_STYLES,
  HAIR_COLORS,
  SKIN_COLORS,
  TOP_STYLES,
  BOTTOM_STYLES,
  BOOTS_STYLES,
  DYE_COLORS,
  sanitizeCharacterAppearance,
} from '../../src/character/appearanceCatalog';
import { OSRSCharacterAvatar } from '../../src/character/OSRSCharacterAvatar';
import { createDefaultPlayerState } from '../../src/persistence/defaultPlayerState';
import { xpForLevel } from '../../src/engine/xpTable';
import {
  executeBuyTransaction,
  validatePlayerStateTransition,
} from '../../worker/stateValidation';
import { hasPreviewSource } from '../../src/ui/ItemPreview';
import { LobbyRoom } from '../../worker/lobbyRoom';

describe('Issue #18 — Canonical Economy, Recipes, Appearance & Endgame Authority', () => {
  it('registers all 64 canonical buy items, 32+1 tradeable resources, and 26+1 gather recipes with 3D previews', () => {
    expect(ISSUE18_BUY_ITEMS).toHaveLength(64);
    expect(SHOP_ITEMS.length).toBeGreaterThanOrEqual(66);

    const sellKeys = Object.keys(RESOURCE_SELL_PRICES);
    expect(sellKeys).toHaveLength(33); // 32 canonical + legacy rich_mineral_ore

    expect(Object.keys(GATHER_RECIPES)).toHaveLength(27); // 26 canonical + legacy rich_mineral_node
    expect(Object.keys(COOKING_RECIPES)).toHaveLength(6);
    expect(Object.keys(FIREMAKING_RECIPES)).toHaveLength(7);

    for (const item of SHOP_ITEMS) {
      expect(hasPreviewSource(item.itemId, item.slot), item.id).toBe(true);
    }
    for (const id of sellKeys) {
      expect(hasPreviewSource(id), id).toBe(true);
    }
  });

  it('enforces dual-skill, total-level, and 2,555-hour playtimeMs requirements on both client and server', () => {
    const now = 1_750_000_000_000;
    const base = createDefaultPlayerState('eg-1', 'EndgameTester', now);
    base.coins = 500_000_000;

    // 1. Dual-skill requirement: protoss_probe_beam requires WC 75 + Mining 75
    const probe = getShopItemById('protoss_probe_beam');
    expect(probe).toBeDefined();
    expect(
      meetsEquipmentRequirements(
        probe!.slot,
        probe!.itemId,
        base.skills,
        base.playtimeMs,
      ).ok,
    ).toBe(false);

    base.skills.woodcutting = { skill: 'woodcutting', level: 75, xp: xpForLevel(75) };
    expect(
      meetsEquipmentRequirements(
        probe!.slot,
        probe!.itemId,
        base.skills,
        base.playtimeMs,
      ).ok,
    ).toBe(false);

    base.skills.mining = { skill: 'mining', level: 75, xp: xpForLevel(75) };
    expect(
      meetsEquipmentRequirements(
        probe!.slot,
        probe!.itemId,
        base.skills,
        base.playtimeMs,
      ).ok,
    ).toBe(true);

    // 2. Endgame Tier 37 legacy armor: 154,000,000 GP + Total Lv 400 + 2,555h playtimeMs
    const forjaLegacy = getShopItemById('forja_legacy');
    expect(forjaLegacy).toBeDefined();
    expect(forjaLegacy!.price).toBe(154_000_000);
    expect(forjaLegacy!.minPlaytimeMs).toBe(ENDGAME_MIN_PLAYTIME_MS);
    expect(ENDGAME_MIN_PLAYTIME_MS).toBe(9_198_000_000);

    for (const skill of [
      'woodcutting',
      'mining',
      'fishing',
      'cooking',
      'firemaking',
    ] as const) {
      base.skills[skill] = { skill, level: 99, xp: xpForLevel(99) };
    }

    // 1 ms short of 2,555 hours -> rejected by both client check and server transaction
    base.playtimeMs = ENDGAME_MIN_PLAYTIME_MS - 1;
    expect(
      meetsEquipmentRequirements(
        forjaLegacy!.slot,
        forjaLegacy!.itemId,
        base.skills,
        base.playtimeMs,
      ).ok,
    ).toBe(false);
    const serverTooEarly = executeBuyTransaction(
      base,
      { shopItemId: 'forja_legacy', autoEquip: false },
      now,
    );
    expect(serverTooEarly.ok).toBe(false);

    // Exactly 2,555 hours -> accepted by server transaction
    base.playtimeMs = ENDGAME_MIN_PLAYTIME_MS;
    expect(
      meetsEquipmentRequirements(
        forjaLegacy!.slot,
        forjaLegacy!.itemId,
        base.skills,
        base.playtimeMs,
      ).ok,
    ).toBe(true);
    const serverExact = executeBuyTransaction(
      base,
      { shopItemId: 'forja_legacy', autoEquip: true },
      now,
    );
    expect(serverExact.ok).toBe(true);
    if (serverExact.ok) {
      expect(serverExact.gpDelta).toBe(-154_000_000);
      expect(serverExact.state.ownedEquipment.armors).toContain('forja_legacy');
      expect(serverExact.state.loadout.armorTrim).toBe('forja_legacy');
    }
  });

  it('migrates legacy accounts non-destructively while preserving XP, GP, and legacy items', () => {
    const now = 1_750_000_000_000;
    const prev = createDefaultPlayerState('vet-1', 'LegacyVet', now - 10_000);
    prev.skills.woodcutting = {
      skill: 'woodcutting',
      level: 88,
      xp: xpForLevel(88) + 1234,
    };
    prev.ownedEquipment.armors.push('terran_marine', 'dominion_sovereign');
    prev.inventory.rich_mineral_ore = {
      itemId: 'rich_mineral_ore',
      quantity: 42,
      noted: true,
      totalAcquisitionMs: 100_000,
      lastUnitAcquisitionMs: 2_400,
      firstAcquiredAt: now - 100_000,
      lastAcquiredAt: now - 10_000,
    };
    delete (prev as { playtimeMs?: number }).playtimeMs;

    const result = validatePlayerStateTransition(prev, prev, 'vet-1', now);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.skills.woodcutting.xp).toBe(xpForLevel(88) + 1234);
      expect(result.state.ownedEquipment.armors).toContain('terran_marine');
      expect(result.state.ownedEquipment.armors).toContain('dominion_sovereign');
      expect(result.state.inventory.rich_mineral_ore?.quantity).toBe(42);
      expect(result.state.playtimeMs).toBeGreaterThanOrEqual(0);
    }

    // Passing custom appearance is sanitized and preserved across saves
    const withApp = {
      ...prev,
      loadout: {
        ...prev.loadout,
        appearance: sanitizeCharacterAppearance(
          { hairStyle: 'mohawk', beardStyle: 'woodsman' },
          'male',
        ),
      },
    };
    const appResult = validatePlayerStateTransition(prev, withApp, 'vet-1', now);
    expect(appResult.ok).toBe(true);
    if (appResult.ok) {
      expect(appResult.state.loadout.appearance?.hairStyle).toBe('mohawk');
      expect(appResult.state.loadout.appearance?.beardStyle).toBe('woodsman');
    }

    // Burning maple_logs (135 FM XP) is accepted by server Firemaking validation
    const fmPrev = createDefaultPlayerState('fm-1', 'MapleBurner', now - 5_000);
    fmPrev.skills.firemaking = { skill: 'firemaking', level: 45, xp: xpForLevel(45) };
    fmPrev.inventory.maple_logs = {
      itemId: 'maple_logs',
      quantity: 2,
      noted: true,
      totalAcquisitionMs: 4_800,
      lastUnitAcquisitionMs: 2_400,
      firstAcquiredAt: now - 10_000,
      lastAcquiredAt: now - 5_000,
    };
    const fmNext = structuredClone(fmPrev);
    fmNext.skills.firemaking.xp += 135;
    fmNext.inventory.maple_logs!.quantity = 1;
    const fmResult = validatePlayerStateTransition(fmPrev, fmNext, 'fm-1', now);
    expect(fmResult.ok).toBe(true);
  });

  it('exposes full free appearance catalog counts and hides hair/beard under closed helms', () => {
    expect(MALE_HAIR_STYLES).toHaveLength(11);
    expect(FEMALE_HAIR_STYLES).toHaveLength(9);
    expect(BEARD_STYLES).toHaveLength(9);
    expect(HAIR_COLORS).toHaveLength(12);
    expect(SKIN_COLORS).toHaveLength(8);
    expect(TOP_STYLES).toHaveLength(11);
    expect(BOTTOM_STYLES).toHaveLength(10);
    expect(BOOTS_STYLES).toHaveLength(3);
    expect(DYE_COLORS).toHaveLength(16);

    const sanitized = sanitizeCharacterAppearance(
      { hairStyle: 'mohawk', beardStyle: 'woodsman' },
      'male',
    );
    expect(sanitized.hairStyle).toBe('mohawk');
    expect(sanitized.beardStyle).toBe('woodsman');

    const baseLoadout = {
      username: 'AppearanceQA',
      bodyType: 'male' as const,
      armorTrim: 'none' as const,
      amulet: 'none' as const,
      cape: 'none' as const,
      heldTool: 'bronze_axe' as const,
      appearance: sanitized,
    };
    const avatar = new OSRSCharacterAvatar(baseLoadout);
    expect(avatar.group.getObjectByName('appearance_hair_mohawk')).toBeDefined();
    expect(avatar.group.getObjectByName('appearance_beard_woodsman')).toBeDefined();

    // Equipping closed full helm removes/hides hair & beard; unequipping restores them
    avatar.setLoadout({ ...baseLoadout, armorTrim: 'rune' });
    expect(avatar.group.getObjectByName('appearance_hair_mohawk')).toBeUndefined();
    expect(avatar.group.getObjectByName('appearance_beard_woodsman')).toBeUndefined();

    avatar.setLoadout({ ...baseLoadout, armorTrim: 'none' });
    expect(avatar.group.getObjectByName('appearance_hair_mohawk')).toBeDefined();
    expect(avatar.group.getObjectByName('appearance_beard_woodsman')).toBeDefined();
    avatar.dispose();
  });

  it('runs the integrated progression simulator and verifies the accepted 340h Mining target', () => {
    const sim = runProgressionSimulation();
    expect(Object.keys(sim.skills)).toHaveLength(5);
    expect(sim.skills.mining.targetHours).toBe(340);
    expect(sim.skills.mining.incompatibleWithCaps).toBe(false);
    expect(sim.miningConflict.detected).toBe(false);
    expect(sim.miningConflict.theoreticalFloorHours).toBeLessThanOrEqual(
      sim.skills.mining.maxAcceptableHours,
    );
    expect(sim.miningConflict.alternatives).toHaveLength(4);

    // Cooking burn curve decreases as level increases and hits 0 at high margin
    expect(getCookBurnChance(1, 1)).toBeGreaterThan(0);
    expect(getCookBurnChance(35, 1)).toBe(0);
    expect(getCookBurnChance(20, 1)).toBeLessThan(getCookBurnChance(1, 1));
  });

  it('broadcasts endgame_announced idempotently once per player+item in LobbyRoom', async () => {
    const storageMap = new Map<string, unknown>();
    const sockets: Array<{
      sent: string[];
      attachment: unknown;
      send: (d: string) => void;
      close: () => void;
      serializeAttachment: (v: unknown) => void;
      deserializeAttachment: () => unknown;
    }> = [];

    const makeWs = () => {
      const ws = {
        sent: [] as string[],
        attachment: null as unknown,
        send(d: string) {
          ws.sent.push(d);
        },
        close() {},
        serializeAttachment(v: unknown) {
          ws.attachment = v;
        },
        deserializeAttachment() {
          return ws.attachment;
        },
      };
      sockets.push(ws);
      return ws;
    };

    const ctx = {
      storage: {
        async get<T>(key: string): Promise<T | undefined> {
          return storageMap.get(key) as T | undefined;
        },
        async put(key: string, value: unknown): Promise<void> {
          storageMap.set(key, value);
        },
        async setAlarm(): Promise<void> {},
      },
      getWebSockets() {
        return sockets;
      },
      acceptWebSocket() {},
    };

    const room = new LobbyRoom(ctx as never, {} as never);
    const ws = makeWs();
    ws.serializeAttachment({
      playerId: 'hero-1',
      authUserId: 'hero-1',
      sessionTokenHash: 'tok-1',
      idleExpiresAt: Date.now() + 2_100_000,
    });

    await room.webSocketMessage(
      ws as never,
      JSON.stringify({
        type: 'join',
        player: {
          id: 'hero-1',
          position: { x: 0, y: 0, z: 0 },
          activeAction: { type: 'idle', startedAt: Date.now() },
          loadout: {
            username: 'Hero',
            armorTrim: 'forja_legacy',
            amulet: 'none',
            cape: 'none',
            heldTool: 'bronze_axe',
          },
          combatLevel: 3,
          lastSeenAt: Date.now(),
        },
      }),
    );

    const payload = JSON.stringify({
      type: 'endgame_equipped',
      itemId: 'forja_legacy',
      itemName: 'Forja — Legado',
      family: 'forja',
    });
    await room.webSocketMessage(ws as never, payload);
    await room.webSocketMessage(ws as never, payload);

    const announcements = ws.sent
      .map((s) => JSON.parse(s) as { type: string; itemId?: string })
      .filter((m) => m.type === 'endgame_announced');
    expect(announcements).toHaveLength(1);
    expect(announcements[0]!.itemId).toBe('forja_legacy');
  });
});
