import type {
  AmuletId,
  ArmorTrim,
  CharacterBodyType,
  CharacterLoadout,
  NotedItemStack,
  PlayerActiveAction,
  PlayerActionType,
  PlayerPosition,
  PlayerState,
  ResourceItemId,
  SkillId,
  SkillProgress,
  SkillcapeId,
  ToolId,
} from '../src/types/contracts';
import {
  ALL_SKILLS,
  COMBAT_LEVEL,
  MAX_SKILL_XP,
  levelForXp,
} from '../src/engine/xpTable';

const VALID_BODY_TYPES: ReadonlySet<string> = new Set<CharacterBodyType>([
  'male',
  'female',
]);

const VALID_ITEM_IDS: ReadonlySet<string> = new Set<ResourceItemId>([
  'yew_logs',
  'runite_ore',
  'raw_lobster',
  'raw_swordfish',
  'lobster',
  'swordfish',
]);

const VALID_SKILL_IDS: ReadonlySet<string> = new Set<SkillId>(ALL_SKILLS);

const VALID_ARMOR_TRIMS: ReadonlySet<string> = new Set<ArmorTrim>([
  'rune',
  'dragon',
  'rune_t',
  'rune_g',
  'saradomin',
  'zamorak',
  'guthix',
  'terran_marine',
]);

const VALID_AMULETS: ReadonlySet<string> = new Set<AmuletId>([
  'none',
  'amulet_of_glory',
  'amulet_of_fury',
  'amulet_of_power',
  'amulet_of_strength',
  'amulet_of_torture',
]);

const VALID_CAPES: ReadonlySet<string> = new Set<SkillcapeId>([
  'none',
  'woodcutting_cape',
  'fishing_cape',
  'cooking_cape',
  'firemaking_cape',
  'mining_cape',
  'fire_cape',
  'obsidian_cape',
]);

const VALID_TOOLS: ReadonlySet<string> = new Set<ToolId>([
  'none',
  'rune_axe',
  'dragon_axe',
  'rune_pickaxe',
  'dragon_pickaxe',
  'terran_cutter',
  'harpoon',
  'lobster_pot',
  'tinderbox',
]);

const VALID_ACTION_TYPES: ReadonlySet<string> = new Set<PlayerActionType>([
  'idle',
  'walking',
  'woodcutting',
  'fishing',
  'cooking',
  'firemaking',
  'mining',
  'sitting',
]);

// Fastest action in game is Lv99 firemaking (1600ms); fastest item-producing action is Lv99 cooking (1800ms).
const MIN_ACTION_TICK_MS = 1600;
const MIN_ITEM_TICK_MS = 1800;
const MAX_XP_PER_ACTION = 202.5;
const TRANSITION_GRACE_MS = 5_000;

function sanitizeLoadout(raw: unknown, username: string): CharacterLoadout {
  const candidate =
    raw && typeof raw === 'object' ? (raw as Partial<CharacterLoadout>) : {};
  return {
    username,
    armorTrim:
      typeof candidate.armorTrim === 'string' &&
      VALID_ARMOR_TRIMS.has(candidate.armorTrim)
        ? (candidate.armorTrim as ArmorTrim)
        : 'rune_g',
    amulet:
      typeof candidate.amulet === 'string' && VALID_AMULETS.has(candidate.amulet)
        ? (candidate.amulet as AmuletId)
        : 'amulet_of_glory',
    cape:
      typeof candidate.cape === 'string' && VALID_CAPES.has(candidate.cape)
        ? (candidate.cape as SkillcapeId)
        : 'woodcutting_cape',
    heldTool:
      typeof candidate.heldTool === 'string' && VALID_TOOLS.has(candidate.heldTool)
        ? (candidate.heldTool as ToolId)
        : 'rune_axe',
    skinColor:
      typeof candidate.skinColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(candidate.skinColor)
        ? candidate.skinColor
        : '#d9b18c',
    bodyType:
      typeof candidate.bodyType === 'string' && VALID_BODY_TYPES.has(candidate.bodyType)
        ? (candidate.bodyType as CharacterBodyType)
        : 'male',
    hairColor:
      typeof candidate.hairColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(candidate.hairColor)
        ? candidate.hairColor
        : '#5c3317',
  };
}

