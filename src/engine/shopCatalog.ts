import type {
  AmuletId,
  ArmorTrim,
  OwnedEquipment,
  ResourceItemId,
  SkillId,
  SkillProgress,
  SkillcapeId,
  ToolId,
  WorldInteractableKind,
} from '../types/contracts';
import { ALL_SKILLS } from './xpTable';

export type ShopSlot = 'armor' | 'amulet' | 'cape' | 'tool';

export interface ShopItemSpec {
  id: string;
  slot: ShopSlot;
  itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId;
  name: string;
  description: string;
  price: number;
  requiredSkill?: SkillId;
  requiredLevel?: number;
  requireAllSkills99?: boolean;
  estimatedHours: string;
  order: number;
}

export const STARTER_ARMORS: readonly ArmorTrim[] = ['none'];
export const STARTER_AMULETS: readonly AmuletId[] = ['none'];
export const STARTER_CAPES: readonly SkillcapeId[] = ['none'];
export const STARTER_TOOLS: readonly ToolId[] = [
  'none',
  'bronze_axe',
  'bronze_pickaxe',
  'small_net',
  'tinderbox',
];

export function createStarterOwnedEquipment(): OwnedEquipment {
  return {
    armors: [...STARTER_ARMORS],
    amulets: [...STARTER_AMULETS],
    capes: [...STARTER_CAPES],
    tools: [...STARTER_TOOLS],
  };
}

/**
 * Authoritative NPC buyback prices (in GP) for all 25 Noted resources.
 * Shared between the frontend ShopModal and the Cloudflare Worker backend.
 */
export const RESOURCE_SELL_PRICES: Record<ResourceItemId, number> = {
  // Woodcutting logs
  logs: 8,
  oak_logs: 18,
  willow_logs: 28,
  yew_logs: 85,
  magic_logs: 150,
  redwood_logs: 220,

  // Mining ores & StarCraft II minerals
  copper_ore: 12,
  iron_ore: 26,
  coal_ore: 45,
  mithril_ore: 90,
  adamantite_ore: 135,
  runite_ore: 210,
  rich_mineral_ore: 245,

  // Raw fish
  raw_shrimps: 6,
  raw_trout: 18,
  raw_lobster: 50,
  raw_swordfish: 72,
  raw_shark: 105,
  raw_anglerfish: 135,

  // Cooked fish (always more profitable than selling raw)
  shrimps: 10,
  trout: 28,
  lobster: 72,
  swordfish: 105,
  shark: 155,
  anglerfish: 200,
};

/**
 * Complete Gideon Merchant shop catalog ordered easiest -> hardest.
 *
 * Peak endgame rate: Lv 99 Mining Rich Gold Mineral (245 GP) + Terran Fusion Cutter
 * (3,168ms tick -> 1,136.4 attempts/h * 0.36 capped chance = 409 ores/h = 100,205 GP/h).
 * 1 year played at 7h/day = 2,555h -> 260,000,000 GP guarantees >= 2,594.7h (> 1 year).
 */
