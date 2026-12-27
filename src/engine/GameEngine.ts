import {
  CURRENT_ECONOMY_VERSION,
  type CharacterLoadout,
  type LogItemId,
  type NotedItemStack,
  type OwnedEquipment,
  type PlayerState,
  type ResourceItemId,
  type SkillId,
  type SkillProgress,
  type ToolId,
  type WorldFire,
  type WorldInteractableNode,
} from '../types/contracts';
import type { EngineEvent } from './events';
import {
  addNotedItem,
  consumeNotedItem,
  getBurnableLog,
  getCookableRawFish,
  isLogItemId,
  type CookableFishId,
} from './inventory';
import { getCookBurnChance } from './progressionSimulator';
import {
  COOKING_MESSAGES,
  COOKING_RECIPES,
  FIREMAKING_RECIPE,
  FIREMAKING_RECIPES,
  GATHER_RECIPES,
  getGatherSuccessChance,
  resolveGatherNodeKind,
  resolveToolForSkill,
} from './recipes';
import { createStarterOwnedEquipment } from './shopCatalog';
import {
  ALL_SKILLS,
  COMBAT_LEVEL,
  MAX_SKILL_XP,
  SKILL_DISPLAY_NAMES,
  getSkillTickDurationMs,
  levelForXp,
} from './xpTable';
import { findPath, type PathPoint } from '../world/pathfinding';
import { isWalkable } from '../world/worldLayout';

export const DEFAULT_WALK_SPEED = 4.8; // world units per second
export const DEFAULT_INTERACT_RADIUS = 2.6;
export const DEFAULT_SOUND_TICK_INTERVAL_MS = 1200;

export interface GameEngineOptions {
  initialState?: PlayerState;
  nodes?: WorldInteractableNode[];
  fires?: WorldFire[];
  walkSpeed?: number;
  interactRadius?: number;
  soundTickIntervalMs?: number;
  isWalkable?: (x: number, z: number) => boolean;
  rng?: () => number;
}

interface PendingWalkTarget {
  x: number;
  z: number;
  waypoints: PathPoint[];
  waypointIndex: number;
  stopDistance?: number;
  onArriveNodeId?: string;
  onArriveFireId?: string;
  preferredCookItem?: CookableFishId;
}

const DEFAULT_LOADOUT: CharacterLoadout = {
  username: 'Skiller',
  armorTrim: 'none',
  amulet: 'none',
  cape: 'none',
  heldTool: 'bronze_axe',
  skinColor: '#d8a984',
  bodyType: 'male',
  hairColor: '#5c3317',
};

function createInitialSkills(): Record<SkillId, SkillProgress> {
  return {
    woodcutting: { skill: 'woodcutting', level: 1, xp: 0 },
    fishing: { skill: 'fishing', level: 1, xp: 0 },
    cooking: { skill: 'cooking', level: 1, xp: 0 },
    firemaking: { skill: 'firemaking', level: 1, xp: 0 },
    mining: { skill: 'mining', level: 1, xp: 0 },
  };
}

function sanitizeOwnedEquipment(raw?: Partial<OwnedEquipment>): OwnedEquipment {
  const starter = createStarterOwnedEquipment();
  if (!raw || typeof raw !== 'object') {
    return starter;
  }
  const mergeUnique = <T extends string>(base: readonly T[], extra: unknown): T[] => {
    const set = new Set<T>(base);
    if (Array.isArray(extra)) {
      for (const item of extra) {
        if (typeof item === 'string' && item.length > 0) {
          set.add(item as T);
        }
      }
    }
    return Array.from(set);
  };
  return {
    armors: mergeUnique(starter.armors, raw.armors),
    amulets: mergeUnique(starter.amulets, raw.amulets),
    capes: mergeUnique(starter.capes, raw.capes),
    tools: mergeUnique(starter.tools, raw.tools),
  };
}

/**
 * Creates a fresh OSRS Level 3 Skiller `PlayerState` with all 5 skills at Level 1 (0 XP),
 * unarmored starter clothing, 0 GP, and basic gathering tools only.
 */
