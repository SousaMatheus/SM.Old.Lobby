import type {
  AmuletId,
  ArmorTrim,
  EndgameFamily,
  OwnedEquipment,
  ResourceItemId,
  SkillId,
  SkillProgress,
  SkillcapeId,
  ToolId,
  WorldInteractableKind,
} from '../types/contracts';
import { ENDGAME_MIN_PLAYTIME_MS } from './progressionSimulator';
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
  requiredSkills?: Partial<Record<SkillId, number>>;
  requiredTotalLevel?: number;
  requireAllSkills99?: boolean;
  minPlaytimeMs?: number;
  tier?: number;
  family?: EndgameFamily;
  legacy?: boolean;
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
 * Authoritative NPC buyback prices (in GP) for all 32 Issue #18 resources + legacy rich_mineral_ore.
 * Shared between the frontend ShopModal and the Cloudflare Worker backend.
 */
export const RESOURCE_SELL_PRICES: Record<ResourceItemId, number> = {
  // Woodcutting logs (7)
  logs: 2,
  oak_logs: 6,
  willow_logs: 12,
  maple_logs: 25,
  yew_logs: 70,
  magic_logs: 160,
  redwood_logs: 300,

  // Mining classic ores (8)
  copper_ore: 3,
  tin_ore: 3,
  iron_ore: 10,
  coal_ore: 25,
  gold_ore: 45,
  mithril_ore: 80,
  adamantite_ore: 150,
  runite_ore: 240,

  // Mining industrial equivalents (5) + legacy (1)
  blue_mineral_shard: 3,
  vespene_canister: 45,
  rich_mineral_shard: 80,
  terrazine_canister: 150,
  khaydarin_crystal: 240,
  rich_mineral_ore: 245,

  // Raw fish (6)
  raw_shrimps: 2,
  raw_trout: 10,
  raw_lobster: 50,
  raw_swordfish: 70,
  raw_shark: 120,
  raw_anglerfish: 160,

  // Cooked fish (6)
  shrimps: 3,
  trout: 13,
  lobster: 65,
  swordfish: 95,
  shark: 160,
  anglerfish: 200,
};

/**
 * Complete Gideon Merchant shop catalog ordered by GP ascending (stable tie-break).
 * Contains all 64 Issue #18 items (including 6 tiers x 3 families Forja/Espora/Prisma)
 * plus preserved legacy items (`terran_marine`, `max_cape`, `dominion_sovereign`).
 */
