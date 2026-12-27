import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type {
  CharacterBodyType,
  CharacterLoadout,
  LogItemId,
  OwnedEquipment,
  PlayerActionType,
  ToolId,
  WorldFire,
  WorldInteractableKind,
} from '../../src/types/contracts';
import {
  OSRSCharacterAvatar,
  createToolMesh,
  type SkillAnimationContext,
} from '../../src/character';
import {
  SkillActionClock,
  computeFootPlantTargets,
  computeRigidGripWorld,
  evaluateSkillClipPose,
  getClipEventMarkers,
  isRigidTwoHandedClip,
  resolveSkillClipId,
} from '../../src/character/skillAnimationSolver';
import {
  GLB_ASSET_MARKERS,
  SKILL_CLIPS,
  type SkillClipId,
} from '../../src/character/skillPosesData';
import {
  clearGlbAssetCache,
  isGlbAssetLoaded,
  registerGlbAssetForTest,
  type GlbAssetId,
} from '../../src/character/glbAssetCache';
import {
  DEFAULT_INTERACT_RADIUS,
  GameEngine,
  createInitialPlayerState,
} from '../../src/engine/GameEngine';
import { addNotedItem, type CookableFishId } from '../../src/engine/inventory';
import {
  COOKING_RECIPES,
  FIREMAKING_RECIPES,
  GATHER_RECIPES,
  resolveToolForSkill,
  type GatherNodeKind,
} from '../../src/engine/recipes';
import {
  ALL_SKILLS,
  getSkillTickDurationMs,
  xpForLevel,
} from '../../src/engine/xpTable';
import { findPath } from '../../src/world/pathfinding';
import { STATIC_WORLD_NODES, isWalkable } from '../../src/world/worldLayout';

const ALL_CLIP_IDS: readonly SkillClipId[] = [
  'talho',
  'veio',
  'cutter_lenha',
  'cutter_pedra',
  'rede',
  'mosca',
  'covo',
  'arpao_espada',
  'arpao_tubarao',
  'arpao_abissal',
  'pederneira',
  'chapa',
  'braseiro',
];

const ALL_AXES: readonly ToolId[] = [
  'bronze_axe',
  'iron_axe',
  'steel_axe',
  'mithril_axe',
  'adamant_axe',
  'rune_axe',
  'dragon_axe',
];

const ALL_PICKAXES: readonly ToolId[] = [
  'bronze_pickaxe',
  'iron_pickaxe',
  'steel_pickaxe',
  'mithril_pickaxe',
  'adamant_pickaxe',
  'rune_pickaxe',
  'dragon_pickaxe',
];

const ALL_LOGS: readonly LogItemId[] = [
  'logs',
  'oak_logs',
  'willow_logs',
  'maple_logs',
  'yew_logs',
  'magic_logs',
  'redwood_logs',
];

const ALL_COOKABLE_FISH: readonly CookableFishId[] = [
  'raw_shrimps',
  'raw_trout',
  'raw_lobster',
  'raw_swordfish',
  'raw_shark',
  'raw_anglerfish',
];

const STATIC_SKILL_NODE_IDS: readonly string[] = [
  // Cooking range (1)
  'oakbridge-cooking-range',
  // Fishing spots (7)
  'fishing-net-1',
  'fishing-fly-1',
  'fishing-cage-1',
  'fishing-cage-2',
  'fishing-harpoon-1',
  'fishing-shark-1',
  'fishing-angler-1',
  // Trees (9)
  'normal-tree-1',
  'oak-tree-1',
  'willow-tree-1',
  'maple-tree-1',
  'yew-tree-1',
  'yew-tree-2',
  'magic-tree-1',
  'magic-tree-2',
  'redwood-tree-1',
  // Mining rocks & industrial nodes (15)
  'copper-rock-1',
  'tin-rock-1',
  'iron-rock-1',
  'coal-rock-1',
  'gold-rock-1',
  'mithril-rock-1',
  'adamantite-rock-1',
  'runite-rock-1',
  'blue-mineral-1',
  'vespene-geyser',
  'rich-mineral-shard-1',
  'terrazine-vent-1',
  'khaydarin-crystal-1',
  'rich-mineral-1',
  'rich-mineral-2',
];

const ALL_OWNED_TOOLS: ToolId[] = [
  'none',
  ...ALL_AXES,
  ...ALL_PICKAXES,
  'gas_siphon',
  'terran_cutter',
  'zerg_drone_talons',
  'protoss_probe_beam',
  'small_net',
  'fly_fishing_rod',
  'lobster_pot',
  'harpoon',
  'dragon_harpoon',
  'fishing_rod',
  'tinderbox',
];

function createMaxedOwnedEquipment(): OwnedEquipment {
  return {
    armors: ['none', 'rune_g'],
    amulets: ['none', 'amulet_of_fury'],
    capes: ['none', 'woodcutting_cape'],
    tools: [...ALL_OWNED_TOOLS],
  };
}

function createMaxedEngine(options?: {
  x?: number;
  z?: number;
  rng?: () => number;
  fires?: WorldFire[];
  heldTool?: ToolId;
}): GameEngine {
  const now = 1_700_000_000_000;
  const state = createInitialPlayerState(
    {
      username: 'VauTester',
      heldTool: options?.heldTool ?? 'dragon_axe',
    },
    now,
    'vau-tester',
  );
  state.ownedEquipment = createMaxedOwnedEquipment();
  for (const skill of ALL_SKILLS) {
    state.skills[skill] = {
      skill,
      level: 99,
      xp: xpForLevel(99),
    };
  }
  state.position.x = options?.x ?? -2;
  state.position.z = options?.z ?? 2;

  return new GameEngine({
    initialState: state,
    nodes: [...STATIC_WORLD_NODES],
    fires: options?.fires ?? [],
    rng: options?.rng,
  });
}

