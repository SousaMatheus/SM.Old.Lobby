import type {
  CharacterLoadout,
  NotedItemStack,
  PlayerState,
  ResourceItemId,
  SkillId,
  SkillProgress,
} from '../src/types/contracts';
import {
  ALL_SKILLS,
  COMBAT_LEVEL,
  MAX_SKILL_XP,
  levelForXp,
} from '../src/engine/xpTable';

const VALID_ITEM_IDS: ReadonlySet<string> = new Set<ResourceItemId>([
  'yew_logs',
  'runite_ore',
  'raw_lobster',
  'raw_swordfish',
  'lobster',
  'swordfish',
]);

const VALID_SKILL_IDS: ReadonlySet<string> = new Set<SkillId>(ALL_SKILLS);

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
    armorTrim: typeof candidate.armorTrim === 'string' ? candidate.armorTrim : 'rune_g',
    amulet: typeof candidate.amulet === 'string' ? candidate.amulet : 'amulet_of_glory',
    cape: typeof candidate.cape === 'string' ? candidate.cape : 'woodcutting_cape',
    heldTool: typeof candidate.heldTool === 'string' ? candidate.heldTool : 'rune_axe',
    skinColor:
      typeof candidate.skinColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(candidate.skinColor)
        ? candidate.skinColor
        : '#d9b18c',
  };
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
 * Guest inventory, XP, and combatLevel from the client are NEVER trusted or migrated.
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

  if (next.combatLevel !== COMBAT_LEVEL) {
    return { ok: false, error: 'Invalid combatLevel: must strictly equal 3.' };
  }

  if (!next.skills || typeof next.skills !== 'object') {
    return { ok: false, error: 'Missing skills object.' };
  }

  for (const key of Object.keys(next.skills)) {
    if (!VALID_SKILL_IDS.has(key)) {
      return { ok: false, error: `Unknown skill id: ${key}` };
    }
  }

  const validatedSkills = createCleanSkills();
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

    const prevXp = previousState?.skills?.[skill]?.xp ?? 0;
    if (entry.xp < prevXp) {
      return {
        ok: false,
        error: `Skill XP for ${skill} cannot decrease (${entry.xp} < ${prevXp}).`,
      };
    }

    totalXpGain += entry.xp - prevXp;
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
      if (stack.totalAcquisitionMs < prevAcqMs + deltaQty * 1000) {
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

  // Time-bounded anti-tampering check against previous server state
  if (!previousState) {
    if (totalNewItemsGained > 0 || totalXpGain > 0) {
      return {
        ok: false,
        error: 'Initial account state cannot contain pre-injected items or XP.',
      };
    }
  } else {
    const elapsedMs = Math.max(0, nowMs - (previousState.updatedAt || nowMs));
    const windowMs = elapsedMs + TRANSITION_GRACE_MS;
    const maxActions = Math.floor(windowMs / MIN_ACTION_TICK_MS) + 1;
    const maxNewItems = Math.floor(windowMs / MIN_ITEM_TICK_MS) + 1;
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
  }

  const username =
    previousState?.loadout?.username ??
    (typeof next.loadout?.username === 'string' && next.loadout.username.trim()
      ? next.loadout.username.trim()
      : 'Skiller');

  const sanitized: PlayerState = {
    id: userId,
    combatLevel: COMBAT_LEVEL,
    loadout: sanitizeLoadout(next.loadout, username),
    skills: validatedSkills,
    inventory: validatedInventory,
    position: {
      x:
        typeof next.position?.x === 'number' && Number.isFinite(next.position.x)
          ? next.position.x
          : (previousState?.position.x ?? 0),
      y:
        typeof next.position?.y === 'number' && Number.isFinite(next.position.y)
          ? next.position.y
          : (previousState?.position.y ?? 0),
      z:
        typeof next.position?.z === 'number' && Number.isFinite(next.position.z)
          ? next.position.z
          : (previousState?.position.z ?? 4),
      rotationY:
        typeof next.position?.rotationY === 'number' &&
        Number.isFinite(next.position.rotationY)
          ? next.position.rotationY
          : (previousState?.position.rotationY ?? 0),
    },
    activeAction:
      next.activeAction && typeof next.activeAction === 'object'
        ? {
            ...next.activeAction,
            elapsedSkillMs: Math.max(
              0,
              Number.isFinite(next.activeAction.elapsedSkillMs)
                ? next.activeAction.elapsedSkillMs
                : 0,
            ),
          }
        : { type: 'idle', startedAt: nowMs, elapsedSkillMs: 0 },
    updatedAt: nowMs,
  };

  return { ok: true, state: sanitized };
}