export const SHOP_ITEMS: readonly ShopItemSpec[] = [
  {
    id: 'iron_axe',
    slot: 'tool',
    itemId: 'iron_axe',
    name: 'Iron Axe',
    description: 'Multiplicador 1,10× em Woodcutting.',
    price: 150,
    requiredSkill: 'woodcutting',
    requiredLevel: 1,
    estimatedHours: '~5 min',
    order: 1,
  },
  {
    id: 'iron_pickaxe',
    slot: 'tool',
    itemId: 'iron_pickaxe',
    name: 'Iron Pickaxe',
    description: 'Multiplicador 1,10× em Mining.',
    price: 150,
    requiredSkill: 'mining',
    requiredLevel: 1,
    estimatedHours: '~5 min',
    order: 2,
  },
  {
    id: 'fly_fishing_rod',
    slot: 'tool',
    itemId: 'fly_fishing_rod',
    name: 'Fly Fishing Rod',
    description: 'Libera pesca de Trout (Lv 20 Fishing).',
    price: 300,
    requiredSkill: 'fishing',
    requiredLevel: 20,
    estimatedHours: '~10 min',
    order: 3,
  },
  {
    id: 'steel_axe',
    slot: 'tool',
    itemId: 'steel_axe',
    name: 'Steel Axe',
    description: 'Multiplicador 1,20× em Woodcutting (Lv 6).',
    price: 600,
    requiredSkill: 'woodcutting',
    requiredLevel: 6,
    estimatedHours: '~15 min',
    order: 4,
  },
  {
    id: 'steel_pickaxe',
    slot: 'tool',
    itemId: 'steel_pickaxe',
    name: 'Steel Pickaxe',
    description: 'Multiplicador 1,20× em Mining (Lv 6).',
    price: 600,
    requiredSkill: 'mining',
    requiredLevel: 6,
    estimatedHours: '~15 min',
    order: 5,
  },
  {
    id: 'lobster_pot',
    slot: 'tool',
    itemId: 'lobster_pot',
    name: 'Lobster Pot',
    description: 'Libera pesca de Lobster (Lv 40 Fishing).',
    price: 1_000,
    requiredSkill: 'fishing',
    requiredLevel: 40,
    estimatedHours: '~20 min',
    order: 6,
  },
  {
    id: 'gas_siphon',
    slot: 'tool',
    itemId: 'gas_siphon',
    name: 'Gas Siphon',
    description: 'Coletor permanente de Vespene (Lv 40) e Terrazine (Lv 70).',
    price: 1_000,
    requiredSkill: 'mining',
    requiredLevel: 40,
    estimatedHours: '~20 min',
    order: 7,
  },
  {
    id: 'harpoon',
    slot: 'tool',
    itemId: 'harpoon',
    name: 'Harpoon',
    description: 'Libera Swordfish (Lv 50) e Shark (Lv 76).',
    price: 1_500,
    requiredSkill: 'fishing',
    requiredLevel: 50,
    estimatedHours: '~25 min',
    order: 8,
  },
  {
    id: 'fishing_rod',
    slot: 'tool',
    itemId: 'fishing_rod',
    name: 'Heavy Fishing Rod',
    description: 'Vara pesada para Anglerfish (Lv 82 Fishing).',
    price: 1_500,
    requiredSkill: 'fishing',
    requiredLevel: 82,
    estimatedHours: '~25 min',
    order: 9,
  },
  {
    id: 'bronze',
    slot: 'armor',
    itemId: 'bronze',
    name: 'Bronze Armour',
    description: 'Set completo de armadura Bronze clássica.',
    price: 2_000,
    estimatedHours: '~30 min',
    order: 10,
  },
  {
    id: 'mithril_axe',
    slot: 'tool',
    itemId: 'mithril_axe',
    name: 'Mithril Axe',
    description: 'Multiplicador 1,30× em Woodcutting (Lv 21).',
    price: 3_000,
    requiredSkill: 'woodcutting',
    requiredLevel: 21,
    estimatedHours: '~40 min',
    order: 11,
  },
  {
    id: 'mithril_pickaxe',
    slot: 'tool',
    itemId: 'mithril_pickaxe',
    name: 'Mithril Pickaxe',
    description: 'Multiplicador 1,30× em Mining (Lv 21).',
    price: 3_000,
    requiredSkill: 'mining',
    requiredLevel: 21,
    estimatedHours: '~40 min',
    order: 12,
  },
  {
    id: 'iron',
    slot: 'armor',
    itemId: 'iron',
    name: 'Iron Armour',
    description: 'Set completo de armadura Iron cinza-forjado.',
    price: 6_000,
    estimatedHours: '~1h',
    order: 13,
  },
  {
    id: 'adamant_axe',
    slot: 'tool',
    itemId: 'adamant_axe',
    name: 'Adamant Axe',
    description: 'Multiplicador 1,40× em Woodcutting (Lv 31).',
    price: 10_000,
    requiredSkill: 'woodcutting',
    requiredLevel: 31,
    estimatedHours: '~1h30',
    order: 14,
  },
  {
    id: 'adamant_pickaxe',
    slot: 'tool',
    itemId: 'adamant_pickaxe',
    name: 'Adamant Pickaxe',
    description: 'Multiplicador 1,40× em Mining (Lv 31).',
    price: 10_000,
    requiredSkill: 'mining',
    requiredLevel: 31,
    estimatedHours: '~1h30',
    order: 15,
  },
  {
    id: 'steel',
    slot: 'armor',
    itemId: 'steel',
    name: 'Steel Armour',
    description: 'Set completo de armadura Steel prateada.',
    price: 20_000,
    estimatedHours: '~2h',
    order: 16,
  },
  {
    id: 'amulet_of_strength',
    slot: 'amulet',
    itemId: 'amulet_of_strength',
    name: 'Amulet of Strength',
    description: 'Corrente dourada com rubi carmesim.',
    price: 25_000,
    estimatedHours: '~2h30',
    order: 17,
  },
  {
    id: 'rune_axe',
    slot: 'tool',
    itemId: 'rune_axe',
    name: 'Rune Axe',
    description: 'Multiplicador 1,55× em Woodcutting (Lv 41).',
    price: 45_000,
    requiredSkill: 'woodcutting',
    requiredLevel: 41,
    estimatedHours: '~4h',
    order: 18,
  },
  {
    id: 'rune_pickaxe',
    slot: 'tool',
    itemId: 'rune_pickaxe',
    name: 'Rune Pickaxe',
    description: 'Multiplicador 1,55× em Mining (Lv 41).',
    price: 45_000,
    requiredSkill: 'mining',
    requiredLevel: 41,
    estimatedHours: '~4h',
    order: 19,
  },
  {
    id: 'black',
    slot: 'armor',
    itemId: 'black',
    name: 'Black Armour',
    description: 'Set completo de armadura negra polida.',
    price: 50_000,
    estimatedHours: '~4h30',
    order: 20,
  },
  {
    id: 'amulet_of_power',
    slot: 'amulet',
    itemId: 'amulet_of_power',
    name: 'Amulet of Power',
    description: 'Corrente de prata com diamante branco lapidado.',
    price: 80_000,
    estimatedHours: '~6h',
    order: 21,
  },
  {
    id: 'woodcutting_cape',
    slot: 'cape',
    itemId: 'woodcutting_cape',
    name: 'Woodcutting Cape',
    description: 'Capa de maestria de Woodcutting (Lv 99).',
    price: 99_000,
    requiredSkill: 'woodcutting',
    requiredLevel: 99,
    estimatedHours: '220h skill',
    order: 22,
  },
  {
    id: 'mining_cape',
    slot: 'cape',
    itemId: 'mining_cape',
    name: 'Mining Cape',
    description: 'Capa de maestria de Mining (Lv 99).',
    price: 99_000,
    requiredSkill: 'mining',
    requiredLevel: 99,
    estimatedHours: '260h+ skill',
    order: 23,
  },
  {
    id: 'fishing_cape',
    slot: 'cape',
    itemId: 'fishing_cape',
    name: 'Fishing Cape',
    description: 'Capa de maestria de Fishing (Lv 99).',
    price: 99_000,
    requiredSkill: 'fishing',
    requiredLevel: 99,
    estimatedHours: '200h skill',
    order: 24,
  },
  {
    id: 'firemaking_cape',
    slot: 'cape',
    itemId: 'firemaking_cape',
    name: 'Firemaking Cape',
    description: 'Capa de maestria de Firemaking (Lv 99).',
    price: 99_000,
    requiredSkill: 'firemaking',
    requiredLevel: 99,
    estimatedHours: '45h skill',
    order: 25,
  },
  {
    id: 'cooking_cape',
    slot: 'cape',
    itemId: 'cooking_cape',
    name: 'Cooking Cape',
    description: 'Capa de maestria de Cooking (Lv 99).',
    price: 99_000,
    requiredSkill: 'cooking',
    requiredLevel: 99,
    estimatedHours: '55h skill',
    order: 26,
  },
  {
    id: 'mithril',
    slot: 'armor',
    itemId: 'mithril',
    name: 'Mithril Armour',
    description: 'Set completo de armadura Mithril azul-anil.',
    price: 120_000,
    estimatedHours: '~8h',
    order: 27,
  },
  {
    id: 'adamant',
    slot: 'armor',
    itemId: 'adamant',
    name: 'Adamant Armour',
    description: 'Set completo de armadura Adamant verde-esmeralda.',
    price: 350_000,
    estimatedHours: '~18h',
    order: 28,
  },
  {
    id: 'amulet_of_glory',
    slot: 'amulet',
    itemId: 'amulet_of_glory',
    name: 'Amulet of Glory',
    description: 'Amuleto dragonstone com brilho púrpura.',
    price: 400_000,
    estimatedHours: '~20h',
    order: 29,
  },
  {
    id: 'dragon_axe',
    slot: 'tool',
    itemId: 'dragon_axe',
    name: 'Dragon Axe',
    description: 'Multiplicador 1,70× em Woodcutting (Lv 61).',
    price: 600_000,
    requiredSkill: 'woodcutting',
    requiredLevel: 61,
    estimatedHours: '~30h',
    order: 30,
  },
  {
    id: 'dragon_pickaxe',
    slot: 'tool',
    itemId: 'dragon_pickaxe',
    name: 'Dragon Pickaxe',
    description: 'Multiplicador 1,70× em Mining (Lv 61).',
    price: 600_000,
    requiredSkill: 'mining',
    requiredLevel: 61,
    estimatedHours: '~30h',
    order: 31,
  },
  {
    id: 'dragon_harpoon',
    slot: 'tool',
    itemId: 'dragon_harpoon',
    name: 'Dragon Harpoon',
    description: 'Multiplicador 1,70× em pesca com arpão (Lv 61).',
    price: 600_000,
    requiredSkill: 'fishing',
    requiredLevel: 61,
    estimatedHours: '~30h',
    order: 32,
  },
  {
    id: 'obsidian_cape',
    slot: 'cape',
    itemId: 'obsidian_cape',
    name: 'Obsidian Cape',
    description: 'Capa vulcânica negra com detalhes rubros.',
    price: 900_000,
    estimatedHours: '~45h',
    order: 33,
  },
  {
    id: 'rune',
    slot: 'armor',
    itemId: 'rune',
    name: 'Rune Armour',
    description: 'Clássica armadura azul-ciano de Oakbridge.',
    price: 1_200_000,
    estimatedHours: '~60h',
    order: 34,
  },
  {
    id: 'rune_t',
    slot: 'armor',
    itemId: 'rune_t',
    name: 'Rune Armour (t)',
    description: 'Armadura Rune com acabamento prata-claro.',
    price: 2_500_000,
    estimatedHours: '~110h',
    order: 35,
  },
  {
    id: 'terran_cutter',
    slot: 'tool',
    itemId: 'terran_cutter',
    name: 'Extrator Forja (Cutter)',
    description: 'Feixe âmbar 1,80× em Woodcutting e Mining (Lv 75 em ambas).',
    price: 3_000_000,
    requiredSkills: { woodcutting: 75, mining: 75 },
    family: 'forja',
    estimatedHours: '~130h',
    order: 36,
  },
  {
    id: 'zerg_drone_talons',
    slot: 'tool',
    itemId: 'zerg_drone_talons',
    name: 'Extrator Espora (Garras)',
    description: 'Pulso verde 1,80× em Woodcutting e Mining (Lv 75 em ambas).',
    price: 3_000_000,
    requiredSkills: { woodcutting: 75, mining: 75 },
    family: 'espora',
    estimatedHours: '~130h',
    order: 37,
  },
  {
    id: 'protoss_probe_beam',
    slot: 'tool',
    itemId: 'protoss_probe_beam',
    name: 'Extrator Prisma (Filete)',
    description: 'Filete ciano 1,80× em Woodcutting e Mining (Lv 75 em ambas).',
    price: 3_000_000,
    requiredSkills: { woodcutting: 75, mining: 75 },
    family: 'prisma',
    estimatedHours: '~130h',
    order: 38,
  },
  {
    id: 'amulet_of_fury',
    slot: 'amulet',
    itemId: 'amulet_of_fury',
    name: 'Amulet of Fury',
    description: 'Amuleto onyx lendário com gema sombria.',
    price: 4_000_000,
    estimatedHours: '~194h',
    order: 39,
  },
  {
    id: 'guthix',
    slot: 'armor',
    itemId: 'guthix',
    name: 'Guthix Rune Armour',
    description: 'Armadura Rune abençoada com acabamento verde Guthix.',
    price: 5_000_000,
    estimatedHours: '~223h',
    order: 40,
  },
  {
    id: 'zamorak',
    slot: 'armor',
    itemId: 'zamorak',
    name: 'Zamorak Rune Armour',
    description: 'Armadura Rune com acabamento carmesim Zamorak.',
    price: 5_000_000,
    estimatedHours: '~223h',
    order: 41,
  },
  {
    id: 'saradomin',
    slot: 'armor',
    itemId: 'saradomin',
    name: 'Saradomin Rune Armour',
    description: 'Armadura Rune com acabamento branco Saradomin.',
    price: 5_000_000,
    estimatedHours: '~223h',
    order: 42,
  },
  {
    id: 'rune_g',
    slot: 'armor',
    itemId: 'rune_g',
    name: 'Rune Armour (g)',
    description: 'Armadura Rune adornada com bordas douradas.',
    price: 8_000_000,
    estimatedHours: '~306h',
    order: 43,
  },
  {
    id: 'amulet_of_torture',
    slot: 'amulet',
    itemId: 'amulet_of_torture',
    name: 'Amulet of Torture',
    description: 'Amuleto zenyte ardente de prestígio.',
    price: 12_000_000,
    estimatedHours: '~386h',
    order: 44,
  },
  {
    id: 'dragon',
    slot: 'armor',
    itemId: 'dragon',
    name: 'Dragon Armour',
    description: 'Armadura vermelha imperial com cristas metálicas.',
    price: 15_000_000,
    estimatedHours: '~446h',
    order: 45,
  },
  {
    id: 'fire_cape',
    slot: 'cape',
    itemId: 'fire_cape',
    name: 'Fire Cape',
    description: 'Capa de lava animada das cavernas vulcânicas.',
    price: 20_000_000,
    estimatedHours: '~546h',
    order: 46,
  },

  // Tier 32 — Mantos (30M GP, Total Lv 250)
  {
    id: 'forja_mantle',
    slot: 'cape',
    itemId: 'forja_mantle',
    name: 'Manto da Forja',
    description: 'Capa vermelha com borda metálica e insígnia da Forja.',
    price: 30_000_000,
    requiredTotalLevel: 250,
    tier: 32,
    family: 'forja',
    estimatedHours: '~746h (piso 500h)',
    order: 47,
  },
  {
    id: 'espora_mantle',
    slot: 'cape',
    itemId: 'espora_mantle',
    name: 'Manto da Espora',
    description: 'Manto violeta pulsante com nervuras orgânicas.',
    price: 30_000_000,
    requiredTotalLevel: 250,
    tier: 32,
    family: 'espora',
    estimatedHours: '~746h (piso 500h)',
    order: 48,
  },
  {
    id: 'prisma_mantle',
    slot: 'cape',
    itemId: 'prisma_mantle',
    name: 'Manto do Prisma',
    description: 'Capa azul-real com bainha dourada luminosa.',
    price: 30_000_000,
    requiredTotalLevel: 250,
    tier: 32,
    family: 'prisma',
    estimatedHours: '~746h (piso 500h)',
    order: 49,
  },

  // Tier 33 — Selos / Relíquias (45M GP, Total Lv 280)
  {
    id: 'forja_seal',
    slot: 'amulet',
    itemId: 'forja_seal',
    name: 'Selo da Forja',
    description: 'Placas gravadas com pulso curto de luz âmbar.',
    price: 45_000_000,
    requiredTotalLevel: 280,
    tier: 33,
    family: 'forja',
    estimatedHours: '~1.046h (piso 750h)',
    order: 50,
  },
  {
    id: 'espora_seal',
    slot: 'amulet',
    itemId: 'espora_seal',
    name: 'Selo da Espora',
    description: 'Gota verde-ácida pulsante em engaste orgânico.',
    price: 45_000_000,
    requiredTotalLevel: 280,
    tier: 33,
    family: 'espora',
    estimatedHours: '~1.046h (piso 750h)',
    order: 51,
  },
  {
    id: 'prisma_seal',
    slot: 'amulet',
    itemId: 'prisma_seal',
    name: 'Selo do Prisma',
    description: 'Cristal ciano suspenso em aro dourado.',
    price: 45_000_000,
    requiredTotalLevel: 280,
    tier: 33,
    family: 'prisma',
    estimatedHours: '~1.046h (piso 750h)',
    order: 52,
  },

  // Tier 34 — Elite I (65M GP, Total Lv 320)
  {
    id: 'forja_elite_i',
    slot: 'armor',
    itemId: 'forja_elite_i',
    name: 'Armadura Forja Elite I',
    description: 'Placa laranja industrial com dois reservatórios dorsais.',
    price: 65_000_000,
    requiredTotalLevel: 320,
    tier: 34,
    family: 'forja',
    estimatedHours: '~1.446h (piso 1.083h)',
    order: 53,
  },
  {
    id: 'espora_elite_i',
    slot: 'armor',
    itemId: 'espora_elite_i',
    name: 'Armadura Espora Elite I',
    description: 'Quitina púrpura com arco ósseo dorsal.',
    price: 65_000_000,
    requiredTotalLevel: 320,
    tier: 34,
    family: 'espora',
    estimatedHours: '~1.446h (piso 1.083h)',
    order: 54,
  },
  {
    id: 'prisma_elite_i',
    slot: 'armor',
    itemId: 'prisma_elite_i',
    name: 'Armadura Prisma Elite I',
    description: 'Placa escura de sombra com lâmina verde-esmeralda.',
    price: 65_000_000,
    requiredTotalLevel: 320,
    tier: 34,
    family: 'prisma',
    estimatedHours: '~1.446h (piso 1.083h)',
    order: 55,
  },

  // Tier 35 — Elite II (90M GP, Total Lv 360)
  {
    id: 'forja_elite_ii',
    slot: 'armor',
    itemId: 'forja_elite_ii',
    name: 'Armadura Forja Elite II',
    description: 'Aço preto fosco com linhas táteis e viseira ciano.',
    price: 90_000_000,
    requiredTotalLevel: 360,
    tier: 35,
    family: 'forja',
    estimatedHours: '~1.946h (piso 1.500h)',
    order: 56,
  },
  {
    id: 'espora_elite_ii',
    slot: 'armor',
    itemId: 'espora_elite_ii',
    name: 'Armadura Espora Elite II',
    description: 'Carapaça pesada com foices recolhidas nos ombros.',
    price: 90_000_000,
    requiredTotalLevel: 360,
    tier: 35,
    family: 'espora',
    estimatedHours: '~1.946h (piso 1.500h)',
    order: 57,
  },
  {
    id: 'prisma_elite_ii',
    slot: 'armor',
    itemId: 'prisma_elite_ii',
    name: 'Armadura Prisma Elite II',
    description: 'Ouro fosco cerimonial com lâminas azuis nos punhos.',
    price: 90_000_000,
    requiredTotalLevel: 360,
    tier: 35,
    family: 'prisma',
    estimatedHours: '~1.946h (piso 1.500h)',
    order: 58,
  },

  // Tier 36 — Asas / Propulsores (120M GP, Total Lv 380)
  {
    id: 'forja_wings',
    slot: 'cape',
    itemId: 'forja_wings',
    name: 'Propulsores da Forja',
    description: 'Propulsores dorsais com jatos emissivos.',
    price: 120_000_000,
    requiredTotalLevel: 380,
    tier: 36,
    family: 'forja',
    estimatedHours: '~2.546h (piso 2.000h)',
    order: 59,
  },
  {
    id: 'espora_wings',
    slot: 'cape',
    itemId: 'espora_wings',
    name: 'Asas da Espora',
    description: 'Asas de membrana articuladas que batem suavemente.',
    price: 120_000_000,
    requiredTotalLevel: 380,
    tier: 36,
    family: 'espora',
    estimatedHours: '~2.546h (piso 2.000h)',
    order: 60,
  },
  {
    id: 'prisma_wings',
    slot: 'cape',
    itemId: 'prisma_wings',
    name: 'Aletas do Prisma',
    description: 'Aletas de luz radiante com brilho constante.',
    price: 120_000_000,
    requiredTotalLevel: 380,
    tier: 36,
    family: 'prisma',
    estimatedHours: '~2.546h (piso 2.000h)',
    order: 61,
  },

  // Tier 37 — Armaduras Finais (154M GP, Total Lv 400, >= 2.555h / 9.198.000.000 ms)
  {
    id: 'forja_legacy',
    slot: 'armor',
    itemId: 'forja_legacy',
    name: 'Armadura Legado da Forja',
    description:
      'Cobalto e ouro, ombreira ampla e visor turquesa. Exige 2.555h ativas.',
    price: 154_000_000,
    requiredTotalLevel: 400,
    minPlaytimeMs: ENDGAME_MIN_PLAYTIME_MS,
    tier: 37,
    family: 'forja',
    estimatedHours: '~3.230h (mín. 2.555h)',
    order: 62,
  },
  {
    id: 'espora_legacy',
    slot: 'armor',
    itemId: 'espora_legacy',
    name: 'Armadura Legado da Espora',
    description:
      'Violeta iridescente, nervura âmbar e asas-lâmina. Exige 2.555h ativas.',
    price: 154_000_000,
    requiredTotalLevel: 400,
    minPlaytimeMs: ENDGAME_MIN_PLAYTIME_MS,
    tier: 37,
    family: 'espora',
    estimatedHours: '~3.230h (mín. 2.555h)',
    order: 63,
  },
  {
    id: 'prisma_legacy',
    slot: 'armor',
    itemId: 'prisma_legacy',
    name: 'Armadura Legado do Prisma',
    description: 'Marfim em camadas, ouro e gemas ciano. Exige 2.555h ativas.',
    price: 154_000_000,
    requiredTotalLevel: 400,
    minPlaytimeMs: ENDGAME_MIN_PLAYTIME_MS,
    tier: 37,
    family: 'prisma',
    estimatedHours: '~3.230h (mín. 2.555h)',
    order: 64,
  },

  // Preserved legacy items (valid for ownership, equip, preview, and backwards compatibility)
  {
    id: 'terran_marine',
    slot: 'armor',
    itemId: 'terran_marine',
    name: 'Terran Marine (Legado)',
    description: 'Armadura legada preservada da edição anterior.',
    price: 45_000_000,
    legacy: true,
    estimatedHours: 'Legado',
    order: 65,
  },
  {
    id: 'max_cape',
    slot: 'cape',
    itemId: 'max_cape',
    name: 'Max Cape (Legado)',
    description: 'Capa de maestria suprema (Lv 99 em todas as 5 skills).',
    price: 60_000_000,
    requireAllSkills99: true,
    legacy: true,
    estimatedHours: 'Legado (All 99)',
    order: 66,
  },
  {
    id: 'dominion_sovereign',
    slot: 'armor',
    itemId: 'dominion_sovereign',
    name: 'Dominion Sovereign (Legado)',
    description: 'Armadura lendária legada preservada da edição anterior.',
    price: 260_000_000,
    legacy: true,
    estimatedHours: 'Legado (> 1 ano)',
    order: 67,
  },
];