function createMockGlbGroup(
  assetId: GlbAssetId,
  trackedGeos: THREE.BufferGeometry[],
  trackedMats: THREE.Material[],
): THREE.Group {
  const root = new THREE.Group();
  root.name = `mock_glb_${assetId}`;

  const geo = new THREE.BoxGeometry(0.1, 0.2, 0.1);
  const mat = new THREE.MeshStandardMaterial({ color: '#94a3b8' });
  trackedGeos.push(geo);
  trackedMats.push(mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = assetId === 'terran_cutter' ? 'chassis' : 'body';
  root.add(mesh);

  if (assetId === 'glove_L' || assetId === 'glove_R') {
    const fingers = new THREE.Group();
    fingers.name = 'fingers';
    const thumb = new THREE.Group();
    thumb.name = 'thumb';
    root.add(fingers, thumb);
  } else if (assetId === 'boot_L' || assetId === 'boot_R') {
    const toe = new THREE.Group();
    toe.name = 'toe';
    toe.position.set(0, -0.065, 0.083);
    root.add(toe);
  } else if (assetId === 'fly_fishing_rod') {
    const mid = new THREE.Group();
    mid.name = 'mid';
    const tip = new THREE.Group();
    tip.name = 'tip';
    root.add(mid, tip);
  } else if (assetId === 'small_net') {
    const bag = new THREE.Group();
    bag.name = 'bag';
    root.add(bag);
  } else if (assetId === 'terran_cutter') {
    // Shared chassis mesh + animated plasma mesh (cloned per instance by cache)
    const plasmaGeo = new THREE.OctahedronGeometry(0.04, 0);
    const plasmaMat = new THREE.MeshStandardMaterial({
      name: 'plasma',
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.0,
    });
    trackedGeos.push(plasmaGeo);
    trackedMats.push(plasmaMat);
    const plasma = new THREE.Mesh(plasmaGeo, plasmaMat);
    plasma.name = 'plasma';
    root.add(plasma);
  }

  return root;
}

afterEach(() => {
  clearGlbAssetCache();
});

// ============================================================================
// 1. All 5 skills & all 13 clips
// ============================================================================

describe('Oficina-do-Vau: All 5 skills & all 13 clips', () => {
  const clipResolutionMatrix: readonly {
    clipId: SkillClipId;
    action: PlayerActionType;
    tool: ToolId;
    nodeKind?: WorldInteractableKind;
    heatSourceKind?: 'cooking_range' | 'campfire';
  }[] = [
    { clipId: 'talho', action: 'woodcutting', tool: 'bronze_axe' },
    { clipId: 'veio', action: 'mining', tool: 'bronze_pickaxe' },
    { clipId: 'cutter_lenha', action: 'woodcutting', tool: 'terran_cutter' },
    { clipId: 'cutter_pedra', action: 'mining', tool: 'terran_cutter' },
    {
      clipId: 'rede',
      action: 'fishing',
      tool: 'small_net',
      nodeKind: 'fishing_spot_net',
    },
    {
      clipId: 'mosca',
      action: 'fishing',
      tool: 'fly_fishing_rod',
      nodeKind: 'fishing_spot_fly',
    },
    {
      clipId: 'covo',
      action: 'fishing',
      tool: 'lobster_pot',
      nodeKind: 'fishing_spot_cage',
    },
    {
      clipId: 'arpao_espada',
      action: 'fishing',
      tool: 'harpoon',
      nodeKind: 'fishing_spot_harpoon',
    },
    {
      clipId: 'arpao_tubarao',
      action: 'fishing',
      tool: 'harpoon',
      nodeKind: 'fishing_spot_shark',
    },
    {
      clipId: 'arpao_abissal',
      action: 'fishing',
      tool: 'harpoon',
      nodeKind: 'fishing_spot_angler',
    },
    { clipId: 'pederneira', action: 'firemaking', tool: 'tinderbox' },
    {
      clipId: 'chapa',
      action: 'cooking',
      tool: 'none',
      nodeKind: 'cooking_range',
      heatSourceKind: 'cooking_range',
    },
    {
      clipId: 'braseiro',
      action: 'cooking',
      tool: 'none',
      nodeKind: 'campfire',
      heatSourceKind: 'campfire',
    },
  ];

  it('resolves all 13 distinct skill clips across all 5 skills and returns null for non-skill actions', () => {
    expect(Object.keys(SKILL_CLIPS)).toHaveLength(13);

    const resolvedIds = new Set<SkillClipId>();
    for (const entry of clipResolutionMatrix) {
      const clipId = resolveSkillClipId(
        entry.action,
        entry.tool,
        entry.nodeKind,
        entry.heatSourceKind,
      );
      expect(clipId).toBe(entry.clipId);
      if (clipId) {
        resolvedIds.add(clipId);
      }
    }
    expect(resolvedIds.size).toBe(13);

    for (const nonSkill of ['idle', 'walking', 'sitting'] as const) {
      expect(resolveSkillClipId(nonSkill, 'dragon_axe')).toBeNull();
    }
  });

  it('evaluates finite, periodic, unit-quaternion poses across all 13 clips', () => {
    for (const clipId of ALL_CLIP_IDS) {
      const poseStart = evaluateSkillClipPose(clipId, 0);
      const poseMid = evaluateSkillClipPose(clipId, 0.5);
      const poseWrap = evaluateSkillClipPose(clipId, 1.0);

      expect(poseStart.clipId).toBe(clipId);
      expect(poseStart.hip.distanceTo(poseWrap.hip)).toBeLessThan(1e-6);
      expect(poseStart.objectPos.distanceTo(poseWrap.objectPos)).toBeLessThan(1e-6);

      for (const phase of [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.99]) {
        const pose = evaluateSkillClipPose(clipId, phase);
        expect(Number.isFinite(pose.hip.x)).toBe(true);
        expect(Number.isFinite(pose.hip.y)).toBe(true);
        expect(Number.isFinite(pose.hip.z)).toBe(true);
        expect(Number.isFinite(pose.objectPos.x)).toBe(true);
        expect(Number.isFinite(pose.objectPos.y)).toBe(true);
        expect(Number.isFinite(pose.objectPos.z)).toBe(true);
        expect(pose.chestQuat.length()).toBeCloseTo(1, 5);
        expect(pose.headQuat.length()).toBeCloseTo(1, 5);
        expect(pose.objectQuat.length()).toBeCloseTo(1, 5);
        expect(pose.gripR).toBeGreaterThanOrEqual(0);
        expect(pose.gripR).toBeLessThanOrEqual(100);
        expect(pose.gripL).toBeGreaterThanOrEqual(0);
        expect(pose.gripL).toBeLessThanOrEqual(100);
      }

      // Sanity check mid-clip differs from start on at least one track
      const moved =
        poseStart.objectPos.distanceTo(poseMid.objectPos) > 1e-4 ||
        poseStart.objectQuat.angleTo(poseMid.objectQuat) > 1e-4 ||
        poseStart.handR.distanceTo(poseMid.handR) > 1e-4;
      expect(moved).toBe(true);
    }
  });

  it('animates all 13 clips cleanly through OSRSCharacterAvatar.updateAnimation', () => {
    const avatar = new OSRSCharacterAvatar({
      username: 'ClipRunner',
      armorTrim: 'none',
      heldTool: 'bronze_axe',
    });

    let t = 0;
    for (const entry of clipResolutionMatrix) {
      for (const elapsedSkillMs of [0, 600, 1200, 1800, 2300]) {
        t += 0.05;
        const result = avatar.updateAnimation(entry.action, t, entry.tool, {
          nodeKind: entry.nodeKind,
          heatSourceKind: entry.heatSourceKind,
          startedAt: 1000,
          targetNodeId: `node_${entry.clipId}`,
          targetItem:
            entry.action === 'firemaking'
              ? 'yew_logs'
              : entry.action === 'cooking'
                ? 'raw_shark'
                : undefined,
          elapsedSkillMs,
          tickDurationMs: 2400,
        });

        expect(result.clipId).toBe(entry.clipId);
        expect(result.phase).toBeGreaterThanOrEqual(0);
        expect(result.phase).toBeLessThan(1);
        expect(result.contactWorldPos).not.toBeNull();
        expect(Number.isFinite(result.contactWorldPos!.x)).toBe(true);
        expect(Number.isFinite(result.contactWorldPos!.y)).toBe(true);
        expect(Number.isFinite(result.contactWorldPos!.z)).toBe(true);
      }
    }

    avatar.dispose();
  });

  it('selects distinct clips and exact fishing tools for all 6 fishing spot kinds (never small_net for fly/cage/harpoon)', () => {
    const owned = createMaxedOwnedEquipment();
    const loadout: CharacterLoadout = {
      username: 'Angler',
      armorTrim: 'none',
      amulet: 'none',
      cape: 'none',
      heldTool: 'small_net',
    };

    const expectedFishing: readonly {
      nodeKind: GatherNodeKind;
      expectedTool: ToolId;
      expectedClip: SkillClipId;
    }[] = [
      {
        nodeKind: 'fishing_spot_net',
        expectedTool: 'small_net',
        expectedClip: 'rede',
      },
      {
        nodeKind: 'fishing_spot_fly',
        expectedTool: 'fly_fishing_rod',
        expectedClip: 'mosca',
      },
      {
        nodeKind: 'fishing_spot_cage',
        expectedTool: 'lobster_pot',
        expectedClip: 'covo',
      },
      {
        nodeKind: 'fishing_spot_harpoon',
        expectedTool: 'dragon_harpoon',
        expectedClip: 'arpao_espada',
      },
      {
        nodeKind: 'fishing_spot_shark',
        expectedTool: 'dragon_harpoon',
        expectedClip: 'arpao_tubarao',
      },
      {
        nodeKind: 'fishing_spot_angler',
        expectedTool: 'fishing_rod',
        expectedClip: 'arpao_abissal',
      },
    ];

    const avatar = new OSRSCharacterAvatar(loadout);
    const seenClips = new Set<SkillClipId>();

    for (let i = 0; i < expectedFishing.length; i++) {
      const { nodeKind, expectedTool, expectedClip } = expectedFishing[i]!;
      const resolvedTool = resolveToolForSkill('fishing', loadout, nodeKind, owned);
      expect(resolvedTool).toBe(expectedTool);
      if (nodeKind !== 'fishing_spot_net') {
        expect(resolvedTool).not.toBe('small_net');
      }

      const clipId = resolveSkillClipId('fishing', resolvedTool, nodeKind);
      expect(clipId).toBe(expectedClip);
      seenClips.add(clipId!);

      const frame = avatar.updateAnimation('fishing', (i + 1) * 0.2, resolvedTool, {
        nodeKind,
        startedAt: 1000 + i,
        elapsedSkillMs: 800,
        tickDurationMs: 3000,
      });
      expect(frame.clipId).toBe(expectedClip);
      expect(avatar.getDisplayedTool()).toBe(expectedTool);
    }

    expect(seenClips.size).toBe(6);
    avatar.dispose();
  });

  it('switches woodcutting to cutter_lenha and mining to cutter_pedra when using terran_cutter', () => {
    expect(resolveSkillClipId('woodcutting', 'dragon_axe')).toBe('talho');
    expect(resolveSkillClipId('woodcutting', 'terran_cutter')).toBe('cutter_lenha');
    expect(resolveSkillClipId('mining', 'dragon_pickaxe')).toBe('veio');
    expect(resolveSkillClipId('mining', 'terran_cutter')).toBe('cutter_pedra');

    const avatar = new OSRSCharacterAvatar({
      username: 'SCV',
      heldTool: 'terran_cutter',
    });

    const wcFrame = avatar.updateAnimation('woodcutting', 0.2, 'terran_cutter', {
      startedAt: 100,
      elapsedSkillMs: 1200,
      tickDurationMs: 2800,
    });
    expect(wcFrame.clipId).toBe('cutter_lenha');

    const mineFrame = avatar.updateAnimation('mining', 0.4, 'terran_cutter', {
      startedAt: 200,
      elapsedSkillMs: 1200,
      tickDurationMs: 3100,
    });
    expect(mineFrame.clipId).toBe('cutter_pedra');

    avatar.dispose();
  });

  it('switches cooking between chapa (cooking_range) and braseiro (campfire)', () => {
    expect(resolveSkillClipId('cooking', 'none', 'cooking_range', null)).toBe('chapa');
    expect(resolveSkillClipId('cooking', 'none', null, 'cooking_range')).toBe('chapa');
    expect(resolveSkillClipId('cooking', 'none', 'campfire', null)).toBe('braseiro');
    expect(resolveSkillClipId('cooking', 'none', null, 'campfire')).toBe('braseiro');
    // Explicit heatSourceKind takes precedence
    expect(resolveSkillClipId('cooking', 'none', 'cooking_range', 'campfire')).toBe(
      'braseiro',
    );
    expect(resolveSkillClipId('cooking', 'none', 'campfire', 'cooking_range')).toBe(
      'chapa',
    );

    const avatar = new OSRSCharacterAvatar();
    const rangeFrame = avatar.updateAnimation('cooking', 0.1, 'none', {
      heatSourceKind: 'cooking_range',
      targetItem: 'raw_shrimps',
      startedAt: 1,
      elapsedSkillMs: 500,
      tickDurationMs: 2400,
    });
    expect(rangeFrame.clipId).toBe('chapa');

    const fireFrame = avatar.updateAnimation('cooking', 0.2, 'none', {
      heatSourceKind: 'campfire',
      targetItem: 'raw_shrimps',
      startedAt: 2,
      elapsedSkillMs: 500,
      tickDurationMs: 2400,
    });
    expect(fireFrame.clipId).toBe('braseiro');
    avatar.dispose();
  });
});

// ============================================================================
// 2. All 19 gathering recipes & all 24 static interaction nodes
// ============================================================================

describe('Oficina-do-Vau: All 24 static interaction nodes & all 19 gathering recipes', () => {
  const startPositions = [
    { label: '(-2, 2)', x: -2, z: 2 },
    { label: '(0, 4)', x: 0, z: 4 },
  ] as const;

  it('pathfinds from both (-2, 2) and (0, 4) to all 32 static nodes at a strictly walkable point within <= 2.6 units and starts the expected action', () => {
    expect(STATIC_SKILL_NODE_IDS).toHaveLength(32);

    for (const start of startPositions) {
      for (const nodeId of STATIC_SKILL_NODE_IDS) {
        const node = STATIC_WORLD_NODES.find((n) => n.id === nodeId);
        expect(node, `Missing static node ${nodeId}`).toBeDefined();
        if (!node) continue;

        const path = findPath(start.x, start.z, node.position.x, node.position.z);
        expect(
          path.length,
          `Empty path from ${start.label} to ${nodeId}`,
        ).toBeGreaterThan(0);

        const last = path[path.length - 1]!;
        expect(
          isWalkable(last.x, last.z),
          `Final waypoint for ${nodeId} from ${start.label} (${last.x.toFixed(2)}, ${last.z.toFixed(2)}) is not walkable`,
        ).toBe(true);

        const dist = Math.hypot(last.x - node.position.x, last.z - node.position.z);
        expect(
          dist,
          `Final waypoint for ${nodeId} from ${start.label} is ${dist.toFixed(3)} units away (> ${DEFAULT_INTERACT_RADIUS})`,
        ).toBeLessThanOrEqual(DEFAULT_INTERACT_RADIUS);

        // Verify GameEngine.interactWithNode + walking arrives and starts expected action
        const engine = createMaxedEngine({ x: start.x, z: start.z });
        const now = 1_700_000_000_000;
        addNotedItem(engine.getState().inventory, 'raw_shrimps', 5, 1000, now);

        const interactEvents = engine.interactWithNode(nodeId, now);
        expect(
          interactEvents.some(
            (e) => e.type === 'game_message' && e.text === "I can't reach that!",
          ),
          `Could not initiate walk to ${nodeId} from ${start.label}`,
        ).toBe(false);

        let simNow = now;
        for (let step = 0; step < 300; step++) {
          if (engine.getState().activeAction.type !== 'walking') {
            break;
          }
          simNow += 100;
          engine.step(100, simNow);
        }

        const expectedAction: PlayerActionType =
          node.kind === 'cooking_range'
            ? 'cooking'
            : GATHER_RECIPES[node.kind as GatherNodeKind].skill;

        expect(
          engine.getState().activeAction.type,
          `Expected ${expectedAction} after walking to ${nodeId} from ${start.label}`,
        ).toBe(expectedAction);
        expect(engine.getState().activeAction.targetNodeId).toBe(nodeId);
      }
    }
  });

  it('validates all 27 gathering recipes with injectable RNG (forced miss -> forced hit -> mid-activity level-up)', () => {
    const allRecipeKinds = Object.keys(GATHER_RECIPES) as GatherNodeKind[];
    expect(allRecipeKinds).toHaveLength(27);

    for (const nodeKind of allRecipeKinds) {
      const recipe = GATHER_RECIPES[nodeKind];
      const staticNode = STATIC_WORLD_NODES.find((n) => n.kind === nodeKind);
      expect(staticNode, `No static node for recipe ${nodeKind}`).toBeDefined();
      if (!staticNode) continue;

      let nextRoll = 0.9999; // Forced miss first
      const now = 1_700_000_000_000;
      const targetLevel = Math.max(2, recipe.requiredLevel + 1);
      const startLevel = targetLevel - 1;
      const startXp = xpForLevel(targetLevel) - 1;

      const state = createInitialPlayerState(
        { username: 'Gatherer', heldTool: 'bronze_axe' },
        now,
        'gatherer',
      );
      state.ownedEquipment = createMaxedOwnedEquipment();
      state.skills[recipe.skill] = {
        skill: recipe.skill,
        level: startLevel,
        xp: startXp,
      };
      // Stand right next to the node
      state.position.x = staticNode.position.x;
      state.position.z = staticNode.position.z;

      const engine = new GameEngine({
        initialState: state,
        nodes: [staticNode],
        rng: () => nextRoll,
      });

      engine.interactWithNode(staticNode.id, now);
      expect(engine.getState().activeAction.type).toBe(recipe.skill);

      const tool = engine.getState().loadout.heldTool;
      const tickMs = getSkillTickDurationMs(recipe.skill, startLevel, tool);

      // 1) Forced miss
      nextRoll = 0.9999;
      const missEvents = engine.step(tickMs, now + tickMs);
      expect(missEvents.some((e) => e.type === 'item_acquired')).toBe(false);
      expect(missEvents.some((e) => e.type === 'xp_gained')).toBe(false);
      expect(engine.getState().inventory[recipe.produces]).toBeUndefined();
      expect(engine.getState().activeAction.type).toBe(recipe.skill);

      // 2) Forced hit -> item acquired + XP + level-up mid-activity
      nextRoll = 0.0001;
      const hitEvents = engine.step(tickMs, now + tickMs * 2);
      const acquired = hitEvents.find((e) => e.type === 'item_acquired');
      expect(acquired).toBeDefined();
      if (acquired && acquired.type === 'item_acquired') {
        expect(acquired.itemId).toBe(recipe.produces);
        expect(acquired.quantityAdded).toBe(1);
        expect(acquired.stack.noted).toBe(true);
      }

      const xpEvent = hitEvents.find((e) => e.type === 'xp_gained');
      expect(xpEvent).toBeDefined();
      if (xpEvent && xpEvent.type === 'xp_gained') {
        expect(xpEvent.skill).toBe(recipe.skill);
        expect(xpEvent.amount).toBe(recipe.xp);
      }

      const levelUp = hitEvents.find((e) => e.type === 'level_up');
      expect(levelUp).toBeDefined();
      if (levelUp && levelUp.type === 'level_up') {
        expect(levelUp.skill).toBe(recipe.skill);
        expect(levelUp.previousLevel).toBe(startLevel);
        expect(levelUp.newLevel).toBeGreaterThanOrEqual(targetLevel);
      }

      expect(engine.getState().skills[recipe.skill].level).toBeGreaterThanOrEqual(
        targetLevel,
      );
      expect(engine.getState().activeAction.type).toBe(recipe.skill);
    }
  });
});

// ============================================================================
// 3. All 7 axes, 7 pickaxes, Terran Cutter, 6 logs, 6 fish x 2 heat sources
// ============================================================================

describe('Oficina-do-Vau: All 15 gathering tools, 6 firemaking logs, and 6 fish x 2 heat sources', () => {
  it('builds valid 3D meshes via createToolMesh for all 7 axes, 7 pickaxes, and terran_cutter', () => {
    const toolsToVerify: readonly ToolId[] = [
      ...ALL_AXES,
      ...ALL_PICKAXES,
      'terran_cutter',
    ];
    expect(toolsToVerify).toHaveLength(15);

    for (const toolId of toolsToVerify) {
      const group = createToolMesh(toolId);
      expect(group).toBeInstanceOf(THREE.Group);
      expect(group.name).toBe(`tool_${toolId}`);

      let meshCount = 0;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount += 1;
          expect(obj.geometry).toBeInstanceOf(THREE.BufferGeometry);
        }
      });
      expect(meshCount).toBeGreaterThan(0);
    }
  });

  it('burns all 7 log types in GameEngine firemaking: new fire, renewal within 1.5 units, and empty inventory stop', () => {
    expect(ALL_LOGS).toHaveLength(7);

    for (const logId of ALL_LOGS) {
      const recipe = FIREMAKING_RECIPES[logId];
      const engine = createMaxedEngine({ x: 0, z: 4 });
      const now = 1_700_000_000_000;
      addNotedItem(engine.getState().inventory, logId, 2, 1000, now);

      const startEvents = engine.startFiremaking(now, logId);
      expect(startEvents.some((e) => e.type === 'skill_sound_tick')).toBe(true);
      expect(engine.getState().activeAction.type).toBe('firemaking');
      expect(engine.getState().activeAction.targetItem).toBe(logId);

      const tickMs = getSkillTickDurationMs('firemaking', 99);

      // First log -> lights a brand-new fire
      const firstEvents = engine.step(tickMs, now + tickMs);
      const firstLit = firstEvents.find((e) => e.type === 'fire_lit');
      expect(firstLit).toBeDefined();
      expect(engine.getFires()).toHaveLength(1);

      const fire = engine.getFires()[0]!;
      const originalFireId = fire.id;
      const originalExpiresAt = fire.expiresAt;
      expect(fire.logType).toBe(logId);
      expect(originalExpiresAt).toBe(now + tickMs + recipe.fireDurationMs);
      expect(engine.getState().inventory[logId]?.quantity).toBe(1);
      expect(engine.getState().activeAction.type).toBe('firemaking');

      // Move slightly within 1.5 units (e.g., 1.0 unit away) and burn 2nd log -> renews existing fire
      engine.getState().position.x += 1.0;
      const secondEvents = engine.step(tickMs, now + tickMs * 2);
      const secondLit = secondEvents.find((e) => e.type === 'fire_lit');
      expect(secondLit).toBeDefined();
      expect(engine.getFires()).toHaveLength(1);
      expect(engine.getFires()[0]!.id).toBe(originalFireId);
      expect(engine.getFires()[0]!.expiresAt).toBeGreaterThan(originalExpiresAt);

      // Empty inventory -> cleanly stops back to idle
      expect(engine.getState().inventory[logId]).toBeUndefined();
      expect(engine.getState().activeAction.type).toBe('idle');
    }
  });

  it('cooks all 6 fish on both oakbridge-cooking-range and an active campfire, emitting fish_cooked + item_acquired and stopping cleanly on last fish', () => {
    expect(ALL_COOKABLE_FISH).toHaveLength(6);

    const rangeNode = STATIC_WORLD_NODES.find(
      (n) => n.id === 'oakbridge-cooking-range',
    )!;
    const now = 1_700_000_000_000;

    const heatSources = [
      {
        label: 'cooking_range',
        targetId: rangeNode.id,
        x: rangeNode.position.x,
        z: rangeNode.position.z - 1.5,
        fires: [] as WorldFire[],
      },
      {
        label: 'campfire',
        targetId: 'active-campfire-1',
        x: 0,
        z: 4,
        fires: [
          {
            id: 'active-campfire-1',
            x: 0,
            z: 4,
            litBy: 'VauTester',
            createdAt: now,
            expiresAt: now + 120_000,
            logType: 'yew_logs' as LogItemId,
          },
        ],
      },
    ];

    for (const heatSource of heatSources) {
      for (const rawFish of ALL_COOKABLE_FISH) {
        const recipe = COOKING_RECIPES[rawFish];
        const engine = createMaxedEngine({
          x: heatSource.x,
          z: heatSource.z,
          fires: heatSource.fires,
        });
        addNotedItem(engine.getState().inventory, rawFish, 2, 1000, now);

        engine.interactWithNode(heatSource.targetId, now, {
          preferredCookItem: rawFish,
        });
        expect(
          engine.getState().activeAction.type,
          `Failed to start cooking ${rawFish} on ${heatSource.label}`,
        ).toBe('cooking');

        const tickMs = getSkillTickDurationMs('cooking', 99);

        // Cook 1st fish -> continues cooking
        const firstEvents = engine.step(tickMs, now + tickMs);
        const cooked1 = firstEvents.find((e) => e.type === 'fish_cooked');
        const acquired1 = firstEvents.find((e) => e.type === 'item_acquired');
        expect(cooked1).toBeDefined();
        expect(acquired1).toBeDefined();
        if (cooked1 && cooked1.type === 'fish_cooked') {
          expect(cooked1.rawItemId).toBe(rawFish);
          expect(cooked1.cookedItemId).toBe(recipe.cookedItem);
        }
        if (acquired1 && acquired1.type === 'item_acquired') {
          expect(acquired1.itemId).toBe(recipe.cookedItem);
        }
        expect(engine.getState().activeAction.type).toBe('cooking');

        // Cook 2nd (last) fish -> emits fish_cooked + item_acquired and stops cleanly
        const secondEvents = engine.step(tickMs, now + tickMs * 2);
        expect(secondEvents.some((e) => e.type === 'fish_cooked')).toBe(true);
        expect(secondEvents.some((e) => e.type === 'item_acquired')).toBe(true);
        expect(engine.getState().inventory[rawFish]).toBeUndefined();
        expect(engine.getState().inventory[recipe.cookedItem]?.quantity).toBe(2);
        expect(engine.getState().activeAction.type).toBe('idle');
      }
    }
  });
});

