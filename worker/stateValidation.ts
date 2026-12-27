import {
  HAIR_COLORS,
  SKIN_COLORS,
  sanitizeCharacterAppearance,
} from '../src/character/appearanceCatalog';
import {
  CURRENT_ECONOMY_VERSION,
  type AmuletId,
  type ArmorTrim,
  type CharacterBodyType,
  type CharacterLoadout,
  type NotedItemStack,
  type OwnedEquipment,
  type PlayerActiveAction,
  type PlayerActionType,
  type PlayerPosition,
  type PlayerState,
  type ResourceItemId,
  type SkillId,
  type SkillProgress,
  type SkillcapeId,
  type ToolId,
} from '../src/types/contracts';
import {
  ALL_SKILLS,
  COMBAT_LEVEL,
  MAX_SKILL_XP,
  levelForXp,
} from '../src/engine/xpTable';
import {
  RESOURCE_SELL_PRICES,
  createStarterOwnedEquipment,
  getShopItemById,
  isEquipmentOwned,
  meetsEquipmentRequirements,
} from '../src/engine/shopCatalog';

const VALID_BODY_TYPES: ReadonlySet<string> = new Set<CharacterBodyType>([
  'male',
  'female',
]);

const VALID_ITEM_IDS: ReadonlySet<string> = new Set<ResourceItemId>(
  Object.keys(RESOURCE_SELL_PRICES) as ResourceItemId[],
);

const VALID_SKILL_IDS: ReadonlySet<string> = new Set<SkillId>(ALL_SKILLS);

const VALID_ARMOR_TRIMS: ReadonlySet<string> = new Set<ArmorTrim>([
  'none',
  'bronze',
  'iron',
  'steel',
  'black',
  'mithril',
  'adamant',
  'rune',
  'rune_t',
  'rune_g',
  'guthix',
  'zamorak',
  'saradomin',
  'dragon',
  'forja_elite_i',
  'espora_elite_i',
  'prisma_elite_i',
  'forja_elite_ii',
  'espora_elite_ii',
  'prisma_elite_ii',
  'forja_legacy',
  'espora_legacy',
  'prisma_legacy',
  'terran_marine',
  'dominion_sovereign',
]);

const VALID_AMULETS: ReadonlySet<string> = new Set<AmuletId>([
  'none',
  'amulet_of_power',
  'amulet_of_strength',
  'amulet_of_glory',
  'amulet_of_fury',
  'amulet_of_torture',
  'forja_seal',
  'espora_seal',
  'prisma_seal',
]);

const VALID_CAPES: ReadonlySet<string> = new Set<SkillcapeId>([
  'none',
  'woodcutting_cape',
  'fishing_cape',
  'cooking_cape',
  'firemaking_cape',
  'mining_cape',
  'obsidian_cape',
  'fire_cape',
  'forja_mantle',
  'espora_mantle',
  'prisma_mantle',
  'forja_wings',
  'espora_wings',
  'prisma_wings',
  'max_cape',
]);

