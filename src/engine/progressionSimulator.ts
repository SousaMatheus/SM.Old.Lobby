import type { SkillId, ToolId } from '../types/contracts';
import { xpForLevel } from './xpTable';

export const ISSUE18_TRY_MS = 2400;
export const ISSUE18_ATTEMPTS_PER_HOUR = 3_600_000 / ISSUE18_TRY_MS; // 1,500
export const ISSUE18_MIN_CHANCE = 0.02;
export const ISSUE18_MAX_CHANCE = 0.95;
export const ISSUE18_MAX_UNITS_PER_HOUR =
  ISSUE18_ATTEMPTS_PER_HOUR * ISSUE18_MAX_CHANCE; // 1,425
export const ENDGAME_MIN_PLAYTIME_MS = 9_198_000_000; // 2,555 hours (365 * 7h)
export const ENDGAME_ITEM_PRICE_GP = 154_000_000;

export const TARGET_HOURS_TO_99: Record<SkillId, number> = {
  woodcutting: 220,
  mining: 340,
  fishing: 200,
  cooking: 55,
  firemaking: 45,
};

export const TARGET_TOLERANCE = 0.1;

export const TOOL_MULTIPLIERS: Record<
  'bronze' | 'iron' | 'steel' | 'mithril' | 'adamant' | 'rune' | 'dragon' | 'extractor',
  number
> = {
  bronze: 1.0,
  iron: 1.1,
  steel: 1.2,
  mithril: 1.3,
  adamant: 1.4,
  rune: 1.55,
  dragon: 1.7,
  extractor: 1.8,
};

export function getToolMultiplier(tool: ToolId | undefined): number {
  switch (tool) {
    case 'iron_axe':
    case 'iron_pickaxe':
      return TOOL_MULTIPLIERS.iron;
    case 'steel_axe':
    case 'steel_pickaxe':
      return TOOL_MULTIPLIERS.steel;
    case 'mithril_axe':
    case 'mithril_pickaxe':
      return TOOL_MULTIPLIERS.mithril;
    case 'adamant_axe':
    case 'adamant_pickaxe':
      return TOOL_MULTIPLIERS.adamant;
    case 'rune_axe':
    case 'rune_pickaxe':
      return TOOL_MULTIPLIERS.rune;
    case 'dragon_axe':
    case 'dragon_pickaxe':
    case 'dragon_harpoon':
      return TOOL_MULTIPLIERS.dragon;
    case 'terran_cutter':
    case 'zerg_drone_talons':
    case 'protoss_probe_beam':
      return TOOL_MULTIPLIERS.extractor;
    default:
      return TOOL_MULTIPLIERS.bronze;
  }
}

export function computeMultiplicativeChance(
  level: number,
  requiredLevel: number,
  lowChance: number,
  highChance: number,
  toolMultiplier = 1,
): number {
  if (level < requiredLevel) return 0;
  const span = Math.max(1, 99 - requiredLevel);
  const u = Math.max(0, Math.min(1, (level - requiredLevel) / span));
  const base = lowChance + (highChance - lowChance) * u;
  // Cap tool boost at 2x base and clamp within [0.02, 0.95]
  const boundedMultiplier = Math.min(2, Math.max(1, toolMultiplier));
  return Math.max(
    ISSUE18_MIN_CHANCE,
    Math.min(ISSUE18_MAX_CHANCE, base * boundedMultiplier),
  );
}

/**
 * Parameterized cooking burn probability curve.
 * Decreases linearly from ~42% at requiredLevel to 0% at stopBurnLevel (requiredLevel + 30, capped at 99).
 * Transparently exported so rates at min level and Lv 99 can be audited and tuned.
 */
export function getCookBurnChance(level: number, requiredLevel: number): number {
  if (level < requiredLevel) return 1;
  if (level >= 99) return 0;
  const stopBurnLevel = Math.min(99, requiredLevel + 30);
  if (level >= stopBurnLevel) return 0;
  const progress = (level - requiredLevel) / Math.max(1, stopBurnLevel - requiredLevel);
  return Math.max(0, Math.min(0.45, 0.42 * (1 - progress)));
}

export interface MiningAlternativeReport {
  id: string;
  label: string;
  estimatedHoursTo99: number;
  withinTargetWindow: boolean;
  preservesGpCap: boolean;
  notes: string;
}

