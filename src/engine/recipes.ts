import type {
  CharacterLoadout,
  CookedFishItemId,
  LogItemId,
  OwnedEquipment,
  ResourceItemId,
  SkillId,
  ToolId,
  WorldInteractableNode,
} from '../types/contracts';
import type { CookableFishId } from './inventory';
import { getBestOwnedToolForSkill, TOOL_GATHER_BONUS } from './shopCatalog';

export type GatherNodeKind =
  | 'normal_tree'
  | 'oak_tree'
  | 'willow_tree'
  | 'maple_tree'
  | 'yew_tree'
  | 'magic_tree'
  | 'redwood_tree'
  | 'copper_rock'
  | 'tin_rock'
  | 'iron_rock'
  | 'coal_rock'
  | 'gold_rock'
  | 'mithril_rock'
  | 'adamantite_rock'
  | 'runite_rock'
  | 'blue_mineral_rock'
  | 'vespene_geyser'
  | 'rich_mineral_shard_rock'
  | 'terrazine_vent'
  | 'khaydarin_crystal_rock'
  | 'rich_mineral_rock'
  | 'fishing_spot_net'
  | 'fishing_spot_fly'
  | 'fishing_spot_cage'
  | 'fishing_spot_harpoon'
  | 'fishing_spot_shark'
  | 'fishing_spot_angler';

export interface GatherRecipe {
  nodeKind: GatherNodeKind;
  skill: 'woodcutting' | 'mining' | 'fishing';
  produces: ResourceItemId;
  requiredLevel: number;
  requiredTool?: ToolId;
  requiredToolLabel?: string;
  xp: number;
  baseSuccess: number;
  maxSuccess: number;
  maxSuccessCap?: number;
  startMessage: string;
  acquireMessage: string;
}

