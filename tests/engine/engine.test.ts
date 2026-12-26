import { describe, expect, it } from 'vitest';
import {
  ALL_SKILLS,
  COMBAT_LEVEL,
  COOKING_MESSAGES,
  FIREMAKING_RECIPE,
  GameEngine,
  addNotedItem,
  consumeNotedItem,
  createInitialPlayerState,
  formatAcquisitionDuration,
  formatOsrsStackCount,
  getItemHoverTooltipData,
  getItemQuantity,
  getGatherSuccessChance,
  getSkillTickDurationMs,
  levelForXp,
  levelProgressRatio,
  sanitizePlayerState,
  xpForLevel,
  xpToNextLevel,
} from '../../src/engine';
import type { PlayerState, WorldInteractableNode } from '../../src/types/contracts';

const TEST_NODES: WorldInteractableNode[] = [
  {
    id: 'yew-1',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: 1, y: 0, z: 4 },
    infinite: true,
    examineText: 'A gnarled old yew tree.',
  },
  {
    id: 'runite-1',
    kind: 'runite_rock',
    label: 'Runite rocks',
    position: { x: -1, y: 0, z: 4 },
    infinite: true,
    examineText: 'A rich vein of runite ore.',
  },
  {
    id: 'fish-cage-1',
    kind: 'fishing_spot_cage',
    label: 'Fishing spot (Cage)',
    position: { x: 0, y: 0, z: 5 },
    infinite: true,
    examineText: 'Lobsters are bubbling here.',
  },
  {
    id: 'fish-harpoon-1',
    kind: 'fishing_spot_harpoon',
    label: 'Fishing spot (Harpoon)',
    position: { x: 0, y: 0, z: 3 },
    infinite: true,
    examineText: 'Swordfish are darting beneath the surface.',
  },
  {
    id: 'range-1',
    kind: 'cooking_range',
    label: 'Oakbridge cooking range',
    position: { x: 1, y: 0, z: 5 },
    infinite: true,
    examineText: 'A sturdy Oakbridge cooking range.',
  },
  {
    id: 'far-yew',
    kind: 'yew_tree',
    label: 'Distant Yew tree',
    position: { x: 15, y: 0, z: 4 },
    infinite: true,
    examineText: 'A distant yew tree.',
  },
];

describe('OSRS XP Table & Level Curve', () => {
  it('matches authentic OSRS XP thresholds for levels 1..99', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(83);
    expect(xpForLevel(3)).toBe(174);
    expect(xpForLevel(10)).toBe(1_154);
    expect(xpForLevel(50)).toBe(101_333);
    expect(xpForLevel(92)).toBe(6_517_253);
    expect(xpForLevel(99)).toBe(13_034_431);
  });

  it('computes levelForXp accurately at boundaries', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(82)).toBe(1);
    expect(levelForXp(83)).toBe(2);
    expect(levelForXp(173)).toBe(2);
    expect(levelForXp(174)).toBe(3);
    expect(levelForXp(13_034_430)).toBe(98);
    expect(levelForXp(13_034_431)).toBe(99);
    expect(levelForXp(200_000_000)).toBe(99);
  });

  it('computes xpToNextLevel and levelProgressRatio accurately', () => {
    expect(xpToNextLevel(0)).toBe(83);
    expect(xpToNextLevel(83)).toBe(174 - 83);
    expect(xpToNextLevel(13_034_431)).toBe(0);
    expect(levelProgressRatio(0)).toBe(0);
    expect(levelProgressRatio(13_034_431)).toBe(1);
  });

  it('speeds up gather ticks smoothly from Level 1 to Level 99 without gating', () => {
    expect(getSkillTickDurationMs('woodcutting', 1)).toBe(4800);
    expect(getSkillTickDurationMs('woodcutting', 99)).toBe(2600);
    expect(getSkillTickDurationMs('mining', 1)).toBe(5400);
    expect(getSkillTickDurationMs('mining', 50)).toBeLessThan(
      getSkillTickDurationMs('mining', 1),
    );
    expect(getSkillTickDurationMs('fishing', 99)).toBe(2600);
  });

  it('scales gather rarity chance from Level 1 to Level 99 with dragon tool bonus', () => {
    expect(getGatherSuccessChance('runite_rock', 1)).toBeCloseTo(0.15, 5);
    expect(getGatherSuccessChance('runite_rock', 99)).toBeCloseTo(0.52, 5);
    expect(getGatherSuccessChance('yew_tree', 1)).toBeCloseTo(0.22, 5);
    expect(getGatherSuccessChance('yew_tree', 1, 'dragon_axe')).toBeCloseTo(0.27, 5);
    expect(getGatherSuccessChance('runite_rock', 50, 'dragon_pickaxe')).toBeGreaterThan(
      getGatherSuccessChance('runite_rock', 50, 'rune_pickaxe'),
    );
  });
});

