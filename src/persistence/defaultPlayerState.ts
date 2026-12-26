import {
  CURRENT_ECONOMY_VERSION,
  type PlayerState,
  type ResourceItemId,
  type SkillId,
  type SkillProgress,
} from '../types/contracts';
import { createStarterOwnedEquipment } from '../engine/shopCatalog';

export const ALL_SKILLS: readonly SkillId[] = [
  'woodcutting',
  'fishing',
  'cooking',
  'firemaking',
  'mining',
] as const;

export const ALL_RESOURCE_ITEMS: readonly ResourceItemId[] = [
  'logs',
  'oak_logs',
  'willow_logs',
  'yew_logs',
  'magic_logs',
  'redwood_logs',
  'copper_ore',
  'iron_ore',
  'coal_ore',
  'mithril_ore',
  'adamantite_ore',
  'runite_ore',
  'rich_mineral_ore',
  'raw_shrimps',
  'raw_trout',
  'raw_lobster',
  'raw_swordfish',
  'raw_shark',
  'raw_anglerfish',
  'shrimps',
  'trout',
  'lobster',
  'swordfish',
  'shark',
  'anglerfish',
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
      armorTrim: 'none',
      amulet: 'none',
      cape: 'none',
      heldTool: 'bronze_axe',
      skinColor: '#d9b18c',
      bodyType: 'male',
      hairColor: '#5c3317',
    },
    skills: createInitialSkills(),
    inventory: {},
    coins: 0,
    ownedEquipment: createStarterOwnedEquipment(),
    economyVersion: CURRENT_ECONOMY_VERSION,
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