// ============================================================================
// 4. 30, 60, and 120 FPS determinism, AFK catchup, and cancel/transition safety
// ============================================================================

describe('Oficina-do-Vau: 30/60/120 FPS determinism, AFK catchup, shield safety, and foot planting', () => {
  it('fires each clip event marker exactly ONCE per sub-gesture across 30 Hz, 60 Hz, and 120 Hz', () => {
    const fpsList = [30, 60, 120] as const;
    const tickDurationMs = 2400;

    for (const clipId of ALL_CLIP_IDS) {
      const expectedMarkers = getClipEventMarkers(clipId);
      const repeat = SKILL_CLIPS[clipId].repeat;

      for (const fps of fpsList) {
        const clock = new SkillActionClock();
        const dtSec = 1 / fps;
        const dtMs = dtSec * 1000;
        const countsBySubGesture = new Map<string, number>();

        let elapsedMs = 0;
        while (elapsedMs < tickDurationMs - 1e-6) {
          const res = clock.update({
            clipId,
            startedAt: 1000,
            targetNodeId: `node_${clipId}`,
            elapsedSkillMs: elapsedMs,
            tickDurationMs,
            dtSec,
          });
          for (const ev of res.triggeredEvents) {
            const key = `${res.subGesture}:${ev}`;
            countsBySubGesture.set(key, (countsBySubGesture.get(key) ?? 0) + 1);
          }
          elapsedMs += dtMs;
        }
        // Final sample at exact end of tick (just before wrap)
        const finalRes = clock.update({
          clipId,
          startedAt: 1000,
          targetNodeId: `node_${clipId}`,
          elapsedSkillMs: tickDurationMs - 1e-4,
          tickDurationMs,
          dtSec,
        });
        for (const ev of finalRes.triggeredEvents) {
          const key = `${finalRes.subGesture}:${ev}`;
          countsBySubGesture.set(key, (countsBySubGesture.get(key) ?? 0) + 1);
        }

        // Verify total count for each marker across all sub-gestures
        const totalExpected = expectedMarkers.length * repeat;
        let totalFired = 0;
        for (const count of countsBySubGesture.values()) {
          expect(count).toBe(1);
          totalFired += count;
        }
        expect(
          totalFired,
          `Clip ${clipId} at ${fps} Hz fired ${totalFired} markers instead of ${totalExpected}`,
        ).toBe(totalExpected);
      }
    }
  });

  it('maintains rigid palm-to-grip error <= 0.005 units at identical normalized phases across 30/60/120 Hz on both male and female rigs', () => {
    const bodyTypes: readonly CharacterBodyType[] = ['male', 'female'];
    const fpsList = [30, 60, 120] as const;
    const rigidClips: readonly {
      clipId: SkillClipId;
      action: PlayerActionType;
      tool: ToolId;
      nodeKind?: WorldInteractableKind;
    }[] = [
      { clipId: 'talho', action: 'woodcutting', tool: 'dragon_axe' },
      { clipId: 'veio', action: 'mining', tool: 'dragon_pickaxe' },
      { clipId: 'cutter_lenha', action: 'woodcutting', tool: 'terran_cutter' },
      { clipId: 'cutter_pedra', action: 'mining', tool: 'terran_cutter' },
      {
        clipId: 'rede',
        action: 'fishing',
        tool: 'small_net',
        nodeKind: 'fishing_spot_net',
      },
      {
        clipId: 'arpao_espada',
        action: 'fishing',
        tool: 'harpoon',
        nodeKind: 'fishing_spot_harpoon',
      },
    ];

    const wristWorldR = new THREE.Vector3();
    const wristWorldL = new THREE.Vector3();
    const expectedGripR = new THREE.Vector3();
    const expectedGripL = new THREE.Vector3();

    for (const bodyType of bodyTypes) {
      for (const spec of rigidClips) {
        const markers = GLB_ASSET_MARKERS[spec.tool];
        const gripR = markers?.grip_R ?? ([0, 0, 0] as const);
        const gripL = markers?.grip_L ?? ([0, 0.156, 0] as const);

        for (const fps of fpsList) {
          const avatar = new OSRSCharacterAvatar({
            username: `Rig_${bodyType}_${fps}`,
            bodyType,
            heldTool: spec.tool,
          });
          const tickDurationMs = 2400;
          const dtSec = 1 / fps;

          // Step past entry blend (0.2s) to an exact target elapsedSkillMs
          const targetElapsedMs = 600;
          let t = 0;
          for (let i = 0; i < Math.ceil(0.25 * fps); i++) {
            t += dtSec;
            avatar.updateAnimation(spec.action, t, spec.tool, {
              nodeKind: spec.nodeKind,
              startedAt: 500,
              targetNodeId: `node_${spec.clipId}`,
              elapsedSkillMs: Math.min(targetElapsedMs, i * dtSec * 1000),
              tickDurationMs,
            });
          }

          // Evaluate at identical normalized phase
          t += dtSec;
          const frame = avatar.updateAnimation(spec.action, t, spec.tool, {
            nodeKind: spec.nodeKind,
            startedAt: 500,
            targetNodeId: `node_${spec.clipId}`,
            elapsedSkillMs: targetElapsedMs,
            tickDurationMs,
          });
          expect(frame.clipId).toBe(spec.clipId);

          avatar.group.updateMatrixWorld(true);
          const rightWrist = avatar.group.getObjectByName('right_wrist_pivot')!;
          const leftWrist = avatar.group.getObjectByName('left_wrist_pivot')!;
          const toolSlot = avatar.group.getObjectByName('action_tool_slot')!;

          rightWrist.getWorldPosition(wristWorldR);
          leftWrist.getWorldPosition(wristWorldL);
          computeRigidGripWorld(
            toolSlot.position,
            toolSlot.quaternion,
            gripR,
            expectedGripR,
          );
          computeRigidGripWorld(
            toolSlot.position,
            toolSlot.quaternion,
            gripL,
            expectedGripL,
          );

          avatar.group.localToWorld(expectedGripR);
          avatar.group.localToWorld(expectedGripL);
          const errR = wristWorldR.distanceTo(expectedGripR);
          expect(
            errR,
            `Right palm-to-grip error ${errR.toFixed(5)} > 0.005 for ${spec.clipId} (${bodyType}, ${fps}Hz)`,
          ).toBeLessThanOrEqual(0.005);

          if (isRigidTwoHandedClip(spec.clipId, frame.frameFloat)) {
            const errL = wristWorldL.distanceTo(expectedGripL);
            expect(
              errL,
              `Left palm-to-grip error ${errL.toFixed(5)} > 0.005 for ${spec.clipId} (${bodyType}, ${fps}Hz)`,
            ).toBeLessThanOrEqual(0.005);
          }

          avatar.dispose();
        }
      }
    }
  });

  it('suppresses historical markers on isAfkCatchup: true and large dtSec > 0.5 while repositioning phase cleanly', () => {
    const clock = new SkillActionClock();
    // Initial frame at phase 0
    const start = clock.update({
      clipId: 'talho',
      startedAt: 1000,
      targetNodeId: 'yew-tree-1',
      elapsedSkillMs: 0,
      tickDurationMs: 2400,
      dtSec: 0.016,
    });
    expect(start.phase).toBe(0);
    expect(start.triggeredEvents).toHaveLength(0);

    // Jump across markers (F19/F20/F22) with isAfkCatchup: true
    const catchup = clock.update({
      clipId: 'talho',
      startedAt: 1000,
      targetNodeId: 'yew-tree-1',
      elapsedSkillMs: 1050, // phase = (1050/2400)*2 = 0.875 (F28), past F19/F20/F22
      tickDurationMs: 2400,
      dtSec: 0.016,
      isAfkCatchup: true,
    });
    expect(catchup.phase).toBeCloseTo(0.875, 4);
    expect(catchup.triggeredEvents).toHaveLength(0);

    // Large frame jump (dtSec > 0.5) across next sub-gesture markers
    const largeJump = clock.update({
      clipId: 'talho',
      startedAt: 1000,
      targetNodeId: 'yew-tree-1',
      elapsedSkillMs: 2250, // subGesture 1, phase 0.875
      tickDurationMs: 2400,
      dtSec: 1.2,
    });
    expect(largeJump.subGesture).toBe(1);
    expect(largeJump.phase).toBeCloseTo(0.875, 4);
    expect(largeJump.triggeredEvents).toHaveLength(0);

    // Verify OSRSCharacterAvatar.updateAnimation respects isAfkCatchup: true
    const avatar = new OSRSCharacterAvatar();
    avatar.updateAnimation('woodcutting', 0.0, 'dragon_axe', {
      startedAt: 2000,
      targetNodeId: 'yew-tree-1',
      elapsedSkillMs: 0,
      tickDurationMs: 2400,
    });
    const avatarCatchup = avatar.updateAnimation('woodcutting', 0.016, 'dragon_axe', {
      startedAt: 2000,
      targetNodeId: 'yew-tree-1',
      elapsedSkillMs: 1050,
      tickDurationMs: 2400,
      isAfkCatchup: true,
    });
    expect(avatarCatchup.phase).toBeCloseTo(0.875, 4);
    expect(avatarCatchup.triggeredEvents).toHaveLength(0);
    avatar.dispose();
  });

  it('hides shield during two-handed skills and always restores visibility on idle/walk/sit/loadout change for both unarmored and armored avatars', () => {
    const armored = new OSRSCharacterAvatar({
      username: 'Knight',
      armorTrim: 'rune_g',
      cape: 'woodcutting_cape',
      heldTool: 'dragon_axe',
    });
    const unarmored = new OSRSCharacterAvatar({
      username: 'Skiller',
      armorTrim: 'none',
      cape: 'none',
      heldTool: 'bronze_axe',
    });

    const armoredShield = armored.group.getObjectByName('shield_anchor')!;
    const unarmoredShield = unarmored.group.getObjectByName('shield_anchor')!;

    expect(armoredShield.visible).toBe(true);
    expect(unarmoredShield.visible).toBe(false);

    const skillCtx: SkillAnimationContext = {
      startedAt: 100,
      elapsedSkillMs: 500,
      tickDurationMs: 2400,
    };

    // Enter two-handed skill -> shield hides
    armored.updateAnimation('woodcutting', 0.1, 'dragon_axe', skillCtx);
    unarmored.updateAnimation('woodcutting', 0.1, 'bronze_axe', skillCtx);
    expect(armoredShield.visible).toBe(false);
    expect(unarmoredShield.visible).toBe(false);

    // Transition to idle -> armored restores, unarmored stays hidden
    armored.updateAnimation('idle', 0.2);
    unarmored.updateAnimation('idle', 0.2);
    expect(armoredShield.visible).toBe(true);
    expect(unarmoredShield.visible).toBe(false);

    // Skill -> walking
    armored.updateAnimation('mining', 0.3, 'dragon_pickaxe', skillCtx);
    expect(armoredShield.visible).toBe(false);
    armored.updateAnimation('walking', 0.4);
    expect(armoredShield.visible).toBe(true);

    // Skill -> sitting
    armored.updateAnimation('fishing', 0.5, 'harpoon', {
      ...skillCtx,
      nodeKind: 'fishing_spot_harpoon',
    });
    expect(armoredShield.visible).toBe(false);
    armored.updateAnimation('sitting', 0.6);
    expect(armoredShield.visible).toBe(true);

    // Skill -> setLoadout change restores shield for armored and hides for unarmored
    armored.updateAnimation('woodcutting', 0.7, 'dragon_axe', skillCtx);
    expect(armoredShield.visible).toBe(false);
    armored.setLoadout({
      ...armored.getLoadout(),
      armorTrim: 'rune_g',
    });
    expect(armoredShield.visible).toBe(true);

    armored.setLoadout({
      ...armored.getLoadout(),
      armorTrim: 'none',
    });
    expect(armoredShield.visible).toBe(false);

    armored.dispose();
    unarmored.dispose();
  });

  it('keeps foot planting toe/sole contact within <= 0.005 of ground Y=0 across all 13 clips', () => {
    const toeLocalFromHinge = new THREE.Vector3(0, -0.02, 0.082);
    const hingeOffsetInBoot = new THREE.Vector3(0, -0.065, 0.083);
    const xAxis = new THREE.Vector3(1, 0, 0);
    const bootQuat = new THREE.Quaternion();
    const toeQuat = new THREE.Quaternion();
    const worldQuat = new THREE.Quaternion();
    const hingePos = new THREE.Vector3();
    const toeContact = new THREE.Vector3();

    for (const clipId of ALL_CLIP_IDS) {
      for (let f = 0; f < 32; f++) {
        const pose = evaluateSkillClipPose(clipId, f / 32);
        const foot = computeFootPlantTargets(clipId, pose.heelRRad);

        // Left foot (flat): sole at ankleL.y - 0.085
        const leftSoleY = foot.ankleL.y - 0.085;
        expect(
          Math.abs(leftSoleY),
          `Left sole Y drift ${leftSoleY} for ${clipId} F${f}`,
        ).toBeLessThanOrEqual(0.005);

        // Right foot (hinged toe): toeContact = ankleR + R_x(bootRotXR) * hingeOffset + R_x(bootRotXR + toeRotXR) * toeLocalFromHinge
        bootQuat.setFromAxisAngle(xAxis, foot.bootRotXR);
        toeQuat.setFromAxisAngle(xAxis, foot.toeRotXR);
        worldQuat.copy(bootQuat).multiply(toeQuat);

        hingePos.copy(hingeOffsetInBoot).applyQuaternion(bootQuat).add(foot.ankleR);
        toeContact.copy(toeLocalFromHinge).applyQuaternion(worldQuat).add(hingePos);

        expect(
          Math.abs(toeContact.y),
          `Right toe contact Y drift ${toeContact.y} for ${clipId} F${f}`,
        ).toBeLessThanOrEqual(0.005);
      }
    }
  });
});

