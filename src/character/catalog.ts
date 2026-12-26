import type {
  AmuletId,
  ArmorTrim,
  CharacterLoadout,
  PlayerActionType,
  ResourceItemId,
  SkillId,
  SkillcapeId,
  ToolId,
} from '../types/contracts';

export type CharacterActionType = PlayerActionType;

export type GodEmblemType =
  'none' | 'dragon' | 'saradomin' | 'zamorak' | 'guthix' | 'terran';

export interface ArmorSetSpec {
  id: ArmorTrim;
  name: string;
  shortName: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  trimColor: string | null;
  plumeColor: string;
  emblem: GodEmblemType;
  emblemPrimaryColor: string;
  emblemSecondaryColor: string;
  metalness: number;
  roughness: number;
  hasHorns: boolean;
  hasShieldSpikes: boolean;
}

export interface AmuletSpec {
  id: AmuletId;
  name: string;
  description: string;
  cordColor: string;
  bezelColor: string;
  gemColor: string;
  gemEmissive?: string;
  hasFangs?: boolean;
}

export interface SkillcapeSpec {
  id: SkillcapeId;
  name: string;
  description: string;
  primaryColor: string;
  trimColor: string;
  crestColor: string;
  crestSecondaryColor: string;
  skill?: SkillId;
  animatedLava?: boolean;
}

export interface ToolSpec {
  id: ToolId;
  name: string;
  description: string;
  skill?: SkillId;
  primaryColor: string;
  handleColor: string;
  accentColor: string;
}

export interface ResourceItemSpec {
  id: ResourceItemId;
  name: string;
  notedName: string;
  examine: string;
  skill: SkillId;
}

