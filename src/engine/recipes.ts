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
 * Preserves upgraded Dragon tools if the player has selected them in their loadout.
 */
export function resolveToolForSkill(
  skill: SkillId,
  loadout: CharacterLoadout,
  nodeKind?: WorldInteractableNode['kind'],
): ToolId {
  switch (skill) {
    case 'woodcutting':
      return loadout.heldTool === 'dragon_axe' ? 'dragon_axe' : 'rune_axe';
    case 'mining':
      return loadout.heldTool === 'dragon_pickaxe' ? 'dragon_pickaxe' : 'rune_pickaxe';
    case 'fishing':
      return nodeKind === 'fishing_spot_harpoon' ? 'harpoon' : 'lobster_pot';
    case 'firemaking':
      return 'tinderbox';
    case 'cooking':
      return loadout.heldTool;
  }
}