export const SHOP_ITEMS: readonly ShopItemSpec[] = [
  {
    id: 'iron_axe',
    slot: 'tool',
    itemId: 'iron_axe',
    name: 'Iron Axe',
    description: '+2% chance de corte em Woodcutting.',
    price: 600,
    estimatedHours: '~10 min',
    order: 1,
  },
  {
    id: 'iron_pickaxe',
    slot: 'tool',
    itemId: 'iron_pickaxe',
    name: 'Iron Pickaxe',
    description: '+2% chance de mineração em Mining.',
    price: 600,
    estimatedHours: '~10 min',
    order: 2,
  },
  {
    id: 'fly_fishing_rod',
    slot: 'tool',
    itemId: 'fly_fishing_rod',
    name: 'Fly Fishing Rod',
    description: 'Libera pesca de Trout (Lv 20 Fishing).',
    price: 1_200,
    estimatedHours: '~15 min',
    order: 3,
  },
  {
    id: 'bronze',
    slot: 'armor',
    itemId: 'bronze',
    name: 'Bronze Armour',
    description: 'Set completo de armadura Bronze clássica.',
    price: 2_500,
    estimatedHours: '~30 min',
    order: 4,
  },
  {
    id: 'steel_axe',
    slot: 'tool',
    itemId: 'steel_axe',
    name: 'Steel Axe',
    description: '+4% chance de corte em Woodcutting.',
    price: 4_000,
    estimatedHours: '~35 min',
    order: 5,
  },
  {
    id: 'steel_pickaxe',
    slot: 'tool',
    itemId: 'steel_pickaxe',
    name: 'Steel Pickaxe',
    description: '+4% chance de mineração em Mining.',
    price: 4_000,
    estimatedHours: '~35 min',
    order: 6,
  },
  {
    id: 'iron',
    slot: 'armor',
    itemId: 'iron',
    name: 'Iron Armour',
    description: 'Set completo de armadura Iron cinza-forjado.',
    price: 6_500,
    estimatedHours: '~1h',
    order: 7,
  },
  {
    id: 'lobster_pot',
    slot: 'tool',
    itemId: 'lobster_pot',
    name: 'Lobster Pot',
    description: 'Libera pesca de Lobster (Lv 40 Fishing).',
    price: 12_000,
    estimatedHours: '~1h30',
    order: 8,
  },
  {
    id: 'steel',
    slot: 'armor',
    itemId: 'steel',
    name: 'Steel Armour',
    description: 'Set completo de armadura Steel prateada.',
    price: 18_000,
    estimatedHours: '~2h',
    order: 9,
  },
  {
    id: 'mithril_axe',
    slot: 'tool',
    itemId: 'mithril_axe',
    name: 'Mithril Axe',
    description: '+6% chance de corte em Woodcutting.',
    price: 25_000,
    estimatedHours: '~2h30',
    order: 10,
  },
  {
    id: 'mithril_pickaxe',
    slot: 'tool',
    itemId: 'mithril_pickaxe',
    name: 'Mithril Pickaxe',
    description: '+6% chance de mineração em Mining.',
    price: 25_000,
    estimatedHours: '~2h30',
    order: 11,
  },
  {
    id: 'harpoon',
    slot: 'tool',
    itemId: 'harpoon',
    name: 'Harpoon',
    description: 'Libera Swordfish (Lv 50), Shark (Lv 76) e Angler (Lv 82).',
    price: 35_000,
    estimatedHours: '~3h',
    order: 12,
  },
  {
    id: 'amulet_of_power',
    slot: 'amulet',
    itemId: 'amulet_of_power',
    name: 'Amulet of Power',
    description: 'Corrente de prata com diamante branco lapidado.',
    price: 45_000,
    estimatedHours: '~4h',
    order: 13,
  },
  {
    id: 'mithril',
    slot: 'armor',
    itemId: 'mithril',
    name: 'Mithril Armour',
    description: 'Set completo de armadura Mithril azul-anil.',
    price: 65_000,
    estimatedHours: '~5h',
    order: 14,
  },
  {
    id: 'amulet_of_strength',
    slot: 'amulet',
    itemId: 'amulet_of_strength',
    name: 'Amulet of Strength',
    description: 'Corrente dourada com rubi carmesim.',
    price: 90_000,
    estimatedHours: '~6h30',
    order: 15,
  },
  {
    id: 'adamant_axe',
    slot: 'tool',
    itemId: 'adamant_axe',
    name: 'Adamant Axe',
    description: '+8% chance de corte em Woodcutting.',
    price: 110_000,
    estimatedHours: '~7h30',
    order: 16,
  },
  {
    id: 'adamant_pickaxe',
    slot: 'tool',
    itemId: 'adamant_pickaxe',
    name: 'Adamant Pickaxe',
    description: '+8% chance de mineração em Mining.',
    price: 110_000,
    estimatedHours: '~7h30',
    order: 17,
  },
  {
    id: 'adamant',
    slot: 'armor',
    itemId: 'adamant',
    name: 'Adamant Armour',
    description: 'Set completo de armadura Adamant verde-esmeralda.',
    price: 160_000,
    estimatedHours: '~10h',
    order: 18,
  },
  {
    id: 'amulet_of_glory',
    slot: 'amulet',
    itemId: 'amulet_of_glory',
    name: 'Amulet of Glory',
    description: 'Corrente de ouro com dragonstone roxo.',
    price: 240_000,
    estimatedHours: '~13h',
    order: 19,
  },
  {
    id: 'rune_axe',
    slot: 'tool',
    itemId: 'rune_axe',
    name: 'Rune Axe',
    description: '+10% chance de corte em Woodcutting.',
    price: 320_000,
    estimatedHours: '~16h',
    order: 20,
  },
  {
    id: 'rune_pickaxe',
    slot: 'tool',
    itemId: 'rune_pickaxe',
    name: 'Rune Pickaxe',
    description: '+10% chance de mineração em Mining.',
    price: 320_000,
    estimatedHours: '~16h',
    order: 21,
  },
  {
    id: 'rune',
    slot: 'armor',
    itemId: 'rune',
    name: 'Rune Armour',
    description: 'O lendário set completo Rune ciano.',
    price: 500_000,
    estimatedHours: '~22h',
    order: 22,
  },
  {
    id: 'obsidian_cape',
    slot: 'cape',
    itemId: 'obsidian_cape',
    name: 'Obsidian Cape',
    description: 'Capa pesada de obsidiana com borda carmesim.',
    price: 750_000,
    estimatedHours: '~28h',
    order: 23,
  },
  {
    id: 'rune_t',
    slot: 'armor',
    itemId: 'rune_t',
    name: 'Rune Armour (t)',
    description: 'Rune com borda prata e gelo-ciano.',
    price: 1_100_000,
    estimatedHours: '~36h',
    order: 24,
  },
  {
    id: 'rune_g',
    slot: 'armor',
    itemId: 'rune_g',
    name: 'Rune Armour (g)',
    description: 'Rune dourada com acabamento real.',
    price: 1_600_000,
    estimatedHours: '~46h',
    order: 25,
  },
  {
    id: 'guthix',
    slot: 'armor',
    itemId: 'guthix',
    name: 'Guthix Armour',
    description: 'Rune consagrada a Guthix (borda esmeralda).',
    price: 2_400_000,
    estimatedHours: '~60h',
    order: 26,
  },
  {
    id: 'zamorak',
    slot: 'armor',
    itemId: 'zamorak',
    name: 'Zamorak Armour',
    description: 'Rune dedicada a Zamorak (borda sangue).',
    price: 2_400_000,
    estimatedHours: '~60h',
    order: 27,
  },
  {
    id: 'saradomin',
    slot: 'armor',
    itemId: 'saradomin',
    name: 'Saradomin Armour',
    description: 'Rune abençoada por Saradomin (borda branca).',
    price: 2_400_000,
    estimatedHours: '~60h',
    order: 28,
  },
  {
    id: 'amulet_of_fury',
    slot: 'amulet',
    itemId: 'amulet_of_fury',
    name: 'Amulet of Fury',
    description: 'Cordão escuro com gema ônix em ouro.',
    price: 3_500_000,
    estimatedHours: '~75h',
    order: 29,
  },
  {
    id: 'dragon_axe',
    slot: 'tool',
    itemId: 'dragon_axe',
    name: 'Dragon Axe',
    description: '+12% chance de corte em Woodcutting.',
    price: 5_000_000,
    estimatedHours: '~95h',
    order: 30,
  },
  {
    id: 'dragon_pickaxe',
    slot: 'tool',
    itemId: 'dragon_pickaxe',
    name: 'Dragon Pickaxe',
    description: '+12% chance de mineração em Mining.',
    price: 5_000_000,
    estimatedHours: '~95h',
    order: 31,
  },
  {
    id: 'dragon',
    slot: 'armor',
    itemId: 'dragon',
    name: 'Dragon Armour',
    description: 'Armadura carmesim com elmo chifrado e escudo de espinhos.',
    price: 8_500_000,
    estimatedHours: '~135h',
    order: 32,
  },
  {
    id: 'woodcutting_cape',
    slot: 'cape',
    itemId: 'woodcutting_cape',
    name: 'Woodcutting Cape',
    description: 'Capa de Mestria — exige Nível 99 em Woodcutting.',
    price: 99_000,
    requiredSkill: 'woodcutting',
    requiredLevel: 99,
    estimatedHours: '~153h (Lv 99)',
    order: 33,
  },
  {
    id: 'cooking_cape',
    slot: 'cape',
    itemId: 'cooking_cape',
    name: 'Cooking Cape',
    description: 'Capa de Mestria — exige Nível 99 em Cooking.',
    price: 99_000,
    requiredSkill: 'cooking',
    requiredLevel: 99,
    estimatedHours: '~163h (Lv 99)',
    order: 34,
  },
  {
    id: 'firemaking_cape',
    slot: 'cape',
    itemId: 'firemaking_cape',
    name: 'Firemaking Cape',
    description: 'Capa de Mestria — exige Nível 99 em Firemaking.',
    price: 99_000,
    requiredSkill: 'firemaking',
    requiredLevel: 99,
    estimatedHours: '~187h (Lv 99)',
    order: 35,
  },
  {
    id: 'fishing_cape',
    slot: 'cape',
    itemId: 'fishing_cape',
    name: 'Fishing Cape',
    description: 'Capa de Mestria — exige Nível 99 em Fishing.',
    price: 99_000,
    requiredSkill: 'fishing',
    requiredLevel: 99,
    estimatedHours: '~190h (Lv 99)',
    order: 36,
  },
  {
    id: 'amulet_of_torture',
    slot: 'amulet',
    itemId: 'amulet_of_torture',
    name: 'Amulet of Torture',
    description: 'Presas douradas com fragmento Zenyte laranja.',
    price: 14_000_000,
    estimatedHours: '~195h',
    order: 37,
  },
  {
    id: 'fire_cape',
    slot: 'cape',
    itemId: 'fire_cape',
    name: 'Fire Cape',
    description: 'Lendária capa TzHaar com lava animada.',
    price: 22_000_000,
    estimatedHours: '~265h',
    order: 38,
  },
  {
    id: 'mining_cape',
    slot: 'cape',
    itemId: 'mining_cape',
    name: 'Mining Cape',
    description: 'Capa de Mestria — exige Nível 99 em Mining.',
    price: 99_000,
    requiredSkill: 'mining',
    requiredLevel: 99,
    estimatedHours: '~298h (Lv 99)',
    order: 39,
  },
  {
    id: 'terran_cutter',
    slot: 'tool',
    itemId: 'terran_cutter',
    name: 'Terran Fusion Cutter',
    description: '+14% chance e -4% no tick em Woodcutting & Mining.',
    price: 35_000_000,
    estimatedHours: '~400h',
    order: 40,
  },
  {
    id: 'terran_marine',
    slot: 'armor',
    itemId: 'terran_marine',
    name: 'Terran Marine CMC-300',
    description: 'Armadura energizada azul-cobalto do Setor Koprulu.',
    price: 65_000_000,
    estimatedHours: '~700h',
    order: 41,
  },
  {
    id: 'max_cape',
    slot: 'cape',
    itemId: 'max_cape',
    name: 'Max Cape',
    description: 'Capa Suprema — exige Nível 99 em TODAS as 5 skills.',
    price: 2_277_000,
    requireAllSkills99: true,
    estimatedHours: '~730h+ (5×99)',
    order: 42,
  },
  {
    id: 'dominion_sovereign',
    slot: 'armor',
    itemId: 'dominion_sovereign',
    name: 'Dominion Sovereign',
    description: '3rd Age Koprulu Gold — Prestígio de 1 ano (7h/dia).',
    price: 260_000_000,
    estimatedHours: '≥ 2.595h (1 ano @ 7h/dia)',
    order: 43,
  },
];

