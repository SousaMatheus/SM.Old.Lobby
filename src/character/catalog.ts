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
import { getBestOwnedToolForSkill } from '../engine/shopCatalog';

export type CharacterActionType = PlayerActionType;

export type GodEmblemType =
  'none' | 'dragon' | 'saradomin' | 'zamorak' | 'guthix' | 'terran' | 'dominion';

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
  none: {
    id: 'none',
    name: 'Plain Tunic',
    shortName: 'Sem Armadura',
    description: 'Simple medieval linen tunic and leather boots.',
    primaryColor: '#8f7d63',
    secondaryColor: '#5c4b37',
    trimColor: null,
    plumeColor: '#8f7d63',
    emblem: 'none',
    emblemPrimaryColor: '#8f7d63',
    emblemSecondaryColor: '#5c4b37',
    metalness: 0.04,
    roughness: 0.92,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  bronze: {
    id: 'bronze',
    name: 'Bronze Armour',
    shortName: 'Bronze',
    description: 'Classic bronze full helm, platebody, legs, and kiteshield.',
    primaryColor: '#92623a',
    secondaryColor: '#6b4222',
    trimColor: null,
    plumeColor: '#d97706',
    emblem: 'none',
    emblemPrimaryColor: '#92623a',
    emblemSecondaryColor: '#6b4222',
    metalness: 0.42,
    roughness: 0.48,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  iron: {
    id: 'iron',
    name: 'Iron Armour',
    shortName: 'Iron',
    description: 'Sturdy forged iron plate armour.',
    primaryColor: '#6b7280',
    secondaryColor: '#4b5563',
    trimColor: null,
    plumeColor: '#9ca3af',
    emblem: 'none',
    emblemPrimaryColor: '#6b7280',
    emblemSecondaryColor: '#4b5563',
    metalness: 0.46,
    roughness: 0.44,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  steel: {
    id: 'steel',
    name: 'Steel Armour',
    shortName: 'Steel',
    description: 'Polished silver-grey steel plate armour.',
    primaryColor: '#cbd5e1',
    secondaryColor: '#94a3b8',
    trimColor: null,
    plumeColor: '#f1f5f9',
    emblem: 'none',
    emblemPrimaryColor: '#cbd5e1',
    emblemSecondaryColor: '#94a3b8',
    metalness: 0.56,
    roughness: 0.34,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  mithril: {
    id: 'mithril',
    name: 'Mithril Armour',
    shortName: 'Mithril',
    description: 'Deep indigo-blue mithril plate armour.',
    primaryColor: '#3730a3',
    secondaryColor: '#1e1b4b',
    trimColor: null,
    plumeColor: '#818cf8',
    emblem: 'none',
    emblemPrimaryColor: '#3730a3',
    emblemSecondaryColor: '#1e1b4b',
    metalness: 0.52,
    roughness: 0.36,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  adamant: {
    id: 'adamant',
    name: 'Adamant Armour',
    shortName: 'Adamant',
    description: 'Hardy emerald-forest adamant plate armour.',
    primaryColor: '#166534',
    secondaryColor: '#14532d',
    trimColor: null,
    plumeColor: '#4ade80',
    emblem: 'none',
    emblemPrimaryColor: '#166534',
    emblemSecondaryColor: '#14532d',
    metalness: 0.48,
    roughness: 0.38,
    hasHorns: false,
    hasShieldSpikes: false,
  },
  rune: {
    id: 'rune',
    name: 'Rune Armour',
    shortName: 'Rune',
    description:
      'Classic early-2000s medieval MMORPG full rune platebody, legs, helm, and kiteshield.',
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
  dominion_sovereign: {
    id: 'dominion_sovereign',
    name: 'Dominion Sovereign',
    shortName: 'Dominion Gold',
    description:
      '3rd Age Koprulu Gold — Radiant alabaster & royal gold powered armour requiring 1 full year of play (7h/day).',
    primaryColor: '#f8fafc',
    secondaryColor: '#b45309',
    trimColor: '#facc15',
    plumeColor: '#38bdf8',
    emblem: 'dominion',
    emblemPrimaryColor: '#facc15',
    emblemSecondaryColor: '#38bdf8',
    metalness: 0.72,
    roughness: 0.2,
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
  obsidian_cape: {
    id: 'obsidian_cape',
    name: 'Obsidian Cape',
    description: 'Heavy volcanic obsidian-black cape trimmed in deep crimson.',
    primaryColor: '#1e1b24',
    trimColor: '#dc2626',
    crestColor: '#991b1b',
    crestSecondaryColor: '#475569',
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
  max_cape: {
    id: 'max_cape',
    name: 'Max Cape',
    description:
      'Supreme crimson-gold Cape of Mastery requiring Level 99 in all 5 skills.',
    primaryColor: '#991b1b',
    trimColor: '#facc15',
    crestColor: '#f8fafc',
    crestSecondaryColor: '#38bdf8',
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
  bronze_axe: {
    id: 'bronze_axe',
    name: 'Bronze Axe',
    description: 'Basic starter woodcutting axe.',
    skill: 'woodcutting',
    primaryColor: '#92623a',
    handleColor: '#784824',
    accentColor: '#d97706',
  },
  iron_axe: {
    id: 'iron_axe',
    name: 'Iron Axe',
    description: '+2% Woodcutting success chance.',
    skill: 'woodcutting',
    primaryColor: '#6b7280',
    handleColor: '#784824',
    accentColor: '#d1d5db',
  },
  steel_axe: {
    id: 'steel_axe',
    name: 'Steel Axe',
    description: '+4% Woodcutting success chance.',
    skill: 'woodcutting',
    primaryColor: '#cbd5e1',
    handleColor: '#784824',
    accentColor: '#f8fafc',
  },
  mithril_axe: {
    id: 'mithril_axe',
    name: 'Mithril Axe',
    description: '+6% Woodcutting success chance.',
    skill: 'woodcutting',
    primaryColor: '#3730a3',
    handleColor: '#6b4222',
    accentColor: '#818cf8',
  },
  adamant_axe: {
    id: 'adamant_axe',
    name: 'Adamant Axe',
    description: '+8% Woodcutting success chance.',
    skill: 'woodcutting',
    primaryColor: '#166534',
    handleColor: '#5c3418',
    accentColor: '#4ade80',
  },
  rune_axe: {
    id: 'rune_axe',
    name: 'Rune Axe',
    description: 'Classic rune-bladed woodcutting axe (+10%).',
    skill: 'woodcutting',
    primaryColor: '#3f6d7c',
    handleColor: '#784824',
    accentColor: '#bae6fd',
  },
  dragon_axe: {
    id: 'dragon_axe',
    name: 'Dragon Axe',
    description: 'Fierce crimson dragon woodcutting axe (+12%).',
    skill: 'woodcutting',
    primaryColor: '#991b1b',
    handleColor: '#451a03',
    accentColor: '#eab308',
  },
  bronze_pickaxe: {
    id: 'bronze_pickaxe',
    name: 'Bronze Pickaxe',
    description: 'Basic starter mining pickaxe.',
    skill: 'mining',
    primaryColor: '#92623a',
    handleColor: '#784824',
    accentColor: '#d97706',
  },
  iron_pickaxe: {
    id: 'iron_pickaxe',
    name: 'Iron Pickaxe',
    description: '+2% Mining success chance.',
    skill: 'mining',
    primaryColor: '#6b7280',
    handleColor: '#784824',
    accentColor: '#d1d5db',
  },
  steel_pickaxe: {
    id: 'steel_pickaxe',
    name: 'Steel Pickaxe',
    description: '+4% Mining success chance.',
    skill: 'mining',
    primaryColor: '#cbd5e1',
    handleColor: '#784824',
    accentColor: '#f8fafc',
  },
  mithril_pickaxe: {
    id: 'mithril_pickaxe',
    name: 'Mithril Pickaxe',
    description: '+6% Mining success chance.',
    skill: 'mining',
    primaryColor: '#3730a3',
    handleColor: '#6b4222',
    accentColor: '#818cf8',
  },
  adamant_pickaxe: {
    id: 'adamant_pickaxe',
    name: 'Adamant Pickaxe',
    description: '+8% Mining success chance.',
    skill: 'mining',
    primaryColor: '#166534',
    handleColor: '#5c3418',
    accentColor: '#4ade80',
  },
  rune_pickaxe: {
    id: 'rune_pickaxe',
    name: 'Rune Pickaxe',
    description: 'Forged rune pickaxe (+10%).',
    skill: 'mining',
    primaryColor: '#3f6d7c',
    handleColor: '#784824',
    accentColor: '#bae6fd',
  },
  dragon_pickaxe: {
    id: 'dragon_pickaxe',
    name: 'Dragon Pickaxe',
    description: 'Serrated crimson dragon pickaxe (+12%).',
    skill: 'mining',
    primaryColor: '#991b1b',
    handleColor: '#451a03',
    accentColor: '#eab308',
  },
  terran_cutter: {
    id: 'terran_cutter',
    name: 'Terran Fusion Cutter',
    description:
      'Industrial SCV plasma cutter (+14% chance, -4% tick for WC & Mining).',
    skill: 'mining',
    primaryColor: '#eab308',
    handleColor: '#1e293b',
    accentColor: '#38bdf8',
  },
  small_net: {
    id: 'small_net',
    name: 'Small Fishing Net',
    description: 'Starter fishing net for shoreline shrimps.',
    skill: 'fishing',
    primaryColor: '#d6c3a5',
    handleColor: '#784824',
    accentColor: '#9ca3af',
  },
  fly_fishing_rod: {
    id: 'fly_fishing_rod',
    name: 'Fly Fishing Rod',
    description: 'Graceful wooden rod for river trout (Lv 20).',
    skill: 'fishing',
    primaryColor: '#b48a54',
    handleColor: '#6b4222',
    accentColor: '#e0f2fe',
  },
  lobster_pot: {
    id: 'lobster_pot',
    name: 'Lobster Pot',
    description: 'Woven wooden cage for lobster spots (Lv 40).',
    skill: 'fishing',
    primaryColor: '#b48a54',
    handleColor: '#6b4c24',
    accentColor: '#3f2e18',
  },
  harpoon: {
    id: 'harpoon',
    name: 'Harpoon',
    description: 'Barbed steel harpoon for swordfish, shark & anglerfish.',
    skill: 'fishing',
    primaryColor: '#cbd5e1',
    handleColor: '#784824',
    accentColor: '#64748b',
  },
  tinderbox: {
    id: 'tinderbox',
    name: 'Tinderbox',
    description: 'Flint and steel striker for lighting campfires.',
    skill: 'firemaking',
    primaryColor: '#b45309',
    handleColor: '#78350f',
    accentColor: '#facc15',
  },
};

export const RESOURCE_ITEMS: Record<ResourceItemId, ResourceItemSpec> = {
  logs: {
    id: 'logs',
    name: 'Logs',
    notedName: 'Logs (Noted)',
    examine: 'A number of wooden logs.',
    skill: 'woodcutting',
  },
  oak_logs: {
    id: 'oak_logs',
    name: 'Oak logs',
    notedName: 'Oak logs (Noted)',
    examine: 'Logs cut from an oak tree.',
    skill: 'woodcutting',
  },
  willow_logs: {
    id: 'willow_logs',
    name: 'Willow logs',
    notedName: 'Willow logs (Noted)',
    examine: 'Logs cut from a willow tree.',
    skill: 'woodcutting',
  },
  yew_logs: {
    id: 'yew_logs',
    name: 'Yew logs',
    notedName: 'Yew logs (Noted)',
    examine: 'Logs cut from an ancient yew tree.',
    skill: 'woodcutting',
  },
  magic_logs: {
    id: 'magic_logs',
    name: 'Magic logs',
    notedName: 'Magic logs (Noted)',
    examine: 'Glowing logs brimming with arcane energy.',
    skill: 'woodcutting',
  },
  redwood_logs: {
    id: 'redwood_logs',
    name: 'Redwood logs',
    notedName: 'Redwood logs (Noted)',
    examine: 'Massive crimson logs from a Koprulu ancient tree.',
    skill: 'woodcutting',
  },
  copper_ore: {
    id: 'copper_ore',
    name: 'Copper ore',
    notedName: 'Copper ore (Noted)',
    examine: 'This needs refining.',
    skill: 'mining',
  },
  iron_ore: {
    id: 'iron_ore',
    name: 'Iron ore',
    notedName: 'Iron ore (Noted)',
    examine: 'This needs refining.',
    skill: 'mining',
  },
  coal_ore: {
    id: 'coal_ore',
    name: 'Coal',
    notedName: 'Coal (Noted)',
    examine: 'A dark lump of fuel ore.',
    skill: 'mining',
  },
  mithril_ore: {
    id: 'mithril_ore',
    name: 'Mithril ore',
    notedName: 'Mithril ore (Noted)',
    examine: 'Indigo ore that needs refining.',
    skill: 'mining',
  },
  adamantite_ore: {
    id: 'adamantite_ore',
    name: 'Adamantite ore',
    notedName: 'Adamantite ore (Noted)',
    examine: 'Emerald ore that needs refining.',
    skill: 'mining',
  },
  runite_ore: {
    id: 'runite_ore',
    name: 'Runite ore',
    notedName: 'Runite ore (Noted)',
    examine: 'Luminous cyan crystal ore.',
    skill: 'mining',
  },
  rich_mineral_ore: {
    id: 'rich_mineral_ore',
    name: 'Rich Gold Mineral',
    notedName: 'Rich Gold Mineral (Noted)',
    examine: 'High-yield golden Koprulu mineral crystal.',
    skill: 'mining',
  },
  raw_shrimps: {
    id: 'raw_shrimps',
    name: 'Raw shrimps',
    notedName: 'Raw shrimps (Noted)',
    examine: 'I should try cooking this.',
    skill: 'fishing',
  },
  raw_trout: {
    id: 'raw_trout',
    name: 'Raw trout',
    notedName: 'Raw trout (Noted)',
    examine: 'I should try cooking this.',
    skill: 'fishing',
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
  raw_shark: {
    id: 'raw_shark',
    name: 'Raw shark',
    notedName: 'Raw shark (Noted)',
    examine: 'I should try cooking this.',
    skill: 'fishing',
  },
  raw_anglerfish: {
    id: 'raw_anglerfish',
    name: 'Raw anglerfish',
    notedName: 'Raw anglerfish (Noted)',
    examine: 'I should try cooking this.',
    skill: 'fishing',
  },
  shrimps: {
    id: 'shrimps',
    name: 'Shrimps',
    notedName: 'Shrimps (Noted)',
    examine: 'Nicely cooked shrimps.',
    skill: 'cooking',
  },
  trout: {
    id: 'trout',
    name: 'Trout',
    notedName: 'Trout (Noted)',
    examine: 'Nicely cooked trout.',
    skill: 'cooking',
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
  shark: {
    id: 'shark',
    name: 'Shark',
    notedName: 'Shark (Noted)',
    examine: 'A mighty cooked feast.',
    skill: 'cooking',
  },
  anglerfish: {
    id: 'anglerfish',
    name: 'Anglerfish',
    notedName: 'Anglerfish (Noted)',
    examine: 'Radiant Koprulu delicacy.',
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
  armorTrim: 'none',
  amulet: 'none',
  cape: 'none',
  heldTool: 'bronze_axe',
  skinColor: '#e5b887',
  bodyType: 'male',
  hairColor: '#5c3317',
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
    case 'mining':
    case 'fishing':
      return getBestOwnedToolForSkill(
        actionType,
        {
          armors: ['none'],
          amulets: ['none'],
          capes: ['none'],
          tools: [
            'none',
            preferredTool,
            'bronze_axe',
            'bronze_pickaxe',
            'small_net',
            'tinderbox',
          ],
        },
        preferredTool,
      );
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