function sanitizePosition(rawNext: unknown, rawPrev: unknown): PlayerPosition {
  const nextPos =
    rawNext && typeof rawNext === 'object' ? (rawNext as Partial<PlayerPosition>) : {};
  const prevPos =
    rawPrev && typeof rawPrev === 'object' ? (rawPrev as Partial<PlayerPosition>) : {};

  return {
    x:
      typeof nextPos.x === 'number' && Number.isFinite(nextPos.x)
        ? nextPos.x
        : typeof prevPos.x === 'number' && Number.isFinite(prevPos.x)
          ? prevPos.x
          : 0,
    y:
      typeof nextPos.y === 'number' && Number.isFinite(nextPos.y)
        ? nextPos.y
        : typeof prevPos.y === 'number' && Number.isFinite(prevPos.y)
          ? prevPos.y
          : 0,
    z:
      typeof nextPos.z === 'number' && Number.isFinite(nextPos.z)
        ? nextPos.z
        : typeof prevPos.z === 'number' && Number.isFinite(prevPos.z)
          ? prevPos.z
          : 4,
    rotationY:
      typeof nextPos.rotationY === 'number' && Number.isFinite(nextPos.rotationY)
        ? nextPos.rotationY
        : typeof prevPos.rotationY === 'number' && Number.isFinite(prevPos.rotationY)
          ? prevPos.rotationY
          : 0,
  };
}

function sanitizeActiveAction(raw: unknown, nowMs: number): PlayerActiveAction {
  if (!raw || typeof raw !== 'object') {
    return { type: 'idle', startedAt: nowMs, elapsedSkillMs: 0 };
  }
  const candidate = raw as Partial<PlayerActiveAction>;
  if (typeof candidate.type !== 'string' || !VALID_ACTION_TYPES.has(candidate.type)) {
    return { type: 'idle', startedAt: nowMs, elapsedSkillMs: 0 };
  }

  const rebuilt: PlayerActiveAction = {
    type: candidate.type as PlayerActionType,
    startedAt:
      typeof candidate.startedAt === 'number' && Number.isFinite(candidate.startedAt)
        ? candidate.startedAt
        : nowMs,
    elapsedSkillMs:
      typeof candidate.elapsedSkillMs === 'number' &&
      Number.isFinite(candidate.elapsedSkillMs) &&
      candidate.elapsedSkillMs >= 0
        ? candidate.elapsedSkillMs
        : 0,
  };

  if (
    typeof candidate.targetNodeId === 'string' &&
    candidate.targetNodeId.length <= 64
  ) {
    rebuilt.targetNodeId = candidate.targetNodeId;
  }
  if (
    typeof candidate.targetItem === 'string' &&
    VALID_ITEM_IDS.has(candidate.targetItem)
  ) {
    rebuilt.targetItem = candidate.targetItem as ResourceItemId;
  }
  return rebuilt;
}

function createCleanSkills(): Record<SkillId, SkillProgress> {
  return {
    woodcutting: { skill: 'woodcutting', level: 1, xp: 0 },
    fishing: { skill: 'fishing', level: 1, xp: 0 },
    cooking: { skill: 'cooking', level: 1, xp: 0 },
    firemaking: { skill: 'firemaking', level: 1, xp: 0 },
    mining: { skill: 'mining', level: 1, xp: 0 },
  };
}

/**
 * Creates a brand-new server-authoritative PlayerState on account registration.
 * Guest inventory and XP from the client are NEVER trusted or migrated.
 */
export function createCleanAccountState(
  userId: string,
  username: string,
  clientInitialState: unknown,
  nowMs: number,
): PlayerState {
  const rawLoadout =
    clientInitialState && typeof clientInitialState === 'object'
      ? (clientInitialState as { loadout?: unknown }).loadout
      : undefined;

  return {
    id: userId,
    combatLevel: COMBAT_LEVEL,
    loadout: sanitizeLoadout(rawLoadout, username),
    skills: createCleanSkills(),
    inventory: {},
    position: { x: 0, y: 0, z: 4, rotationY: 0 },
    activeAction: { type: 'idle', startedAt: nowMs, elapsedSkillMs: 0 },
    updatedAt: nowMs,
    progressionBudgetMs: TRANSITION_GRACE_MS,
  };
}

export type StateValidationResult =
  { ok: true; state: PlayerState } | { ok: false; error: string };

/**
 * Validates a client-submitted PlayerState against invariants and the previous
 * server-stored state to prevent item injection, XP spoofing, or negative deltas.
 */