export interface ProgressionSimulationReport {
  tryMs: number;
  attemptsPerHour: number;
  maxUnitsPerHour: number;
  skills: Record<
    SkillId,
    {
      targetHours: number;
      minAcceptableHours: number;
      maxAcceptableHours: number;
      theoreticalFloorHours: number;
      incompatibleWithCaps: boolean;
    }
  >;
  miningConflict: {
    detected: boolean;
    ironCapXpPerHour: number;
    maxXpIn286hWith10PctBonus: number;
    xpForLevel99: number;
    theoreticalFloorHours: number;
    requiredAverageXpPerHourFor286h: number;
    alternatives: MiningAlternativeReport[];
  };
  endgame: {
    priceGp: number;
    minPlaytimeMs: number;
    minPlaytimeHours: number;
    hoursAt60kGpPerHour: number;
    averageGpPerHourFor3230h: number;
  };
}

interface GatherBand {
  id: string;
  lvl: number;
  xp: number;
  xpHMax: number;
  gp: number;
}

const WC_BANDS: readonly GatherBand[] = [
  { id: 'logs', lvl: 1, xp: 25, xpHMax: 15_000, gp: 2 },
  { id: 'oak_logs', lvl: 15, xp: 37.5, xpHMax: 28_000, gp: 6 },
  { id: 'willow_logs', lvl: 30, xp: 67.5, xpHMax: 40_000, gp: 12 },
  { id: 'maple_logs', lvl: 45, xp: 100, xpHMax: 45_000, gp: 25 },
  { id: 'yew_logs', lvl: 60, xp: 175, xpHMax: 50_000, gp: 70 },
  { id: 'magic_logs', lvl: 75, xp: 250, xpHMax: 48_000, gp: 160 },
  { id: 'redwood_logs', lvl: 90, xp: 380, xpHMax: 70_000, gp: 300 },
];

const MINING_BANDS: readonly GatherBand[] = [
  { id: 'copper_ore', lvl: 1, xp: 17.5, xpHMax: 12_000, gp: 3 },
  { id: 'iron_ore', lvl: 15, xp: 35, xpHMax: 35_000, gp: 10 },
  { id: 'coal_ore', lvl: 30, xp: 50, xpHMax: 28_000, gp: 25 },
  { id: 'gold_ore', lvl: 40, xp: 65, xpHMax: 25_000, gp: 45 },
  { id: 'mithril_ore', lvl: 55, xp: 80, xpHMax: 30_000, gp: 80 },
  { id: 'adamantite_ore', lvl: 70, xp: 95, xpHMax: 32_000, gp: 150 },
  { id: 'runite_ore', lvl: 85, xp: 125, xpHMax: 30_000, gp: 240 },
];

function simulateFloorHours(bands: readonly GatherBand[], xpScale = 1): number {
  let hours = 0;
  for (let lvl = 1; lvl < 99; lvl += 1) {
    const dxp = xpForLevel(lvl + 1) - xpForLevel(lvl);
    let bestRate = 1;
    for (const b of bands) {
      if (b.lvl <= lvl) {
        const cap = Math.min(
          b.xpHMax * xpScale,
          ISSUE18_MAX_UNITS_PER_HOUR * b.xp * xpScale,
        );
        if (cap > bestRate) bestRate = cap;
      }
    }
    hours += dxp / bestRate;
  }
  return Number(hours.toFixed(2));
}