export const ISSUE18_BUY_ITEMS: readonly ShopItemSpec[] = SHOP_ITEMS.filter(
  (item) => !item.legacy,
);

export function getShopItemById(id: string): ShopItemSpec | undefined {
  return SHOP_ITEMS.find((entry) => entry.id === id);
}

export function getShopItemForEquipment(
  slot: ShopSlot,
  itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId,
): ShopItemSpec | undefined {
  return SHOP_ITEMS.find((entry) => entry.slot === slot && entry.itemId === itemId);
}

export function getTotalSkillLevel(skills: Record<SkillId, SkillProgress>): number {
  return ALL_SKILLS.reduce((sum, s) => sum + (skills[s]?.level ?? 1), 0);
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
  playtimeMs?: number,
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
  if (spec.requiredSkills) {
    for (const [skillKey, reqLvl] of Object.entries(spec.requiredSkills)) {
      if (typeof reqLvl === 'number' && reqLvl > 0) {
        const lvl = skills[skillKey as SkillId]?.level ?? 1;
        if (lvl < reqLvl) {
          return {
            ok: false,
            reason: `Exige Nível ${reqLvl} em ${skillKey}.`,
          };
        }
      }
    }
  }
  if (typeof spec.requiredTotalLevel === 'number') {
    const total = getTotalSkillLevel(skills);
    if (total < spec.requiredTotalLevel) {
      return {
        ok: false,
        reason: `Exige Nível Total ${spec.requiredTotalLevel} (atual: ${total}).`,
      };
    }
  }
  if (typeof spec.minPlaytimeMs === 'number' && typeof playtimeMs === 'number') {
    if (playtimeMs < spec.minPlaytimeMs) {
      const reqHours = Math.round(spec.minPlaytimeMs / 3_600_000);
      return {
        ok: false,
        reason: `Exige ${reqHours.toLocaleString('pt-BR')}h de tempo ativo acumulado.`,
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
  gas_siphon: 0.08,
  dragon_harpoon: 0.12,
  terran_cutter: 0.14,
  zerg_drone_talons: 0.14,
  protoss_probe_beam: 0.14,
};

const AXE_RANK: readonly ToolId[] = [
  'terran_cutter',
  'zerg_drone_talons',
  'protoss_probe_beam',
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
  'zerg_drone_talons',
  'protoss_probe_beam',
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
      if (nodeKind === 'vespene_geyser' || nodeKind === 'terrazine_vent') {
        return hasTool('gas_siphon') ? 'gas_siphon' : 'bronze_pickaxe';
      }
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
      if (nodeKind === 'fishing_spot_harpoon' || nodeKind === 'fishing_spot_shark') {
        if (hasTool('dragon_harpoon')) return 'dragon_harpoon';
        return hasTool('harpoon') ? 'harpoon' : 'small_net';
      }
      if (nodeKind === 'fishing_spot_angler') {
        if (hasTool('fishing_rod')) return 'fishing_rod';
        return hasTool('harpoon') ? 'harpoon' : 'small_net';
      }
      const isFishingTool =
        preferredTool === 'small_net' ||
        preferredTool === 'fly_fishing_rod' ||
        preferredTool === 'lobster_pot' ||
        preferredTool === 'harpoon' ||
        preferredTool === 'dragon_harpoon' ||
        preferredTool === 'fishing_rod';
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
