import type {
  CharacterLoadout,
  ResourceItemId,
  SkillId,
  ToolId,
  WorldInteractableNode,
} from '../types/contracts';
import type { CookableFishId } from './inventory';

export type GatherNodeKind =
  'yew_tree' | 'runite_rock' | 'fishing_spot_cage' | 'fishing_spot_harpoon';

export interface GatherRecipe {
  nodeKind: GatherNodeKind;
  skill: 'woodcutting' | 'mining' | 'fishing';
  produces: ResourceItemId;
  xp: number;
  startMessage: string;
  acquireMessage: string;
}

export const GATHER_RECIPES: Record<GatherNodeKind, GatherRecipe> = {
  yew_tree: {
    nodeKind: 'yew_tree',
    skill: 'woodcutting',
    produces: 'yew_logs',
    xp: 175,
    startMessage: 'You swing your axe at the yew tree.',
    acquireMessage: 'You get some yew logs (Noted).',
  },
  runite_rock: {
    nodeKind: 'runite_rock',
    skill: 'mining',
    produces: 'runite_ore',
    xp: 125,
    startMessage: 'You swing your pick at the runite rock.',
    acquireMessage: 'You manage to mine some runite ore (Noted).',
  },
  fishing_spot_cage: {
    nodeKind: 'fishing_spot_cage',
    skill: 'fishing',
    produces: 'raw_lobster',
    xp: 90,
    startMessage: 'You attempt to catch a lobster.',
    acquireMessage: 'You catch a lobster (Noted).',
  },
  fishing_spot_harpoon: {
    nodeKind: 'fishing_spot_harpoon',
    skill: 'fishing',
    produces: 'raw_swordfish',
    xp: 100,
    startMessage: 'You start harpooning fish.',
    acquireMessage: 'You catch a swordfish (Noted).',
  },
};

export interface CookingRecipe {
  rawItem: CookableFishId;
  cookedItem: 'lobster' | 'swordfish';
  xp: number;
  cookedMessage: string;
}

export const COOKING_RECIPES: Record<CookableFishId, CookingRecipe> = {
  raw_lobster: {
    rawItem: 'raw_lobster',
    cookedItem: 'lobster',
    xp: 120,
    cookedMessage: 'You roast a lobster (Noted).',
  },
  raw_swordfish: {
    rawItem: 'raw_swordfish',
    cookedItem: 'swordfish',
    xp: 140,
    cookedMessage: 'You successfully cook a swordfish (Noted).',
  },
};

export const FIREMAKING_RECIPE = {
  consumes: 'yew_logs' as const,
  xp: 202.5,
  fireDurationMs: 90_000,
  startMessage: 'You attempt to light the yew logs.',
  litMessage: 'The fire catches and the yew logs begin to burn.',
  missingLogsMessage: 'You need some yew logs in your inventory to light a fire.',
} as const;

export const COOKING_MESSAGES = {
  noRawFish: 'You have no caught raw fish (raw lobster or raw swordfish) to cook.',
  noHeatSource: 'You need an active campfire or cooking range to cook fish.',
  fireExpired: 'The fire has gone out.',
  outOfFish: 'You have run out of raw fish to cook.',
} as const;

export const GATHER_SUCCESS_BOUNDS: Record<
  GatherNodeKind,
  { lv1: number; lv99: number }
> = {
  yew_tree: { lv1: 0.22, lv99: 0.62 },
  runite_rock: { lv1: 0.15, lv99: 0.52 },
  fishing_spot_cage: { lv1: 0.28, lv99: 0.68 },
  fishing_spot_harpoon: { lv1: 0.19, lv99: 0.58 },
};

/**
 * Returns the probability [0.05..0.92] of successfully harvesting a resource
 * on a given attempt. Scales smoothly with skill level and grants +5% when
 * wielding the matching Dragon tool.
 */
export function getGatherSuccessChance(
  nodeKind: GatherNodeKind,
  level: number,
  heldTool?: ToolId,
): number {
  const clamped = Math.max(1, Math.min(99, Math.floor(level)));
  const bounds = GATHER_SUCCESS_BOUNDS[nodeKind];
  const progress = (clamped - 1) / 98;
  let chance = bounds.lv1 + (bounds.lv99 - bounds.lv1) * progress;

  if (nodeKind === 'yew_tree' && heldTool === 'dragon_axe') {
    chance += 0.05;
  } else if (nodeKind === 'runite_rock' && heldTool === 'dragon_pickaxe') {
    chance += 0.05;
  } else if (
    (nodeKind === 'yew_tree' || nodeKind === 'runite_rock') &&
    heldTool === 'terran_cutter'
  ) {
    chance += 0.04;
  }

  return Math.max(0.05, Math.min(0.92, chance));
}

export function isGatherNodeKind(
  kind: WorldInteractableNode['kind'],
): kind is GatherNodeKind {
  return (
    kind === 'yew_tree' ||
    kind === 'runite_rock' ||
    kind === 'fishing_spot_cage' ||
    kind === 'fishing_spot_harpoon'
  );
}

/**
 * Resolves the active OSRS skilling tool to display/use for a given skill & node.
 * Preserves upgraded Dragon tools and the Terran Fusion Cutter if selected.
 */
export function resolveToolForSkill(
  skill: SkillId,
  loadout: CharacterLoadout,
  nodeKind?: WorldInteractableNode['kind'],
): ToolId {
  switch (skill) {
    case 'woodcutting':
      return loadout.heldTool === 'dragon_axe' || loadout.heldTool === 'terran_cutter'
        ? loadout.heldTool
        : 'rune_axe';
    case 'mining':
      return loadout.heldTool === 'dragon_pickaxe' ||
        loadout.heldTool === 'terran_cutter'
        ? loadout.heldTool
        : 'rune_pickaxe';
    case 'fishing':
      return nodeKind === 'fishing_spot_harpoon' ? 'harpoon' : 'lobster_pot';
    case 'firemaking':
      return 'tinderbox';
    case 'cooking':
      return loadout.heldTool;
  }
}