export const GATHER_RECIPES: Record<GatherNodeKind, GatherRecipe> = {
  // Woodcutting (7 tiers)
  normal_tree: {
    nodeKind: 'normal_tree',
    skill: 'woodcutting',
    produces: 'logs',
    requiredLevel: 1,
    xp: 25,
    baseSuccess: 0.42,
    maxSuccess: 0.68,
    startMessage: 'You swing your axe at the tree.',
    acquireMessage: 'You get some logs (Noted).',
  },
  oak_tree: {
    nodeKind: 'oak_tree',
    skill: 'woodcutting',
    produces: 'oak_logs',
    requiredLevel: 15,
    xp: 37.5,
    baseSuccess: 0.36,
    maxSuccess: 0.62,
    startMessage: 'You swing your axe at the oak tree.',
    acquireMessage: 'You get some oak logs (Noted).',
  },
  willow_tree: {
    nodeKind: 'willow_tree',
    skill: 'woodcutting',
    produces: 'willow_logs',
    requiredLevel: 30,
    xp: 67.5,
    baseSuccess: 0.34,
    maxSuccess: 0.6,
    startMessage: 'You swing your axe at the willow tree.',
    acquireMessage: 'You get some willow logs (Noted).',
  },
  maple_tree: {
    nodeKind: 'maple_tree',
    skill: 'woodcutting',
    produces: 'maple_logs',
    requiredLevel: 45,
    xp: 100,
    baseSuccess: 0.28,
    maxSuccess: 0.52,
    startMessage: 'You swing your axe at the autumn maple tree.',
    acquireMessage: 'You get some maple logs (Noted).',
  },
  yew_tree: {
    nodeKind: 'yew_tree',
    skill: 'woodcutting',
    produces: 'yew_logs',
    requiredLevel: 60,
    xp: 175,
    baseSuccess: 0.24,
    maxSuccess: 0.44,
    startMessage: 'You swing your axe at the yew tree.',
    acquireMessage: 'You get some yew logs (Noted).',
  },
  magic_tree: {
    nodeKind: 'magic_tree',
    skill: 'woodcutting',
    produces: 'magic_logs',
    requiredLevel: 75,
    xp: 250,
    baseSuccess: 0.18,
    maxSuccess: 0.34,
    startMessage: 'You swing your axe at the magic tree.',
    acquireMessage: 'You get some magic logs (Noted).',
  },
  redwood_tree: {
    nodeKind: 'redwood_tree',
    skill: 'woodcutting',
    produces: 'redwood_logs',
    requiredLevel: 90,
    xp: 380,
    baseSuccess: 0.16,
    maxSuccess: 0.3,
    startMessage: 'You swing your axe at the redwood tree.',
    acquireMessage: 'You get some redwood logs (Noted).',
  },

  // Mining (8 classic + 5 industrial equivalents + 1 legacy)
  copper_rock: {
    nodeKind: 'copper_rock',
    skill: 'mining',
    produces: 'copper_ore',
    requiredLevel: 1,
    xp: 17.5,
    baseSuccess: 0.4,
    maxSuccess: 0.66,
    startMessage: 'You swing your pick at the copper rock.',
    acquireMessage: 'You manage to mine some copper ore (Noted).',
  },
  tin_rock: {
    nodeKind: 'tin_rock',
    skill: 'mining',
    produces: 'tin_ore',
    requiredLevel: 1,
    xp: 17.5,
    baseSuccess: 0.4,
    maxSuccess: 0.66,
    startMessage: 'You swing your pick at the tin rock.',
    acquireMessage: 'You manage to mine some tin ore (Noted).',
  },
  iron_rock: {
    nodeKind: 'iron_rock',
    skill: 'mining',
    produces: 'iron_ore',
    requiredLevel: 15,
    xp: 35,
    baseSuccess: 0.34,
    maxSuccess: 0.6,
    startMessage: 'You swing your pick at the iron rock.',
    acquireMessage: 'You manage to mine some iron ore (Noted).',
  },
  coal_rock: {
    nodeKind: 'coal_rock',
    skill: 'mining',
    produces: 'coal_ore',
    requiredLevel: 30,
    xp: 50,
    baseSuccess: 0.3,
    maxSuccess: 0.56,
    startMessage: 'You swing your pick at the coal rock.',
    acquireMessage: 'You manage to mine some coal (Noted).',
  },
  gold_rock: {
    nodeKind: 'gold_rock',
    skill: 'mining',
    produces: 'gold_ore',
    requiredLevel: 40,
    xp: 65,
    baseSuccess: 0.27,
    maxSuccess: 0.5,
    startMessage: 'You swing your pick at the gold rock.',
    acquireMessage: 'You manage to mine some gold ore (Noted).',
  },
  mithril_rock: {
    nodeKind: 'mithril_rock',
    skill: 'mining',
    produces: 'mithril_ore',
    requiredLevel: 55,
    xp: 80,
    baseSuccess: 0.24,
    maxSuccess: 0.45,
    startMessage: 'You swing your pick at the mithril rock.',
    acquireMessage: 'You manage to mine some mithril ore (Noted).',
  },
  adamantite_rock: {
    nodeKind: 'adamantite_rock',
    skill: 'mining',
    produces: 'adamantite_ore',
    requiredLevel: 70,
    xp: 95,
    baseSuccess: 0.2,
    maxSuccess: 0.38,
    startMessage: 'You swing your pick at the adamantite rock.',
    acquireMessage: 'You manage to mine some adamantite ore (Noted).',
  },
  runite_rock: {
    nodeKind: 'runite_rock',
    skill: 'mining',
    produces: 'runite_ore',
    requiredLevel: 85,
    xp: 125,
    baseSuccess: 0.16,
    maxSuccess: 0.28,
    maxSuccessCap: 0.42,
    startMessage: 'You swing your pick at the runite mineral crystal.',
    acquireMessage: 'You manage to mine some runite ore (Noted).',
  },
  blue_mineral_rock: {
    nodeKind: 'blue_mineral_rock',
    skill: 'mining',
    produces: 'blue_mineral_shard',
    requiredLevel: 1,
    xp: 17.5,
    baseSuccess: 0.4,
    maxSuccess: 0.66,
    startMessage: 'You chip at the blue mineral crystal.',
    acquireMessage: 'You harvest a Blue Mineral Shard (Noted).',
  },
  vespene_geyser: {
    nodeKind: 'vespene_geyser',
    skill: 'mining',
    produces: 'vespene_canister',
    requiredLevel: 40,
    requiredTool: 'gas_siphon',
    requiredToolLabel: 'Gas Siphon',
    xp: 65,
    baseSuccess: 0.27,
    maxSuccess: 0.5,
    startMessage: 'You connect your Gas Siphon to the emerald vespene geyser.',
    acquireMessage: 'You seal a Vespene Canister (Noted).',
  },
  rich_mineral_shard_rock: {
    nodeKind: 'rich_mineral_shard_rock',
    skill: 'mining',
    produces: 'rich_mineral_shard',
    requiredLevel: 55,
    xp: 80,
    baseSuccess: 0.24,
    maxSuccess: 0.45,
    startMessage: 'You strike the amber rich mineral vein.',
    acquireMessage: 'You harvest a Rich Mineral Shard (Noted).',
  },
  terrazine_vent: {
    nodeKind: 'terrazine_vent',
    skill: 'mining',
    produces: 'terrazine_canister',
    requiredLevel: 70,
    requiredTool: 'gas_siphon',
    requiredToolLabel: 'Gas Siphon',
    xp: 95,
    baseSuccess: 0.2,
    maxSuccess: 0.38,
    startMessage: 'You siphon violet vapor from the terrazine fissure.',
    acquireMessage: 'You seal a Terrazine Canister (Noted).',
  },
  khaydarin_crystal_rock: {
    nodeKind: 'khaydarin_crystal_rock',
    skill: 'mining',
    produces: 'khaydarin_crystal',
    requiredLevel: 85,
    xp: 125,
    baseSuccess: 0.16,
    maxSuccess: 0.28,
    maxSuccessCap: 0.42,
    startMessage: 'You strike the resonant Khaydarin monolith.',
    acquireMessage: 'You harvest a Khaydarin Crystal (Noted).',
  },
  rich_mineral_rock: {
    nodeKind: 'rich_mineral_rock',
    skill: 'mining',
    produces: 'rich_mineral_ore',
    requiredLevel: 92,
    xp: 165,
    baseSuccess: 0.14,
    maxSuccess: 0.22,
    maxSuccessCap: 0.36,
    startMessage: 'You strike the rich gold mineral crystal.',
    acquireMessage: 'You harvest a Rich Gold Mineral (Noted).',
  },

  // Fishing (6 tiers — water ripples & bubbles only)
  fishing_spot_net: {
    nodeKind: 'fishing_spot_net',
    skill: 'fishing',
    produces: 'raw_shrimps',
    requiredLevel: 1,
    requiredTool: 'small_net',
    requiredToolLabel: 'Small Fishing Net',
    xp: 10,
    baseSuccess: 0.46,
    maxSuccess: 0.78,
    startMessage: 'You cast out your small fishing net.',
    acquireMessage: 'You reel in some raw shrimps (Noted).',
  },
  fishing_spot_fly: {
    nodeKind: 'fishing_spot_fly',
    skill: 'fishing',
    produces: 'raw_trout',
    requiredLevel: 20,
    requiredTool: 'fly_fishing_rod',
    requiredToolLabel: 'Fly Fishing Rod',
    xp: 50,
    baseSuccess: 0.38,
    maxSuccess: 0.68,
    startMessage: 'You cast out your fly fishing rod.',
    acquireMessage: 'You reel in a raw trout (Noted).',
  },
  fishing_spot_cage: {
    nodeKind: 'fishing_spot_cage',
    skill: 'fishing',
    produces: 'raw_lobster',
    requiredLevel: 40,
    requiredTool: 'lobster_pot',
    requiredToolLabel: 'Lobster Pot',
    xp: 90,
    baseSuccess: 0.3,
    maxSuccess: 0.58,
    startMessage: 'You lower your lobster pot into the ripples.',
    acquireMessage: 'You haul up a raw lobster (Noted).',
  },
  fishing_spot_harpoon: {
    nodeKind: 'fishing_spot_harpoon',
    skill: 'fishing',
    produces: 'raw_swordfish',
    requiredLevel: 50,
    requiredTool: 'harpoon',
    requiredToolLabel: 'Harpoon',
    xp: 100,
    baseSuccess: 0.26,
    maxSuccess: 0.52,
    startMessage: 'You start harpooning the swirling current.',
    acquireMessage: 'You haul up a raw swordfish (Noted).',
  },
  fishing_spot_shark: {
    nodeKind: 'fishing_spot_shark',
    skill: 'fishing',
    produces: 'raw_shark',
    requiredLevel: 76,
    requiredTool: 'harpoon',
    requiredToolLabel: 'Harpoon',
    xp: 110,
    baseSuccess: 0.2,
    maxSuccess: 0.42,
    startMessage: 'You thrust your harpoon into the deep vortex.',
    acquireMessage: 'You haul up a raw shark (Noted).',
  },
  fishing_spot_angler: {
    nodeKind: 'fishing_spot_angler',
    skill: 'fishing',
    produces: 'raw_anglerfish',
    requiredLevel: 82,
    requiredTool: 'fishing_rod',
    requiredToolLabel: 'Heavy Fishing Rod',
    xp: 120,
    baseSuccess: 0.18,
    maxSuccess: 0.38,
    startMessage: 'You cast your heavy rod into the bioluminescent river current.',
    acquireMessage: 'You haul up a raw anglerfish (Noted).',
  },
};