describe('Combat Level 3 Invariant & Initial State', () => {
  it('initializes every player at Combat Level 3 with all 5 skills at Level 1 (0 XP)', () => {
    const state = createInitialPlayerState({ username: 'ZezimaJr' }, 1_000);
    expect(state.combatLevel).toBe(COMBAT_LEVEL);
    expect(state.combatLevel).toBe(3);

    for (const skill of ALL_SKILLS) {
      expect(state.skills[skill]).toEqual({ skill, level: 1, xp: 0 });
    }
    expect(state.inventory).toEqual({});
  });

  it('enforces Combat Level 3 even if persisted state is tampered or skills hit Level 99', () => {
    const tampered = createInitialPlayerState();
    (tampered as unknown as { combatLevel: number }).combatLevel = 126;
    tampered.skills.woodcutting.xp = 13_034_431;
    tampered.skills.woodcutting.level = 1;

    const sanitized = sanitizePlayerState(tampered as PlayerState);
    expect(sanitized.combatLevel).toBe(3);
    expect(sanitized.skills.woodcutting.level).toBe(99);
  });
});

describe('Noted Inventory, Formatting & Hover Acquisition Tooltips', () => {
  it('formats acquisition durations cleanly across seconds, minutes, and hours', () => {
    expect(formatAcquisitionDuration(0)).toBe('0.0s');
    expect(formatAcquisitionDuration(45_200)).toBe('45.2s');
    expect(formatAcquisitionDuration(728_000)).toBe('12m 08s');
    expect(formatAcquisitionDuration(3_852_000)).toBe('1h 04m 12s');
  });

  it('formats OSRS stack counts with K and M notation', () => {
    expect(formatOsrsStackCount(42)).toBe('42');
    expect(formatOsrsStackCount(99_999)).toBe('99999');
    expect(formatOsrsStackCount(100_000)).toBe('100K');
    expect(formatOsrsStackCount(1_250_500)).toBe('1250K');
    expect(formatOsrsStackCount(10_000_000)).toBe('10M');
  });

  it('stores all items as Noted (noted: true), stacks infinitely, and computes tooltip stats', () => {
    const inv = {};
    addNotedItem(inv, 'yew_logs', 1, 3600, 10_000);
    addNotedItem(inv, 'yew_logs', 1, 3400, 14_000);
    const stack = addNotedItem(inv, 'yew_logs', 100_000, 2200, 20_000);

    expect(stack.noted).toBe(true);
    expect(stack.quantity).toBe(100_002);
    expect(stack.lastUnitAcquisitionMs).toBe(2200);
    expect(stack.totalAcquisitionMs).toBe(3600 + 3400 + 100_000 * 2200);

    const tooltip = getItemHoverTooltipData(stack);
    expect(tooltip.displayName).toBe('Yew logs');
    expect(tooltip.noted).toBe(true);
    expect(tooltip.notedLabel).toBe('Yew logs (Noted)');
    expect(tooltip.formattedQuantity).toBe('100K');
    expect(tooltip.exactQuantity).toBe('100,002');
    expect(tooltip.formattedLastUnitAcquisitionTime).toBe('2.2s');
    expect(tooltip.totalAcquisitionMs).toBe(stack.totalAcquisitionMs);
  });

  it('consumes noted items cleanly and removes empty stacks', () => {
    const inv = {};
    addNotedItem(inv, 'yew_logs', 2, 3600, 1_000);

    expect(consumeNotedItem(inv, 'yew_logs', 1)).toEqual({ ok: true, remaining: 1 });
    expect(getItemQuantity(inv, 'yew_logs')).toBe(1);

    expect(consumeNotedItem(inv, 'yew_logs', 1)).toEqual({ ok: true, remaining: 0 });
    expect(getItemQuantity(inv, 'yew_logs')).toBe(0);

    expect(consumeNotedItem(inv, 'yew_logs', 1)).toEqual({ ok: false, remaining: 0 });
  });
});

