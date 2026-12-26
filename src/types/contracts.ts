export const CURRENT_ECONOMY_VERSION = 2;

export type SkillId = 'woodcutting' | 'fishing' | 'cooking' | 'firemaking' | 'mining';

export type ArmorTrim =
  | 'none'
  | 'bronze'
  | 'iron'
  | 'steel'
  | 'mithril'
  | 'adamant'
  | 'rune'
  | 'rune_t'
  | 'rune_g'
  | 'guthix'
  | 'zamorak'
  | 'saradomin'
  | 'dragon'
  | 'terran_marine'
  | 'dominion_sovereign';

export type AmuletId =
  | 'none'
  | 'amulet_of_power'
  | 'amulet_of_strength'
  | 'amulet_of_glory'
  | 'amulet_of_fury'
  | 'amulet_of_torture';

export type SkillcapeId =
  | 'none'
  | 'woodcutting_cape'
  | 'fishing_cape'
  | 'cooking_cape'
  | 'firemaking_cape'
  | 'mining_cape'
  | 'obsidian_cape'
  | 'fire_cape'
  | 'max_cape';

export type ToolId =
  | 'none'
  | 'bronze_axe'
  | 'iron_axe'
  | 'steel_axe'
  | 'mithril_axe'
  | 'adamant_axe'
  | 'rune_axe'
  | 'dragon_axe'
  | 'bronze_pickaxe'
  | 'iron_pickaxe'
  | 'steel_pickaxe'
  | 'mithril_pickaxe'
  | 'adamant_pickaxe'
  | 'rune_pickaxe'
  | 'dragon_pickaxe'
  | 'terran_cutter'
  | 'small_net'
  | 'fly_fishing_rod'
  | 'lobster_pot'
  | 'harpoon'
  | 'tinderbox';

export type LogItemId =
  'logs' | 'oak_logs' | 'willow_logs' | 'yew_logs' | 'magic_logs' | 'redwood_logs';

export type OreItemId =
  | 'copper_ore'
  | 'iron_ore'
  | 'coal_ore'
  | 'mithril_ore'
  | 'adamantite_ore'
  | 'runite_ore'
  | 'rich_mineral_ore';

export type RawFishItemId =
  | 'raw_shrimps'
  | 'raw_trout'
  | 'raw_lobster'
  | 'raw_swordfish'
  | 'raw_shark'
  | 'raw_anglerfish';

export type CookedFishItemId =
  'shrimps' | 'trout' | 'lobster' | 'swordfish' | 'shark' | 'anglerfish';

export type ResourceItemId = LogItemId | OreItemId | RawFishItemId | CookedFishItemId;

export type CharacterBodyType = 'male' | 'female';

export interface OwnedEquipment {
  armors: ArmorTrim[];
  amulets: AmuletId[];
  capes: SkillcapeId[];
  tools: ToolId[];
}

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
  logType?: LogItemId;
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
  coins: number;
  ownedEquipment: OwnedEquipment;
  economyVersion?: number;
  position: PlayerPosition;
  activeAction: PlayerActiveAction;
  updatedAt: number;
  progressionBudgetMs?: number;
}

export type WorldInteractableKind =
  | 'normal_tree'
  | 'oak_tree'
  | 'willow_tree'
  | 'yew_tree'
  | 'magic_tree'
  | 'redwood_tree'
  | 'copper_rock'
  | 'iron_rock'
  | 'coal_rock'
  | 'mithril_rock'
  | 'adamantite_rock'
  | 'runite_rock'
  | 'rich_mineral_rock'
  | 'fishing_spot_net'
  | 'fishing_spot_fly'
  | 'fishing_spot_cage'
  | 'fishing_spot_harpoon'
  | 'fishing_spot_shark'
  | 'fishing_spot_angler'
  | 'merchant_npc'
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
  | { type: 'pong'; clientNowMs: number; serverNowMs: number }
  | { type: 'session_replaced'; reason: string };

export type SaveSyncStatus = 'saved' | 'saving' | 'unsaved' | 'conflict';