const SHOP_ITEM_BY_ID = new Map<string, ShopItemSpec>(
  SHOP_ITEMS.map((item) => [item.id, item]),
);

export function getShopItemById(id: string): ShopItemSpec | undefined {
  return SHOP_ITEM_BY_ID.get(id);
}

export function getShopItemForEquipment(
  slot: ShopSlot,
  itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId,
): ShopItemSpec | undefined {
  return SHOP_ITEMS.find((entry) => entry.slot === slot && entry.itemId === itemId);
}

export function isEquipmentOwned(
  owned: OwnedEquipment | undefined,
  slot: ShopSlot,
  itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId,
): boolean {
  if (!owned) {
    return isEquipmentOwned(createStarterOwnedEquipment(), slot, itemId);
  }
  switch (slot) {
    case 'armor':
      return itemId === 'none' || owned.armors.includes(itemId as ArmorTrim);
    case 'amulet':
      return itemId === 'none' || owned.amulets.includes(itemId as AmuletId);
    case 'cape':
      return itemId === 'none' || owned.capes.includes(itemId as SkillcapeId);
    case 'tool':
      return itemId === 'none' || owned.tools.includes(itemId as ToolId);
  }
}

export function meetsEquipmentRequirements(
  slot: ShopSlot,
  itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId,
  skills: Record<SkillId, SkillProgress>,
): { ok: boolean; reason?: string } {
  const spec = getShopItemForEquipment(slot, itemId);
  if (!spec) {
    return { ok: true };
  }
  if (spec.requireAllSkills99) {
    const all99 = ALL_SKILLS.every((s) => (skills[s]?.level ?? 1) >= 99);
    if (!all99) {
      return {
        ok: false,
        reason: 'Exige Nível 99 em todas as 5 skills.',
      };
    }
  }
  if (spec.requiredSkill && spec.requiredLevel) {
    const lvl = skills[spec.requiredSkill]?.level ?? 1;
    if (lvl < spec.requiredLevel) {
      return {
        ok: false,
        reason: `Exige Nível ${spec.requiredLevel} em ${spec.requiredSkill}.`,
      };
    }
  }
  return { ok: true };
}