export interface CookingRecipe {
  rawItem: CookableFishId;
  cookedItem: CookedFishItemId;
  requiredLevel: number;
  xp: number;
  startMessage: string;
  cookedMessage: string;
}

export const COOKING_RECIPES: Record<CookableFishId, CookingRecipe> = {
  raw_shrimps: {
    rawItem: 'raw_shrimps',
    cookedItem: 'shrimps',
    requiredLevel: 1,
    xp: 30,
    startMessage: 'You begin cooking your raw shrimps...',
    cookedMessage: 'You successfully cook some shrimps (Noted).',
  },
  raw_trout: {
    rawItem: 'raw_trout',
    cookedItem: 'trout',
    requiredLevel: 15,
    xp: 70,
    startMessage: 'You begin cooking your raw trout...',
    cookedMessage: 'You successfully cook a trout (Noted).',
  },
  raw_lobster: {
    rawItem: 'raw_lobster',
    cookedItem: 'lobster',
    requiredLevel: 40,
    xp: 120,
    startMessage: 'You begin cooking your raw lobster...',
    cookedMessage: 'You roast a lobster (Noted).',
  },
  raw_swordfish: {
    rawItem: 'raw_swordfish',
    cookedItem: 'swordfish',
    requiredLevel: 45,
    xp: 140,
    startMessage: 'You begin cooking your raw swordfish...',
    cookedMessage: 'You successfully cook a swordfish (Noted).',
  },
  raw_shark: {
    rawItem: 'raw_shark',
    cookedItem: 'shark',
    requiredLevel: 80,
    xp: 210,
    startMessage: 'You begin cooking your raw shark...',
    cookedMessage: 'You successfully cook a shark (Noted).',
  },
  raw_anglerfish: {
    rawItem: 'raw_anglerfish',
    cookedItem: 'anglerfish',
    requiredLevel: 84,
    xp: 230,
    startMessage: 'You begin cooking your raw anglerfish...',
    cookedMessage: 'You successfully cook an anglerfish (Noted).',
  },
};

