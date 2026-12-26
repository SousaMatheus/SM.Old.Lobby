import { describe, expect, it } from 'vitest';
import {
  ALL_SKILLS,
  COMBAT_LEVEL,
  COOKING_MESSAGES,
  FIREMAKING_RECIPE,
  FIREMAKING_RECIPES,
  GameEngine,
  addNotedItem,
  consumeNotedItem,
  createInitialPlayerState,
  formatAcquisitionDuration,
  formatOsrsStackCount,
  getGatherSuccessChance,
  getItemHoverTooltipData,
  getItemQuantity,
  getSkillTickDurationMs,
  levelForXp,
  levelProgressRatio,
  sanitizePlayerState,
  xpForLevel,
  xpToNextLevel,
} from '../../src/engine';
import {
  CURRENT_ECONOMY_VERSION,
  type PlayerState,
  type WorldInteractableNode,
} from '../../src/types/contracts';

const TEST_NODES: WorldInteractableNode[] = [
  {
    id: 'normal-1',
    kind: 'normal_tree',
    label: 'Tree',
    position: { x: 1, y: 0, z: 4 },
    infinite: true,
    examineText: 'A sturdy Oakbridge tree.',
  },
  {
    id: 'yew-1',
    kind: 'yew_tree',
    label: 'Yew tree',
    position: { x: 1, y: 0, z: 4 },
    infinite: true,
    examineText: 'A gnarled old yew tree.',
  },
  {
    id: 'copper-1',
    kind: 'copper_rock',
    label: 'Copper rocks',
    position: { x: -1, y: 0, z: 4 },
    infinite: true,
    examineText: 'A rocky outcrop containing copper ore.',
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
    id: 'fish-net-1',
    kind: 'fishing_spot_net',
    label: 'Fishing spot (Net)',
    position: { x: 0, y: 0, z: 5 },
    infinite: true,
    examineText: 'Small fish are swimming in the shallows.',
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
    id: 'far-normal',
    kind: 'normal_tree',
    label: 'Distant Tree',
    position: { x: 15, y: 0, z: 4 },
    infinite: true,
    examineText: 'A distant normal tree.',
  },
];

function createSkilledState(
  overrides: {
    woodcutting?: number;
    mining?: number;
    fishing?: number;
    cooking?: number;
    firemaking?: number;
    extraTools?: PlayerState['ownedEquipment']['tools'];
    heldTool?: PlayerState['loadout']['heldTool'];
  } = {},
): PlayerState {
  const base = createInitialPlayerState(
    overrides.heldTool ? { heldTool: overrides.heldTool } : {},
    0,
  );
  for (const skill of ALL_SKILLS) {
    const level = overrides[skill];
    if (level && level > 1) {
      base.skills[skill] = { skill, level, xp: xpForLevel(level) };
    }
  }
  if (overrides.extraTools) {
    base.ownedEquipment.tools = Array.from(
      new Set([...base.ownedEquipment.tools, ...overrides.extraTools]),
    );
  }
  return base;
}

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

  it('speeds up gather ticks smoothly (~30%) from Level 1 to Level 99 plus -4% Terran Cutter bonus', () => {
    expect(getSkillTickDurationMs('woodcutting', 1)).toBe(4200);
    expect(getSkillTickDurationMs('woodcutting', 99)).toBe(2900);
    expect(getSkillTickDurationMs('mining', 1)).toBe(4800);
    expect(getSkillTickDurationMs('mining', 99)).toBe(3300);
    expect(getSkillTickDurationMs('mining', 50)).toBeLessThan(
      getSkillTickDurationMs('mining', 1),
    );
    expect(getSkillTickDurationMs('fishing', 99)).toBe(3000);
    // Terran Fusion Cutter applies bounded -4% tick reduction on Mining & Woodcutting
    expect(getSkillTickDurationMs('mining', 99, 'terran_cutter')).toBe(
      Math.round(3300 * 0.96),
    );
    expect(getSkillTickDurationMs('woodcutting', 99, 'terran_cutter')).toBe(
      Math.round(2900 * 0.96),
    );
    // No tick reduction on Fishing
    expect(getSkillTickDurationMs('fishing', 99, 'terran_cutter')).toBe(3000);
  });

  it('scales gather rarity chance from requiredLevel to 99 with tool bonus and rich mineral cap', () => {
    expect(getGatherSuccessChance('runite_rock', 85)).toBeCloseTo(0.16, 5);
    expect(getGatherSuccessChance('runite_rock', 99)).toBeCloseTo(0.28, 5);
    expect(getGatherSuccessChance('runite_rock', 99, 'terran_cutter')).toBeCloseTo(
      0.42,
      5,
    );
    expect(getGatherSuccessChance('yew_tree', 60)).toBeCloseTo(0.24, 5);
    expect(getGatherSuccessChance('yew_tree', 60, 'dragon_axe')).toBeCloseTo(0.36, 5);
    expect(
      getGatherSuccessChance('rich_mineral_rock', 99, 'terran_cutter'),
    ).toBeCloseTo(0.36, 5);
    expect(getGatherSuccessChance('runite_rock', 90, 'dragon_pickaxe')).toBeGreaterThan(
      getGatherSuccessChance('runite_rock', 90, 'rune_pickaxe'),
    );
  });
});

