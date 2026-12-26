import type {
  CookedFishItemId,
  NotedItemStack,
  ResourceItemId,
  SkillId,
  ToolId,
  WorldFire,
  WorldInteractableNode,
} from '../types/contracts';
import type { CookableFishId } from './inventory';

export type GameMessageCategory = 'info' | 'skill' | 'warning' | 'level_up' | 'examine';

export type EngineEvent =
  | {
      type: 'xp_gained';
      skill: SkillId;
      amount: number;
      totalXp: number;
      level: number;
      timestamp: number;
    }
  | {
      type: 'level_up';
      skill: SkillId;
      previousLevel: number;
      newLevel: number;
      totalXp: number;
      timestamp: number;
    }
  | {
      type: 'item_acquired';
      itemId: ResourceItemId;
      quantityAdded: number;
      stack: NotedItemStack;
      skill: SkillId;
      timestamp: number;
    }
  | {
      type: 'item_consumed';
      itemId: ResourceItemId;
      quantityRemoved: number;
      remainingQuantity: number;
      skill: SkillId;
      timestamp: number;
    }
  | {
      type: 'fire_lit';
      fire: WorldFire;
      timestamp: number;
    }
  | {
      type: 'fire_expired';
      fireId: string;
      timestamp: number;
    }
  | {
      type: 'fish_cooked';
      rawItemId: CookableFishId;
      cookedItemId: CookedFishItemId;
      stack: NotedItemStack;
      timestamp: number;
    }
  | {
      type: 'skill_sound_tick';
      skill: SkillId;
      tool: ToolId;
      nodeKind?: WorldInteractableNode['kind'];
      timestamp: number;
    }
  | {
      type: 'game_message';
      text: string;
      category: GameMessageCategory;
      timestamp: number;
    };