export const ARMOR_SETS: Record<ArmorTrim, ArmorSetSpec> = {
  rune: {
    id: 'rune',
    name: 'Rune Armour',
    shortName: 'Rune',
    description:
      'Classic classic early-2000s medieval MMORPG full rune platebody, legs, helm, and kiteshield.',
    primaryColor: '#3f6d7c',
    secondaryColor: '#2d505c',
    trimColor: null,
    plumeColor: '#e2e8f0',
    emblem: 'none',
    emblemPrimaryColor: '#3f6d7c',
    emblemSecondaryColor: '#2d505c',
    metalness: 0.45,
    roughness: 0.38,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  dragon: {
    id: 'dragon',
    name: 'Dragon Armour',
    shortName: 'Dragon',
    description:
      'Iconic crimson dragon plate with horned dragon helm and spiked dragon kiteshield.',
    primaryColor: '#8b1a1a',
    secondaryColor: '#5c1010',
    trimColor: '#d97706',
    plumeColor: '#eab308',
    emblem: 'dragon',
    emblemPrimaryColor: '#d97706',
    emblemSecondaryColor: '#fef3c7',
    metalness: 0.55,
    roughness: 0.32,
    hasHorns: true,
    hasShieldSpikes: true,
  },
  rune_t: {
    id: 'rune_t',
    name: 'Rune Armour (t)',
    shortName: 'Rune (t)',
    description: 'Rune armour trimmed with crisp light-silver and ice-cyan borders.',
    primaryColor: '#3f6d7c',
    secondaryColor: '#2d505c',
    trimColor: '#bae6fd',
    plumeColor: '#e0f2fe',
    emblem: 'none',
    emblemPrimaryColor: '#bae6fd',
    emblemSecondaryColor: '#f8fafc',
    metalness: 0.5,
    roughness: 0.34,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  rune_g: {
    id: 'rune_g',
    name: 'Rune Armour (g)',
    shortName: 'Rune (g)',
    description:
      'Rune armour gilded with royal gold trim across helm, plate, legs, and kiteshield.',
    primaryColor: '#3f6d7c',
    secondaryColor: '#2d505c',
    trimColor: '#eab308',
    plumeColor: '#fde047',
    emblem: 'none',
    emblemPrimaryColor: '#eab308',
    emblemSecondaryColor: '#fef08a',
    metalness: 0.55,
    roughness: 0.3,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  saradomin: {
    id: 'saradomin',
    name: 'Saradomin Armour',
    shortName: 'Saradomin',
    description:
      'Rune plate blessed by Saradomin with pure white trim and the 4-pointed Star.',
    primaryColor: '#3f6d7c',
    secondaryColor: '#2d505c',
    trimColor: '#f8fafc',
    plumeColor: '#f8fafc',
    emblem: 'saradomin',
    emblemPrimaryColor: '#facc15',
    emblemSecondaryColor: '#f8fafc',
    metalness: 0.52,
    roughness: 0.32,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  zamorak: {
    id: 'zamorak',
    name: 'Zamorak Armour',
    shortName: 'Zamorak',
    description:
      'Rune plate dedicated to Zamorak with blood-red trim and the Zamorakian sigil.',
    primaryColor: '#3f6d7c',
    secondaryColor: '#2d505c',
    trimColor: '#dc2626',
    plumeColor: '#dc2626',
    emblem: 'zamorak',
    emblemPrimaryColor: '#dc2626',
    emblemSecondaryColor: '#fbbf24',
    metalness: 0.5,
    roughness: 0.34,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  guthix: {
    id: 'guthix',
    name: 'Guthix Armour',
    shortName: 'Guthix',
    description:
      'Rune plate devoted to Guthix with emerald-green trim and the balance emblem.',
    primaryColor: '#3f6d7c',
    secondaryColor: '#2d505c',
    trimColor: '#22c55e',
    plumeColor: '#4ade80',
    emblem: 'guthix',
    emblemPrimaryColor: '#22c55e',
    emblemSecondaryColor: '#fef08a',
    metalness: 0.5,
    roughness: 0.34,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  terran_marine: {
    id: 'terran_marine',
    name: 'Terran Marine CMC-300',
    shortName: 'Terran Marine',
    description:
      'Cobalt-blue powered combat suit with glowing cyan visor, bulky pauldrons, and twin thruster pack.',
    primaryColor: '#1d4ed8',
    secondaryColor: '#334155',
    trimColor: '#38bdf8',
    plumeColor: '#38bdf8',
    emblem: 'terran',
    emblemPrimaryColor: '#38bdf8',
    emblemSecondaryColor: '#e2e8f0',
    metalness: 0.62,
    roughness: 0.28,
    hasHorns: false,
    hasShieldSpikes: false,
  },
};

export const AMULETS: Record<AmuletId, AmuletSpec> = {
  none: {
    id: 'none',
    name: 'No Amulet',
    description: 'Empty neck slot.',
    cordColor: '#000000',
    bezelColor: '#000000',
    gemColor: '#000000',
  },
  amulet_of_glory: {
    id: 'amulet_of_glory',
    name: 'Amulet of Glory',
    description: 'Gold chain with a faceted purple dragonstone pendant.',
    cordColor: '#eab308',
    bezelColor: '#facc15',
    gemColor: '#9333ea',
    gemEmissive: '#3b0764',
  },
  amulet_of_fury: {
    id: 'amulet_of_fury',
    name: 'Amulet of Fury',
    description: 'Crimson-black cord holding a dark onyx gem in an ornate gold bezel.',
    cordColor: '#7f1d1d',
    bezelColor: '#eab308',
    gemColor: '#18181b',
    gemEmissive: '#27272a',
  },
  amulet_of_power: {
    id: 'amulet_of_power',
    name: 'Amulet of Power',
    description: 'Silver chain bearing a brilliant faceted white diamond.',
    cordColor: '#cbd5e1',
    bezelColor: '#e2e8f0',
    gemColor: '#f8fafc',
    gemEmissive: '#64748b',
  },
  amulet_of_strength: {
    id: 'amulet_of_strength',
    name: 'Amulet of Strength',
    description: 'Classic gold chain with a crimson ruby gemstone.',
    cordColor: '#eab308',
    bezelColor: '#ca8a04',
    gemColor: '#dc2626',
    gemEmissive: '#7f1d1d',
  },
  amulet_of_torture: {
    id: 'amulet_of_torture',
    name: 'Amulet of Torture',
    description: 'Golden fangs cradling a glowing orange zenyte shard.',
    cordColor: '#ca8a04',
    bezelColor: '#f59e0b',
    gemColor: '#f97316',
    gemEmissive: '#ea580c',
    hasFangs: true,
  },
};

export const SKILLCAPES: Record<SkillcapeId, SkillcapeSpec> = {
  none: {
    id: 'none',
    name: 'No Cape',
    description: 'Empty cape slot.',
    primaryColor: '#000000',
    trimColor: '#000000',
    crestColor: '#000000',
    crestSecondaryColor: '#000000',
  },
  woodcutting_cape: {
    id: 'woodcutting_cape',
    name: 'Woodcutting Cape',
    description: 'Forest green Cape of Accomplishment with tan trim and Yew crest.',
    primaryColor: '#166534',
    trimColor: '#d2b48c',
    crestColor: '#854d0e',
    crestSecondaryColor: '#4ade80',
    skill: 'woodcutting',
  },
  fishing_cape: {
    id: 'fishing_cape',
    name: 'Fishing Cape',
    description:
      'Sky-blue Cape of Accomplishment with bright yellow trim and fish crest.',
    primaryColor: '#38bdf8',
    trimColor: '#facc15',
    crestColor: '#0c4a6e',
    crestSecondaryColor: '#e0f2fe',
    skill: 'fishing',
  },
  cooking_cape: {
    id: 'cooking_cape',
    name: 'Cooking Cape',
    description:
      'Royal purple Cape of Accomplishment with crimson trim and chef pot crest.',
    primaryColor: '#581c87',
    trimColor: '#dc2626',
    crestColor: '#f8fafc',
    crestSecondaryColor: '#fde047',
    skill: 'cooking',
  },
  firemaking_cape: {
    id: 'firemaking_cape',
    name: 'Firemaking Cape',
    description:
      'Blazing orange Cape of Accomplishment with yellow trim and flame crest.',
    primaryColor: '#ea580c',
    trimColor: '#facc15',
    crestColor: '#fef08a',
    crestSecondaryColor: '#dc2626',
    skill: 'firemaking',
  },
  mining_cape: {
    id: 'mining_cape',
    name: 'Mining Cape',
    description:
      'Dark slate Cape of Accomplishment with sky-blue trim and pickaxe crest.',
    primaryColor: '#334155',
    trimColor: '#38bdf8',
    crestColor: '#bae6fd',
    crestSecondaryColor: '#94a3b8',
    skill: 'mining',
  },
  fire_cape: {
    id: 'fire_cape',
    name: 'Fire Cape',
    description: 'Legendary TzHaar cape rippling with animated molten lava.',
    primaryColor: '#ea580c',
    trimColor: '#fde047',
    crestColor: '#fef08a',
    crestSecondaryColor: '#b91c1c',
    animatedLava: true,
  },
  obsidian_cape: {
    id: 'obsidian_cape',
    name: 'Obsidian Cape',
    description: 'Heavy volcanic obsidian-black cape trimmed in deep crimson.',
    primaryColor: '#1e1b24',
    trimColor: '#dc2626',
    crestColor: '#991b1b',
    crestSecondaryColor: '#475569',
  },
};

export const TOOLS: Record<ToolId, ToolSpec> = {
  none: {
    id: 'none',
    name: 'Unarmed',
    description: 'Empty hand.',
    primaryColor: '#000000',
    handleColor: '#000000',
    accentColor: '#000000',
  },
  rune_axe: {
    id: 'rune_axe',
    name: 'Rune Axe',
    description: 'Classic rune-bladed woodcutting axe.',
    skill: 'woodcutting',
    primaryColor: '#3f6d7c',
    handleColor: '#784824',
    accentColor: '#bae6fd',
  },
  dragon_axe: {
    id: 'dragon_axe',
    name: 'Dragon Axe',
    description: 'Fierce crimson dragon woodcutting axe with gilded ferrule.',
    skill: 'woodcutting',
    primaryColor: '#991b1b',
    handleColor: '#451a03',
    accentColor: '#eab308',
  },
  rune_pickaxe: {
    id: 'rune_pickaxe',
    name: 'Rune Pickaxe',
    description: 'Forged rune pickaxe built for Runite rocks.',
    skill: 'mining',
    primaryColor: '#3f6d7c',
    handleColor: '#784824',
    accentColor: '#bae6fd',
  },
  dragon_pickaxe: {
    id: 'dragon_pickaxe',
    name: 'Dragon Pickaxe',
    description: 'Serrated crimson dragon pickaxe with golden bands.',
    skill: 'mining',
    primaryColor: '#991b1b',
    handleColor: '#451a03',
    accentColor: '#eab308',
  },
  terran_cutter: {
    id: 'terran_cutter',
    name: 'Terran Fusion Cutter',
    description: 'Industrial SCV yellow-steel plasma cutter for minerals and timber.',
    skill: 'mining',
    primaryColor: '#eab308',
    handleColor: '#1e293b',
    accentColor: '#38bdf8',
  },
  harpoon: {
    id: 'harpoon',
    name: 'Harpoon',
    description: 'Barbed steel harpoon for catching swordfish.',
    skill: 'fishing',
    primaryColor: '#cbd5e1',
    handleColor: '#784824',
    accentColor: '#64748b',
  },
  lobster_pot: {
    id: 'lobster_pot',
    name: 'Lobster Pot',
    description: 'Woven wooden cage for catching lobsters.',
    skill: 'fishing',
    primaryColor: '#b48a54',
    handleColor: '#6b4c24',
    accentColor: '#3f2e18',
  },
  tinderbox: {
    id: 'tinderbox',
    name: 'Tinderbox',
    description: 'Flint and steel striker for lighting Yew campfires.',
    skill: 'firemaking',
    primaryColor: '#b45309',
    handleColor: '#78350f',
    accentColor: '#facc15',
  },
};

export const RESOURCE_ITEMS: Record<ResourceItemId, ResourceItemSpec> = {
  yew_logs: {
    id: 'yew_logs',
    name: 'Yew logs',
    notedName: 'Yew logs (Noted)',
    examine: 'Logs cut from an ancient yew tree.',
    skill: 'woodcutting',
  },
  runite_ore: {
    id: 'runite_ore',
    name: 'Runite ore',
    notedName: 'Runite ore (Noted)',
    examine: 'This needs refining into a runite bar.',
    skill: 'mining',
  },
  raw_lobster: {
    id: 'raw_lobster',
    name: 'Raw lobster',
    notedName: 'Raw lobster (Noted)',
    examine: 'I should try cooking this.',
    skill: 'fishing',
  },
  raw_swordfish: {
    id: 'raw_swordfish',
    name: 'Raw swordfish',
    notedName: 'Raw swordfish (Noted)',
    examine: 'I should try cooking this.',
    skill: 'fishing',
  },
  lobster: {
    id: 'lobster',
    name: 'Lobster',
    notedName: 'Lobster (Noted)',
    examine: 'This looks tricky to eat.',
    skill: 'cooking',
  },
  swordfish: {
    id: 'swordfish',
    name: 'Swordfish',
    notedName: 'Swordfish (Noted)',
    examine: 'I bet this is tasty.',
    skill: 'cooking',
  },
};

export const EQUIPMENT_CATALOG = {
  armors: Object.values(ARMOR_SETS),
  amulets: Object.values(AMULETS),
  skillcapes: Object.values(SKILLCAPES),
  tools: Object.values(TOOLS),
  resources: Object.values(RESOURCE_ITEMS),
  armorById: ARMOR_SETS,
  amuletById: AMULETS,
  skillcapeById: SKILLCAPES,
  toolById: TOOLS,
  resourceById: RESOURCE_ITEMS,
} as const;

export const DEFAULT_CHARACTER_LOADOUT: CharacterLoadout = {
  username: 'Skiller',
  armorTrim: 'rune_g',
  amulet: 'amulet_of_glory',
  cape: 'fire_cape',
  heldTool: 'dragon_axe',
  skinColor: '#e5b887',
};

export function resolveToolForAction(
  actionType: CharacterActionType,
  preferredTool: ToolId,
  explicitToolOverride?: ToolId,
): ToolId {
  if (explicitToolOverride !== undefined) {
    return explicitToolOverride;
  }

  switch (actionType) {
    case 'woodcutting':
      return preferredTool === 'dragon_axe' || preferredTool === 'terran_cutter'
        ? preferredTool
        : 'rune_axe';
    case 'mining':
      return preferredTool === 'dragon_pickaxe' || preferredTool === 'terran_cutter'
        ? preferredTool
        : 'rune_pickaxe';
    case 'fishing':
      return preferredTool === 'harpoon' ? 'harpoon' : 'lobster_pot';
    case 'firemaking':
      return 'tinderbox';
    case 'cooking':
      return 'none';
    case 'idle':
    case 'walking':
    case 'sitting':
    default:
      return preferredTool;
  }
}