export interface FiremakingRecipe {
  consumes: LogItemId;
  requiredLevel: number;
  xp: number;
  fireDurationMs: number;
  startMessage: string;
  litMessage: string;
}

export const FIREMAKING_RECIPES: Record<LogItemId, FiremakingRecipe> = {
  logs: {
    consumes: 'logs',
    requiredLevel: 1,
    xp: 40,
    fireDurationMs: 60_000,
    startMessage: 'You attempt to light the logs.',
    litMessage: 'The fire catches and the logs begin to burn.',
  },
  oak_logs: {
    consumes: 'oak_logs',
    requiredLevel: 15,
    xp: 60,
    fireDurationMs: 70_000,
    startMessage: 'You attempt to light the oak logs.',
    litMessage: 'The fire catches and the oak logs begin to burn.',
  },
  willow_logs: {
    consumes: 'willow_logs',
    requiredLevel: 30,
    xp: 90,
    fireDurationMs: 80_000,
    startMessage: 'You attempt to light the willow logs.',
    litMessage: 'The fire catches and the willow logs begin to burn.',
  },
  maple_logs: {
    consumes: 'maple_logs',
    requiredLevel: 45,
    xp: 135,
    fireDurationMs: 85_000,
    startMessage: 'You attempt to light the maple logs.',
    litMessage: 'Warm amber flames crackle across the maple logs.',
  },
  yew_logs: {
    consumes: 'yew_logs',
    requiredLevel: 60,
    xp: 202.5,
    fireDurationMs: 90_000,
    startMessage: 'You attempt to light the yew logs.',
    litMessage: 'The fire catches and the yew logs begin to burn.',
  },
  magic_logs: {
    consumes: 'magic_logs',
    requiredLevel: 75,
    xp: 303.8,
    fireDurationMs: 110_000,
    startMessage: 'You attempt to light the magic logs.',
    litMessage: 'Arcane blue-violet flames burst from the magic logs!',
  },
  redwood_logs: {
    consumes: 'redwood_logs',
    requiredLevel: 90,
    xp: 350,
    fireDurationMs: 130_000,
    startMessage: 'You attempt to light the redwood logs.',
    litMessage: 'A blazing crimson-gold bonfire erupts from the redwood logs!',
  },
};