describe('Combat Level 3 Invariant & Unarmored Starter State', () => {
  it('initializes every player unarmored at Combat Level 3 with 0 GP and starter tools only', () => {
    const state = createInitialPlayerState({ username: 'ZezimaJr' }, 1_000);
    expect(state.combatLevel).toBe(COMBAT_LEVEL);
    expect(state.combatLevel).toBe(3);
    expect(state.coins).toBe(0);
    expect(state.economyVersion).toBe(CURRENT_ECONOMY_VERSION);
    expect(state.loadout.armorTrim).toBe('none');
    expect(state.loadout.amulet).toBe('none');
    expect(state.loadout.cape).toBe('none');
    expect(state.loadout.heldTool).toBe('bronze_axe');
    expect(state.ownedEquipment.armors).toEqual(['none']);
    expect(state.ownedEquipment.amulets).toEqual(['none']);
    expect(state.ownedEquipment.capes).toEqual(['none']);
    expect(state.ownedEquipment.tools).toEqual([
      'none',
      'bronze_axe',
      'bronze_pickaxe',
      'small_net',
      'tinderbox',
    ]);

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

describe('GameEngine — Level Gates, Tool Gates & All 5 Skills', () => {
  it('blocks Level 1 players from high-tier nodes and missing fishing tools with warning messages', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({}, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    const yewWarn = engine.interactWithNode('yew-1', 1_000);
    expect(
      yewWarn.some((e) => e.type === 'game_message' && e.category === 'warning'),
    ).toBe(true);
    expect(engine.getState().activeAction.type).toBe('idle');

    const runiteWarn = engine.interactWithNode('runite-1', 2_000);
    expect(
      runiteWarn.some((e) => e.type === 'game_message' && e.category === 'warning'),
    ).toBe(true);
    expect(engine.getState().activeAction.type).toBe('idle');

    // Has Lv 40 Fishing but lacks lobster_pot
    const noPotEngine = new GameEngine({
      initialState: createSkilledState({ fishing: 40 }),
      nodes: TEST_NODES,
      rng: () => 0,
    });
    const potWarn = noPotEngine.interactWithNode('fish-cage-1', 3_000);
    expect(
      potWarn.some(
        (e) =>
          e.type === 'game_message' &&
          e.category === 'warning' &&
          e.text.includes('Lobster Pot'),
      ),
    ).toBe(true);
    expect(noPotEngine.getState().activeAction.type).toBe('idle');
  });

  it('Level 1 Woodcutting (normal_tree), Mining (copper_rock), and Fishing (fishing_spot_net) work with starter tools', () => {
    const engine = new GameEngine({
      initialState: createInitialPlayerState({ heldTool: 'none' }, 0),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    // Normal tree with bronze_axe
    engine.interactWithNode('normal-1', 1_000);
    expect(engine.getState().loadout.heldTool).toBe('bronze_axe');
    const wcTick = getSkillTickDurationMs('woodcutting', 1);
    engine.step(wcTick, 1_000 + wcTick);
    expect(engine.getState().skills.woodcutting.xp).toBe(25);
    expect(engine.getState().inventory.logs?.quantity).toBe(1);

    // Copper rock with bronze_pickaxe
    engine.interactWithNode('copper-1', 6_000);
    expect(engine.getState().loadout.heldTool).toBe('bronze_pickaxe');
    const mineTick = getSkillTickDurationMs('mining', 1);
    engine.step(mineTick, 6_000 + mineTick);
    expect(engine.getState().skills.mining.xp).toBe(17.5);
    expect(engine.getState().inventory.copper_ore?.quantity).toBe(1);

    // Net fishing with small_net
    engine.interactWithNode('fish-net-1', 12_000);
    expect(engine.getState().loadout.heldTool).toBe('small_net');
    const fishTick = getSkillTickDurationMs('fishing', 1);
    engine.step(fishTick, 12_000 + fishTick);
    expect(engine.getState().skills.fishing.xp).toBe(10);
    expect(engine.getState().inventory.raw_shrimps?.quantity).toBe(1);
  });

  it('Woodcutting at yew_tree (Lv 60) grants Noted yew_logs + 175 XP and respects owned dragon_axe', () => {
    const engine = new GameEngine({
      initialState: createSkilledState({
        woodcutting: 60,
        heldTool: 'none',
        extraTools: ['rune_axe', 'dragon_axe'],
      }),
      nodes: TEST_NODES,
      rng: () => 0,
    });

    const startEvents = engine.interactWithNode('yew-1', 1_000);
    expect(engine.getState().loadout.heldTool).toBe('dragon_axe');
    expect(startEvents.some((e) => e.type === 'skill_sound_tick')).toBe(true);

    const wcTick = getSkillTickDurationMs('woodcutting', 60, 'dragon_axe');
    const startXp = engine.getState().skills.woodcutting.xp;
    const tick1 = engine.step(wcTick, 1_000 + wcTick);
    const state = engine.getState();

    expect(state.combatLevel).toBe(3);
    expect(state.skills.woodcutting.xp).toBe(startXp + 175);
    expect(state.inventory.yew_logs?.noted).toBe(true);
    expect(state.inventory.yew_logs?.quantity).toBe(1);
    expect(state.inventory.yew_logs?.lastUnitAcquisitionMs).toBe(wcTick);
    expect(tick1.some((e) => e.type === 'item_acquired')).toBe(true);
  });

  it('accumulates failed gather attempts into totalAcquisitionMs for rarer drops', () => {
    const rolls = [0.99, 0.95, 0.05];
    let i = 0;
    const engine = new GameEngine({
      initialState: createSkilledState({
        mining: 85,
        heldTool: 'rune_pickaxe',
        extraTools: ['rune_pickaxe'],
      }),
      nodes: TEST_NODES,
      rng: () => rolls[i++] ?? 0.05,
    });

    const lv85MiningTick = getSkillTickDurationMs('mining', 85, 'rune_pickaxe');
    engine.interactWithNode('runite-1', 0);

    engine.step(lv85MiningTick, lv85MiningTick);
    expect(getItemQuantity(engine.getState().inventory, 'runite_ore')).toBe(0);

    engine.step(lv85MiningTick, lv85MiningTick * 2);
    expect(getItemQuantity(engine.getState().inventory, 'runite_ore')).toBe(0);

    engine.step(lv85MiningTick, lv85MiningTick * 3);
    expect(getItemQuantity(engine.getState().inventory, 'runite_ore')).toBe(1);
    expect(engine.getState().inventory.runite_ore?.lastUnitAcquisitionMs).toBe(
      lv85MiningTick * 3,
    );
    expect(engine.getState().inventory.runite_ore?.totalAcquisitionMs).toBe(
      lv85MiningTick * 3,
    );
  });

  it('Fishing supports cage (Lv 40, lobster_pot) and harpoon (Lv 50, harpoon) when requirements are met', () => {
    const engine = new GameEngine({
      initialState: createSkilledState({
        fishing: 50,
        extraTools: ['lobster_pot', 'harpoon'],
      }),
      nodes: TEST_NODES,
      rng: () => 0,
    });
    const startXp = engine.getState().skills.fishing.xp;

    engine.interactWithNode('fish-cage-1', 1_000);
    expect(engine.getState().loadout.heldTool).toBe('lobster_pot');
    const fishTick = getSkillTickDurationMs('fishing', 50);
    engine.step(fishTick, 1_000 + fishTick);
    expect(engine.getState().inventory.raw_lobster?.quantity).toBe(1);
    expect(engine.getState().skills.fishing.xp).toBe(startXp + 90);

    engine.interactWithNode('fish-harpoon-1', 7_000);
    expect(engine.getState().loadout.heldTool).toBe('harpoon');
    const nextTick = getSkillTickDurationMs(
      'fishing',
      engine.getState().skills.fishing.level,
    );
    engine.step(nextTick, 7_000 + nextTick);
    expect(engine.getState().inventory.raw_swordfish?.quantity).toBe(1);
    expect(engine.getState().skills.fishing.xp).toBe(startXp + 190);
  });

  it('Firemaking burns tiered yew_logs (Lv 60), spawns a 90s WorldFire with logType, and grants 202.5 XP', () => {
    const engine = new GameEngine({
      initialState: createSkilledState({ woodcutting: 60, firemaking: 60 }),
      nodes: TEST_NODES,
      rng: () => 0,
    });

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
    const wcTick = getSkillTickDurationMs('woodcutting', 60);
    engine.step(wcTick, 2_000 + wcTick);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(1);

    // Light fire
    const startFmXp = engine.getState().skills.firemaking.xp;
    engine.startFiremaking(8_000, 'yew_logs');
    expect(engine.getState().loadout.heldTool).toBe('tinderbox');
    const fmDuration = getSkillTickDurationMs('firemaking', 60);
    const fmEvents = engine.step(fmDuration, 8_000 + fmDuration);

    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(0);
    expect(engine.getState().skills.firemaking.xp).toBe(startFmXp + 202.5);
    expect(engine.getFires()).toHaveLength(1);
    const fire = engine.getFires()[0];
    expect(fire.logType).toBe('yew_logs');
    expect(fire.expiresAt - fire.createdAt).toBe(
      FIREMAKING_RECIPES.yew_logs.fireDurationMs,
    );
    expect(fmEvents.some((e) => e.type === 'fire_lit')).toBe(true);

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
      initialState: createSkilledState({
        woodcutting: 60,
        firemaking: 60,
        fishing: 50,
        cooking: 45,
        extraTools: ['lobster_pot', 'harpoon'],
      }),
      nodes: TEST_NODES,
      rng: () => 0,
    });
    const startCookXp = engine.getState().skills.cooking.xp;

    // 1. Fails with no raw fish
    const noFishEvents = engine.interactWithNode('range-1', 1_000);
    expect(noFishEvents).toContainEqual(
      expect.objectContaining({
        type: 'game_message',
        text: COOKING_MESSAGES.noRawFish,
      }),
    );

    // 2. Catch 1 raw_lobster and 1 raw_swordfish
    engine.interactWithNode('fish-cage-1', 2_000);
    engine.step(getSkillTickDurationMs('fishing', 50), 7_000);
    engine.interactWithNode('fish-harpoon-1', 8_000);
    engine.step(
      getSkillTickDurationMs('fishing', engine.getState().skills.fishing.level),
      13_000,
    );

    expect(getItemQuantity(engine.getState().inventory, 'raw_lobster')).toBe(1);
    expect(getItemQuantity(engine.getState().inventory, 'raw_swordfish')).toBe(1);

    // 3. Fails if no heat source exists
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
    engine.step(getSkillTickDurationMs('woodcutting', 60), 19_000);
    engine.startFiremaking(20_000, 'yew_logs');
    engine.step(getSkillTickDurationMs('firemaking', 60), 24_000);
    const fireId = engine.getFires()[0].id;

    engine.startCooking(fireId, 'raw_lobster', 25_000);
    const cook1Duration = getSkillTickDurationMs('cooking', 45);
    const cook1Events = engine.step(cook1Duration, 25_000 + cook1Duration);

    expect(getItemQuantity(engine.getState().inventory, 'raw_lobster')).toBe(0);
    expect(getItemQuantity(engine.getState().inventory, 'lobster')).toBe(1);
    expect(engine.getState().skills.cooking.xp).toBe(startCookXp + 120);
    expect(
      cook1Events.some((e) => e.type === 'fish_cooked' && e.cookedItemId === 'lobster'),
    ).toBe(true);

    // 5. Cook remaining raw_swordfish on cooking_range
    engine.interactWithNode('range-1', 30_000, { preferredCookItem: 'raw_swordfish' });
    const cook2Duration = getSkillTickDurationMs(
      'cooking',
      engine.getState().skills.cooking.level,
    );
    const cook2Events = engine.step(cook2Duration, 30_000 + cook2Duration);

    expect(getItemQuantity(engine.getState().inventory, 'raw_swordfish')).toBe(0);
    expect(getItemQuantity(engine.getState().inventory, 'swordfish')).toBe(1);
    expect(engine.getState().skills.cooking.xp).toBe(startCookXp + 260);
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

    engine.interactWithNode('far-normal', 1_000);
    expect(engine.getState().activeAction.type).toBe('walking');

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

    engine.interactWithNode('normal-1', 0);

    let t = 0;
    let totalActiveMs = 0;
    while (getItemQuantity(engine.getState().inventory, 'logs') < 3) {
      t += 500;
      totalActiveMs += 500;
      engine.step(500, t);
    }

    const stack = engine.getState().inventory.logs!;
    expect(stack.quantity).toBe(3);
    const inProgressMs = engine.getState().activeAction.elapsedSkillMs;
    expect(stack.totalAcquisitionMs + inProgressMs).toBe(totalActiveMs);
    expect(stack.lastUnitAcquisitionMs).toBeGreaterThan(0);
  });

  it('supports 100% AFK Bonfire Firemaking: refreshes nearby fire without duplicating and burns until logs hit 0', () => {
    const initial = createSkilledState({ firemaking: 60 });
    addNotedItem(initial.inventory, 'yew_logs', 3, 4200, 1_000);
    const startFmXp = initial.skills.firemaking.xp;

    const engine = new GameEngine({
      initialState: initial,
      nodes: TEST_NODES,
      rng: () => 0,
    });

    engine.startFiremaking(2_000, 'yew_logs');

    const tick1 = getSkillTickDurationMs('firemaking', 60);
    const t1 = 2_000 + tick1;
    engine.step(tick1, t1);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(2);
    expect(engine.getState().activeAction.type).toBe('firemaking');
    expect(engine.getFires()).toHaveLength(1);
    const firstFireId = engine.getFires()[0].id;
    const firstExpiresAt = engine.getFires()[0].expiresAt;

    const tick2 = getSkillTickDurationMs(
      'firemaking',
      engine.getState().skills.firemaking.level,
    );
    const t2 = t1 + tick2;
    const events2 = engine.step(tick2, t2);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(1);
    expect(engine.getFires()).toHaveLength(1);
    expect(engine.getFires()[0].id).toBe(firstFireId);
    expect(engine.getFires()[0].expiresAt).toBe(
      t2 + FIREMAKING_RECIPES.yew_logs.fireDurationMs,
    );
    expect(engine.getFires()[0].expiresAt).toBeGreaterThan(firstExpiresAt);
    expect(events2.some((e) => e.type === 'fire_lit')).toBe(true);

    const tick3 = getSkillTickDurationMs(
      'firemaking',
      engine.getState().skills.firemaking.level,
    );
    const t3 = t2 + tick3;
    engine.step(tick3, t3);
    expect(getItemQuantity(engine.getState().inventory, 'yew_logs')).toBe(0);
    expect(engine.getState().activeAction.type).toBe('idle');
    expect(engine.getFires()).toHaveLength(1);
    expect(engine.getState().skills.firemaking.xp).toBe(startFmXp + 202.5 * 3);
  });
});