// ============================================================================
// 5. GLB Asset Cache & Safe Disposal (No Memory Leaks across 100 skill switches)
// ============================================================================

describe('Oficina-do-Vau: GLB Asset Cache & Safe Disposal', () => {
  it('never disposes shared cached GLB geometries or materials across 100 skill switches and cleans up properly on clearGlbAssetCache()', () => {
    const sharedGeos: THREE.BufferGeometry[] = [];
    const sharedMats: THREE.Material[] = [];

    const mockIds: readonly GlbAssetId[] = [
      'glove_L',
      'glove_R',
      'boot_L',
      'boot_R',
      'bronze_axe',
      'dragon_axe',
      'bronze_pickaxe',
      'dragon_pickaxe',
      'terran_cutter',
      'small_net',
      'fly_fishing_rod',
      'lobster_pot',
      'harpoon',
      'striker',
      'tinderbox',
      'turner',
      'board',
      'fire_grid',
      'float',
      'logs',
      'yew_logs',
      'raw_trout',
      'trout',
    ];

    for (const id of mockIds) {
      const mockGroup = createMockGlbGroup(id, sharedGeos, sharedMats);
      registerGlbAssetForTest(id, mockGroup);
      expect(isGlbAssetLoaded(id)).toBe(true);
    }

    const geoDisposeSpies = sharedGeos.map((g) => vi.spyOn(g, 'dispose'));
    const matDisposeSpies = sharedMats.map((m) => vi.spyOn(m, 'dispose'));

    const avatar = new OSRSCharacterAvatar({
      username: 'CacheStress',
      armorTrim: 'rune_g',
      heldTool: 'dragon_axe',
    });

    const switchSequence: readonly {
      action: PlayerActionType;
      tool: ToolId;
      ctx?: SkillAnimationContext;
    }[] = [
      { action: 'woodcutting', tool: 'dragon_axe' },
      { action: 'mining', tool: 'dragon_pickaxe' },
      { action: 'woodcutting', tool: 'terran_cutter' },
      { action: 'mining', tool: 'terran_cutter' },
      {
        action: 'fishing',
        tool: 'small_net',
        ctx: { nodeKind: 'fishing_spot_net' },
      },
      {
        action: 'fishing',
        tool: 'fly_fishing_rod',
        ctx: { nodeKind: 'fishing_spot_fly' },
      },
      {
        action: 'fishing',
        tool: 'lobster_pot',
        ctx: { nodeKind: 'fishing_spot_cage' },
      },
      {
        action: 'fishing',
        tool: 'harpoon',
        ctx: { nodeKind: 'fishing_spot_harpoon' },
      },
      {
        action: 'firemaking',
        tool: 'tinderbox',
        ctx: { targetItem: 'yew_logs' },
      },
      {
        action: 'cooking',
        tool: 'none',
        ctx: { heatSourceKind: 'campfire', targetItem: 'raw_trout' },
      },
      {
        action: 'cooking',
        tool: 'none',
        ctx: {
          heatSourceKind: 'cooking_range',
          targetItem: 'raw_trout',
          cookedReady: true,
        },
      },
      { action: 'idle', tool: 'bronze_axe' },
    ];

    for (let i = 0; i < 100; i++) {
      const step = switchSequence[i % switchSequence.length]!;
      avatar.updateAnimation(step.action, i * 0.05, step.tool, {
        ...step.ctx,
        startedAt: 1000 + i,
        elapsedSkillMs: (i * 150) % 2400,
        tickDurationMs: 2400,
      });
    }

    // Disposing the avatar must ALSO not dispose shared cached resources
    avatar.dispose();

    for (const spy of geoDisposeSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
    for (const spy of matDisposeSpies) {
      expect(spy).not.toHaveBeenCalled();
    }

    // Clearing the global cache MUST dispose every cached prototype resource
    clearGlbAssetCache();

    for (const id of mockIds) {
      expect(isGlbAssetLoaded(id)).toBe(false);
    }
    for (const spy of geoDisposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
    for (const spy of matDisposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });
});

// ============================================================================
// 6. Independent Per-Actor Phase (Multiplayer)
// ============================================================================

describe('Oficina-do-Vau: Independent Per-Actor Phase (Multiplayer)', () => {
  it('produces distinct phases and distinct bone poses at the same elapsedSec for two avatars with different startedAt / elapsedSkillMs', () => {
    const avatarA = new OSRSCharacterAvatar({
      username: 'PlayerA',
      heldTool: 'dragon_axe',
    });
    const avatarB = new OSRSCharacterAvatar({
      username: 'PlayerB',
      heldTool: 'dragon_axe',
    });

    const tickDurationMs = 2400;
    // Advance both past entry blend so pose differences reflect pure clip phase
    for (let step = 0; step < 12; step++) {
      const elapsedSec = step * 0.02;
      avatarA.updateAnimation('woodcutting', elapsedSec, 'dragon_axe', {
        startedAt: 10_000,
        targetNodeId: 'yew-tree-1',
        elapsedSkillMs: 100 + step * 10,
        tickDurationMs,
      });
      avatarB.updateAnimation('woodcutting', elapsedSec, 'dragon_axe', {
        startedAt: 10_750,
        targetNodeId: 'yew-tree-1',
        elapsedSkillMs: 700 + step * 10,
        tickDurationMs,
      });
    }

    const sharedElapsedSec = 5.0;
    const resultA = avatarA.updateAnimation(
      'woodcutting',
      sharedElapsedSec,
      'dragon_axe',
      {
        startedAt: 10_000,
        targetNodeId: 'yew-tree-1',
        elapsedSkillMs: 240, // phase = 0.2
        tickDurationMs,
      },
    );
    const resultB = avatarB.updateAnimation(
      'woodcutting',
      sharedElapsedSec,
      'dragon_axe',
      {
        startedAt: 10_750,
        targetNodeId: 'yew-tree-1',
        elapsedSkillMs: 720, // phase = 0.6
        tickDurationMs,
      },
    );

    expect(resultA.clipId).toBe('talho');
    expect(resultB.clipId).toBe('talho');
    expect(Math.abs(resultA.phase - resultB.phase)).toBeGreaterThan(0.35);

    const torsoA = avatarA.group.getObjectByName('torso_pivot')!;
    const torsoB = avatarB.group.getObjectByName('torso_pivot')!;
    const armA = avatarA.group.getObjectByName('right_arm_pivot')!;
    const armB = avatarB.group.getObjectByName('right_arm_pivot')!;
    const toolA = avatarA.group.getObjectByName('action_tool_slot')!;
    const toolB = avatarB.group.getObjectByName('action_tool_slot')!;

    expect(torsoA.quaternion.angleTo(torsoB.quaternion)).toBeGreaterThan(0.05);
    expect(armA.quaternion.angleTo(armB.quaternion)).toBeGreaterThan(0.05);
    expect(toolA.position.distanceTo(toolB.position)).toBeGreaterThan(0.05);

    avatarA.dispose();
    avatarB.dispose();
  });
});
