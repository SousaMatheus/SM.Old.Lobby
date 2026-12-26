import type { SkillId, ToolId } from '../types/contracts';

export const COMBAT_LEVEL = 3 as const;
export const MIN_SKILL_LEVEL = 1;
export const MAX_SKILL_LEVEL = 99;
export const MAX_SKILL_XP = 200_000_000;

export const ALL_SKILLS: readonly SkillId[] = [
  'woodcutting',
  'fishing',
  'cooking',
  'firemaking',
  'mining',
] as const;

export const SKILL_DISPLAY_NAMES: Record<SkillId, string> = {
  woodcutting: 'Woodcutting',
  fishing: 'Fishing',
  cooking: 'Cooking',
  firemaking: 'Firemaking',
  mining: 'Mining',
};

/**
 * Precomputed authentic classic early-2000s medieval MMORPG XP thresholds for levels 1..99.
 * Index 0 corresponds to Level 1 (0 XP), index 98 corresponds to Level 99 (13,034,431 XP).
 */
const XP_TABLE: readonly number[] = (() => {
  const table: number[] = [0];
  let points = 0;
  for (let level = 1; level < MAX_SKILL_LEVEL; level += 1) {
    points += Math.floor(level + 300 * Math.pow(2, level / 7));
    table.push(Math.floor(points / 4));
  }
  return table;
})();

/**
 * Returns the minimum total XP required for a given OSRS skill level (1..99).
 */
export function xpForLevel(level: number): number {
  const clamped = Math.max(
    MIN_SKILL_LEVEL,
    Math.min(MAX_SKILL_LEVEL, Math.floor(level)),
  );
  return XP_TABLE[clamped - 1];
}

/**
 * Returns the OSRS skill level (1..99) for a given amount of XP.
 */
export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) {
    return MIN_SKILL_LEVEL;
  }

  let low = MIN_SKILL_LEVEL;
  let high = MAX_SKILL_LEVEL;

  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (xp >= XP_TABLE[mid - 1]) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  return low;
}

/**
 * Returns remaining XP needed to reach the next level (0 if already Level 99).
 */
export function xpToNextLevel(xp: number): number {
  const currentLevel = levelForXp(xp);
  if (currentLevel >= MAX_SKILL_LEVEL) {
    return 0;
  }
  return Math.max(0, xpForLevel(currentLevel + 1) - xp);
}

/**
 * Returns a normalized [0, 1] progress ratio within the current level.
 */
export function levelProgressRatio(xp: number): number {
  const currentLevel = levelForXp(xp);
  if (currentLevel >= MAX_SKILL_LEVEL) {
    return 1;
  }
  const currentFloor = xpForLevel(currentLevel);
  const nextFloor = xpForLevel(currentLevel + 1);
  const span = nextFloor - currentFloor;
  if (span <= 0) {
    return 1;
  }
  return Math.max(0, Math.min(1, (xp - currentFloor) / span));
}

const SKILL_TICK_BOUNDS_MS: Record<SkillId, { lv1: number; lv99: number }> = {
  woodcutting: { lv1: 4200, lv99: 2900 },
  mining: { lv1: 4800, lv99: 3300 },
  fishing: { lv1: 4400, lv99: 3000 },
  cooking: { lv1: 3200, lv99: 2200 },
  firemaking: { lv1: 3600, lv99: 2500 },
};

/**
 * Returns the active skilling duration (in milliseconds) required to complete
 * one unit/attempt of work for the given skill, level, and optional held tool.
 *
 * Higher levels smoothly reduce tick duration (~30% faster from Lv 1 to Lv 99)
 * without becoming overpowered. Wielding `terran_cutter` grants an additional
 * bounded -4% tick reduction for Woodcutting and Mining.
 */
export function getSkillTickDurationMs(
  skill: SkillId,
  level: number,
  heldTool?: ToolId,
): number {
  const clamped = Math.max(
    MIN_SKILL_LEVEL,
    Math.min(MAX_SKILL_LEVEL, Math.floor(level)),
  );
  const { lv1, lv99 } = SKILL_TICK_BOUNDS_MS[skill];
  const progress = (clamped - MIN_SKILL_LEVEL) / (MAX_SKILL_LEVEL - MIN_SKILL_LEVEL);
  let durationMs = lv1 - (lv1 - lv99) * progress;

  if ((skill === 'woodcutting' || skill === 'mining') && heldTool === 'terran_cutter') {
    durationMs *= 0.96;
  }

  return Math.round(durationMs);
}