describe('GameEngine — All 5 Skills from Level 1', () => {
  it('Woodcutting at yew_tree grants Noted yew_logs + 175 XP, auto-selects axe, and tracks acquisition time', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({ heldTool: 'none' }, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    const startEvents = engine.interactWithNode('yew-1', 1_000);
    expect(engine.getState().loadout.heldTool).toBe('rune_axe');
    expect(startEvents.some((e) => e.type === 'skill_sound_tick')).toBe(true);

    // Step exact Lv 1 tick duration (4800ms)
    const lv1Tick = getSkillTickDurationMs('woodcutting', 1);
    const tick1 = engine.step(lv1Tick, 1_000 + lv1Tick);
    const state = engine.getState();

    expect(state.combatLevel).toBe(3);
    expect(state.skills.woodcutting.xp).toBe(175);
    expect(state.skills.woodcutting.level).toBe(3); // 175 XP >= 174 (Lv 3)
    expect(state.inventory.yew_logs?.noted).toBe(true);
    expect(state.inventory.yew_logs?.quantity).toBe(1);
    expect(state.inventory.yew_logs?.lastUnitAcquisitionMs).toBe(lv1Tick);
    expect(state.inventory.yew_logs?.totalAcquisitionMs).toBe(lv1Tick);
    expect(tick1.some((e) => e.type === 'item_acquired')).toBe(true);
    expect(tick1.some((e) => e.type === 'level_up' && e.newLevel === 3)).toBe(true);

    // Preserves dragon_axe if selected
    engine.updateLoadout({ heldTool: 'dragon_axe' }, 6_000);
    engine.interactWithNode('yew-1', 6_100);
    expect(engine.getState().loadout.heldTool).toBe('dragon_axe');
  });

  it('accumulates failed gather attempts into totalAcquisitionMs for rarer drops', () => {
    const rolls = [0.99, 0.95, 0.05];
    let i = 0;
    const engine = new GameEngine({
      initialState: createInitialPlayerState({ heldTool: 'rune_pickaxe' }, 0),
      nodes: TEST_NODES,
      rng: () => rolls[i++] ?? 0.05,
    });

    const lv1MiningTick = getSkillTickDurationMs('mining', 1);
    engine.interactWithNode('runite-1', 0);

    engine.step(lv1MiningTick, lv1MiningTick);
    expect(getItemQuantity(engine.getState().inventory, 'runite_ore')).toBe(0);
    expect(engine.getState().skills.mining.xp).toBe(0);

    engine.step(lv1MiningTick, lv1MiningTick * 2);
    expect(getItemQuantity(engine.getState().inventory, 'runite_ore')).toBe(0);

    engine.step(lv1MiningTick, lv1MiningTick * 3);
    expect(getItemQuantity(engine.getState().inventory, 'runite_ore')).toBe(1);
    expect(engine.getState().inventory.runite_ore?.lastUnitAcquisitionMs).toBe(
      lv1MiningTick * 3,
    );
    expect(engine.getState().inventory.runite_ore?.totalAcquisitionMs).toBe(
      lv1MiningTick * 3,
    );
  });

  it('Mining at runite_rock grants Noted runite_ore + 125 XP from Level 1', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({ heldTool: 'none' }, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    engine.interactWithNode('runite-1', 1_000);
    expect(engine.getState().loadout.heldTool).toBe('rune_pickaxe');

    const lv1Tick = getSkillTickDurationMs('mining', 1);
    engine.step(lv1Tick, 1_000 + lv1Tick);
    const state = engine.getState();
    expect(state.skills.mining.xp).toBe(125);
    expect(state.skills.mining.level).toBe(2);
    expect(state.inventory.runite_ore?.noted).toBe(true);
    expect(state.inventory.runite_ore?.quantity).toBe(1);
    expect(state.inventory.runite_ore?.totalAcquisitionMs).toBe(lv1Tick);
  });

  it('Fishing supports both cage (raw_lobster, 90 XP) and harpoon (raw_swordfish, 100 XP) from Level 1', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({}, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    // Lobster cage
    engine.interactWithNode('fish-cage-1', 1_000);
    expect(engine.getState().loadout.heldTool).toBe('lobster_pot');
    const lv1Tick = getSkillTickDurationMs('fishing', 1);
    engine.step(lv1Tick, 1_000 + lv1Tick);
    expect(engine.getState().inventory.raw_lobster?.quantity).toBe(1);
    expect(engine.getState().inventory.raw_lobster?.noted).toBe(true);
    expect(engine.getState().skills.fishing.xp).toBe(90);

    // Harpoon swordfish (Lv 2 tick duration)
    engine.interactWithNode('fish-harpoon-1', 7_000);
    expect(engine.getState().loadout.heldTool).toBe('harpoon');
    const lv2Tick = getSkillTickDurationMs(
      'fishing',
      engine.getState().skills.fishing.level,
    );
    engine.step(lv2Tick, 7_000 + lv2Tick);
    expect(engine.getState().inventory.raw_swordfish?.quantity).toBe(1);
    expect(engine.getState().inventory.raw_swordfish?.noted).toBe(true);
    expect(engine.getState().skills.fishing.xp).toBe(190);
  });

  it('Firemaking requires yew_logs, consumes 1 log, spawns a 90s WorldFire, and grants 202.5 XP', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({}, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    // Fails without yew_logs
    const failEvents = engine.startFiremaking(1_000);
    expect(failEvents).toContainEqual(
      expect.objectContaining({
        type: 'game_message',
        text: FIREMAKING_RECIPE.missingLogsMessage,
      }),
    );
    expect(engine.getFires()).toHaveLength(0);

    // Chop 1 yew log first
    engine.interactWithNode('yew-1', 2_000);
    const wcTick = getSkillTickDurationMs('woodcutting', 1);
    engine.step(wcTick, 2_000 + wcTick);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(1);

    // Light fire
    engine.startFiremaking(8_000);
    expect(engine.getState().loadout.heldTool).toBe('tinderbox');
    const fmDuration = getSkillTickDurationMs('firemaking', 1);
    const fmEvents = engine.step(fmDuration, 8_000 + fmDuration);

    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(0);
    expect(engine.getState().skills.firemaking.xp).toBe(202.5);
    expect(engine.getFires()).toHaveLength(1);
    const fire = engine.getFires()[0];
    expect(fire.expiresAt - fire.createdAt).toBe(90_000);
    expect(fmEvents.some((e) => e.type === 'fire_lit')).toBe(true);

    // Fire expires after 90s
    const expireEvents = engine.step(100, fire.expiresAt + 1);
    expect(engine.getFires()).toHaveLength(0);
    expect(expireEvents).toContainEqual(
      expect.objectContaining({
        type: 'fire_expired',
        fireId: fire.id,
      }),
    );
  });

  it('Cooking STRICTLY requires caught raw fish and an active campfire or cooking range', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({}, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    // 1. Fails if player has NO caught raw fish
    const noFishEvents = engine.interactWithNode('range-1', 1_000);
    expect(noFishEvents).toContainEqual(
      expect.objectContaining({
        type: 'game_message',
        text: COOKING_MESSAGES.noRawFish,
      }),
    );

    // 2. Catch 1 raw_lobster and 1 raw_swordfish
    engine.interactWithNode('fish-cage-1', 2_000);
    engine.step(getSkillTickDurationMs('fishing', 1), 7_000);

    engine.interactWithNode('fish-harpoon-1', 8_000);
    engine.step(
      getSkillTickDurationMs('fishing', engine.getState().skills.fishing.level),
      13_000,
    );

    expect(getItemQuantity(engine.getState().inventory, 'raw_lobster')).toBe(1);
    expect(getItemQuantity(engine.getState().inventory, 'raw_swordfish')).toBe(1);

    // 3. Fails if no heat source exists (create isolated engine without range/fire)
    const noHeatEngine = new GameEngine({
      initialState: engine.getState(),
      nodes: [],
      rng: () => 0,
    });
    const noHeatEvents = noHeatEngine.startCooking(undefined, 'raw_lobster', 14_000);
    expect(noHeatEvents).toContainEqual(
      expect.objectContaining({
        type: 'game_message',
        text: COOKING_MESSAGES.noHeatSource,
      }),
    );

    // 4. Light a campfire and cook raw_lobster on the campfire
    engine.interactWithNode('yew-1', 14_000);
    engine.step(getSkillTickDurationMs('woodcutting', 1), 19_000);
    engine.startFiremaking(20_000);
    engine.step(getSkillTickDurationMs('firemaking', 1), 24_000);
    const fireId = engine.getFires()[0].id;

    engine.startCooking(fireId, 'raw_lobster', 25_000);
    const cook1Duration = getSkillTickDurationMs('cooking', 1);
    const cook1Events = engine.step(cook1Duration, 25_000 + cook1Duration);

    expect(getItemQuantity(engine.getState().inventory, 'raw_lobster')).toBe(0);
    expect(getItemQuantity(engine.getState().inventory, 'lobster')).toBe(1);
    expect(engine.getState().inventory.lobster?.noted).toBe(true);
    expect(engine.getState().inventory.lobster?.lastUnitAcquisitionMs).toBe(
      cook1Duration,
    );
    expect(engine.getState().skills.cooking.xp).toBe(120);
    expect(
      cook1Events.some((e) => e.type === 'fish_cooked' && e.cookedItemId === 'lobster'),
    ).toBe(true);

    // 5. Cook remaining raw_swordfish on the cooking_range
    engine.interactWithNode('range-1', 30_000, { preferredCookItem: 'raw_swordfish' });
    const cook2Duration = getSkillTickDurationMs(
      'cooking',
      engine.getState().skills.cooking.level,
    );
    const cook2Events = engine.step(cook2Duration, 30_000 + cook2Duration);

    expect(getItemQuantity(engine.getState().inventory, 'raw_swordfish')).toBe(0);
    expect(getItemQuantity(engine.getState().inventory, 'swordfish')).toBe(1);
    expect(engine.getState().inventory.swordfish?.noted).toBe(true);
    expect(engine.getState().skills.cooking.xp).toBe(260); // 120 + 140
    expect(
      cook2Events.some(
        (e) => e.type === 'fish_cooked' && e.cookedItemId === 'swordfish',
      ),
    ).toBe(true);
    expect(engine.getState().activeAction.type).toBe('idle');
  });

  it('walks to distant nodes and automatically begins skilling upon arrival', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({}, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    engine.interactWithNode('far-yew', 1_000);
    expect(engine.getState().activeAction.type).toBe('walking');

    // Walk across 15 units at 4.8 units/sec (~3.1s)
    const walkEvents = engine.step(4_000, 5_000);
    expect(engine.getState().activeAction.type).toBe('woodcutting');
    expect(walkEvents.some((e) => e.type === 'skill_sound_tick')).toBe(true);
  });

  it('tracks cumulative acquisition time accurately across multiple units', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({}, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    engine.interactWithNode('yew-1', 0);

    // Step in small 500ms increments until 3 logs are gathered
    let t = 0;
    let totalActiveMs = 0;
    while (getItemQuantity(engine.getState().inventory, 'yew_logs') < 3) {
      t += 500;
      totalActiveMs += 500;
      engine.step(500, t);
    }

    const stack = engine.getState().inventory.yew_logs!;
    expect(stack.quantity).toBe(3);
    // Cumulative acquisition ms + remaining in-progress elapsedSkillMs equals totalActiveMs exactly
    const inProgressMs = engine.getState().activeAction.elapsedSkillMs;
    expect(stack.totalAcquisitionMs + inProgressMs).toBe(totalActiveMs);
    expect(stack.lastUnitAcquisitionMs).toBeGreaterThan(0);
  });

  it('supports 100% AFK Bonfire Firemaking: refreshes nearby fire without duplicating and burns until yew_logs hits 0', () => {
    const initial = createInitialPlayerState({}, 0);
    addNotedItem(initial.inventory, 'yew_logs', 3, 4800, 1_000);

    const engine = new GameEngine({
      initialState: initial,
      nodes: TEST_NODES,
      rng: () => 0,
    });

    engine.startFiremaking(2_000);

    // Burn 1st log
    const tick1 = getSkillTickDurationMs('firemaking', 1);
    const t1 = 2_000 + tick1;
    engine.step(tick1, t1);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(2);
    expect(engine.getState().activeAction.type).toBe('firemaking');
    expect(engine.getFires()).toHaveLength(1);
    const firstFireId = engine.getFires()[0].id;
    const firstExpiresAt = engine.getFires()[0].expiresAt;

    // Burn 2nd log -> refreshes existing fire instead of stacking a duplicate
    const tick2 = getSkillTickDurationMs(
      'firemaking',
      engine.getState().skills.firemaking.level,
    );
    const t2 = t1 + tick2;
    const events2 = engine.step(tick2, t2);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(1);
    expect(engine.getState().activeAction.type).toBe('firemaking');
    expect(engine.getFires()).toHaveLength(1);
    expect(engine.getFires()[0].id).toBe(firstFireId);
    expect(engine.getFires()[0].expiresAt).toBe(t2 + FIREMAKING_RECIPE.fireDurationMs);
    expect(engine.getFires()[0].expiresAt).toBeGreaterThan(firstExpiresAt);
    expect(events2.some((e) => e.type === 'fire_lit')).toBe(true);

    // Burn 3rd (final) log -> stops cleanly when 0 logs remain
    const tick3 = getSkillTickDurationMs(
      'firemaking',
      engine.getState().skills.firemaking.level,
    );
    const t3 = t2 + tick3;
    engine.step(tick3, t3);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(0);
    expect(engine.getState().activeAction.type).toBe('idle');
    expect(engine.getFires()).toHaveLength(1);
    expect(engine.getState().skills.firemaking.xp).toBe(202.5 * 3);
  });
});