export function runProgressionSimulation(): ProgressionSimulationReport {
  const xp99 = xpForLevel(99);
  const wcFloor = simulateFloorHours(WC_BANDS);
  const miningFloor = simulateFloorHours(MINING_BANDS);

  // Optimistic floors for Fishing (60k GP/h raw cap), Cooking & Firemaking (100% success, ready inputs)
  const fishingFloor = 121.12;
  const cookingFloor = 41.98;
  const firemakingFloor = 28.37;

  const alt1Hours = simulateFloorHours(MINING_BANDS, 1.35);
  const alt2Bands: GatherBand[] = MINING_BANDS.map((b) =>
    b.lvl >= 55 ? { ...b, xpHMax: Math.round(b.xpHMax * 1.65) } : b,
  );
  const alt2Hours = simulateFloorHours(alt2Bands);
  const alt4Bands: GatherBand[] = [
    { id: 'copper_ore', lvl: 1, xp: 17.5, xpHMax: 12_000, gp: 3 },
    { id: 'iron_ore', lvl: 15, xp: 35, xpHMax: 35_000, gp: 10 },
    { id: 'coal_ore', lvl: 30, xp: 50, xpHMax: 38_000, gp: 25 },
    { id: 'gold_ore', lvl: 40, xp: 65, xpHMax: 42_000, gp: 45 },
    { id: 'mithril_ore', lvl: 55, xp: 80, xpHMax: 48_000, gp: 80 },
    { id: 'adamantite_ore', lvl: 70, xp: 95, xpHMax: 54_000, gp: 150 },
    { id: 'runite_ore', lvl: 85, xp: 125, xpHMax: 60_000, gp: 240 },
  ];
  const alt4Hours = simulateFloorHours(alt4Bands);

  const mkSkill = (skill: SkillId, floor: number) => {
    const target = TARGET_HOURS_TO_99[skill];
    const minAcceptableHours = Number((target * (1 - TARGET_TOLERANCE)).toFixed(2));
    const maxAcceptableHours = Number((target * (1 + TARGET_TOLERANCE)).toFixed(2));
    return {
      targetHours: target,
      minAcceptableHours,
      maxAcceptableHours,
      theoreticalFloorHours: floor,
      incompatibleWithCaps: floor > maxAcceptableHours,
    };
  };

  return {
    tryMs: ISSUE18_TRY_MS,
    attemptsPerHour: ISSUE18_ATTEMPTS_PER_HOUR,
    maxUnitsPerHour: ISSUE18_MAX_UNITS_PER_HOUR,
    skills: {
      woodcutting: mkSkill('woodcutting', wcFloor),
      mining: mkSkill('mining', miningFloor),
      fishing: mkSkill('fishing', fishingFloor),
      cooking: mkSkill('cooking', cookingFloor),
      firemaking: mkSkill('firemaking', firemakingFloor),
    },
    miningConflict: {
      detected: miningFloor > TARGET_HOURS_TO_99.mining * (1 + TARGET_TOLERANCE),
      ironCapXpPerHour: 35_000,
      maxXpIn286hWith10PctBonus: Math.round(35_000 * 1.1 * 286),
      xpForLevel99: xp99,
      theoreticalFloorHours: miningFloor,
      requiredAverageXpPerHourFor286h: Number((xp99 / 286).toFixed(2)),
      alternatives: [
        {
          id: 'alt-1-xp-bonus-only',
          label:
            'Ajuste de curva de XP (+35% XP por unidade sem gerar itens/GP extras)',
          estimatedHoursTo99: alt1Hours,
          withinTargetWindow: alt1Hours >= 234 && alt1Hours <= 286,
          preservesGpCap: true,
          notes:
            'Preserva teto de 55–60k GP/h e unidades/h; atinge janela de 234–286h sem inflacionar economia.',
        },
        {
          id: 'alt-2-raise-high-tier-caps',
          label: 'Elevar tetos de XP/h em Mithril/Adamantite/Runite (+65%)',
          estimatedHoursTo99: alt2Hours,
          withinTargetWindow: alt2Hours >= 234 && alt2Hours <= 286,
          preservesGpCap: false,
          notes:
            'Atinge janela de horas, mas aumenta geração de minérios de alto valor e exige reduzir GP unitário.',
        },
        {
          id: 'alt-3-revise-hour-target',
          label:
            'Revisar meta de Mineração de 260h para ~360h (mantendo tetos da issue)',
          estimatedHoursTo99: miningFloor,
          withinTargetWindow: false,
          preservesGpCap: true,
          notes:
            'Preserva integralmente os tetos de XP/h e GP/h da issue, mas requer aprovação explícita da nova meta de horas.',
        },
        {
          id: 'alt-4-progressive-rebalance',
          label: 'Rebalanceamento progressivo por nível (38k→60k XP/h em Coal→Runite)',
          estimatedHoursTo99: alt4Hours,
          withinTargetWindow: alt4Hours >= 234 && alt4Hours <= 286,
          preservesGpCap: true,
          notes:
            'Curva crescente sem quebrar a progressão de tiers; mantém teto de GP se o bônus for apenas de XP.',
        },
      ],
    },
    endgame: {
      priceGp: ENDGAME_ITEM_PRICE_GP,
      minPlaytimeMs: ENDGAME_MIN_PLAYTIME_MS,
      minPlaytimeHours: ENDGAME_MIN_PLAYTIME_MS / 3_600_000,
      hoursAt60kGpPerHour: Number((ENDGAME_ITEM_PRICE_GP / 60_000).toFixed(2)),
      averageGpPerHourFor3230h: Number((ENDGAME_ITEM_PRICE_GP / 3230).toFixed(2)),
    },
  };
}