export function validatePlayerStateTransition(
  previousState: PlayerState | null,
  rawNextState: unknown,
  userId: string,
  nowMs: number,
): StateValidationResult {
  if (!rawNextState || typeof rawNextState !== 'object') {
    return { ok: false, error: 'Missing player state object.' };
  }

  const next = rawNextState as Partial<PlayerState>;

  if (!next.skills || typeof next.skills !== 'object') {
    return { ok: false, error: 'Missing skills object.' };
  }

  for (const key of Object.keys(next.skills)) {
    if (!VALID_SKILL_IDS.has(key)) {
      return { ok: false, error: `Unknown skill id: ${key}` };
    }
  }

  const validatedSkills = createCleanSkills();
  const xpDeltas: Record<SkillId, number> = {
    woodcutting: 0,
    fishing: 0,
    cooking: 0,
    firemaking: 0,
    mining: 0,
  };
  let totalXpGain = 0;

  for (const skill of ALL_SKILLS) {
    const entry = (next.skills as Record<string, Partial<SkillProgress> | undefined>)[
      skill
    ];
    if (
      !entry ||
      typeof entry.xp !== 'number' ||
      !Number.isFinite(entry.xp) ||
      entry.xp < 0 ||
      entry.xp > MAX_SKILL_XP
    ) {
      return { ok: false, error: `Invalid XP value for skill ${skill}.` };
    }

    const rawPrevXp = previousState?.skills?.[skill]?.xp ?? 0;
    const prevXp = Number.isFinite(rawPrevXp)
      ? Math.max(0, Math.min(MAX_SKILL_XP, rawPrevXp))
      : 0;
    if (entry.xp < prevXp) {
      return {
        ok: false,
        error: `Skill XP for ${skill} cannot decrease (${entry.xp} < ${prevXp}).`,
      };
    }

    const delta = entry.xp - prevXp;
    xpDeltas[skill] = delta;
    totalXpGain += delta;
    validatedSkills[skill] = {
      skill,
      xp: entry.xp,
      level: levelForXp(entry.xp),
    };
  }

  if (!next.inventory || typeof next.inventory !== 'object') {
    return { ok: false, error: 'Missing inventory object.' };
  }

  const validatedInventory: Partial<Record<ResourceItemId, NotedItemStack>> = {};
  let totalNewItemsGained = 0;

  for (const [key, rawStack] of Object.entries(next.inventory)) {
    if (!VALID_ITEM_IDS.has(key)) {
      return { ok: false, error: `Unknown inventory item id: ${key}` };
    }
    const itemId = key as ResourceItemId;
    if (!rawStack || typeof rawStack !== 'object') {
      return { ok: false, error: `Invalid stack for item ${itemId}.` };
    }
    const stack = rawStack as Partial<NotedItemStack>;
    if (stack.noted !== true) {
      return { ok: false, error: `Item ${itemId} must remain noted: true.` };
    }
    if (
      typeof stack.quantity !== 'number' ||
      !Number.isSafeInteger(stack.quantity) ||
      stack.quantity < 1
    ) {
      return { ok: false, error: `Invalid quantity for item ${itemId}.` };
    }
    if (
      typeof stack.totalAcquisitionMs !== 'number' ||
      !Number.isFinite(stack.totalAcquisitionMs) ||
      stack.totalAcquisitionMs < 0
    ) {
      return { ok: false, error: `Invalid acquisition time for item ${itemId}.` };
    }

    const prevStack = previousState?.inventory?.[itemId];
    const prevQty = prevStack?.quantity ?? 0;
    const prevAcqMs = prevStack?.totalAcquisitionMs ?? 0;

    if (stack.quantity > prevQty) {
      const deltaQty = stack.quantity - prevQty;
      totalNewItemsGained += deltaQty;
      const isSameStack =
        prevStack !== undefined && stack.firstAcquiredAt === prevStack.firstAcquiredAt;
      const minRequiredAcqMs = isSameStack
        ? prevAcqMs + deltaQty * 1000
        : stack.quantity * 1000;

      if (stack.totalAcquisitionMs < minRequiredAcqMs) {
        return {
          ok: false,
          error: `Invalid acquisition duration for gained ${itemId}.`,
        };
      }
    }

    validatedInventory[itemId] = {
      itemId,
      noted: true,
      quantity: stack.quantity,
      totalAcquisitionMs: stack.totalAcquisitionMs,
      lastUnitAcquisitionMs:
        typeof stack.lastUnitAcquisitionMs === 'number' &&
        Number.isFinite(stack.lastUnitAcquisitionMs) &&
        stack.lastUnitAcquisitionMs >= 0
          ? stack.lastUnitAcquisitionMs
          : 0,
      firstAcquiredAt:
        typeof stack.firstAcquiredAt === 'number' &&
        Number.isFinite(stack.firstAcquiredAt)
          ? stack.firstAcquiredAt
          : nowMs,
      lastAcquiredAt:
        typeof stack.lastAcquiredAt === 'number' &&
        Number.isFinite(stack.lastAcquiredAt)
          ? stack.lastAcquiredAt
          : nowMs,
    };
  }

  // Recipe input/output coupling checks (prevent XP without required inputs)
  if (xpDeltas.firemaking > 0) {
    const prevLogs = previousState?.inventory?.yew_logs?.quantity ?? 0;
    const maxWcLogs = Math.ceil(xpDeltas.woodcutting / 175);
    const maxFmXp = (prevLogs + maxWcLogs) * 202.5;
    if (xpDeltas.firemaking > maxFmXp + 0.01) {
      return {
        ok: false,
        error: 'Firemaking XP gain exceeds available yew logs.',
      };
    }
  }

  if (xpDeltas.cooking > 0) {
    const prevRawFish =
      (previousState?.inventory?.raw_lobster?.quantity ?? 0) +
      (previousState?.inventory?.raw_swordfish?.quantity ?? 0);
    const maxCaughtFish = Math.ceil(xpDeltas.fishing / 90);
    const maxCookXp = (prevRawFish + maxCaughtFish) * 140;
    if (xpDeltas.cooking > maxCookXp + 0.01) {
      return {
        ok: false,
        error: 'Cooking XP gain exceeds available raw fish.',
      };
    }
  }

  // Persistent progression budget (does not renew grace on zero-elapsed saves)
  const effectiveNowMs = previousState
    ? Math.max(nowMs, previousState.updatedAt || nowMs)
    : nowMs;
  let nextBudgetMs = TRANSITION_GRACE_MS;
  if (!previousState) {
    if (totalNewItemsGained > 0 || totalXpGain > 0) {
      return {
        ok: false,
        error: 'Initial account state cannot contain pre-injected items or XP.',
      };
    }
  } else {
    const prevBudgetMs =
      typeof previousState.progressionBudgetMs === 'number' &&
      Number.isFinite(previousState.progressionBudgetMs)
        ? Math.max(0, Math.min(TRANSITION_GRACE_MS, previousState.progressionBudgetMs))
        : TRANSITION_GRACE_MS;
    const elapsedMs = Math.max(
      0,
      effectiveNowMs - (previousState.updatedAt || effectiveNowMs),
    );
    const availableBudgetMs = prevBudgetMs + elapsedMs;
    const maxActions = Math.floor(availableBudgetMs / MIN_ACTION_TICK_MS);
    const maxNewItems = Math.floor(availableBudgetMs / MIN_ITEM_TICK_MS);
    const maxXpGain = maxActions * MAX_XP_PER_ACTION;

    if (totalNewItemsGained > maxNewItems) {
      return {
        ok: false,
        error: `Impossible item gain rate (${totalNewItemsGained} items in ${elapsedMs}ms).`,
      };
    }

    if (totalXpGain > maxXpGain + 0.01) {
      return {
        ok: false,
        error: `Impossible XP gain rate (${totalXpGain} XP in ${elapsedMs}ms).`,
      };
    }

    const actionsFromXp =
      totalXpGain > 0 ? Math.ceil(totalXpGain / MAX_XP_PER_ACTION) : 0;
    const consumedBudgetMs = Math.max(
      actionsFromXp * MIN_ACTION_TICK_MS,
      totalNewItemsGained * MIN_ITEM_TICK_MS,
    );
    nextBudgetMs = Math.max(
      0,
      Math.min(TRANSITION_GRACE_MS, availableBudgetMs - consumedBudgetMs),
    );
  }

  const username =
    previousState?.loadout?.username ??
    (typeof next.loadout?.username === 'string' && next.loadout.username.trim()
      ? next.loadout.username.trim()
      : 'Skiller');

  const sanitized: PlayerState = {
    id: userId,
    combatLevel:
      typeof next.combatLevel === 'number' && Number.isFinite(next.combatLevel)
        ? next.combatLevel
        : COMBAT_LEVEL,
    loadout: sanitizeLoadout(next.loadout, username),
    skills: validatedSkills,
    inventory: validatedInventory,
    position: sanitizePosition(next.position, previousState?.position),
    activeAction: sanitizeActiveAction(next.activeAction, effectiveNowMs),
    updatedAt: effectiveNowMs,
    progressionBudgetMs: nextBudgetMs,
  };

  return { ok: true, state: sanitized };
}
