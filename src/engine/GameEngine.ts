import type {
  CharacterLoadout,
  NotedItemStack,
  PlayerState,
  ResourceItemId,
  SkillId,
  SkillProgress,
  ToolId,
  WorldFire,
  WorldInteractableNode,
} from '../types/contracts';
import type { EngineEvent } from './events';
import {
  addNotedItem,
  consumeNotedItem,
  getCookableRawFish,
  getItemQuantity,
  type CookableFishId,
} from './inventory';
import {
  COOKING_MESSAGES,
  COOKING_RECIPES,
  FIREMAKING_RECIPE,
  GATHER_RECIPES,
  getGatherSuccessChance,
  isGatherNodeKind,
  resolveToolForSkill,
} from './recipes';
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
  onArriveNodeId?: string;
  onArriveFireId?: string;
  preferredCookItem?: CookableFishId;
}

const DEFAULT_LOADOUT: CharacterLoadout = {
  username: 'Skiller',
  armorTrim: 'rune',
  amulet: 'amulet_of_glory',
  cape: 'none',
  heldTool: 'rune_axe',
  skinColor: '#d8a984',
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

/**
 * Creates a fresh OSRS Level 3 Skiller `PlayerState` with all 5 skills at Level 1 (0 XP).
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

  return {
    id: state.id || 'local-player',
    combatLevel: COMBAT_LEVEL,
    loadout: {
      ...DEFAULT_LOADOUT,
      ...state.loadout,
    },
    skills,
    inventory,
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
    options?: { preferredCookItem?: CookableFishId },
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

    const dist = this.distanceTo(node.position.x, node.position.z);
    if (dist > this.interactRadius) {
      const waypoints = findPath(
        this.player.position.x,
        this.player.position.z,
        node.position.x,
        node.position.z,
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
        x: node.position.x,
        z: node.position.z,
        waypoints,
        waypointIndex: 0,
        onArriveNodeId: node.id,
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
   * Starts Firemaking using Tinderbox + 1 `yew_logs` from inventory.
   * Fails with an OSRS game message if `yew_logs` quantity < 1.
   */
  public startFiremaking(now = Date.now()): EngineEvent[] {
    if (getItemQuantity(this.player.inventory, FIREMAKING_RECIPE.consumes) < 1) {
      return [
        {
          type: 'game_message',
          text: FIREMAKING_RECIPE.missingLogsMessage,
          category: 'warning',
          timestamp: now,
        },
      ];
    }

    this.walkTarget = null;
    this.soundAccumulatorMs = 0;
    this.player.loadout.heldTool = 'tinderbox';
    this.player.activeAction = {
      type: 'firemaking',
      targetItem: 'yew_logs',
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
        text: FIREMAKING_RECIPE.startMessage,
        category: 'skill',
        timestamp: now,
      },
    ];
  }

  /**
   * Starts Cooking caught raw fish (`raw_lobster` or `raw_swordfish`) on an active
   * `WorldFire` (`campfire`) or `cooking_range`.
   * STRICT RULE: fails with a clear OSRS game message if the player has no caught
   * raw fish or if there is no active fire / cooking range.
   */
  public startCooking(
    targetNodeOrFireId?: string,
    preferredFish?: CookableFishId,
    now = Date.now(),
  ): EngineEvent[] {
    const rawFish = getCookableRawFish(this.player.inventory, preferredFish);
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
        text:
          rawFish === 'raw_lobster'
            ? 'You begin cooking your raw lobster...'
            : 'You begin cooking your raw swordfish...',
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

    if (isGatherNodeKind(node.kind)) {
      const recipe = GATHER_RECIPES[node.kind];
      const tool = resolveToolForSkill(recipe.skill, this.player.loadout, node.kind);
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
      target.onArriveNodeId || target.onArriveFireId
        ? this.interactRadius * 0.85
        : 0.05;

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
        if (this.distanceTo(target.x, target.z) <= this.interactRadius) {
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
        tool: resolveToolForSkill(skill, this.player.loadout, targetNode?.kind),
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
      const tickDurationMs = getSkillTickDurationMs(skill, currentLevel);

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
    if (!node || !isGatherNodeKind(node.kind)) {
      this.stopAction(now);
      return false;
    }

    const recipe = GATHER_RECIPES[node.kind];
    this.accumulatedAttemptMs += unitAcquisitionMs;
    const currentLevel = this.player.skills[skill].level;
    const successChance = getGatherSuccessChance(
      node.kind,
      currentLevel,
      this.player.loadout.heldTool,
    );

    if (this.rng() >= successChance) {
      events.push({
        type: 'skill_sound_tick',
        skill,
        tool: resolveToolForSkill(skill, this.player.loadout, node.kind),
        nodeKind: node.kind,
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
    const consumed = consumeNotedItem(
      this.player.inventory,
      FIREMAKING_RECIPE.consumes,
      1,
    );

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
      itemId: FIREMAKING_RECIPE.consumes,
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
      nearbyFire.expiresAt = now + FIREMAKING_RECIPE.fireDurationMs;
      fire = nearbyFire;
    } else {
      this.fireCounter += 1;
      fire = {
        id: `fire-${now}-${this.fireCounter}`,
        x: this.player.position.x,
        z: this.player.position.z,
        litBy: this.player.loadout.username || this.player.id,
        createdAt: now,
        expiresAt: now + FIREMAKING_RECIPE.fireDurationMs,
      };
      this.fires.push(fire);
    }

    events.push({
      type: 'fire_lit',
      fire: { ...fire },
      timestamp: now,
    });

    this.grantXp('firemaking', FIREMAKING_RECIPE.xp, now, events);

    events.push({
      type: 'game_message',
      text: FIREMAKING_RECIPE.litMessage,
      category: 'skill',
      timestamp: now,
    });

    if (getItemQuantity(this.player.inventory, FIREMAKING_RECIPE.consumes) >= 1) {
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

    const preferred =
      this.player.activeAction.targetItem === 'raw_lobster' ||
      this.player.activeAction.targetItem === 'raw_swordfish'
        ? this.player.activeAction.targetItem
        : undefined;

    const rawFish = getCookableRawFish(this.player.inventory, preferred);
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

    // Check if player still has another caught raw fish to keep cooking
    const nextFish = getCookableRawFish(this.player.inventory, preferred);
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