export const FIREMAKING_RECIPE = {
  consumes: 'logs' as LogItemId,
  xp: 40,
  fireDurationMs: 60_000,
  startMessage: 'You attempt to light the logs.',
  litMessage: 'The fire catches and the logs begin to burn.',
  missingLogsMessage: 'You need some logs in your inventory to light a fire.',
} as const;

export const COOKING_MESSAGES = {
  noRawFish: 'You have no raw fish you can cook at your current Cooking level.',
  noHeatSource: 'You need an active campfire or cooking range to cook fish.',
  fireExpired: 'The fire has gone out.',
  outOfFish: 'You have run out of cookable raw fish.',
  burnedFish: 'Oops! You accidentally burnt the fish.',
} as const;

export const GATHER_SUCCESS_BOUNDS: Record<
  GatherNodeKind,
  { lv1: number; lv99: number }
> = Object.fromEntries(
  (Object.keys(GATHER_RECIPES) as GatherNodeKind[]).map((kind) => [
    kind,
    { lv1: GATHER_RECIPES[kind].baseSuccess, lv99: GATHER_RECIPES[kind].maxSuccess },
  ]),
) as Record<GatherNodeKind, { lv1: number; lv99: number }>;

/**
 * Returns the probability of successfully harvesting a resource on a given attempt.
 * Scales smoothly from `requiredLevel` -> 99 and applies the held tool's tier bonus.
 */
export function getGatherSuccessChance(
  nodeKind: GatherNodeKind,
  level: number,
  heldTool?: ToolId,
): number {
  const recipe = GATHER_RECIPES[nodeKind];
  const clamped = Math.max(1, Math.min(99, Math.floor(level)));
  const span = Math.max(1, 99 - recipe.requiredLevel);
  const progress = Math.max(0, Math.min(1, (clamped - recipe.requiredLevel) / span));
  let chance = recipe.baseSuccess + (recipe.maxSuccess - recipe.baseSuccess) * progress;

  if (
    recipe.skill === 'woodcutting' ||
    recipe.skill === 'mining' ||
    recipe.skill === 'fishing'
  ) {
    const bonus = heldTool ? (TOOL_GATHER_BONUS[heldTool] ?? 0) : 0;
    chance += bonus;
  }

  const maxCap = recipe.maxSuccessCap ?? 0.85;
  return Math.max(0.05, Math.min(maxCap, chance));
}

export function isGatherNodeKind(
  kind: WorldInteractableNode['kind'],
): kind is GatherNodeKind {
  return kind in GATHER_RECIPES;
}

export function resolveGatherNodeKind(
  node: Pick<WorldInteractableNode, 'kind' | 'resourceNodeId'>,
): GatherNodeKind | null {
  if (
    node.kind === 'gather_node' &&
    node.resourceNodeId &&
    isGatherNodeKind(node.resourceNodeId)
  ) {
    return node.resourceNodeId;
  }
  return isGatherNodeKind(node.kind) ? node.kind : null;
}

/**
 * Resolves the best owned tool to display/use for a given skill & node.
 */
export function resolveToolForSkill(
  skill: SkillId,
  loadout: CharacterLoadout,
  nodeKind?: WorldInteractableNode['kind'],
  ownedEquipment?: OwnedEquipment,
): ToolId {
  return getBestOwnedToolForSkill(skill, ownedEquipment, loadout.heldTool, nodeKind);
}