export const TOOL_GATHER_BONUS: Partial<Record<ToolId, number>> = {
  bronze_axe: 0,
  iron_axe: 0.02,
  steel_axe: 0.04,
  mithril_axe: 0.06,
  adamant_axe: 0.08,
  rune_axe: 0.1,
  dragon_axe: 0.12,
  bronze_pickaxe: 0,
  iron_pickaxe: 0.02,
  steel_pickaxe: 0.04,
  mithril_pickaxe: 0.06,
  adamant_pickaxe: 0.08,
  rune_pickaxe: 0.1,
  dragon_pickaxe: 0.12,
  terran_cutter: 0.14,
};

const AXE_RANK: readonly ToolId[] = [
  'terran_cutter',
  'dragon_axe',
  'rune_axe',
  'adamant_axe',
  'mithril_axe',
  'steel_axe',
  'iron_axe',
  'bronze_axe',
];

const PICKAXE_RANK: readonly ToolId[] = [
  'terran_cutter',
  'dragon_pickaxe',
  'rune_pickaxe',
  'adamant_pickaxe',
  'mithril_pickaxe',
  'steel_pickaxe',
  'iron_pickaxe',
  'bronze_pickaxe',
];

export function getBestOwnedToolForSkill(
  skill: SkillId,
  owned: OwnedEquipment | undefined,
  preferredTool: ToolId,
  nodeKind?: WorldInteractableKind,
): ToolId {
  const safeOwned = owned ?? createStarterOwnedEquipment();
  const hasTool = (t: ToolId) => safeOwned.tools.includes(t);

  switch (skill) {
    case 'woodcutting': {
      if (AXE_RANK.includes(preferredTool) && hasTool(preferredTool)) {
        return preferredTool;
      }
      return AXE_RANK.find(hasTool) ?? 'bronze_axe';
    }
    case 'mining': {
      if (PICKAXE_RANK.includes(preferredTool) && hasTool(preferredTool)) {
        return preferredTool;
      }
      return PICKAXE_RANK.find(hasTool) ?? 'bronze_pickaxe';
    }
    case 'fishing': {
      if (nodeKind === 'fishing_spot_net') return 'small_net';
      if (nodeKind === 'fishing_spot_fly') {
        return hasTool('fly_fishing_rod') ? 'fly_fishing_rod' : 'small_net';
      }
      if (nodeKind === 'fishing_spot_cage') {
        return hasTool('lobster_pot') ? 'lobster_pot' : 'small_net';
      }
      if (
        nodeKind === 'fishing_spot_harpoon' ||
        nodeKind === 'fishing_spot_shark' ||
        nodeKind === 'fishing_spot_angler'
      ) {
        return hasTool('harpoon') ? 'harpoon' : 'small_net';
      }
      const isFishingTool =
        preferredTool === 'small_net' ||
        preferredTool === 'fly_fishing_rod' ||
        preferredTool === 'lobster_pot' ||
        preferredTool === 'harpoon';
      return isFishingTool && hasTool(preferredTool) ? preferredTool : 'small_net';
    }
    case 'firemaking':
      return 'tinderbox';
    case 'cooking':
      return preferredTool;
  }
}

export function formatGp(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  if (safe >= 1_000_000_000) {
    return `${(safe / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  }
  if (safe >= 10_000_000) {
    return `${Math.floor(safe / 1_000_000)}M`;
  }
  if (safe >= 100_000) {
    return `${Math.floor(safe / 1_000)}K`;
  }
  return safe.toLocaleString('en-US');
}
