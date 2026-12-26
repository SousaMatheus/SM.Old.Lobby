export type SkillId = 'woodcutting' | 'fishing' | 'cooking' | 'firemaking' | 'mining';

export type ArmorTrim =
  | 'rune'
  | 'dragon'
  | 'rune_t'
  | 'rune_g'
  | 'saradomin'
  | 'zamorak'
  | 'guthix'
  | 'terran_marine';

export type AmuletId =
  | 'none'
  | 'amulet_of_glory'
  | 'amulet_of_fury'
  | 'amulet_of_power'
  | 'amulet_of_strength'
  | 'amulet_of_torture';

export type SkillcapeId =
  | 'none'
  | 'woodcutting_cape'
  | 'fishing_cape'
  | 'cooking_cape'
  | 'firemaking_cape'
  | 'mining_cape'
  | 'fire_cape'
  | 'obsidian_cape';

export type ToolId =
  | 'none'
  | 'rune_axe'
  | 'dragon_axe'
  | 'rune_pickaxe'
  | 'dragon_pickaxe'
  | 'terran_cutter'
  | 'harpoon'
  | 'lobster_pot'
  | 'tinderbox';

export type ResourceItemId =
  'yew_logs' | 'runite_ore' | 'raw_lobster' | 'raw_swordfish' | 'lobster' | 'swordfish';

export type CharacterBodyType = 'male' | 'female';

export interface CharacterLoadout {
  username: string;
  armorTrim: ArmorTrim;
  amulet: AmuletId;
  cape: SkillcapeId;
  heldTool: ToolId;
  skinColor?: string;
  bodyType?: CharacterBodyType;
  hairColor?: string;
}

export interface SkillProgress {
  skill: SkillId;
  level: number;
  xp: number;
}

export interface NotedItemStack {
  itemId: ResourceItemId;
  noted: true;
  quantity: number;
  totalAcquisitionMs: number;
  lastUnitAcquisitionMs: number;
  firstAcquiredAt: number;
  lastAcquiredAt: number;
}

export interface WorldFire {
  id: string;
  x: number;
  z: number;
  litBy: string;
  createdAt: number;
  expiresAt: number;
}

export type PlayerActionType = 'idle' | 'walking' | SkillId | 'sitting';

export interface PlayerPosition {
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface PlayerActiveAction {
  type: PlayerActionType;
  targetNodeId?: string;
  targetItem?: ResourceItemId;
  startedAt: number;
  elapsedSkillMs: number;
}

export interface PlayerState {
  id: string;
  combatLevel: 3;
  loadout: CharacterLoadout;
  skills: Record<SkillId, SkillProgress>;
  inventory: Partial<Record<ResourceItemId, NotedItemStack>>;
  position: PlayerPosition;
  activeAction: PlayerActiveAction;
  updatedAt: number;
  progressionBudgetMs?: number;
}

export type WorldInteractableKind =
  | 'yew_tree'
  | 'runite_rock'
  | 'fishing_spot_cage'
  | 'fishing_spot_harpoon'
  | 'campfire'
  | 'cooking_range'
  | 'bench'
  | 'radio_booth'
  | 'verdant_dragon'
  | 'scenic_landmark';

export interface WorldInteractableNode {
  id: string;
  kind: WorldInteractableKind;
  label: string;
  position: { x: number; y: number; z: number };
  infinite: boolean;
  examineText: string;
}

export interface PlayerRepository {
  loadPlayer(): Promise<PlayerState | null>;
  savePlayer(state: PlayerState): Promise<void>;
  exportSnapshot(state: PlayerState): string;
}

export type EmoteId = 'heart' | 'vibe' | 'sleepy' | 'yay' | 'coffee' | 'pylon';

export const EMOTE_LIST: ReadonlyArray<{
  id: EmoteId;
  emoji: string;
  label: string;
  key: string;
}> = [
  { id: 'heart', emoji: '❤️', label: 'Amor', key: '1' },
  { id: 'vibe', emoji: '🎵', label: 'Curtindo', key: '2' },
  { id: 'sleepy', emoji: '😴', label: 'Soneca', key: '3' },
  { id: 'yay', emoji: '🎉', label: 'Boa!', key: '4' },
  { id: 'coffee', emoji: '☕', label: 'Café', key: '5' },
  { id: 'pylon', emoji: '💎', label: 'Pylon!', key: '6' },
];

export interface RemotePlayerPresence {
  id: string;
  combatLevel: 3;
  loadout: CharacterLoadout;
  position: PlayerPosition;
  activeAction: PlayerActiveAction;
  statusText?: string;
  lastSeenAt: number;
}

export interface LobbyChatMessage {
  id: string;
  senderId: string;
  username: string;
  combatLevel: 3;
  text: string;
  timestamp: number;
}

export interface RadioSyncState {
  stationId: string;
  trackIndex: number;
  epochMs: number;
  serverNowMs: number;
}

export type LobbyClientMessage =
  | { type: 'join'; player: RemotePlayerPresence }
  | {
      type: 'state_update';
      position: PlayerPosition;
      activeAction: PlayerActiveAction;
      loadout: CharacterLoadout;
      statusText?: string;
    }
  | { type: 'chat'; text: string }
  | { type: 'emote'; emoteId: EmoteId }
  | { type: 'light_fire'; x: number; z: number }
  | { type: 'ping'; clientNowMs: number };

export type LobbyServerMessage =
  | {
      type: 'welcome';
      selfId: string;
      players: RemotePlayerPresence[];
      fires: WorldFire[];
      radio: RadioSyncState;
      recentChat: LobbyChatMessage[];
    }
  | { type: 'player_joined'; player: RemotePlayerPresence }
  | { type: 'player_updated'; player: RemotePlayerPresence }
  | { type: 'player_left'; playerId: string }
  | { type: 'chat_broadcast'; message: LobbyChatMessage }
  | { type: 'player_emote'; playerId: string; emoteId: EmoteId; timestamp: number }
  | { type: 'fire_lit'; fire: WorldFire }
  | { type: 'fire_expired'; fireId: string }
  | { type: 'radio_sync'; radio: RadioSyncState }
  | { type: 'pong'; clientNowMs: number; serverNowMs: number };
