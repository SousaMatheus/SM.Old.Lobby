import type {
  PlayerState,
  ResourceItemId,
  SkillId,
  SkillProgress,
} from '../types/contracts';

export const ALL_SKILLS: readonly SkillId[] = [
  'woodcutting',
  'fishing',
  'cooking',
  'firemaking',
  'mining',
] as const;

export const ALL_RESOURCE_ITEMS: readonly ResourceItemId[] = [
  'yew_logs',
  'runite_ore',
  'raw_lobster',
  'raw_swordfish',
  'lobster',
  'swordfish',
] as const;

export function createInitialSkills(): Record<SkillId, SkillProgress> {
  return {
    woodcutting: { skill: 'woodcutting', level: 1, xp: 0 },
    fishing: { skill: 'fishing', level: 1, xp: 0 },
    cooking: { skill: 'cooking', level: 1, xp: 0 },
    firemaking: { skill: 'firemaking', level: 1, xp: 0 },
    mining: { skill: 'mining', level: 1, xp: 0 },
  };
}

export function createDefaultPlayerState(
  id: string,
  username = 'Skiller',
  now = Date.now(),
): PlayerState {
  return {
    id,
    combatLevel: 3,
    loadout: {
      username,
      armorTrim: 'rune_g',
      amulet: 'amulet_of_glory',
      cape: 'woodcutting_cape',
      heldTool: 'rune_axe',
      skinColor: '#d9b18c',
    },
    skills: createInitialSkills(),
    inventory: {},
    position: {
      x: 0,
      y: 0,
      z: 0,
      rotationY: 0,
    },
    activeAction: {
      type: 'idle',
      startedAt: now,
      elapsedSkillMs: 0,
    },
    updatedAt: now,
  };
}