const VALID_TOOLS: ReadonlySet<string> = new Set<ToolId>([
  'none',
  'bronze_axe',
  'iron_axe',
  'steel_axe',
  'mithril_axe',
  'adamant_axe',
  'rune_axe',
  'dragon_axe',
  'bronze_pickaxe',
  'iron_pickaxe',
  'steel_pickaxe',
  'mithril_pickaxe',
  'adamant_pickaxe',
  'rune_pickaxe',
  'dragon_pickaxe',
  'gas_siphon',
  'terran_cutter',
  'zerg_drone_talons',
  'protoss_probe_beam',
  'small_net',
  'fly_fishing_rod',
  'lobster_pot',
  'harpoon',
  'dragon_harpoon',
  'fishing_rod',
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

// Fastest action in game is Lv99 cooking (2200ms); allow small grace margin (2000ms).
const MIN_ACTION_TICK_MS = 2000;
const MIN_ITEM_TICK_MS = 2000;
// Highest single action XP is Redwood tree (380 XP).
const MAX_XP_PER_ACTION = 380;
const TRANSITION_GRACE_MS = 5_000;

export function needsEconomyReset(state: PlayerState | null): boolean {
  return !state || state.economyVersion !== CURRENT_ECONOMY_VERSION;
}

function sanitizeOwnedEquipment(raw: unknown): OwnedEquipment {
  const starter = createStarterOwnedEquipment();
  if (!raw || typeof raw !== 'object') {
    return starter;
  }
  const obj = raw as Partial<OwnedEquipment>;
  const filterValid = <T extends string>(
    base: readonly T[],
    extra: unknown,
    validSet: ReadonlySet<string>,
  ): T[] => {
    const out = new Set<T>(base);
    if (Array.isArray(extra)) {
      for (const item of extra) {
        if (typeof item === 'string' && validSet.has(item)) {
          out.add(item as T);
        }
      }
    }
    return Array.from(out);
  };
  return {
    armors: filterValid(starter.armors, obj.armors, VALID_ARMOR_TRIMS),
    amulets: filterValid(starter.amulets, obj.amulets, VALID_AMULETS),
    capes: filterValid(starter.capes, obj.capes, VALID_CAPES),
    tools: filterValid(starter.tools, obj.tools, VALID_TOOLS),
  };
}

function sanitizeLoadout(
  raw: unknown,
  username: string,
  ownedEquipment: OwnedEquipment,
  skills: Record<SkillId, SkillProgress>,
): CharacterLoadout {
  const candidate =
    raw && typeof raw === 'object' ? (raw as Partial<CharacterLoadout>) : {};

  const requestedArmor =
    typeof candidate.armorTrim === 'string' &&
    VALID_ARMOR_TRIMS.has(candidate.armorTrim)
      ? (candidate.armorTrim as ArmorTrim)
      : 'none';
  const armorTrim = isEquipmentOwned(ownedEquipment, 'armor', requestedArmor)
    ? requestedArmor
    : 'none';

  const requestedAmulet =
    typeof candidate.amulet === 'string' && VALID_AMULETS.has(candidate.amulet)
      ? (candidate.amulet as AmuletId)
      : 'none';
  const amulet = isEquipmentOwned(ownedEquipment, 'amulet', requestedAmulet)
    ? requestedAmulet
    : 'none';

  const requestedCape =
    typeof candidate.cape === 'string' && VALID_CAPES.has(candidate.cape)
      ? (candidate.cape as SkillcapeId)
      : 'none';
  const cape =
    isEquipmentOwned(ownedEquipment, 'cape', requestedCape) &&
    meetsEquipmentRequirements('cape', requestedCape, skills).ok
      ? requestedCape
      : 'none';

  const requestedTool =
    typeof candidate.heldTool === 'string' && VALID_TOOLS.has(candidate.heldTool)
      ? (candidate.heldTool as ToolId)
      : 'bronze_axe';
  const heldTool = isEquipmentOwned(ownedEquipment, 'tool', requestedTool)
    ? requestedTool
    : 'bronze_axe';

  const bodyType: CharacterBodyType =
    typeof candidate.bodyType === 'string' && VALID_BODY_TYPES.has(candidate.bodyType)
      ? (candidate.bodyType as CharacterBodyType)
      : 'male';

  const allowedSkinColors = new Set([
    ...SKIN_COLORS.map((hex) => `#${hex.toLowerCase()}`),
    '#d9b18c',
    '#c68642',
  ]);
  const allowedHairColors = new Set([
    ...HAIR_COLORS.map((hex) => `#${hex.toLowerCase()}`),
    '#5c3317',
    '#1c1a17',
    '#b8893c',
    '#a83b24',
    '#c2c2c2',
    '#2a4475',
    '#eab308',
    '#b91c1c',
    '#1f2937',
    '#7c2d12',
    '#e5e7eb',
    '#3b82f6',
  ]);
  const normalizedSkin =
    typeof candidate.skinColor === 'string' ? candidate.skinColor.toLowerCase() : '';
  const normalizedHair =
    typeof candidate.hairColor === 'string' ? candidate.hairColor.toLowerCase() : '';

  return {
    username,
    armorTrim,
    amulet,
    cape,
    heldTool,
    skinColor: allowedSkinColors.has(normalizedSkin) ? normalizedSkin : '#d9b18c',
    bodyType,
    hairColor: allowedHairColors.has(normalizedHair) ? normalizedHair : '#5c3317',
    ...(candidate.appearance
      ? { appearance: sanitizeCharacterAppearance(candidate.appearance, bodyType) }
      : {}),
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
 * Creates a brand-new server-authoritative PlayerState (economy v2).
 * New players ALWAYS start unarmored with 0 GP, empty inventory, and starter tools only.
 * Only cosmetic identity fields (bodyType, skinColor, hairColor) are accepted from client.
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
  const skills = createCleanSkills();
  const ownedEquipment = createStarterOwnedEquipment();

  return {
    id: userId,
    combatLevel: COMBAT_LEVEL,
    loadout: sanitizeLoadout(rawLoadout, username, ownedEquipment, skills),
    skills,
    inventory: {},
    coins: 0,
    ownedEquipment,
    economyVersion: CURRENT_ECONOMY_VERSION,
    position: { x: -2, y: 0, z: 2, rotationY: 0 },
    activeAction: { type: 'idle', startedAt: nowMs, elapsedSkillMs: 0 },
    updatedAt: nowMs,
    progressionBudgetMs: TRANSITION_GRACE_MS,
  };
}

export type StateValidationResult =
  { ok: true; state: PlayerState } | { ok: false; error: string };

const LOG_IDS: readonly ResourceItemId[] = [
  'logs',
  'oak_logs',
  'willow_logs',
  'maple_logs',
  'yew_logs',
  'magic_logs',
  'redwood_logs',
];

const RAW_FISH_IDS: readonly ResourceItemId[] = [
  'raw_shrimps',
  'raw_trout',
  'raw_lobster',
  'raw_swordfish',
  'raw_shark',
  'raw_anglerfish',
];

/**
 * Validates a client-submitted PlayerState against invariants and the previous
 * server-stored state to prevent item injection, XP spoofing, coin minting,
 * unowned gear equipping, or locked Skillcape equipping.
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

  // Recipe input/output coupling checks (supports all 6 logs & 6 raw fish)
  if (xpDeltas.firemaking > 0) {
    const prevLogs = LOG_IDS.reduce(
      (sum, id) => sum + (previousState?.inventory?.[id]?.quantity ?? 0),
      0,
    );
    const maxWcLogs = Math.ceil(xpDeltas.woodcutting / 25);
    const maxFmXp = (prevLogs + maxWcLogs) * 350;
    if (xpDeltas.firemaking > maxFmXp + 0.01) {
      return {
        ok: false,
        error: 'Firemaking XP gain exceeds available logs.',
      };
    }
  }

  if (xpDeltas.cooking > 0) {
    const prevRawFish = RAW_FISH_IDS.reduce(
      (sum, id) => sum + (previousState?.inventory?.[id]?.quantity ?? 0),
      0,
    );
    const maxCaughtFish = Math.ceil(xpDeltas.fishing / 10);
    const maxCookXp = (prevRawFish + maxCaughtFish) * 230;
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

  // Server-authoritative economy invariants: coins & ownedEquipment CANNOT be modified by PUT /api/player/state
  const authoritativeCoins =
    typeof previousState?.coins === 'number' && Number.isFinite(previousState.coins)
      ? Math.max(0, Math.floor(previousState.coins))
      : 0;
  const authoritativeOwned = sanitizeOwnedEquipment(previousState?.ownedEquipment);

  const username =
    previousState?.loadout?.username ??
    (typeof next.loadout?.username === 'string' && next.loadout.username.trim()
      ? next.loadout.username.trim()
      : 'Skiller');

  // Server-authoritative active playtimeMs (never trust client value; cap delta per save to 60s to exclude offline/idle gaps)
  const prevPlaytimeMs =
    typeof previousState?.playtimeMs === 'number' &&
    Number.isFinite(previousState.playtimeMs) &&
    previousState.playtimeMs >= 0
      ? Math.floor(previousState.playtimeMs)
      : 0;
  const elapsedSincePrevMs = previousState
    ? Math.max(0, effectiveNowMs - (previousState.updatedAt || effectiveNowMs))
    : 0;
  const playtimeDeltaMs = Math.min(Math.floor(elapsedSincePrevMs), 60_000);
  const nextPlaytimeMs = Math.min(
    Number.MAX_SAFE_INTEGER,
    prevPlaytimeMs + playtimeDeltaMs,
  );

  const validEndgameIds = new Set(['forja_legacy', 'espora_legacy', 'prisma_legacy']);
  const announcedSet = new Set<string>(
    Array.isArray(previousState?.announcedEndgameItems)
      ? previousState.announcedEndgameItems.filter((id) => validEndgameIds.has(id))
      : [],
  );
  if (Array.isArray(next.announcedEndgameItems)) {
    for (const id of next.announcedEndgameItems) {
      if (
        typeof id === 'string' &&
        validEndgameIds.has(id) &&
        authoritativeOwned.armors.includes(id as ArmorTrim)
      ) {
        announcedSet.add(id);
      }
    }
  }
  const mergedAnnounced = Array.from(announcedSet);

  const sanitized: PlayerState = {
    id: userId,
    combatLevel:
      typeof next.combatLevel === 'number' && Number.isFinite(next.combatLevel)
        ? next.combatLevel
        : COMBAT_LEVEL,
    loadout: sanitizeLoadout(
      next.loadout,
      username,
      authoritativeOwned,
      validatedSkills,
    ),
    skills: validatedSkills,
    inventory: validatedInventory,
    coins: authoritativeCoins,
    ownedEquipment: authoritativeOwned,
    economyVersion: CURRENT_ECONOMY_VERSION,
    position: sanitizePosition(next.position, previousState?.position),
    activeAction: sanitizeActiveAction(next.activeAction, effectiveNowMs),
    updatedAt: effectiveNowMs,
    progressionBudgetMs: nextBudgetMs,
    playtimeMs: nextPlaytimeMs,
    ...(mergedAnnounced.length > 0 ? { announcedEndgameItems: mergedAnnounced } : {}),
  };

  return { ok: true, state: sanitized };
}

export type ShopExecutionResult =
  | { ok: true; state: PlayerState; gpDelta: number; message: string }
  | { ok: false; error: string; status: number };

export function executeSellTransaction(
  state: PlayerState,
  payload: { itemId?: unknown; quantity?: unknown; sellAll?: unknown },
  nowMs: number,
): ShopExecutionResult {
  const nextInventory: Partial<Record<ResourceItemId, NotedItemStack>> = {
    ...state.inventory,
  };
  let gpGained = 0;
  let soldCount = 0;

  if (payload.sellAll === true) {
    for (const [key, stack] of Object.entries(nextInventory)) {
      if (!stack || stack.quantity <= 0) continue;
      const itemId = key as ResourceItemId;
      const unitPrice = RESOURCE_SELL_PRICES[itemId];
      if (!unitPrice) continue;
      gpGained += stack.quantity * unitPrice;
      soldCount += stack.quantity;
      delete nextInventory[itemId];
    }
    if (soldCount === 0) {
      return { ok: false, error: 'Nenhum recurso para vender.', status: 400 };
    }
  } else {
    if (typeof payload.itemId !== 'string' || !VALID_ITEM_IDS.has(payload.itemId)) {
      return { ok: false, error: 'Invalid resource itemId.', status: 400 };
    }
    const itemId = payload.itemId as ResourceItemId;
    const stack = nextInventory[itemId];
    if (!stack || stack.quantity <= 0) {
      return { ok: false, error: 'Você não possui esse recurso.', status: 400 };
    }

    const qtyToSell =
      payload.quantity === 'all'
        ? stack.quantity
        : typeof payload.quantity === 'number' &&
            Number.isSafeInteger(payload.quantity) &&
            payload.quantity >= 1
          ? Math.min(payload.quantity, stack.quantity)
          : 0;

    if (qtyToSell <= 0) {
      return { ok: false, error: 'Invalid sell quantity.', status: 400 };
    }

    const unitPrice = RESOURCE_SELL_PRICES[itemId];
    gpGained = qtyToSell * unitPrice;
    soldCount = qtyToSell;

    const remaining = stack.quantity - qtyToSell;
    if (remaining <= 0) {
      delete nextInventory[itemId];
    } else {
      nextInventory[itemId] = {
        ...stack,
        quantity: remaining,
      };
    }
  }

  const nextCoins = Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.max(0, Math.floor(state.coins || 0)) + gpGained,
  );
  const nextUpdatedAt = Math.max(nowMs, (state.updatedAt || 0) + 1);

  return {
    ok: true,
    gpDelta: gpGained,
    message: `Vendido ${soldCount.toLocaleString('en-US')}x por ${gpGained.toLocaleString('en-US')} GP!`,
    state: {
      ...state,
      inventory: nextInventory,
      coins: nextCoins,
      economyVersion: CURRENT_ECONOMY_VERSION,
      updatedAt: nextUpdatedAt,
    },
  };
}

export function executeBuyTransaction(
  state: PlayerState,
  payload: { shopItemId?: unknown; autoEquip?: unknown },
  nowMs: number,
): ShopExecutionResult {
  if (typeof payload.shopItemId !== 'string') {
    return { ok: false, error: 'Missing shopItemId.', status: 400 };
  }
  const spec = getShopItemById(payload.shopItemId);
  if (!spec) {
    return { ok: false, error: 'Item not found in shop.', status: 404 };
  }

  const owned = sanitizeOwnedEquipment(state.ownedEquipment);
  if (isEquipmentOwned(owned, spec.slot, spec.itemId)) {
    return { ok: false, error: 'Você já possui este item.', status: 409 };
  }

  const req = meetsEquipmentRequirements(
    spec.slot,
    spec.itemId,
    state.skills,
    state.playtimeMs ?? 0,
  );
  if (!req.ok) {
    return {
      ok: false,
      error: req.reason ?? 'Requisitos de nível não atendidos.',
      status: 400,
    };
  }

  const currentCoins = Math.max(0, Math.floor(state.coins || 0));
  if (currentCoins < spec.price) {
    return {
      ok: false,
      error: `GP insuficiente! Precisa de ${spec.price.toLocaleString('en-US')} GP.`,
      status: 400,
    };
  }

  const nextOwned: OwnedEquipment = {
    armors: [...owned.armors],
    amulets: [...owned.amulets],
    capes: [...owned.capes],
    tools: [...owned.tools],
  };

  const nextLoadout: CharacterLoadout = { ...state.loadout };
  const autoEquip = payload.autoEquip !== false;

  switch (spec.slot) {
    case 'armor':
      nextOwned.armors.push(spec.itemId as ArmorTrim);
      if (autoEquip) nextLoadout.armorTrim = spec.itemId as ArmorTrim;
      break;
    case 'amulet':
      nextOwned.amulets.push(spec.itemId as AmuletId);
      if (autoEquip) nextLoadout.amulet = spec.itemId as AmuletId;
      break;
    case 'cape':
      nextOwned.capes.push(spec.itemId as SkillcapeId);
      if (autoEquip) nextLoadout.cape = spec.itemId as SkillcapeId;
      break;
    case 'tool':
      nextOwned.tools.push(spec.itemId as ToolId);
      if (autoEquip) nextLoadout.heldTool = spec.itemId as ToolId;
      break;
  }

  const nextUpdatedAt = Math.max(nowMs, (state.updatedAt || 0) + 1);

  return {
    ok: true,
    gpDelta: -spec.price,
    message: `Comprou ${spec.name} por ${spec.price.toLocaleString('en-US')} GP!`,
    state: {
      ...state,
      coins: currentCoins - spec.price,
      ownedEquipment: nextOwned,
      loadout: nextLoadout,
      economyVersion: CURRENT_ECONOMY_VERSION,
      updatedAt: nextUpdatedAt,
    },
  };
}