export function createInitialPlayerState(
  loadout?: Partial<CharacterLoadout>,
  now = Date.now(),
  id = 'local-player',
): PlayerState {
  return {
    id,
    combatLevel: COMBAT_LEVEL,
    loadout: {
      ...DEFAULT_LOADOUT,
      ...loadout,
    },
    skills: createInitialSkills(),
    inventory: {},
    coins: 0,
    ownedEquipment: createStarterOwnedEquipment(),
    economyVersion: CURRENT_ECONOMY_VERSION,
    position: {
      x: 0,
      y: 0,
      z: 4,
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

/**
 * Sanitizes a persisted or external `PlayerState` to enforce core invariants:
 * - `combatLevel` is ALWAYS strictly `3`
 * - All 5 skills exist with `level === levelForXp(xp)`
 * - Every inventory stack has `noted: true` and valid non-negative timers/quantities
 * - `coins` is non-negative safe integer and `ownedEquipment` always includes starter tools
 */
export function sanitizePlayerState(state: PlayerState, now = Date.now()): PlayerState {
  const skills = createInitialSkills();
  for (const skill of ALL_SKILLS) {
    const existing = state.skills?.[skill];
    const xp =
      existing && Number.isFinite(existing.xp)
        ? Math.max(0, Math.min(MAX_SKILL_XP, existing.xp))
        : 0;
    skills[skill] = {
      skill,
      xp,
      level: levelForXp(xp),
    };
  }

  const inventory: Partial<Record<ResourceItemId, NotedItemStack>> = {};
  if (state.inventory) {
    for (const [key, stack] of Object.entries(state.inventory)) {
      if (!stack || !Number.isFinite(stack.quantity) || stack.quantity <= 0) {
        continue;
      }
      const itemId = key as ResourceItemId;
      inventory[itemId] = {
        itemId,
        noted: true,
        quantity: Math.min(Number.MAX_SAFE_INTEGER, Math.floor(stack.quantity)),
        totalAcquisitionMs: Math.max(0, stack.totalAcquisitionMs || 0),
        lastUnitAcquisitionMs: Math.max(0, stack.lastUnitAcquisitionMs || 0),
        firstAcquiredAt: stack.firstAcquiredAt || now,
        lastAcquiredAt: stack.lastAcquiredAt || now,
      };
    }
  }

  const safeCoins =
    typeof state.coins === 'number' && Number.isFinite(state.coins)
      ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(state.coins)))
      : 0;

  return {
    id: state.id || 'local-player',
    combatLevel: COMBAT_LEVEL,
    loadout: {
      ...DEFAULT_LOADOUT,
      ...state.loadout,
    },
    skills,
    inventory,
    coins: safeCoins,
    ownedEquipment: sanitizeOwnedEquipment(state.ownedEquipment),
    economyVersion: state.economyVersion ?? CURRENT_ECONOMY_VERSION,
    position: {
      x: Number.isFinite(state.position?.x) ? state.position.x : 0,
      y: Number.isFinite(state.position?.y) ? state.position.y : 0,
      z: Number.isFinite(state.position?.z) ? state.position.z : 4,
      rotationY: Number.isFinite(state.position?.rotationY)
        ? state.position.rotationY
        : 0,
    },
    activeAction: state.activeAction
      ? {
          ...state.activeAction,
          elapsedSkillMs: Math.max(0, state.activeAction.elapsedSkillMs || 0),
        }
      : { type: 'idle', startedAt: now, elapsedSkillMs: 0 },
    updatedAt: state.updatedAt || now,
    progressionBudgetMs: state.progressionBudgetMs,
  };
}

export class GameEngine {
  private player: PlayerState;
  private fires: WorldFire[];
  private nodes: Map<string, WorldInteractableNode>;
  private walkTarget: PendingWalkTarget | null = null;
  private walkSpeed: number;
  private interactRadius: number;
  private soundTickIntervalMs: number;
  private soundAccumulatorMs = 0;
  private accumulatedAttemptMs = 0;
  private fireCounter = 0;
  private isWalkableFn: (x: number, z: number) => boolean;
  private readonly rng: () => number;

  constructor(options: GameEngineOptions = {}) {
    this.player = options.initialState
      ? sanitizePlayerState(options.initialState)
      : createInitialPlayerState();
    this.fires = options.fires ? [...options.fires] : [];
    this.nodes = new Map();
    if (options.nodes) {
      for (const node of options.nodes) {
        this.nodes.set(node.id, node);
      }
    }
    this.walkSpeed = options.walkSpeed ?? DEFAULT_WALK_SPEED;
    this.interactRadius = options.interactRadius ?? DEFAULT_INTERACT_RADIUS;
    this.soundTickIntervalMs =
      options.soundTickIntervalMs ?? DEFAULT_SOUND_TICK_INTERVAL_MS;
    this.isWalkableFn = options.isWalkable ?? ((x, z) => isWalkable(x, z));
    this.rng = options.rng ?? Math.random;
  }

  public getState(): PlayerState {
    return this.player;
  }

  public replaceState(nextState: PlayerState): void {
    this.player = sanitizePlayerState(nextState);
    this.accumulatedAttemptMs = 0;
  }

  public getFires(): WorldFire[] {
    return this.fires;
  }

  public setNodes(nodes: WorldInteractableNode[]): void {
    this.nodes.clear();
    for (const node of nodes) {
      this.nodes.set(node.id, node);
    }
  }

  public registerNode(node: WorldInteractableNode): void {
    this.nodes.set(node.id, node);
  }

  public getNode(nodeId: string): WorldInteractableNode | undefined {
    return this.nodes.get(nodeId);
  }

  public getTotalLevel(): number {
    return ALL_SKILLS.reduce((sum, skill) => sum + this.player.skills[skill].level, 0);
  }

  public getTotalXp(): number {
    return ALL_SKILLS.reduce((sum, skill) => sum + this.player.skills[skill].xp, 0);
  }

  public getResolvedToolForSkill(
    skill: SkillId,
    nodeKind?: WorldInteractableNode['kind'],
  ): ToolId {
    return resolveToolForSkill(skill, this.player.loadout, nodeKind);
  }

  public updateLoadout(partial: Partial<CharacterLoadout>, now = Date.now()): void {
    this.player.loadout = {
      ...this.player.loadout,
      ...partial,
    };
    this.player.combatLevel = COMBAT_LEVEL;
    this.player.updatedAt = now;
  }

  public addExternalFire(fire: WorldFire): void {
    const existingIndex = this.fires.findIndex((f) => f.id === fire.id);
    if (existingIndex >= 0) {
      this.fires[existingIndex] = fire;
    } else {
      this.fires.push(fire);
    }
  }

  public stopAction(now = Date.now()): void {
    this.walkTarget = null;
    this.soundAccumulatorMs = 0;
    this.accumulatedAttemptMs = 0;
    this.player.activeAction = {
      type: 'idle',
      startedAt: now,
      elapsedSkillMs: 0,
    };
    this.player.updatedAt = now;
  }

  public walkTo(x: number, z: number, now = Date.now()): EngineEvent[] {
    const waypoints = findPath(this.player.position.x, this.player.position.z, x, z, {
      isWalkable: this.isWalkableFn,
    });
    if (waypoints.length === 0) {
      return [
        {
          type: 'game_message',
          text: "I can't reach that!",
          category: 'warning',
          timestamp: now,
        },
      ];
    }
    this.soundAccumulatorMs = 0;
    this.walkTarget = { x, z, waypoints, waypointIndex: 0 };
    this.player.activeAction = {
      type: 'walking',
      startedAt: now,
      elapsedSkillMs: 0,
    };
    this.facePoint(waypoints[0]!.x, waypoints[0]!.z);
    this.player.updatedAt = now;
    return [];
  }

  public interactWithNode(
    nodeId: string,
    now = Date.now(),
    options?: { preferredCookItem?: CookableFishId; stand?: PathPoint },
  ): EngineEvent[] {
    const node = this.nodes.get(nodeId);
    if (!node) {
      // Check if nodeId matches an active WorldFire id
      const fire = this.fires.find((f) => f.id === nodeId && f.expiresAt > now);
      if (fire) {
        return this.interactWithFire(fire.id, now, options?.preferredCookItem);
      }
      return [
        {
          type: 'game_message',
          text: 'Nothing interesting happens.',
          category: 'info',
          timestamp: now,
        },
      ];
    }

    if (node.kind === 'verdant_dragon' || node.kind === 'scenic_landmark') {
      return [
        {
          type: 'game_message',
          text:
            node.examineText || 'Cindermaw — the fearsome green dragon of Embercrag.',
          category: 'examine',
          timestamp: now,
        },
      ];
    }

    if (node.kind === 'merchant_npc') {
      return [
        {
          type: 'game_message',
          text: node.examineText || 'Gideon — Mercador de Oakbridge.',
          category: 'info',
          timestamp: now,
        },
      ];
    }

    if (node.kind === 'radio_booth') {
      return [
        {
          type: 'game_message',
          text:
            node.examineText || 'Lofi OSRS Radio Booth — synced to the world clock.',
          category: 'info',
          timestamp: now,
        },
      ];
    }

    const candidate = options?.stand;
    const stand =
      candidate &&
      (node.kind.endsWith('_tree') || node.kind.endsWith('_rock')) &&
      this.isWalkableFn(candidate.x, candidate.z) &&
      Math.hypot(candidate.x - node.position.x, candidate.z - node.position.z) <=
        this.interactRadius - 0.03
        ? candidate
        : undefined;
    const goal = stand ?? node.position;
    const dist = this.distanceTo(goal.x, goal.z);
    if (dist > (stand ? 0.025 : this.interactRadius)) {
      const waypoints = findPath(
        this.player.position.x,
        this.player.position.z,
        goal.x,
        goal.z,
        { isWalkable: this.isWalkableFn },
      );
      if (waypoints.length === 0) {
        return [
          {
            type: 'game_message',
            text: "I can't reach that!",
            category: 'warning',
            timestamp: now,
          },
        ];
      }
      this.soundAccumulatorMs = 0;
      this.walkTarget = {
        x: goal.x,
        z: goal.z,
        waypoints,
        waypointIndex: 0,
        onArriveNodeId: node.id,
        stopDistance: stand ? 0.015 : undefined,
        preferredCookItem: options?.preferredCookItem,
      };
      this.player.activeAction = {
        type: 'walking',
        targetNodeId: node.id,
        startedAt: now,
        elapsedSkillMs: 0,
      };
      this.facePoint(waypoints[0]!.x, waypoints[0]!.z);
      this.player.updatedAt = now;
      return [];
    }

    return this.beginNodeInteraction(node, now, options?.preferredCookItem);
  }

  public interactWithFire(
    fireId: string,
    now = Date.now(),
    preferredCookItem?: CookableFishId,
  ): EngineEvent[] {
    const fire = this.fires.find((f) => f.id === fireId && f.expiresAt > now);
    if (!fire) {
      return [
        {
          type: 'game_message',
          text: COOKING_MESSAGES.noHeatSource,
          category: 'warning',
          timestamp: now,
        },
      ];
    }

    const dist = this.distanceTo(fire.x, fire.z);
    if (dist > this.interactRadius) {
      const waypoints = findPath(
        this.player.position.x,
        this.player.position.z,
        fire.x,
        fire.z,
        { isWalkable: this.isWalkableFn },
      );
      if (waypoints.length === 0) {
        return [
          {
            type: 'game_message',
            text: "I can't reach that!",
            category: 'warning',
            timestamp: now,
          },
        ];
      }
      this.soundAccumulatorMs = 0;
      this.walkTarget = {
        x: fire.x,
        z: fire.z,
        waypoints,
        waypointIndex: 0,
        onArriveFireId: fire.id,
        preferredCookItem,
      };
      this.player.activeAction = {
        type: 'walking',
        targetNodeId: fire.id,
        startedAt: now,
        elapsedSkillMs: 0,
      };
      this.facePoint(waypoints[0]!.x, waypoints[0]!.z);
      this.player.updatedAt = now;
      return [];
    }

    return this.startCooking(fire.id, preferredCookItem, now);
  }

  /**
   * Starts Firemaking using Tinderbox + 1 eligible log from inventory.
   */
  public startFiremaking(now = Date.now(), preferredLog?: LogItemId): EngineEvent[] {
    const fmLevel = this.player.skills.firemaking.level;
    if (preferredLog) {
      const req = FIREMAKING_RECIPES[preferredLog].requiredLevel;
      if (fmLevel < req) {
        return [
          {
            type: 'game_message',
            text: `You need level ${req} Firemaking to burn ${preferredLog.replace(/_/g, ' ')}.`,
            category: 'warning',
            timestamp: now,
          },
        ];
      }
    }

    const logId = getBurnableLog(this.player.inventory, preferredLog, fmLevel);
    if (!logId) {
      return [
        {
          type: 'game_message',
          text: FIREMAKING_RECIPE.missingLogsMessage,
          category: 'warning',
          timestamp: now,
        },
      ];
    }

    const recipe = FIREMAKING_RECIPES[logId];
    this.walkTarget = null;
    this.soundAccumulatorMs = 0;
    this.player.loadout.heldTool = 'tinderbox';
    this.player.activeAction = {
      type: 'firemaking',
      targetItem: logId,
      startedAt: now,
      elapsedSkillMs: 0,
    };
    this.player.updatedAt = now;

    return [
      {
        type: 'skill_sound_tick',
        skill: 'firemaking',
        tool: 'tinderbox',
        timestamp: now,
      },
      {
        type: 'game_message',
        text: recipe.startMessage,
        category: 'skill',
        timestamp: now,
      },
    ];
  }

  /**
   * Starts Cooking caught raw fish on an active `WorldFire` (`campfire`) or `cooking_range`.
   */
  public startCooking(
    targetNodeOrFireId?: string,
    preferredFish?: CookableFishId,
    now = Date.now(),
  ): EngineEvent[] {
    const cookingLevel = this.player.skills.cooking.level;
    if (preferredFish) {
      const req = COOKING_RECIPES[preferredFish].requiredLevel;
      if (cookingLevel < req) {
        return [
          {
            type: 'game_message',
            text: `You need level ${req} Cooking to cook ${preferredFish.replace(/_/g, ' ')}.`,
            category: 'warning',
            timestamp: now,
          },
        ];
      }
    }

    const rawFish = getCookableRawFish(
      this.player.inventory,
      preferredFish,
      cookingLevel,
    );
    if (!rawFish) {
      return [
        {
          type: 'game_message',
          text: COOKING_MESSAGES.noRawFish,
          category: 'warning',
          timestamp: now,
        },
      ];
    }

    const heatSourceId = this.resolveHeatSourceId(targetNodeOrFireId, now);
    if (!heatSourceId) {
      return [
        {
          type: 'game_message',
          text: COOKING_MESSAGES.noHeatSource,
          category: 'warning',
          timestamp: now,
        },
      ];
    }

    this.walkTarget = null;
    this.soundAccumulatorMs = 0;
    this.player.activeAction = {
      type: 'cooking',
      targetNodeId: heatSourceId,
      targetItem: rawFish,
      startedAt: now,
      elapsedSkillMs: 0,
    };
    this.player.updatedAt = now;

    const heatNode = this.nodes.get(heatSourceId);
    const nodeKind = heatNode ? heatNode.kind : 'campfire';

    return [
      {
        type: 'skill_sound_tick',
        skill: 'cooking',
        tool: this.player.loadout.heldTool,
        nodeKind,
        timestamp: now,
      },
      {
        type: 'game_message',
        text: COOKING_RECIPES[rawFish].startMessage,
        category: 'skill',
        timestamp: now,
      },
    ];
  }

  public sitOnBench(nodeId: string, now = Date.now()): EngineEvent[] {
    const node = this.nodes.get(nodeId);
    if (!node || node.kind !== 'bench') {
      return [];
    }
    this.walkTarget = null;
    this.soundAccumulatorMs = 0;
    this.player.position.x = node.position.x;
    this.player.position.z = node.position.z;
    this.player.activeAction = {
      type: 'sitting',
      targetNodeId: node.id,
      startedAt: now,
      elapsedSkillMs: 0,
    };
    this.player.updatedAt = now;
    return [
      {
        type: 'game_message',
        text: 'You take a seat on the bench and enjoy the lofi Oakbridge breeze.',
        category: 'info',
        timestamp: now,
      },
    ];
  }

  /**
   * Advances movement, skilling timers, and world fire lifecycles by `deltaMs`.
   * Returns all structured domain events produced during this step.
   */
  public step(deltaMs: number, now = Date.now()): EngineEvent[] {
    const events: EngineEvent[] = [];
    const safeDelta = Math.max(0, deltaMs);

    // 1. Prune expired WorldFires
    this.pruneExpiredFires(now, events);

    if (safeDelta === 0) {
      return events;
    }

    // 2. Advance walking movement
    if (this.player.activeAction.type === 'walking' && this.walkTarget) {
      this.stepWalking(safeDelta, now, events);
      return events;
    }

    // 3. Advance active skilling
    const actionType = this.player.activeAction.type;
    if (
      actionType === 'woodcutting' ||
      actionType === 'mining' ||
      actionType === 'fishing' ||
      actionType === 'firemaking' ||
      actionType === 'cooking'
    ) {
      this.stepSkilling(actionType, safeDelta, now, events);
    }

    return events;
  }

  private beginNodeInteraction(
    node: WorldInteractableNode,
    now: number,
    preferredCookItem?: CookableFishId,
  ): EngineEvent[] {
    this.facePoint(node.position.x, node.position.z);

    if (node.kind === 'bench') {
      return this.sitOnBench(node.id, now);
    }

    if (node.kind === 'cooking_range' || node.kind === 'campfire') {
      return this.startCooking(node.id, preferredCookItem, now);
    }

    const gatherKind = resolveGatherNodeKind(node);
    if (gatherKind) {
      const recipe = GATHER_RECIPES[gatherKind];
      const currentLevel = this.player.skills[recipe.skill].level;
      if (currentLevel < recipe.requiredLevel) {
        this.walkTarget = null;
        this.stopAction(now);
        return [
          {
            type: 'game_message',
            text: `Você precisa de Nível ${recipe.requiredLevel} em ${SKILL_DISPLAY_NAMES[recipe.skill]} para coletar ${node.label}.`,
            category: 'warning',
            timestamp: now,
          },
        ];
      }

      const hasRequiredTool =
        !recipe.requiredTool ||
        this.player.ownedEquipment.tools.includes(recipe.requiredTool) ||
        (recipe.requiredTool === 'harpoon' &&
          this.player.ownedEquipment.tools.includes('dragon_harpoon'));
      if (!hasRequiredTool) {
        this.walkTarget = null;
        this.stopAction(now);
        const toolName = recipe.requiredToolLabel ?? recipe.requiredTool;
        return [
          {
            type: 'game_message',
            text: `Você precisa de ${toolName}. Compre com Gideon, o Mercador de Oakbridge!`,
            category: 'warning',
            timestamp: now,
          },
        ];
      }

      const tool = resolveToolForSkill(
        recipe.skill,
        this.player.loadout,
        node.kind,
        this.player.ownedEquipment,
      );
      this.walkTarget = null;
      this.soundAccumulatorMs = 0;
      this.accumulatedAttemptMs = 0;
      this.player.loadout.heldTool = tool;
      this.player.activeAction = {
        type: recipe.skill,
        targetNodeId: node.id,
        targetItem: recipe.produces,
        startedAt: now,
        elapsedSkillMs: 0,
      };
      this.player.updatedAt = now;

      return [
        {
          type: 'skill_sound_tick',
          skill: recipe.skill,
          tool,
          nodeKind: node.kind,
          timestamp: now,
        },
        {
          type: 'game_message',
          text: recipe.startMessage,
          category: 'skill',
          timestamp: now,
        },
      ];
    }

    return [];
  }

  private pruneExpiredFires(now: number, events: EngineEvent[]): void {
    if (this.fires.length === 0) {
      return;
    }

    const active: WorldFire[] = [];
    const expiredIds = new Set<string>();

    for (const fire of this.fires) {
      if (fire.expiresAt <= now) {
        expiredIds.add(fire.id);
        events.push({
          type: 'fire_expired',
          fireId: fire.id,
          timestamp: now,
        });
      } else {
        active.push(fire);
      }
    }

    this.fires = active;

    if (
      this.player.activeAction.type === 'cooking' &&
      this.player.activeAction.targetNodeId &&
      expiredIds.has(this.player.activeAction.targetNodeId)
    ) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: COOKING_MESSAGES.fireExpired,
        category: 'warning',
        timestamp: now,
      });
    }
  }

  private stepWalking(deltaMs: number, now: number, events: EngineEvent[]): void {
    const target = this.walkTarget;
    if (!target) {
      this.stopAction(now);
      return;
    }

    const stopDist =
      target.stopDistance ??
      (target.onArriveNodeId || target.onArriveFireId
        ? this.interactRadius * 0.85
        : 0.05);

    const completeArrival = (): void => {
      const arriveNodeId = target.onArriveNodeId;
      const arriveFireId = target.onArriveFireId;
      const preferredCookItem = target.preferredCookItem;
      this.walkTarget = null;

      if (arriveNodeId) {
        const node = this.nodes.get(arriveNodeId);
        if (node) {
          events.push(...this.beginNodeInteraction(node, now, preferredCookItem));
          return;
        }
      }
      if (arriveFireId) {
        events.push(...this.startCooking(arriveFireId, preferredCookItem, now));
        return;
      }

      this.stopAction(now);
    };

    if (this.distanceTo(target.x, target.z) <= stopDist) {
      if (!target.onArriveNodeId && !target.onArriveFireId) {
        this.player.position.x = target.x;
        this.player.position.z = target.z;
      }
      completeArrival();
      return;
    }

    let remainingMove = (this.walkSpeed * deltaMs) / 1000;
    while (remainingMove > 1e-5 && target.waypointIndex < target.waypoints.length) {
      const wp = target.waypoints[target.waypointIndex]!;
      const dx = wp.x - this.player.position.x;
      const dz = wp.z - this.player.position.z;
      const distToWp = Math.hypot(dx, dz);

      if (distToWp <= 0.05) {
        this.player.position.x = wp.x;
        this.player.position.z = wp.z;
        target.waypointIndex++;
        continue;
      }

      const isFinalWp = target.waypointIndex === target.waypoints.length - 1;
      const maxStep =
        isFinalWp && (target.onArriveNodeId || target.onArriveFireId)
          ? Math.max(0, this.distanceTo(target.x, target.z) - stopDist)
          : distToWp;
      const stepDist = Math.min(
        remainingMove,
        distToWp,
        maxStep > 0 ? maxStep : distToWp,
      );

      if (stepDist > 0) {
        const ratio = stepDist / distToWp;
        this.player.position.x += dx * ratio;
        this.player.position.z += dz * ratio;
        this.facePoint(wp.x, wp.z);
        this.player.updatedAt = now;
        remainingMove -= stepDist;
      }

      if (this.distanceTo(wp.x, wp.z) <= 0.05) {
        target.waypointIndex++;
      }

      if (this.distanceTo(target.x, target.z) <= stopDist + 0.01) {
        completeArrival();
        return;
      }

      if (stepDist <= 1e-5) {
        break;
      }
    }

    if (this.distanceTo(target.x, target.z) <= stopDist + 0.01) {
      completeArrival();
      return;
    }

    if (target.waypointIndex >= target.waypoints.length) {
      if (target.onArriveNodeId || target.onArriveFireId) {
        if (
          this.distanceTo(target.x, target.z) <=
          (target.stopDistance !== undefined ? 0.05 : this.interactRadius)
        ) {
          completeArrival();
          return;
        }
        this.walkTarget = null;
        this.stopAction(now);
        events.push({
          type: 'game_message',
          text: "I can't reach that!",
          category: 'warning',
          timestamp: now,
        });
        return;
      }
      completeArrival();
    }
  }

  private stepSkilling(
    skill: SkillId,
    deltaMs: number,
    now: number,
    events: EngineEvent[],
  ): void {
    this.player.activeAction.elapsedSkillMs += deltaMs;
    this.soundAccumulatorMs += deltaMs;

    const targetNode = this.player.activeAction.targetNodeId
      ? this.nodes.get(this.player.activeAction.targetNodeId)
      : undefined;

    if (this.soundAccumulatorMs >= this.soundTickIntervalMs) {
      this.soundAccumulatorMs %= this.soundTickIntervalMs;
      events.push({
        type: 'skill_sound_tick',
        skill,
        tool: resolveToolForSkill(
          skill,
          this.player.loadout,
          targetNode?.kind,
          this.player.ownedEquipment,
        ),
        nodeKind: targetNode?.kind,
        timestamp: now,
      });
    }

    // Process one or more completed skill cycles within deltaMs
    let safetyCounter = 0;
    while (safetyCounter < 1000) {
      safetyCounter += 1;
      if (this.player.activeAction.type !== skill) {
        break;
      }

      const currentLevel = this.player.skills[skill].level;
      const activeTool = resolveToolForSkill(
        skill,
        this.player.loadout,
        targetNode?.kind,
        this.player.ownedEquipment,
      );
      const tickDurationMs = getSkillTickDurationMs(skill, currentLevel, activeTool);

      if (this.player.activeAction.elapsedSkillMs < tickDurationMs) {
        break;
      }

      this.player.activeAction.elapsedSkillMs -= tickDurationMs;

      if (skill === 'firemaking') {
        const shouldContinue = this.completeFiremakingCycle(now, events);
        if (!shouldContinue) {
          break;
        }
        continue;
      }

      if (skill === 'cooking') {
        const shouldContinue = this.completeCookingCycle(tickDurationMs, now, events);
        if (!shouldContinue) {
          break;
        }
        continue;
      }

      // Woodcutting / Mining / Fishing (infinite nodes)
      const shouldContinue = this.completeGatheringCycle(
        skill,
        targetNode,
        tickDurationMs,
        now,
        events,
      );
      if (!shouldContinue) {
        break;
      }
    }

    this.player.updatedAt = now;
  }

  private completeGatheringCycle(
    skill: 'woodcutting' | 'mining' | 'fishing',
    node: WorldInteractableNode | undefined,
    unitAcquisitionMs: number,
    now: number,
    events: EngineEvent[],
  ): boolean {
    const gatherKind = node ? resolveGatherNodeKind(node) : null;
    if (!node || !gatherKind) {
      this.stopAction(now);
      return false;
    }

    const recipe = GATHER_RECIPES[gatherKind];
    this.accumulatedAttemptMs += unitAcquisitionMs;
    const currentLevel = this.player.skills[skill].level;
    const activeTool = resolveToolForSkill(
      skill,
      this.player.loadout,
      gatherKind,
      this.player.ownedEquipment,
    );
    const successChance = getGatherSuccessChance(gatherKind, currentLevel, activeTool);

    if (this.rng() >= successChance) {
      events.push({
        type: 'skill_sound_tick',
        skill,
        tool: activeTool,
        nodeKind: gatherKind,
        timestamp: now,
      });
      return true;
    }

    const totalAttemptMs = Math.max(unitAcquisitionMs, this.accumulatedAttemptMs);
    this.accumulatedAttemptMs = 0;

    const stack = addNotedItem(
      this.player.inventory,
      recipe.produces,
      1,
      totalAttemptMs,
      now,
    );

    events.push({
      type: 'item_acquired',
      itemId: recipe.produces,
      quantityAdded: 1,
      stack: { ...stack },
      skill,
      timestamp: now,
    });

    this.grantXp(skill, recipe.xp, now, events);

    events.push({
      type: 'game_message',
      text: recipe.acquireMessage,
      category: 'skill',
      timestamp: now,
    });

    return true;
  }

  private completeFiremakingCycle(now: number, events: EngineEvent[]): boolean {
    const fmLevel = this.player.skills.firemaking.level;
    const preferredLog =
      this.player.activeAction.targetItem &&
      isLogItemId(this.player.activeAction.targetItem)
        ? this.player.activeAction.targetItem
        : undefined;
    const logId = getBurnableLog(this.player.inventory, preferredLog, fmLevel);
    if (!logId) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: FIREMAKING_RECIPE.missingLogsMessage,
        category: 'warning',
        timestamp: now,
      });
      return false;
    }

    const recipe = FIREMAKING_RECIPES[logId];
    const consumed = consumeNotedItem(this.player.inventory, logId, 1);
    if (!consumed.ok) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: FIREMAKING_RECIPE.missingLogsMessage,
        category: 'warning',
        timestamp: now,
      });
      return false;
    }

    events.push({
      type: 'item_consumed',
      itemId: logId,
      quantityRemoved: 1,
      remainingQuantity: consumed.remaining,
      skill: 'firemaking',
      timestamp: now,
    });

    const nearbyFire = this.fires.find(
      (f) =>
        f.expiresAt > now &&
        Math.hypot(f.x - this.player.position.x, f.z - this.player.position.z) <= 1.5,
    );

    let fire: WorldFire;
    if (nearbyFire) {
      nearbyFire.expiresAt = now + recipe.fireDurationMs;
      nearbyFire.logType = logId;
      fire = nearbyFire;
    } else {
      this.fireCounter += 1;
      fire = {
        id: `fire-${now}-${this.fireCounter}`,
        x: this.player.position.x,
        z: this.player.position.z,
        litBy: this.player.loadout.username || this.player.id,
        createdAt: now,
        expiresAt: now + recipe.fireDurationMs,
        logType: logId,
      };
      this.fires.push(fire);
    }

    events.push({
      type: 'fire_lit',
      fire: { ...fire },
      timestamp: now,
    });

    this.grantXp('firemaking', recipe.xp, now, events);

    events.push({
      type: 'game_message',
      text: recipe.litMessage,
      category: 'skill',
      timestamp: now,
    });

    const nextLog = getBurnableLog(
      this.player.inventory,
      preferredLog,
      this.player.skills.firemaking.level,
    );
    if (nextLog) {
      this.player.activeAction.targetItem = nextLog;
      return true;
    }

    this.stopAction(now);
    return false;
  }

  private completeCookingCycle(
    unitAcquisitionMs: number,
    now: number,
    events: EngineEvent[],
  ): boolean {
    const heatSourceId = this.resolveHeatSourceId(
      this.player.activeAction.targetNodeId,
      now,
    );
    if (!heatSourceId) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: COOKING_MESSAGES.noHeatSource,
        category: 'warning',
        timestamp: now,
      });
      return false;
    }

    const cookingLevel = this.player.skills.cooking.level;
    const rawItemCandidate = this.player.activeAction.targetItem;
    const preferred =
      rawItemCandidate === 'raw_shrimps' ||
      rawItemCandidate === 'raw_trout' ||
      rawItemCandidate === 'raw_lobster' ||
      rawItemCandidate === 'raw_swordfish' ||
      rawItemCandidate === 'raw_shark' ||
      rawItemCandidate === 'raw_anglerfish'
        ? rawItemCandidate
        : undefined;

    const rawFish = getCookableRawFish(this.player.inventory, preferred, cookingLevel);
    if (!rawFish) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: COOKING_MESSAGES.outOfFish,
        category: 'info',
        timestamp: now,
      });
      return false;
    }

    const consumed = consumeNotedItem(this.player.inventory, rawFish, 1);
    if (!consumed.ok) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: COOKING_MESSAGES.outOfFish,
        category: 'info',
        timestamp: now,
      });
      return false;
    }

    events.push({
      type: 'item_consumed',
      itemId: rawFish,
      quantityRemoved: 1,
      remainingQuantity: consumed.remaining,
      skill: 'cooking',
      timestamp: now,
    });

    const recipe = COOKING_RECIPES[rawFish];
    const burnChance = getCookBurnChance(
      this.player.skills.cooking.level,
      recipe.requiredLevel,
    );
    const burned = burnChance > 0 && this.rng() > 1 - burnChance;

    if (burned) {
      events.push({
        type: 'game_message',
        text: COOKING_MESSAGES.burnedFish,
        category: 'warning',
        timestamp: now,
      });
    } else {
      const cookedStack = addNotedItem(
        this.player.inventory,
        recipe.cookedItem,
        1,
        unitAcquisitionMs,
        now,
      );

      events.push({
        type: 'item_acquired',
        itemId: recipe.cookedItem,
        quantityAdded: 1,
        stack: { ...cookedStack },
        skill: 'cooking',
        timestamp: now,
      });

      events.push({
        type: 'fish_cooked',
        rawItemId: rawFish,
        cookedItemId: recipe.cookedItem,
        stack: { ...cookedStack },
        timestamp: now,
      });

      this.grantXp('cooking', recipe.xp, now, events);

      events.push({
        type: 'game_message',
        text: recipe.cookedMessage,
        category: 'skill',
        timestamp: now,
      });
    }

    const nextFish = getCookableRawFish(
      this.player.inventory,
      preferred,
      this.player.skills.cooking.level,
    );
    if (!nextFish) {
      this.stopAction(now);
      events.push({
        type: 'game_message',
        text: COOKING_MESSAGES.outOfFish,
        category: 'info',
        timestamp: now,
      });
      return false;
    }

    this.player.activeAction.targetItem = nextFish;
    return true;
  }

  private grantXp(
    skill: SkillId,
    amount: number,
    now: number,
    events: EngineEvent[],
  ): void {
    const progress = this.player.skills[skill];
    const previousLevel = progress.level;
    const nextXp = Math.min(MAX_SKILL_XP, progress.xp + amount);
    const nextLevel = levelForXp(nextXp);

    progress.xp = nextXp;
    progress.level = nextLevel;
    this.player.combatLevel = COMBAT_LEVEL;

    events.push({
      type: 'xp_gained',
      skill,
      amount,
      totalXp: nextXp,
      level: nextLevel,
      timestamp: now,
    });

    if (nextLevel > previousLevel) {
      events.push({
        type: 'level_up',
        skill,
        previousLevel,
        newLevel: nextLevel,
        totalXp: nextXp,
        timestamp: now,
      });
      events.push({
        type: 'game_message',
        text: `Congratulations, you just advanced a ${SKILL_DISPLAY_NAMES[skill]} level. Your ${SKILL_DISPLAY_NAMES[skill]} level is now ${nextLevel}.`,
        category: 'level_up',
        timestamp: now,
      });
    }
  }

  private resolveHeatSourceId(
    targetId: string | undefined,
    now: number,
  ): string | null {
    if (targetId) {
      const node = this.nodes.get(targetId);
      if (node && (node.kind === 'cooking_range' || node.kind === 'campfire')) {
        return node.id;
      }
      const fire = this.fires.find((f) => f.id === targetId && f.expiresAt > now);
      if (fire) {
        return fire.id;
      }
    }

    // Fallback: any nearby active WorldFire or cooking_range node
    for (const fire of this.fires) {
      if (
        fire.expiresAt > now &&
        this.distanceTo(fire.x, fire.z) <= this.interactRadius * 1.5
      ) {
        return fire.id;
      }
    }

    for (const node of this.nodes.values()) {
      if (
        (node.kind === 'cooking_range' || node.kind === 'campfire') &&
        this.distanceTo(node.position.x, node.position.z) <= this.interactRadius * 1.5
      ) {
        return node.id;
      }
    }

    return null;
  }

  private distanceTo(x: number, z: number): number {
    return Math.hypot(x - this.player.position.x, z - this.player.position.z);
  }

  private facePoint(x: number, z: number): void {
    const dx = x - this.player.position.x;
    const dz = z - this.player.position.z;
    if (dx !== 0 || dz !== 0) {
      this.player.position.rotationY = Math.atan2(dx, dz);
    }
  }
}
