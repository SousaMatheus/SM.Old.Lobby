import { IDLE_EXPIRED_MESSAGE, IdleSession } from './idleSession';
import * as THREE from 'three';
import {
  AmbientSoundscape,
  ClockSyncedOSRSRadio,
  OSRS_RADIO_PLAYLIST,
  OSRSSoundEngine,
} from './audio';
import {
  OSRSCharacterAvatar,
  type CharacterActionType,
  type SkillAnimationContext,
  type SkillAnimationFrameResult,
} from './character';
import { preloadCoreGlbAssets } from './character/glbAssetCache';
import { resolveSkillClipId } from './character/skillAnimationSolver';
import { SKILL_CLIPS } from './character/skillPosesData';
import {
  GameEngine,
  createInitialPlayerState,
  sanitizePlayerState,
  type CookableFishId,
  type EngineEvent,
  type ShopSlot,
} from './engine';
import { formatGp } from './engine/shopCatalog';
import { getSkillTickDurationMs } from './engine/xpTable';
import {
  LobbyNetworkClient,
  startVersionWatcher,
  type VersionWatcherHandle,
} from './network';
import {
  CloudflarePlayerRepository,
  SessionIdleExpiredError,
  SessionRevokedError,
  StateConflictError,
} from './persistence';
import type {
  AmuletId,
  ArmorTrim,
  CharacterLoadout,
  EmoteId,
  LogItemId,
  PlayerState,
  RemotePlayerPresence,
  ResourceItemId,
  SkillId,
  SkillcapeId,
  ToolId,
  WorldInteractableKind,
  WorldInteractableNode,
} from './types/contracts';
import {
  AuthModal,
  CharacterCreatorModal,
  GameHUD,
  MinimapWidget,
  ShopModal,
  type ContextMenuOption,
} from './ui';
import {
  OakbridgeLobbyWorld,
  PLAYER_SPAWN_POSITION,
  type WorldRaycastHit,
} from './world';

const ACTION_LABELS: Record<
  WorldInteractableNode['kind'],
  { action: string; color: string }
> = {
  normal_tree: { action: 'Chop down', color: '#ffff00' },
  oak_tree: { action: 'Chop down', color: '#ffff00' },
  willow_tree: { action: 'Chop down', color: '#ffff00' },
  maple_tree: { action: 'Chop down', color: '#fb923c' },
  yew_tree: { action: 'Chop down', color: '#ffff00' },
  magic_tree: { action: 'Chop down', color: '#38bdf8' },
  redwood_tree: { action: 'Chop down', color: '#f97316' },
  copper_rock: { action: 'Mine', color: '#f59e0b' },
  tin_rock: { action: 'Mine', color: '#cbd5e1' },
  iron_rock: { action: 'Mine', color: '#e2e8f0' },
  coal_rock: { action: 'Mine', color: '#cbd5e1' },
  gold_rock: { action: 'Mine', color: '#facc15' },
  mithril_rock: { action: 'Mine', color: '#818cf8' },
  adamantite_rock: { action: 'Mine', color: '#4ade80' },
  runite_rock: { action: 'Mine', color: '#00ffff' },
  blue_mineral_rock: { action: 'Mine', color: '#38bdf8' },
  vespene_geyser: { action: 'Siphon', color: '#10b981' },
  rich_mineral_shard_rock: { action: 'Mine', color: '#f59e0b' },
  terrazine_vent: { action: 'Siphon', color: '#a855f7' },
  khaydarin_crystal_rock: { action: 'Mine', color: '#22d3ee' },
  rich_mineral_rock: { action: 'Mine', color: '#facc15' },
  fishing_spot_net: { action: 'Net', color: '#00ffff' },
  fishing_spot_fly: { action: 'Lure', color: '#00ffff' },
  fishing_spot_cage: { action: 'Cage', color: '#00ffff' },
  fishing_spot_harpoon: { action: 'Harpoon', color: '#00ffff' },
  fishing_spot_shark: { action: 'Harpoon', color: '#38bdf8' },
  fishing_spot_angler: { action: 'Cast-rod', color: '#facc15' },
  merchant_npc: { action: 'Trade', color: '#facc15' },
  barber_mirror: { action: 'Customize', color: '#38bdf8' },
  campfire: { action: 'Cook-at', color: '#ff981f' },
  cooking_range: { action: 'Cook-at', color: '#ff981f' },
  bench: { action: 'Sit-on', color: '#00ff00' },
  radio_booth: { action: 'Tune', color: '#00ffff' },
  verdant_dragon: { action: 'Examine', color: '#ff3b30' },
  scenic_landmark: { action: 'Examine', color: '#38bdf8' },
  gather_node: { action: 'Gather', color: '#ffff00' },
};

const SKILL_BADGE_LABELS: Record<SkillId, string> = {
  woodcutting: 'Woodcutting',
  fishing: 'Fishing',
  cooking: 'Cooking',
  firemaking: 'Firemaking',
  mining: 'Mining',
};

const CLIP_DRIVEN_SKILLS = new Set<SkillId>([
  'woodcutting',
  'mining',
  'fishing',
  'firemaking',
  'cooking',
]);

const MAX_CONTACT_OFFSET_MAGNITUDE = 0.145;
const REMOTE_SNAP_DISTANCE_SQ = 4.0 * 4.0;
const REMOTE_SMOOTH_TAU_SEC = 0.08;
const COOKED_READY_WINDOW_MS = 900;

function extractClipImpactTip(
  clipId: 'talho' | 'veio',
  eventName: 'corte' | 'pedra',
): THREE.Vector3 {
  const frames = SKILL_CLIPS[clipId].frames;
  const impactFrame =
    frames.find((fr) => fr.event === eventName) ??
    frames[clipId === 'talho' ? 19 : 20] ??
    frames[0]!;
  return new THREE.Vector3(
    impactFrame.tip[0] / 100,
    impactFrame.tip[1] / 100,
    impactFrame.tip[2] / 100,
  );
}

const IMPACT_REFERENCE_TIPS: Readonly<Record<'talho' | 'veio', THREE.Vector3>> = {
  talho: extractClipImpactTip('talho', 'corte'),
  veio: extractClipImpactTip('veio', 'pedra'),
};

function isSkillId(actionType: CharacterActionType): actionType is SkillId {
  return (
    actionType === 'woodcutting' ||
    actionType === 'fishing' ||
    actionType === 'cooking' ||
    actionType === 'firemaking' ||
    actionType === 'mining'
  );
}

function resolveHeatSourceKind(
  actionType: CharacterActionType,
  targetNodeId: string | null,
  nodeKind: WorldInteractableKind | null,
): 'cooking_range' | 'campfire' | null {
  if (actionType !== 'cooking') {
    return null;
  }
  if (
    nodeKind === 'campfire' ||
    (targetNodeId !== null &&
      (targetNodeId.startsWith('fire-') || targetNodeId.startsWith('campfire:')))
  ) {
    return 'campfire';
  }
  return 'cooking_range';
}

function getAppearanceLoadoutKey(loadout: CharacterLoadout): string {
  return [
    loadout.username,
    loadout.armorTrim,
    loadout.amulet,
    loadout.cape,
    loadout.skinColor,
    loadout.bodyType ?? 'male',
    loadout.hairColor ?? '',
  ].join('|');
}

function getRemoteActionKey(presence: RemotePlayerPresence): string {
  const act = presence.activeAction;
  return `${act.type}|${act.startedAt}|${act.targetNodeId ?? ''}|${act.targetItem ?? ''}`;
}

function getDefaultRemoteSkillDurationMs(
  actionType: CharacterActionType,
  heldTool: ToolId,
): number {
  if (isSkillId(actionType)) {
    return getSkillTickDurationMs(actionType, 1, heldTool);
  }
  return 2400;
}

interface CachedContactResult {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

interface PreStepActionSnapshot {
  actionType: CharacterActionType;
  startedAt: number;
  targetNodeId: string | null;
  targetItem: string | null;
  heldTool: ToolId;
  nodeKind: WorldInteractableKind | null;
  heatSourceKind: 'cooking_range' | 'campfire' | null;
  contactPoint: THREE.Vector3 | null;
  contactNormal: THREE.Vector3 | null;
}

interface RemotePlayerEntry {
  presence: RemotePlayerPresence;
  avatar: OSRSCharacterAvatar;
  targetPos: THREE.Vector3;
  targetRotationY: number;
  lastLoadoutKey: string;
  lastObservedActionKey: string;
  lastObservedElapsedMs: number;
  estimatedDurationMs: number;
  localPhaseSec: number;
}

export class OldLobbyApp {
  private readonly canvasHost: HTMLElement;
  private readonly uiRoot: HTMLElement;
  private readonly repository: CloudflarePlayerRepository;
  private readonly sound: OSRSSoundEngine;
  private readonly radio: ClockSyncedOSRSRadio;
  private readonly ambient: AmbientSoundscape;

  private world!: OakbridgeLobbyWorld;
  private engine!: GameEngine;
  private localAvatar!: OSRSCharacterAvatar;
  private hud!: GameHUD;
  private minimap!: MinimapWidget;
  private authModal!: AuthModal;
  private creator!: CharacterCreatorModal;
  private shopModal!: ShopModal;
  private network: LobbyNetworkClient | null = null;
  private versionWatcher: VersionWatcherHandle | null = null;
  private updateBannerEl: HTMLDivElement | null = null;

  private readonly remotePlayers = new Map<string, RemotePlayerEntry>();
  private rafId: number | null = null;
  private afkHeartbeatId: number | null = null;
  private lastFrameTime = 0;
  private lastEngineTickMs = Date.now();
  private elapsedSec = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightSave: Promise<void> | null = null;
  private saveQueued = false;
  private sessionDisplaced = false;
  private saveRevision = 0;
  private failedSaveRevision = 0;
  private accountSessionCounter = 0;
  private hasUnsavedProgress = false;
  private lastSaveWarningAt = 0;
  private lobbyConnectionId = 'local-player';
  private localStatusText = '';
  private lastNetworkSyncAt = 0;
  private lastCindermawRoarAt = 0;
  private isDisposed = false;
  private pendingAfkCatchup = false;
  private localCookedReady = false;
  private localCookedReadyUntilMs = 0;
  private lastCookingStartedAt = 0;
  private cachedContactKey: string | null = null;
  private cachedContactQx = Number.NaN;
  private cachedContactQz = Number.NaN;
  private cachedContactAction: CharacterActionType = 'idle';
  private cachedContactResult: CachedContactResult | null = null;
  private readonly cachedContactPoint = new THREE.Vector3();
  private readonly cachedContactNormal = new THREE.Vector3();
  private readonly preStepContactPoint = new THREE.Vector3();
  private readonly preStepContactNormal = new THREE.Vector3();
  private readonly preStepSnapshot: PreStepActionSnapshot = {
    actionType: 'idle',
    startedAt: 0,
    targetNodeId: null,
    targetItem: null,
    heldTool: 'none',
    nodeKind: null,
    heatSourceKind: null,
    contactPoint: null,
    contactNormal: null,
  };
  private readonly localSkillContext: SkillAnimationContext = {};
  private readonly remoteSkillContext: SkillAnimationContext = {};
  private readonly tempActorPos = new THREE.Vector3();
  private readonly tempLocalContact = new THREE.Vector3();
  private readonly tempContactOffsetLocal = new THREE.Vector3();
  private readonly tempFallbackContactPos = new THREE.Vector3();
  private readonly tempWaterContactPos = new THREE.Vector3();
  private readonly tempCookingSteamPos = new THREE.Vector3();
  private readonly tabInstanceId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  private tabChannel: BroadcastChannel | null = null;
  private displacedOverlayEl: HTMLDivElement | null = null;
  private pinnedGoalId: string | null = (() => {
    try {
      return typeof localStorage !== 'undefined'
        ? localStorage.getItem('sm-old-lobby:pinned-goal:v1')
        : null;
    } catch {
      return null;
    }
  })();
  private readonly sessionStartedAt = Date.now();
  private xpSamples: Array<{ at: number; amount: number }> = [];
  private gpSamples: Array<{ at: number; amount: number }> = [];

  constructor(canvasHost: HTMLElement, uiRoot: HTMLElement) {
    this.canvasHost = canvasHost;
    this.uiRoot = uiRoot;
    this.repository = new CloudflarePlayerRepository();
    this.sound = new OSRSSoundEngine();
    this.radio = new ClockSyncedOSRSRadio();
    this.ambient = new AmbientSoundscape();
  }

  private setPinnedGoal(itemId: string | null): void {
    this.pinnedGoalId = itemId;
    try {
      if (typeof localStorage !== 'undefined') {
        if (itemId) {
          localStorage.setItem('sm-old-lobby:pinned-goal:v1', itemId);
        } else {
          localStorage.removeItem('sm-old-lobby:pinned-goal:v1');
        }
      }
    } catch {
      // Ignore storage errors
    }
    this.hud?.setPinnedGoal(itemId);
    this.shopModal?.setPinnedGoal(itemId);
  }

  private recordRateSample(kind: 'xp' | 'gp', amount: number): void {
    if (amount <= 0) return;
    const now = Date.now();
    const cutoff = now - 300_000;
    const target = kind === 'xp' ? this.xpSamples : this.gpSamples;
    target.push({ at: now, amount });
    this.xpSamples = this.xpSamples.filter((s) => s.at >= cutoff);
    this.gpSamples = this.gpSamples.filter((s) => s.at >= cutoff);
    const windowMs = Math.max(30_000, now - Math.max(this.sessionStartedAt, cutoff));
    const hours = windowMs / 3_600_000;
    const xpTotal = this.xpSamples.reduce((sum, s) => sum + s.amount, 0);
    const gpTotal = this.gpSamples.reduce((sum, s) => sum + s.amount, 0);
    this.hud?.updateRates(xpTotal / hours, gpTotal / hours);
  }

  private readonly idle = new IdleSession();
  private idleWarningShown = false;
  private lastServerActivitySyncAt = 0;
  private pendingActivityFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private logoutPending: Promise<void> | null = null;
  private readonly inputEvents = [
    'pointerdown',
    'keydown',
    'wheel',
    'pointermove',
  ] as const;
  private flushServerActivity(): void {
    if (this.pendingActivityFlushTimer !== null) {
      clearTimeout(this.pendingActivityFlushTimer);
      this.pendingActivityFlushTimer = null;
    }
    if (this.sessionDisplaced || this.isDisposed || this.logoutPending) return;
    this.lastServerActivitySyncAt = Date.now();
    this.network?.sendActivity();
    void this.repository.reportActivity().then((res) => {
      if (res.idleExpired && !this.sessionDisplaced) {
        void this.performLogout(true);
      }
    });
  }
  private readonly trackInput = (event: Event): void => {
    if (!event.isTrusted || this.sessionDisplaced) return;
    if (event.type === 'pointermove' && !(event as PointerEvent).buttons) return;
    if (event.type === 'keydown' && (event as KeyboardEvent).repeat) return;
    if (this.checkIdle()) {
      event.stopImmediatePropagation();
      return;
    }
    const now = Date.now();
    this.idle.touch(now);
    this.idleWarningShown = false;
    const elapsed = now - this.lastServerActivitySyncAt;
    if (elapsed >= 30_000) {
      this.flushServerActivity();
    } else if (this.pendingActivityFlushTimer === null) {
      this.pendingActivityFlushTimer = setTimeout(
        () => this.flushServerActivity(),
        Math.max(1_000, 30_000 - elapsed),
      );
    }
  };

  private checkIdle(): boolean {
    const now = Date.now();
    if (!this.sessionDisplaced && this.idle.expired(now)) {
      void this.performLogout(true);
    } else if (
      !this.sessionDisplaced &&
      !this.idleWarningShown &&
      this.idle.warningDue(now)
    ) {
      this.idleWarningShown = true;
      this.hud?.addGameMessage?.(
        'Aviso: sua sessão será encerrada em 1 minuto por inatividade. Interaja para continuar.',
        'warning',
      );
    }
    return !!this.logoutPending;
  }

  private performLogout(expired = false): Promise<void> {
    if (!this.logoutPending) {
      this.idle.stop();
      if (this.pendingActivityFlushTimer !== null) {
        clearTimeout(this.pendingActivityFlushTimer);
        this.pendingActivityFlushTimer = null;
      }
      this.idleWarningShown = false;
      this.shopModal.close();
      this.logoutPending = this.finishLogout(expired).finally(() => {
        this.logoutPending = null;
      });
    }
    return this.logoutPending;
  }

  private async finishLogout(expired: boolean): Promise<void> {
    if (this.saveTimer !== null || this.inFlightSave || this.hasUnsavedProgress) {
      const pending = this.flushPendingSave();
      let timedOut = false;
      await Promise.race([
        pending,
        new Promise<void>((resolve) =>
          setTimeout(() => {
            timedOut = true;
            resolve();
          }, 1500),
        ),
      ]);
      if (timedOut) {
        this.hud.addGameMessage(
          'Warning: account save timed out before logout; latest progress may be unsaved.',
          'warning',
        );
      }
    }
    this.saveQueued = false;
    this.accountSessionCounter += 1;
    this.failedSaveRevision = 0;
    await this.repository.logout();
    this.network?.disconnect();
    for (const [id, entry] of this.remotePlayers.entries()) {
      this.world.removeRemotePlayerObject(id);
      entry.avatar.dispose();
    }
    this.remotePlayers.clear();
    this.hud.updateOnlineCount(1);
    this.hasUnsavedProgress = false;
    this.hud.updateSaveStatus('saved');
    this.xpSamples = [];
    this.gpSamples = [];
    this.hud.updateRates(0, 0);
    const freshState = createInitialPlayerState(undefined, Date.now());
    this.engine = new GameEngine({
      initialState: freshState,
      nodes: this.world.getInteractableNodes(),
      fires: this.engine.getFires(),
    });
    this.localAvatar.setLoadout(freshState.loadout);
    this.hud.updatePlayerState(this.engine.getState());
    this.hud.updateAccountStatus('Entrar / Login', false);
    this.creator.close();
    this.authModal.open('login', null, expired ? IDLE_EXPIRED_MESSAGE : undefined);
  }

  private hasSavedProgress(state: PlayerState): boolean {
    if (Object.values(state.skills).some((skill) => skill.xp > 0)) {
      return true;
    }
    if (Object.values(state.inventory).some((stack) => (stack?.quantity ?? 0) > 0)) {
      return true;
    }
    if ((state.coins ?? 0) > 0) {
      return true;
    }
    if (
      state.ownedEquipment &&
      (state.ownedEquipment.armors.some((a) => a !== 'none') ||
        state.ownedEquipment.amulets.some((a) => a !== 'none') ||
        state.ownedEquipment.capes.some((c) => c !== 'none') ||
        state.ownedEquipment.tools.length > 5)
    ) {
      return true;
    }
    return state.loadout.username !== 'Adventurer';
  }

  public async start(): Promise<void> {
    let existingUser = await this.repository.checkSession();
    if (existingUser) {
      this.idle.start(existingUser.id, Date.now(), true);
      if (this.idle.expired(Date.now())) {
        this.idle.stop();
        await this.repository.logout();
        existingUser = null;
      }
    }
    let saved: PlayerState | null = null;
    if (existingUser) {
      try {
        saved = await this.repository.loadPlayer();
      } catch {
        this.idle.stop();
        await this.repository.logout();
        existingUser = null;
      }
    }
    const isReturning = saved !== null;
    const initialState: PlayerState = saved
      ? sanitizePlayerState(saved)
      : createInitialPlayerState(undefined, Date.now());

    if (!isReturning) {
      initialState.position = {
        x: PLAYER_SPAWN_POSITION.x,
        y: PLAYER_SPAWN_POSITION.y,
        z: PLAYER_SPAWN_POSITION.z,
        rotationY: 0,
      };
    }

    void preloadCoreGlbAssets([initialState.loadout.heldTool]);

    this.world = new OakbridgeLobbyWorld(this.canvasHost, {
      onHoverChange: (hit) => this.handleWorldHover(hit),
      onLeftClick: (hit) => this.handleWorldLeftClick(hit),
      onRightClick: (hit) => this.handleWorldRightClick(hit),
    });

    const clamped = this.world.clampToWalkable(
      initialState.position.x,
      initialState.position.z,
    );
    initialState.position.x = clamped.x;
    initialState.position.z = clamped.z;
    initialState.position.y = this.world.getTerrainHeight(clamped.x, clamped.z);

    this.engine = new GameEngine({
      initialState,
      nodes: this.world.getInteractableNodes(),
    });

    this.localAvatar = new OSRSCharacterAvatar(initialState.loadout);
    this.localAvatar.group.position.set(
      initialState.position.x,
      initialState.position.y,
      initialState.position.z,
    );
    this.localAvatar.group.rotation.y = initialState.position.rotationY;
    this.world.setLocalPlayerObject(this.localAvatar.group);
    this.world.setCameraTarget(
      initialState.position.x,
      initialState.position.y,
      initialState.position.z,
      true,
    );

    const initialAtmo = this.world.getAtmosphereState();
    this.hud = new GameHUD({
      container: this.uiRoot,
      playlist: OSRS_RADIO_PLAYLIST,
      initialMusicVolume: this.radio.getVolume(),
      initialSfxVolume: this.sound.getVolume(),
      initialAmbientLevels: this.ambient.getLevels(),
      initialTimeMode: initialAtmo.timeMode,
      initialIsRaining: initialAtmo.isRaining,
      initialGraphicsQuality: this.world.getGraphicsQualityMode(),
      initialPinnedGoalId: this.pinnedGoalId,
      callbacks: {
        onLightFire: (logId) => this.handleLightFireAction(logId),
        onCookItem: (itemId) => this.handleCookFromInventory(itemId),
        onOpenCharacterCreator: () => {
          this.sound.unlock();
          this.sound.playUiClick();
          const st = this.engine.getState();
          this.creator.open(st.loadout, st.ownedEquipment, st.skills);
        },
        onOpenShop: () => {
          this.sound.unlock();
          this.sound.playUiClick();
          this.openShop('sell');
        },
        onSendChat: (text) => this.handleSendChat(text),
        onSendEmote: (emoteId) => this.handleSendEmote(emoteId),
        onStatusChange: (statusText) => {
          this.localStatusText = statusText;
          const st = this.engine.getState();
          this.world.syncPlayerOverhead(st, this.localStatusText || undefined);
          this.network?.sendStateUpdate(
            st.position,
            st.activeAction,
            st.loadout,
            this.localStatusText,
          );
        },
        onPomodoroComplete: (finishedMode) => {
          this.sound.unlock();
          this.sound.playLevelUp();
          this.hud.addGameMessage(
            finishedMode === 'focus'
              ? '⏰ Ciclo Pomodoro de foco concluído! Hora de uma pausa de 5 minutos.'
              : '☕ Pausa concluída! Pronto para mais um ciclo de foco de 25 minutos.',
            'success',
          );
        },
        onRadioTogglePlay: () => {
          this.sound.unlock();
          this.ambient.unlock();
          this.radio.togglePlay();
        },
        onRadioToggleMute: () => {
          this.sound.unlock();
          this.radio.setMuted(!this.radio.isMuted());
        },
        onRadioSelectTrack: (trackIndex) => {
          this.sound.unlock();
          this.radio.selectTrack(trackIndex);
        },
        onRadioSelectStation: (stationId) => {
          this.sound.unlock();
          this.radio.selectStation(stationId);
          if (!this.radio.isPlaying()) {
            this.radio.start();
          }
        },
        onRadioNextTrack: () => {
          this.sound.unlock();
          this.radio.nextTrack();
        },
        onRadioPrevTrack: () => {
          this.sound.unlock();
          this.radio.prevTrack();
        },
        onMusicVolumeChange: (volume) => {
          this.radio.setVolume(volume);
        },
        onSfxVolumeChange: (volume) => {
          this.sound.setVolume(volume);
        },
        onAmbientChange: (partial) => {
          this.ambient.unlock();
          this.ambient.setLevels(partial);
        },
        onPreviewLevelUp: () => {
          this.sound.unlock();
          this.sound.playLevelUp();
          this.world.spawnLevelUpBurst(this.engine.getState().position);
        },
        onCycleTimeMode: () => {
          const nextMode = this.world.cycleTimeMode();
          const st = this.world.getAtmosphereState();
          this.hud.updateAtmosphereState(nextMode, st.isRaining);
        },
        onToggleRain: () => {
          const nextRain = !this.world.getAtmosphereState().isRaining;
          this.world.setRaining(nextRain);
          const curLevels = this.ambient.getLevels();
          if (nextRain && curLevels.rain < 0.05) {
            this.ambient.unlock();
            this.ambient.setLevels({ rain: 0.35 });
          } else if (!nextRain && curLevels.rain > 0) {
            this.ambient.setLevels({ rain: 0 });
          }
          const st = this.world.getAtmosphereState();
          this.hud.updateAmbientLevels(this.ambient.getLevels());
          this.hud.updateAtmosphereState(st.timeMode, nextRain);
        },
        onCycleGraphicsQuality: () => {
          const nextMode = this.world.cycleGraphicsQualityMode();
          this.hud.updateGraphicsQuality(nextMode);
        },
        onPlayUiClick: () => {
          this.sound.unlock();
          this.sound.playUiClick();
        },
        onOpenAuth: () => {
          this.sound.unlock();
          this.sound.playUiClick();
          const user = this.repository.getCurrentUser();
          this.authModal.open(user ? 'login' : 'register', user?.username ?? null);
        },
        onLogoutAccount: () => {
          void this.performLogout();
        },
        onUnpinGoal: () => {
          this.setPinnedGoal(null);
        },
      },
    });

    const miniTvEl = this.hud.getRadioPlayerContainer();
    if (miniTvEl) {
      this.radio.attachPlayerContainer(miniTvEl);
    }

    this.minimap = new MinimapWidget({
      container: this.uiRoot,
      onCompassClick: () => {
        this.sound.unlock();
        this.sound.playUiClick();
        this.world.snapCameraNorth();
      },
      onToggleAudioMute: () => {
        this.sound.unlock();
        const nextMuted = !this.sound.isMuted();
        this.sound.setMuted(nextMuted);
        this.radio.setMuted(nextMuted);
        this.ambient.setMuted(nextMuted);
      },
    });

    this.radio.subscribe((radioState) => {
      this.hud.updateRadioState(radioState);
    });
    this.hud.updateRadioState(this.radio.getState());
    this.hud.updatePlayerState(this.engine.getState());
    this.hud.updateOnlineCount(1);
    this.hud.updateAccountStatus(
      existingUser ? `Conta: ${existingUser.username}` : 'Entrar / Login',
      existingUser !== null,
    );

    this.hud.addGameMessage(
      'Bem-vindo ao SM Old Lobby — todas as 5 skills começam no Nível 1 (Combat 3), com roupas básicas e ferramentas iniciais.',
      'success',
    );
    this.hud.addGameMessage(
      'Colete Árvores (Lv 1), Cobre (Lv 1) e Camarões (Lv 1), depois venda no Mercador Gideon em Oakbridge para comprar armaduras e ferramentas!',
      'normal',
    );

    this.creator = new CharacterCreatorModal({
      container: this.uiRoot,
      initialLoadout: initialState.loadout,
      ownedEquipment: initialState.ownedEquipment,
      skills: initialState.skills,
      isReturningPlayer: isReturning,
      onLoadoutChange: (loadout) => this.applyLoadout(loadout),
      onConfirm: (loadout) => {
        this.sound.unlock();
        this.ambient.unlock();
        if (!this.radio.isPlaying()) {
          this.radio.start();
        }
        this.applyLoadout(loadout);
        this.persistNow();
        this.creator.close();
        this.hud.addGameMessage(
          `Equipped ${loadout.username} (level-3). Enjoy Oakbridge!`,
          'success',
        );
      },
      onPlayUiSound: (type) => {
        this.sound.unlock();
        if (type === 'equip') {
          this.sound.playEquip();
        } else {
          this.sound.playUiClick();
        }
      },
    });

    this.shopModal = new ShopModal({
      container: this.uiRoot,
      initialPinnedGoalId: this.pinnedGoalId,
      callbacks: {
        onSellItem: (itemId, qty) => this.handleSellItem(itemId, qty),
        onSellAll: () => this.handleSellAll(),
        onBuyItem: (shopItemId) => this.handleBuyItem(shopItemId),
        onEquipItem: (slot, itemId) => this.handleEquipFromShop(slot, itemId),
        onTogglePinGoal: (shopItemId) => this.setPinnedGoal(shopItemId),
        onPlayUiClick: () => {
          this.sound.unlock();
          this.sound.playUiClick();
        },
      },
    });

    this.authModal = new AuthModal({
      container: this.uiRoot,
      callbacks: {
        onLogin: async (username, password) => {
          const result = await this.repository.login(username, password);
          if (result.ok && result.user) {
            let remoteState: PlayerState | null = null;
            try {
              remoteState = await this.repository.loadPlayer();
            } catch {
              await this.repository.logout();
              return {
                ok: false,
                error: 'Could not load account state. Please try again.',
              };
            }
            if (remoteState) {
              const sanitized = sanitizePlayerState(remoteState);
              this.engine = new GameEngine({
                initialState: sanitized,
                nodes: this.world.getInteractableNodes(),
                fires: this.engine.getFires(),
              });
              this.localAvatar.setLoadout(sanitized.loadout);
              this.hud.updatePlayerState(this.engine.getState());
            } else {
              this.applyLoadout({
                ...this.engine.getState().loadout,
                username: result.user.username,
              });
            }
            this.accountSessionCounter += 1;
            this.failedSaveRevision = 0;
            this.hasUnsavedProgress = false;
            this.hud.updateAccountStatus(`Conta: ${result.user.username}`, true);
            this.authModal.close();
            const cur = this.engine.getState();
            this.creator.setOwnershipContext(cur.ownedEquipment, cur.skills);
            this.creator.setLoadout(cur.loadout);
            this.idle.start(result.user.id, Date.now());
            this.claimSingleTabSession(result.user.id);
            this.reconnectNetwork(cur);
            if (!this.hasSavedProgress(cur)) {
              this.creator.open(cur.loadout, cur.ownedEquipment, cur.skills);
            }
          }
          return result;
        },
        onRegister: async (username, password) => {
          const currentState = this.engine.getState();
          const result = await this.repository.register(
            username,
            password,
            currentState,
          );
          if (result.ok && result.user) {
            let serverState: PlayerState | null = result.state ?? null;
            if (!serverState) {
              try {
                serverState = await this.repository.loadPlayer();
              } catch {
                await this.repository.logout();
                return {
                  ok: false,
                  error: 'Account created, but failed to load state. Please log in.',
                };
              }
            }
            if (serverState) {
              const sanitized = sanitizePlayerState(serverState);
              this.engine = new GameEngine({
                initialState: sanitized,
                nodes: this.world.getInteractableNodes(),
                fires: this.engine.getFires(),
              });
              this.localAvatar.setLoadout(sanitized.loadout);
              this.hud.updatePlayerState(this.engine.getState());
            } else {
              this.applyLoadout({
                ...currentState.loadout,
                username: result.user.username,
              });
            }
            this.accountSessionCounter += 1;
            this.failedSaveRevision = 0;
            this.hasUnsavedProgress = false;
            this.hud.updateAccountStatus(`Conta: ${result.user.username}`, true);
            this.authModal.close();
            const cur = this.engine.getState();
            this.creator.setOwnershipContext(cur.ownedEquipment, cur.skills);
            this.creator.setLoadout(cur.loadout);
            this.idle.start(result.user.id, Date.now());
            this.claimSingleTabSession(result.user.id);
            this.reconnectNetwork(cur);
            this.creator.open(cur.loadout, cur.ownedEquipment, cur.skills);
          }
          return result;
        },
        onGithubStart: () => this.repository.startGithubDeviceFlow(),
        onGithubPoll: (deviceCode) => this.repository.pollGithubDeviceFlow(deviceCode),
        onGithubSuccess: async (result) => {
          if (!result.user) return;
          let remoteState: PlayerState | null = result.state ?? null;
          if (!remoteState) {
            try {
              remoteState = await this.repository.loadPlayer();
            } catch {
              await this.repository.logout();
              this.authModal.showError(
                'Could not load account state. Please try again.',
              );
              return;
            }
          }
          if (remoteState) {
            const sanitized = sanitizePlayerState(remoteState);
            this.engine = new GameEngine({
              initialState: sanitized,
              nodes: this.world.getInteractableNodes(),
              fires: this.engine.getFires(),
            });
            this.localAvatar.setLoadout(sanitized.loadout);
            this.hud.updatePlayerState(this.engine.getState());
          } else {
            this.applyLoadout({
              ...this.engine.getState().loadout,
              username: result.user.username,
            });
          }
          this.accountSessionCounter += 1;
          this.failedSaveRevision = 0;
          this.hasUnsavedProgress = false;
          this.hud.updateAccountStatus(`Conta: ${result.user.username}`, true);
          this.authModal.close();
          const cur = this.engine.getState();
          this.creator.setOwnershipContext(cur.ownedEquipment, cur.skills);
          this.creator.setLoadout(cur.loadout);
          this.idle.start(result.user.id, Date.now());
          this.claimSingleTabSession(result.user.id);
          this.reconnectNetwork(cur);
          if (!this.hasSavedProgress(cur)) {
            this.creator.open(cur.loadout, cur.ownedEquipment, cur.skills);
          }
        },
        onLogout: () => this.performLogout(),
        onPlayUiClick: () => {
          this.sound.unlock();
          this.sound.playUiClick();
        },
      },
    });

    this.initSingleTabChannel();

    if (existingUser) {
      this.claimSingleTabSession(existingUser.id);
      if (!this.hasSavedProgress(this.engine.getState())) {
        this.creator.open();
      }
      this.initNetwork(initialState);
    } else {
      const unreachableNotice = this.repository.isBackendAvailable()
        ? undefined
        : 'Backend API is currently unreachable. Login is required to enter the lobby and save progress.';
      this.authModal.open('login', null, unreachableNotice);
    }
    this.versionWatcher = startVersionWatcher({
      onUpdateAvailable: () => {
        if (!this.isDisposed) {
          this.showUpdateBanner();
        }
      },
    });

    for (const type of this.inputEvents)
      window.addEventListener(type, this.trackInput, true);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    window.addEventListener('pagehide', this.handlePageHide);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.lastFrameTime = performance.now();
    this.lastEngineTickMs = Date.now();
    this.afkHeartbeatId = window.setInterval(() => {
      if (this.isDisposed || this.checkIdle()) return;
      const now = Date.now();
      const elapsed = now - this.lastEngineTickMs;
      if (document.hidden || elapsed >= 300) {
        const dtMs = Math.min(5000, Math.max(16, elapsed));
        this.lastEngineTickMs = now;
        this.pendingAfkCatchup = true;
        this.capturePreStepActionSnapshot();
        const events = this.engine.step(dtMs, now);
        this.processEngineEvents(events);
      }
    }, 250);
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  private initNetwork(initialState: PlayerState): void {
    this.lobbyConnectionId = this.repository.getCurrentUser()?.id ?? initialState.id;
    const isLocalHost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    this.network = new LobbyNetworkClient({
      maxReconnectAttempts: isLocalHost ? 1 : 3,
      callbacks: {
        onWelcome: ({ players, fires, radio, recentChat }) => {
          this.radio.setClockOffsetMs(radio.serverNowMs - Date.now());
          for (const fire of fires) {
            this.engine.addExternalFire(fire);
          }
          this.world.syncFires(this.engine.getFires());
          for (const remote of players) {
            if (remote.id !== this.lobbyConnectionId) {
              this.upsertRemotePlayer(remote);
            }
          }
          for (const msg of recentChat) {
            this.hud.addChatMessage(msg.username, msg.text);
          }
          this.hud.updateOnlineCount(1 + this.remotePlayers.size);
        },
        onPlayerJoined: (player) => {
          if (player.id !== this.lobbyConnectionId) {
            this.upsertRemotePlayer(player);
            this.world.spawnWarpInEffect(player.position);
            this.hud.updateOnlineCount(1 + this.remotePlayers.size);
          }
        },
        onPlayerUpdated: (player) => {
          if (player.id !== this.lobbyConnectionId) {
            this.upsertRemotePlayer(player);
          }
        },
        onPlayerLeft: (playerId) => {
          this.removeRemotePlayer(playerId);
          this.hud.updateOnlineCount(1 + this.remotePlayers.size);
        },
        onChatMessage: (message) => {
          if (message.senderId !== this.lobbyConnectionId) {
            this.hud.addChatMessage(message.username, message.text);
            this.world.showOverheadChat(message.senderId, message.text);
          }
        },
        onPlayerEmote: ({ playerId, emoteId }) => {
          if (playerId !== this.lobbyConnectionId) {
            this.world.showOverheadEmote(playerId, emoteId);
          }
        },
        onFireLit: (fire) => {
          this.engine.addExternalFire(fire);
          this.world.syncFires(this.engine.getFires());
        },
        onRadioSync: (radio) => {
          this.radio.setClockOffsetMs(radio.serverNowMs - Date.now());
        },
        onSessionReplaced: (reason) => {
          this.handleSessionDisplaced(reason);
        },
        onSessionIdleExpired: () => {
          void this.performLogout(true);
        },
      },
    });

    this.network.connect(
      {
        id: this.lobbyConnectionId,
        combatLevel: 3,
        loadout: initialState.loadout,
        position: initialState.position,
        activeAction: initialState.activeAction,
        statusText: this.localStatusText || undefined,
        lastSeenAt: Date.now(),
      },
      this.repository.getSessionToken(),
    );
  }

  private reconnectNetwork(state: PlayerState): void {
    if (this.sessionDisplaced) {
      return;
    }
    this.network?.disconnect();
    for (const [id, entry] of this.remotePlayers.entries()) {
      this.world.removeRemotePlayerObject(id);
      entry.avatar.dispose();
    }
    this.remotePlayers.clear();
    this.initNetwork(state);
  }

  private initSingleTabChannel(): void {
    if (typeof BroadcastChannel === 'undefined' || this.tabChannel) {
      return;
    }
    try {
      const channel = new BroadcastChannel('sm-old-lobby:single-tab');
      channel.addEventListener('message', (event) => {
        const data = event.data as {
          type?: string;
          userId?: string;
          tabId?: string;
        } | null;
        if (!data || data.type !== 'claim' || !data.userId || !data.tabId) {
          return;
        }
        const activeUser = this.repository.getCurrentUser();
        if (
          activeUser &&
          activeUser.id === data.userId &&
          data.tabId !== this.tabInstanceId
        ) {
          this.handleSessionDisplaced(
            'Sua conta foi aberta em outra aba deste dispositivo.',
          );
        }
      });
      this.tabChannel = channel;
    } catch {
      // BroadcastChannel unavailable
    }
  }

  private claimSingleTabSession(userId: string): void {
    if (!this.tabChannel || !userId) {
      return;
    }
    try {
      this.tabChannel.postMessage({
        type: 'claim',
        userId,
        tabId: this.tabInstanceId,
      });
    } catch {
      // Ignore postMessage failures
    }
  }

  private handleSessionDisplaced(reason: string): void {
    if (this.sessionDisplaced || this.isDisposed) {
      return;
    }
    this.sessionDisplaced = true;
    this.idle.stop();
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.saveQueued = false;
    this.engine?.stopAction(Date.now());
    this.network?.disconnect();
    this.hud?.updateSaveStatus('conflict', reason);

    if (this.displacedOverlayEl) {
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'osrs-displaced-overlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Sessão encerrada neste dispositivo');

    const card = document.createElement('div');
    card.className = 'osrs-displaced-card';

    const title = document.createElement('h2');
    title.textContent = 'Sessão encerrada neste dispositivo';

    const desc = document.createElement('p');
    desc.textContent = reason || 'Sua conta foi aberta em outro dispositivo.';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'osrs-btn osrs-btn-primary';
    btn.textContent = 'Assumir sessão aqui';
    btn.addEventListener('click', () => {
      window.location.reload();
    });

    card.append(title, desc, btn);
    overlay.appendChild(card);
    this.uiRoot.appendChild(overlay);
    this.displacedOverlayEl = overlay;
  }

  private upsertRemotePlayer(presence: RemotePlayerPresence): void {
    const terrainY = this.world.getTerrainHeight(
      presence.position.x,
      presence.position.z,
    );
    const appearanceKey = getAppearanceLoadoutKey(presence.loadout);
    const actionKey = getRemoteActionKey(presence);
    const remoteActionType = presence.activeAction.type as CharacterActionType;
    const existing = this.remotePlayers.get(presence.id);

    if (existing) {
      existing.presence = presence;
      if (appearanceKey !== existing.lastLoadoutKey) {
        existing.lastLoadoutKey = appearanceKey;
        existing.avatar.setLoadout(presence.loadout);
      }
      existing.targetPos.set(presence.position.x, terrainY, presence.position.z);
      existing.targetRotationY = presence.position.rotationY;

      if (
        existing.avatar.group.position.distanceToSquared(existing.targetPos) >
        REMOTE_SNAP_DISTANCE_SQ
      ) {
        existing.avatar.group.position.copy(existing.targetPos);
        existing.avatar.group.rotation.y = presence.position.rotationY;
      }

      if (actionKey !== existing.lastObservedActionKey) {
        existing.lastObservedActionKey = actionKey;
        existing.lastObservedElapsedMs = presence.activeAction.elapsedSkillMs;
        existing.estimatedDurationMs = getDefaultRemoteSkillDurationMs(
          remoteActionType,
          presence.loadout.heldTool,
        );
        existing.localPhaseSec =
          Math.max(0, presence.activeAction.elapsedSkillMs) / 1000;
      } else {
        if (
          presence.activeAction.elapsedSkillMs < existing.lastObservedElapsedMs - 200 &&
          existing.lastObservedElapsedMs >= 1500
        ) {
          existing.estimatedDurationMs = Math.max(
            1800,
            Math.min(5200, existing.lastObservedElapsedMs),
          );
          existing.localPhaseSec =
            Math.max(0, presence.activeAction.elapsedSkillMs) / 1000;
        }
        existing.lastObservedElapsedMs = presence.activeAction.elapsedSkillMs;
      }
      return;
    }

    const avatar = new OSRSCharacterAvatar(presence.loadout);
    avatar.group.position.set(presence.position.x, terrainY, presence.position.z);
    avatar.group.rotation.y = presence.position.rotationY;
    this.world.setRemotePlayerObject(presence.id, avatar.group);
    this.remotePlayers.set(presence.id, {
      presence,
      avatar,
      targetPos: new THREE.Vector3(presence.position.x, terrainY, presence.position.z),
      targetRotationY: presence.position.rotationY,
      lastLoadoutKey: appearanceKey,
      lastObservedActionKey: actionKey,
      lastObservedElapsedMs: presence.activeAction.elapsedSkillMs,
      estimatedDurationMs: getDefaultRemoteSkillDurationMs(
        remoteActionType,
        presence.loadout.heldTool,
      ),
      localPhaseSec: Math.max(0, presence.activeAction.elapsedSkillMs) / 1000,
    });
  }

  private removeRemotePlayer(playerId: string): void {
    const existing = this.remotePlayers.get(playerId);
    if (!existing) return;
    this.world.removeRemotePlayerObject(playerId);
    this.world.removePlayerOverhead(playerId);
    existing.avatar.dispose();
    this.remotePlayers.delete(playerId);
  }

  private applyLoadout(loadout: CharacterLoadout): void {
    this.engine.updateLoadout(loadout, Date.now());
    this.localAvatar.setLoadout(loadout);
    const state = this.engine.getState();
    const endgameMeta: Record<
      string,
      { name: string; family: 'forja' | 'espora' | 'prisma' }
    > = {
      forja_legacy: { name: 'Forja — Legado', family: 'forja' },
      espora_legacy: { name: 'Espora — Legado', family: 'espora' },
      prisma_legacy: { name: 'Prisma — Legado', family: 'prisma' },
    };
    const meta = endgameMeta[loadout.armorTrim];
    if (meta && !state.announcedEndgameItems?.includes(loadout.armorTrim)) {
      const nextAnnounced = [...(state.announcedEndgameItems ?? []), loadout.armorTrim];
      this.engine.replaceState({
        ...state,
        announcedEndgameItems: nextAnnounced,
      });
      this.network?.sendEndgameEquipped(loadout.armorTrim, meta.name, meta.family);
    }
    this.hud.updatePlayerState(this.engine.getState());
    this.scheduleSave();
  }

  private handleWorldHover(hit: WorldRaycastHit): void {
    if (hit.node) {
      const meta = ACTION_LABELS[hit.node.kind];
      this.hud.setHoverAction(meta.action, hit.node.label, meta.color);
    } else {
      this.hud.setHoverAction(null);
    }
  }

  private handleWorldLeftClick(hit: WorldRaycastHit): void {
    this.sound.unlock();
    this.hud.hideContextMenu();

    if (hit.node) {
      this.world.spawnClickMarker(hit.node.position.x, hit.node.position.z, 'interact');
      this.interactWithWorldNode(hit.node);
      return;
    }

    if (hit.groundPoint) {
      const target = this.world.clampToWalkable(hit.groundPoint.x, hit.groundPoint.z);
      this.world.spawnClickMarker(target.x, target.z, 'walk');
      this.engine.walkTo(target.x, target.z, Date.now());
    }
  }

  private handleWorldRightClick(hit: WorldRaycastHit): void {
    this.sound.unlock();
    const options: ContextMenuOption[] = [];

    if (hit.node) {
      const node = hit.node;
      const meta = ACTION_LABELS[node.kind];
      options.push({
        action: meta.action,
        target: node.label,
        targetColor: meta.color,
        onSelect: () => this.interactWithWorldNode(node),
      });
      options.push({
        action: 'Examine',
        target: node.label,
        targetColor: '#00ffff',
        onSelect: () => this.examineNode(node),
      });
    }

    if (hit.groundPoint) {
      const target = this.world.clampToWalkable(hit.groundPoint.x, hit.groundPoint.z);
      options.push({
        action: 'Walk here',
        onSelect: () => {
          this.world.spawnClickMarker(target.x, target.z, 'walk');
          this.engine.walkTo(target.x, target.z, Date.now());
        },
      });
    }

    options.push({
      action: 'Cancel',
      onSelect: () => this.hud.hideContextMenu(),
    });

    this.hud.showContextMenu(hit.screenX, hit.screenY, options);
  }

  private interactWithWorldNode(node: WorldInteractableNode): void {
    const now = Date.now();
    this.lastEngineTickMs = now;
    if (node.kind === 'verdant_dragon' || node.kind === 'scenic_landmark') {
      this.examineNode(node);
      return;
    }

    if (node.kind === 'merchant_npc') {
      this.openShop('sell');
      return;
    }

    if (node.kind === 'barber_mirror') {
      const state = this.engine.getState();
      this.creator.open(state.loadout, state.ownedEquipment, state.skills);
      return;
    }

    if (node.kind === 'radio_booth') {
      this.hud.setActiveTab('radio');
      this.radio.togglePlay();
      this.hud.addGameMessage(
        this.radio.isPlaying()
          ? 'Tuned into the clock-synced Oakbridge Lofi Radio!'
          : 'Paused the Oakbridge Lofi Radio.',
        'normal',
      );
      return;
    }

    if (node.kind === 'bench') {
      const seat = this.world.getBenchSeatTransform(node.id);
      const events = this.engine.sitOnBench(node.id, now);
      if (seat) {
        const state = this.engine.getState();
        state.position.x = seat.seatX;
        state.position.z = seat.seatZ;
        state.position.rotationY = seat.facingY;
      }
      this.processEngineEvents(events);
      return;
    }

    if (node.kind === 'campfire') {
      const fireId = node.id.replace(/^campfire:/, '');
      const events = this.engine.interactWithFire(fireId, now);
      this.processEngineEvents(events);
      return;
    }

    const tree = node.kind.endsWith('_tree');
    const rock = node.kind.endsWith('_rock');
    let stand: { x: number; z: number } | undefined;
    if (tree || rock) {
      const pos = this.engine.getState().position;
      const tip = IMPACT_REFERENCE_TIPS[tree ? 'talho' : 'veio'];
      const direction = Math.atan2(pos.x - node.position.x, pos.z - node.position.z);
      for (let i = 0; i < 16 && !stand; i++) {
        const angle = direction + (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI) / 8;
        const x = Math.sin(angle);
        const z = Math.cos(angle);
        const origin = new THREE.Vector3(
          node.position.x + x * 3,
          0,
          node.position.z + z * 3,
        );
        const hit = this.world.resolveSkillContactPoint(
          node.id,
          origin,
          node.position.y + tip.y,
        );
        if (!hit) continue;
        for (let j = 0; j <= 3; j++) {
          const reach = tip.z + j * 0.025;
          const px = hit.point.x + x * reach;
          const pz = hit.point.z + z * reach;
          if (this.world.isWalkable(px, pz)) {
            stand = { x: px, z: pz };
            break;
          }
        }
      }
    }
    const events = this.engine.interactWithNode(node.id, now, { stand });
    this.processEngineEvents(events);
  }

  private openShop(tab: 'sell' | 'buy' = 'sell'): void {
    this.shopModal.open(this.engine.getState(), tab);
  }

  private async flushPendingSave(): Promise<void> {
    const session = this.accountSessionCounter;
    const revision = this.saveRevision;
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    while (this.inFlightSave) {
      await this.inFlightSave;
      if (session !== this.accountSessionCounter || this.isDisposed) return;
    }
    if (revision === this.saveRevision) await this.persistNowAsync();
  }

  private applyAuthoritativeShopState(nextState: PlayerState, message?: string): void {
    this.engine.replaceState(nextState);
    const synced = this.engine.getState();
    this.localAvatar.setLoadout(synced.loadout);
    this.hud.updatePlayerState(synced);
    this.shopModal.updateState(synced);
    this.creator.setOwnershipContext(synced.ownedEquipment, synced.skills);
    this.creator.setLoadout(synced.loadout);
    this.network?.sendStateUpdate(
      synced.position,
      synced.activeAction,
      synced.loadout,
      this.localStatusText,
    );
    if (message) {
      this.shopModal.setStatus(message, 'success');
      this.hud.addGameMessage(message, 'success');
    }
  }

  private async handleSellItem(
    itemId: ResourceItemId,
    quantity: number | 'all',
  ): Promise<void> {
    const session = this.accountSessionCounter;
    this.shopModal.setBusy(true);
    try {
      await this.flushPendingSave();
      if (session !== this.accountSessionCounter || this.logoutPending) return;
      const beforeCoins = this.engine.getState().coins ?? 0;
      const res = await this.repository.sellResource(itemId, quantity);
      if (session !== this.accountSessionCounter || this.logoutPending) return;
      if (res.ok && res.state) {
        const delta = (res.state.coins ?? 0) - beforeCoins;
        this.sound.playCoinJingle();
        this.applyAuthoritativeShopState(res.state, res.message);
        if (delta > 0) {
          this.recordRateSample('gp', delta);
          const pos = this.engine.getState().position;
          this.world.spawnFloatingPopup(
            { x: pos.x, y: pos.y + 2.4, z: pos.z },
            `+${formatGp(delta)} GP`,
            'gp',
          );
        }
      } else if (res.status === 401) {
        this.handleSessionDisplaced(
          res.error ?? 'Sua conta foi aberta em outro dispositivo.',
        );
      } else {
        this.shopModal.setStatus(res.error ?? 'Falha ao vender item.', 'error');
      }
    } finally {
      this.shopModal.setBusy(false);
    }
  }

  private async handleSellAll(): Promise<void> {
    const session = this.accountSessionCounter;
    this.shopModal.setBusy(true);
    try {
      await this.flushPendingSave();
      if (session !== this.accountSessionCounter || this.logoutPending) return;
      const beforeCoins = this.engine.getState().coins ?? 0;
      const res = await this.repository.sellAllResources();
      if (session !== this.accountSessionCounter || this.logoutPending) return;
      if (res.ok && res.state) {
        const delta = (res.state.coins ?? 0) - beforeCoins;
        this.sound.playCoinJingle();
        this.applyAuthoritativeShopState(res.state, res.message);
        if (delta > 0) {
          this.recordRateSample('gp', delta);
          const pos = this.engine.getState().position;
          this.world.spawnFloatingPopup(
            { x: pos.x, y: pos.y + 2.4, z: pos.z },
            `+${formatGp(delta)} GP`,
            'gp',
          );
        }
      } else if (res.status === 401) {
        this.handleSessionDisplaced(
          res.error ?? 'Sua conta foi aberta em outro dispositivo.',
        );
      } else {
        this.shopModal.setStatus(res.error ?? 'Falha ao vender recursos.', 'error');
      }
    } finally {
      this.shopModal.setBusy(false);
    }
  }

  private async handleBuyItem(shopItemId: string): Promise<void> {
    const session = this.accountSessionCounter;
    this.shopModal.setBusy(true);
    try {
      await this.flushPendingSave();
      if (session !== this.accountSessionCounter || this.logoutPending) return;
      const beforeCoins = this.engine.getState().coins ?? 0;
      const res = await this.repository.buyShopItem(shopItemId, true);
      if (session !== this.accountSessionCounter || this.logoutPending) return;
      if (res.ok && res.state) {
        const delta = (res.state.coins ?? 0) - beforeCoins;
        this.sound.playCoinJingle();
        this.applyAuthoritativeShopState(res.state, res.message);
        if (delta < 0) {
          const pos = this.engine.getState().position;
          this.world.spawnFloatingPopup(
            { x: pos.x, y: pos.y + 2.4, z: pos.z },
            `-${formatGp(Math.abs(delta))} GP`,
            'gp',
          );
        }
      } else if (res.status === 401) {
        this.handleSessionDisplaced(
          res.error ?? 'Sua conta foi aberta em outro dispositivo.',
        );
      } else {
        this.shopModal.setStatus(res.error ?? 'Falha ao comprar item.', 'error');
      }
    } finally {
      this.shopModal.setBusy(false);
    }
  }

  private handleEquipFromShop(
    slot: ShopSlot,
    itemId: ArmorTrim | AmuletId | SkillcapeId | ToolId,
  ): void {
    const current = this.engine.getState().loadout;
    const next: CharacterLoadout = { ...current };
    switch (slot) {
      case 'armor':
        next.armorTrim = itemId as ArmorTrim;
        break;
      case 'amulet':
        next.amulet = itemId as AmuletId;
        break;
      case 'cape':
        next.cape = itemId as SkillcapeId;
        break;
      case 'tool':
        next.heldTool = itemId as ToolId;
        break;
    }
    this.sound.playEquip();
    this.applyLoadout(next);
    this.shopModal.updateState(this.engine.getState());
  }

  private examineNode(node: WorldInteractableNode): void {
    this.hud.addGameMessage(node.examineText, 'normal');
    if (node.kind === 'verdant_dragon') {
      this.world.triggerCindermawBreath();
      this.sound.playCindermawRoar();
      this.lastCindermawRoarAt = Date.now();
    }
  }

  private handleLightFireAction(logId?: LogItemId): void {
    this.sound.unlock();
    const events = this.engine.startFiremaking(Date.now(), logId);
    this.processEngineEvents(events);
  }

  private handleCookFromInventory(itemId: CookableFishId): void {
    this.sound.unlock();
    const events = this.engine.startCooking(undefined, itemId, Date.now());
    this.processEngineEvents(events);
  }

  private handleSendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    const state = this.engine.getState();
    this.hud.addChatMessage(state.loadout.username, trimmed);
    this.world.showOverheadChat(state.id, trimmed);
    this.network?.sendChat(trimmed);
  }

  private handleSendEmote(emoteId: EmoteId): void {
    const state = this.engine.getState();
    this.world.showOverheadEmote(state.id, emoteId);
    this.network?.sendEmote(emoteId);
  }

  private isNearActiveFire(x: number, z: number, maxDist = 1.5): boolean {
    const maxDistSq = maxDist * maxDist;
    for (const fire of this.engine.getFires()) {
      const dx = fire.x - x;
      const dz = fire.z - z;
      if (dx * dx + dz * dz <= maxDistSq) {
        return true;
      }
    }
    return false;
  }

  private resolveCachedLocalContact(
    targetNodeId: string | null,
    actorPos: { x: number; y: number; z: number },
    actionType: CharacterActionType,
    heatSourceKind: 'cooking_range' | 'campfire' | null,
  ): CachedContactResult | null {
    if (!targetNodeId) {
      return null;
    }

    const qx = Math.round(actorPos.x * 20);
    const qz = Math.round(actorPos.z * 20);
    if (
      this.cachedContactKey === targetNodeId &&
      this.cachedContactQx === qx &&
      this.cachedContactQz === qz &&
      this.cachedContactAction === actionType
    ) {
      return this.cachedContactResult;
    }

    this.cachedContactKey = targetNodeId;
    this.cachedContactQx = qx;
    this.cachedContactQz = qz;
    this.cachedContactAction = actionType;

    if (actionType === 'cooking' && heatSourceKind === 'campfire') {
      const fire = this.engine.getFires().find((f) => f.id === targetNodeId);
      const node = fire ? null : this.world.getNodeById(targetNodeId);
      const fx = fire ? fire.x : node?.position.x;
      const fz = fire ? fire.z : node?.position.z;
      if (fx !== undefined && fz !== undefined) {
        const fy = this.world.getTerrainHeight(fx, fz) + 0.477;
        this.cachedContactPoint.set(fx, fy, fz);
        this.cachedContactNormal.set(0, 1, 0);
        this.cachedContactResult = {
          point: this.cachedContactPoint,
          normal: this.cachedContactNormal,
        };
        return this.cachedContactResult;
      }
    }

    let preferredY: number | undefined;
    if (actionType === 'woodcutting') {
      preferredY = actorPos.y + 0.97;
    } else if (actionType === 'mining') {
      preferredY = actorPos.y + 0.6;
    }

    this.tempActorPos.set(actorPos.x, actorPos.y, actorPos.z);
    const hit = this.world.resolveSkillContactPoint(
      targetNodeId,
      this.tempActorPos,
      preferredY,
    );
    if (hit) {
      this.cachedContactPoint.copy(hit.point);
      this.cachedContactNormal.copy(hit.normal);
      this.cachedContactResult = {
        point: this.cachedContactPoint,
        normal: this.cachedContactNormal,
      };
    } else {
      this.cachedContactResult = null;
    }
    return this.cachedContactResult;
  }

  private capturePreStepActionSnapshot(): void {
    const state = this.engine.getState();
    const action = state.activeAction;
    const actionType = action.type as CharacterActionType;
    const targetNodeId = action.targetNodeId ?? null;
    const targetNode = targetNodeId ? this.world.getNodeById(targetNodeId) : null;
    const nodeKind = targetNode?.kind ?? null;
    const heatSourceKind = resolveHeatSourceKind(actionType, targetNodeId, nodeKind);

    this.preStepSnapshot.actionType = actionType;
    this.preStepSnapshot.startedAt = action.startedAt;
    this.preStepSnapshot.targetNodeId = targetNodeId;
    this.preStepSnapshot.targetItem = action.targetItem ?? null;
    this.preStepSnapshot.heldTool = state.loadout.heldTool;
    this.preStepSnapshot.nodeKind = nodeKind;
    this.preStepSnapshot.heatSourceKind = heatSourceKind;

    if (targetNodeId && isSkillId(actionType)) {
      const contact = this.resolveCachedLocalContact(
        targetNodeId,
        state.position,
        actionType,
        heatSourceKind,
      );
      if (contact) {
        this.preStepContactPoint.copy(contact.point);
        this.preStepContactNormal.copy(contact.normal);
        this.preStepSnapshot.contactPoint = this.preStepContactPoint;
        this.preStepSnapshot.contactNormal = this.preStepContactNormal;
      } else {
        this.preStepSnapshot.contactPoint = null;
        this.preStepSnapshot.contactNormal = null;
      }
    } else {
      this.preStepSnapshot.contactPoint = null;
      this.preStepSnapshot.contactNormal = null;
    }
  }

  private resolveCookingSteamPosition(state: PlayerState): THREE.Vector3 {
    if (
      this.preStepSnapshot.actionType === 'cooking' &&
      this.preStepSnapshot.contactPoint
    ) {
      return this.tempCookingSteamPos.copy(this.preStepSnapshot.contactPoint);
    }

    const targetNodeId =
      state.activeAction.targetNodeId ?? this.preStepSnapshot.targetNodeId;
    if (targetNodeId) {
      const node = this.world.getNodeById(targetNodeId);
      const heatSourceKind = resolveHeatSourceKind(
        'cooking',
        targetNodeId,
        node?.kind ?? this.preStepSnapshot.nodeKind,
      );
      const contact = this.resolveCachedLocalContact(
        targetNodeId,
        state.position,
        'cooking',
        heatSourceKind,
      );
      if (contact) {
        return this.tempCookingSteamPos.copy(contact.point);
      }
    }

    const forwardX = Math.sin(state.position.rotationY) * 0.85;
    const forwardZ = Math.cos(state.position.rotationY) * 0.85;
    return this.tempCookingSteamPos.set(
      state.position.x + forwardX,
      state.position.y + 0.477,
      state.position.z + forwardZ,
    );
  }

  private findNearestNodeForRemoteSkill(
    skill: SkillId,
    x: number,
    z: number,
    nodes: readonly WorldInteractableNode[],
  ): WorldInteractableNode | null {
    let best: WorldInteractableNode | null = null;
    let bestDistSq = 4.5 * 4.5;

    for (const node of nodes) {
      let matches = false;
      switch (skill) {
        case 'woodcutting':
          matches = node.kind.endsWith('_tree');
          break;
        case 'mining':
          matches = node.kind.endsWith('_rock');
          break;
        case 'fishing':
          matches = node.kind.startsWith('fishing_spot_');
          break;
        case 'cooking':
          matches = node.kind === 'campfire' || node.kind === 'cooking_range';
          break;
        case 'firemaking':
          matches = node.kind === 'campfire';
          break;
      }
      if (!matches) continue;

      const dx = node.position.x - x;
      const dz = node.position.z - z;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = node;
      }
    }

    return best;
  }

  private handleLocalSkillMarkerEvents(
    frameResult: SkillAnimationFrameResult,
    actionType: CharacterActionType,
    nodeKind: WorldInteractableKind | null,
    contact: CachedContactResult | null,
    waterSurfaceY: number,
    state: PlayerState,
  ): void {
    const events = frameResult.triggeredEvents;
    if (events.length === 0) return;

    const fallbackPos = this.tempFallbackContactPos.set(
      state.position.x,
      state.position.y + 0.9,
      state.position.z,
    );
    const surfacePos = contact?.point ?? frameResult.contactWorldPos ?? fallbackPos;
    const surfaceNormal = contact?.normal ?? undefined;
    const toolPos = frameResult.contactWorldPos ?? contact?.point ?? fallbackPos;
    const waterSrc = toolPos;
    const waterPos = this.tempWaterContactPos.set(
      waterSrc.x,
      waterSurfaceY,
      waterSrc.z,
    );
    const resolvedNodeKind = nodeKind ?? undefined;

    for (const marker of events) {
      switch (marker) {
        case 'corte':
          this.world.spawnContactEffect('wood_chips', surfacePos, {
            normal: surfaceNormal,
            nodeKind: resolvedNodeKind,
            floorY: state.position.y,
          });
          this.sound.playSkillTick('woodcutting', false, resolvedNodeKind);
          break;
        case 'pedra':
          this.world.spawnContactEffect('ore_sparks', surfacePos, {
            normal: surfaceNormal,
            nodeKind: resolvedNodeKind,
            floorY: state.position.y,
          });
          this.sound.playSkillTick('mining', false, resolvedNodeKind);
          break;
        case 'ligar':
          this.world.spawnContactEffect('cutter_sparks', surfacePos, {
            normal: surfaceNormal,
            nodeKind: resolvedNodeKind,
            floorY: state.position.y,
          });
          if (actionType === 'woodcutting' || actionType === 'mining') {
            this.sound.playSkillTick(actionType, false, resolvedNodeKind);
          }
          break;
        case 'meio':
          this.world.spawnContactEffect('cutter_sparks', surfacePos, {
            normal: surfaceNormal,
            nodeKind: resolvedNodeKind,
            floorY: state.position.y,
          });
          break;
        case 'entrada':
        case 'imersao':
        case 'perfurar':
          this.world.spawnWaterRipple(waterPos);
          this.sound.playSkillTick('fishing', false, resolvedNodeKind);
          break;
        case 'boia':
          this.world.spawnWaterRipple(waterPos, {
            minRadius: 0.05,
            maxRadius: 0.2,
            durationSec: 0.36,
          });
          this.sound.playSkillTick('fishing', false, resolvedNodeKind);
          break;
        case 'escorrer':
        case 'drenar':
        case 'retirar':
          this.world.spawnContactEffect('water_droplets', waterPos, {
            floorY: waterSurfaceY,
            count: 4,
          });
          break;
        case 'risco_1':
        case 'risco_2':
          this.world.spawnContactEffect('flint_sparks', toolPos, {
            floorY: state.position.y,
            count: 4,
          });
          this.sound.playSkillTick('firemaking', false, resolvedNodeKind);
          break;
        case 'pousar':
          this.localCookedReady = false;
          break;
        case 'assentar':
          this.localCookedReady = false;
          this.world.spawnContactEffect('cooking_steam', surfacePos, {
            floorY: surfacePos.y,
            count: 3,
          });
          break;
      }
    }
  }

  private processEngineEvents(events: EngineEvent[]): void {
    if (events.length === 0) return;

    let shouldPersist = false;
    let shouldSyncFires = false;
    const state = this.engine.getState();
    const playerPos = state.position;
    const activeTargetNodeId = state.activeAction.targetNodeId;
    const targetNode = activeTargetNodeId
      ? this.world.getNodeById(activeTargetNodeId)
      : null;
    const effectiveNodeKind =
      targetNode?.kind ?? this.preStepSnapshot.nodeKind ?? undefined;

    for (const ev of events) {
      switch (ev.type) {
        case 'xp_gained':
          this.hud.pushXpDrop(ev.skill, ev.amount);
          this.recordRateSample('xp', ev.amount);
          this.world.spawnFloatingPopup(
            { x: playerPos.x, y: playerPos.y + 2.1, z: playerPos.z },
            `+${Math.round(ev.amount)} XP`,
            'xp',
          );
          shouldPersist = true;
          break;
        case 'level_up':
          this.hud.showLevelUp(ev.skill, ev.newLevel);
          this.sound.playLevelUp();
          this.world.spawnLevelUpBurst(this.engine.getState().position);
          this.hud.addGameMessage(
            `Congratulations! You advanced a ${SKILL_BADGE_LABELS[ev.skill]} level! You are now level ${ev.newLevel}.`,
            'success',
          );
          shouldPersist = true;
          break;
        case 'item_acquired':
          if (
            ev.skill === 'woodcutting' ||
            ev.skill === 'mining' ||
            ev.skill === 'fishing'
          ) {
            this.sound.playSkillTick(ev.skill, true, effectiveNodeKind);
          }
          shouldPersist = true;
          break;
        case 'item_consumed':
          shouldPersist = true;
          break;
        case 'fire_lit':
          this.sound.playFireLit();
          this.world.spawnSkillEffect('firemaking', {
            x: ev.fire.x,
            y: this.world.getTerrainHeight(ev.fire.x, ev.fire.z),
            z: ev.fire.z,
          });
          this.network?.sendLightFire(ev.fire.x, ev.fire.z);
          shouldSyncFires = true;
          shouldPersist = true;
          break;
        case 'fire_expired':
          shouldSyncFires = true;
          break;
        case 'fish_cooked': {
          this.sound.playCookingSizzle();
          const steamPos = this.resolveCookingSteamPosition(state);
          this.world.spawnContactEffect('cooking_steam', steamPos, {
            floorY: steamPos.y,
            count: 5,
          });
          this.localCookedReady = true;
          this.localCookedReadyUntilMs = Date.now() + COOKED_READY_WINDOW_MS;
          shouldPersist = true;
          break;
        }
        case 'skill_sound_tick':
          if (!CLIP_DRIVEN_SKILLS.has(ev.skill)) {
            this.sound.playSkillTick(ev.skill, false, effectiveNodeKind);
          }
          break;
        case 'game_message': {
          const tone =
            ev.category === 'warning'
              ? 'warning'
              : ev.category === 'level_up'
                ? 'success'
                : 'normal';
          this.hud.addGameMessage(ev.text, tone);
          break;
        }
      }
    }

    if (shouldSyncFires) {
      this.world.syncFires(this.engine.getFires());
      this.engine.setNodes(this.world.getInteractableNodes());
    }

    this.hud.updatePlayerState(this.engine.getState());
    if (shouldPersist) {
      this.scheduleSave();
    }
  }

  private readonly tick = (frameTime: number): void => {
    if (this.isDisposed) return;

    if (this.checkIdle()) {
      this.rafId = window.requestAnimationFrame(this.tick);
      return;
    }
    const dtSec = Math.min(
      0.1,
      Math.max(0.001, (frameTime - this.lastFrameTime) / 1000),
    );
    this.lastFrameTime = frameTime;
    this.elapsedSec += dtSec;

    const now = Date.now();
    this.lastEngineTickMs = now;

    // WASD movement overrides click-to-walk smoothly
    if (
      !this.creator.isOpen() &&
      !this.authModal.isOpen() &&
      !this.shopModal.isOpen()
    ) {
      const move = this.world.getMovementInput();
      if (move.dx !== 0 || move.dz !== 0) {
        const state = this.engine.getState();
        const speed = 5.4;
        const nextX = state.position.x + move.dx * speed * dtSec;
        const nextZ = state.position.z + move.dz * speed * dtSec;
        if (this.world.isWalkable(nextX, nextZ)) {
          this.engine.stopAction(now);
          state.position.x = nextX;
          state.position.z = nextZ;
          state.position.rotationY = Math.atan2(move.dx, move.dz);
          state.activeAction = {
            type: 'walking',
            startedAt: now,
            elapsedSkillMs: 0,
          };
        }
      }
    }

    this.capturePreStepActionSnapshot();
    this.lastEngineTickMs = now;
    const events = this.engine.step(dtSec * 1000, now);
    this.processEngineEvents(events);

    const state = this.engine.getState();
    const clamped = this.world.clampToWalkable(state.position.x, state.position.z);
    state.position.x = clamped.x;
    state.position.z = clamped.z;
    state.position.y = this.world.getTerrainHeight(clamped.x, clamped.z);

    this.localAvatar.group.position.set(
      state.position.x,
      state.position.y,
      state.position.z,
    );
    this.localAvatar.group.rotation.y = state.position.rotationY;

    const actionType = state.activeAction.type as CharacterActionType;
    const isAfkCatchup = this.pendingAfkCatchup;
    this.pendingAfkCatchup = false;

    if (actionType !== 'cooking') {
      this.localCookedReady = false;
      this.lastCookingStartedAt = 0;
    } else if (state.activeAction.startedAt !== this.lastCookingStartedAt) {
      this.lastCookingStartedAt = state.activeAction.startedAt;
      this.localCookedReady = false;
    } else if (this.localCookedReady && now >= this.localCookedReadyUntilMs) {
      this.localCookedReady = false;
    }

    const waterSurfaceY = this.world.getWaterSurfaceY();
    const targetNodeId = state.activeAction.targetNodeId ?? null;
    const targetNode = targetNodeId ? this.world.getNodeById(targetNodeId) : null;
    const nodeKind = targetNode?.kind ?? null;
    const heatSourceKind = resolveHeatSourceKind(actionType, targetNodeId, nodeKind);
    const activeTool = state.loadout.heldTool;
    const tickDurationMs = isSkillId(actionType)
      ? getSkillTickDurationMs(actionType, state.skills[actionType].level, activeTool)
      : undefined;
    const contact =
      targetNodeId && isSkillId(actionType)
        ? this.resolveCachedLocalContact(
            targetNodeId,
            state.position,
            actionType,
            heatSourceKind,
          )
        : null;

    let contactOffsetLocal: THREE.Vector3 | null = null;
    if (contact) {
      const clipId = resolveSkillClipId(
        actionType,
        activeTool,
        nodeKind,
        heatSourceKind,
      );
      if (clipId === 'talho' || clipId === 'veio') {
        this.localAvatar.group.updateMatrixWorld(false);
        this.tempLocalContact.copy(contact.point);
        this.localAvatar.group.worldToLocal(this.tempLocalContact);
        this.tempContactOffsetLocal.subVectors(
          this.tempLocalContact,
          IMPACT_REFERENCE_TIPS[clipId],
        );
        if (
          this.tempContactOffsetLocal.lengthSq() >
          MAX_CONTACT_OFFSET_MAGNITUDE * MAX_CONTACT_OFFSET_MAGNITUDE
        ) {
          this.tempContactOffsetLocal.setLength(MAX_CONTACT_OFFSET_MAGNITUDE);
        }
        contactOffsetLocal = this.tempContactOffsetLocal;
      }
    }

    this.localSkillContext.nodeKind = nodeKind;
    this.localSkillContext.heatSourceKind = heatSourceKind;
    this.localSkillContext.startedAt = state.activeAction.startedAt;
    this.localSkillContext.targetNodeId = targetNodeId;
    this.localSkillContext.targetItem = state.activeAction.targetItem ?? null;
    this.localSkillContext.elapsedSkillMs = state.activeAction.elapsedSkillMs;
    this.localSkillContext.tickDurationMs = tickDurationMs;
    this.localSkillContext.isAfkCatchup = isAfkCatchup;
    this.localSkillContext.contactPointWorld = contact?.point ?? null;
    this.localSkillContext.contactOffsetLocal = contactOffsetLocal;
    this.localSkillContext.waterLocalY = waterSurfaceY - state.position.y;
    this.localSkillContext.cookedReady = this.localCookedReady;
    this.localSkillContext.isRenewingFire =
      actionType === 'firemaking'
        ? this.isNearActiveFire(state.position.x, state.position.z, 1.5)
        : false;

    const localFrameResult = this.localAvatar.updateAnimation(
      actionType,
      this.elapsedSec,
      activeTool,
      this.localSkillContext,
    );
    this.handleLocalSkillMarkerEvents(
      localFrameResult,
      actionType,
      nodeKind,
      contact,
      waterSurfaceY,
      state,
    );

    this.world.syncPlayerOverhead(state, this.localStatusText || undefined);

    const interactableNodes = this.world.getInteractableNodes();

    // Update remote players with smooth interpolation & independent skill phase
    const remoteAlpha = 1 - Math.exp(-dtSec / REMOTE_SMOOTH_TAU_SEC);
    for (const entry of this.remotePlayers.values()) {
      const curPos = entry.avatar.group.position;
      curPos.x += (entry.targetPos.x - curPos.x) * remoteAlpha;
      curPos.z += (entry.targetPos.z - curPos.z) * remoteAlpha;
      curPos.y = this.world.getTerrainHeight(curPos.x, curPos.z);

      const rotDiff = Math.atan2(
        Math.sin(entry.targetRotationY - entry.avatar.group.rotation.y),
        Math.cos(entry.targetRotationY - entry.avatar.group.rotation.y),
      );
      entry.avatar.group.rotation.y += rotDiff * remoteAlpha;

      const remoteAction = entry.presence.activeAction.type as CharacterActionType;
      const remoteTool = entry.presence.loadout.heldTool;
      const remoteTargetNodeId = entry.presence.activeAction.targetNodeId ?? null;
      let remoteNode = remoteTargetNodeId
        ? this.world.getNodeById(remoteTargetNodeId)
        : null;
      if (!remoteNode && isSkillId(remoteAction)) {
        remoteNode = this.findNearestNodeForRemoteSkill(
          remoteAction,
          curPos.x,
          curPos.z,
          interactableNodes,
        );
      }
      const remoteNodeKind = remoteNode?.kind ?? null;
      const remoteHeatSourceKind = resolveHeatSourceKind(
        remoteAction,
        remoteTargetNodeId ?? remoteNode?.id ?? null,
        remoteNodeKind,
      );

      if (isSkillId(remoteAction)) {
        entry.localPhaseSec += dtSec;
      }

      this.remoteSkillContext.nodeKind = remoteNodeKind;
      this.remoteSkillContext.heatSourceKind = remoteHeatSourceKind;
      this.remoteSkillContext.startedAt = entry.presence.activeAction.startedAt;
      this.remoteSkillContext.targetNodeId = remoteTargetNodeId;
      this.remoteSkillContext.targetItem =
        entry.presence.activeAction.targetItem ?? null;
      this.remoteSkillContext.elapsedSkillMs = entry.localPhaseSec * 1000;
      this.remoteSkillContext.tickDurationMs = entry.estimatedDurationMs;
      this.remoteSkillContext.isAfkCatchup = false;
      this.remoteSkillContext.contactPointWorld = null;
      this.remoteSkillContext.contactOffsetLocal = null;
      this.remoteSkillContext.waterLocalY = waterSurfaceY - curPos.y;
      this.remoteSkillContext.cookedReady = false;
      this.remoteSkillContext.isRenewingFire =
        remoteAction === 'firemaking'
          ? this.isNearActiveFire(curPos.x, curPos.z, 1.5)
          : false;

      entry.avatar.updateAnimation(
        remoteAction,
        this.elapsedSec,
        remoteTool,
        this.remoteSkillContext,
      );
      this.world.syncPlayerOverhead(entry.presence, entry.presence.statusText);
    }

    // Subtle Cindermaw proximity roar when walking close to the Embercrag overlook
    const cindermawPos = this.world.getCindermawPosition();
    const distToCindermaw = Math.hypot(
      state.position.x - cindermawPos.x,
      state.position.z - cindermawPos.z,
    );
    if (distToCindermaw < 11 && now - this.lastCindermawRoarAt > 18000) {
      this.lastCindermawRoarAt = now;
      this.world.triggerCindermawBreath();
      this.sound.playCindermawRoar();
    }

    // Throttled multiplayer presence sync
    if (this.network && now - this.lastNetworkSyncAt > 120) {
      this.lastNetworkSyncAt = now;
      this.network.sendStateUpdate(
        state.position,
        state.activeAction,
        state.loadout,
        this.localStatusText,
      );
    }

    this.world.setCameraTarget(
      state.position.x,
      state.position.y,
      state.position.z,
      false,
    );
    this.minimap.update({
      playerX: state.position.x,
      playerZ: state.position.z,
      cameraYaw: this.world.getCameraYaw(),
      nodes: interactableNodes,
      remotePlayers: Array.from(this.remotePlayers.values()).map((r) => ({
        x: r.presence.position.x,
        z: r.presence.position.z,
      })),
      activeSkillLabel: state.activeAction.type,
      isMuted: this.sound.isMuted(),
    });
    this.world.update(dtSec);
    this.world.render();

    this.rafId = window.requestAnimationFrame(this.tick);
  };

  private scheduleSave(): void {
    if (this.sessionDisplaced || this.saveTimer !== null) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow();
    }, 350);
  }

  private persistNow(): void {
    void this.persistNowAsync();
  }

  private async persistNowAsync(): Promise<void> {
    if (this.sessionDisplaced || !this.repository.isAuthenticated()) {
      return;
    }
    if (this.inFlightSave) {
      this.saveQueued = true;
      await this.inFlightSave;
      return;
    }

    const rev = ++this.saveRevision;
    const sessionCounter = this.accountSessionCounter;
    this.hud?.updateSaveStatus('saving');

    const savePromise = this.repository
      .savePlayer(this.engine.getState())
      .then(() => {
        if (this.accountSessionCounter !== sessionCounter || this.sessionDisplaced) {
          return;
        }
        this.hud?.updateSaveStatus('saved');
        if (this.hasUnsavedProgress && rev >= this.failedSaveRevision) {
          this.hasUnsavedProgress = false;
          const user = this.repository.getCurrentUser();
          this.hud?.updateAccountStatus(
            user ? `Conta: ${user.username}` : 'Entrar / Login',
            user !== null,
          );
        }
      })
      .catch((err) => {
        if (this.isDisposed || this.accountSessionCounter !== sessionCounter) return;
        if (err instanceof SessionIdleExpiredError) {
          void this.performLogout(true);
          return;
        }
        if (err instanceof SessionRevokedError) {
          this.handleSessionDisplaced(err.message);
          return;
        }
        if (err instanceof StateConflictError) {
          this.hud?.updateSaveStatus('conflict', err.message);
          this.handleSessionDisplaced(err.message);
          return;
        }
        this.failedSaveRevision = Math.max(this.failedSaveRevision, rev);
        this.hasUnsavedProgress = true;
        this.hud?.updateSaveStatus('unsaved');
        const user = this.repository.getCurrentUser();
        if (user) {
          this.hud?.updateAccountStatus(`Conta: ${user.username} · Unsaved`, true);
          const now = Date.now();
          if (now - this.lastSaveWarningAt > 15_000) {
            this.lastSaveWarningAt = now;
            this.hud?.addGameMessage(
              'Warning: could not save account progress. Will retry on next action.',
              'warning',
            );
          }
        }
      })
      .finally(() => {
        if (this.inFlightSave === savePromise) {
          this.inFlightSave = null;
        }
        if (this.saveQueued && !this.sessionDisplaced && !this.isDisposed) {
          this.saveQueued = false;
          void this.persistNowAsync();
        }
      });

    this.inFlightSave = savePromise;
    await savePromise;
  }

  private showUpdateBanner(): void {
    if (this.updateBannerEl) return;

    const banner = document.createElement('div');
    banner.className = 'osrs-update-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');

    const text = document.createElement('span');
    text.className = 'osrs-update-banner-text';
    text.textContent = 'A new version of SM.Old.Lobby is available';

    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'osrs-btn osrs-btn-primary osrs-btn-small';
    reloadBtn.textContent = 'Reload';
    reloadBtn.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiClick();
      reloadBtn.disabled = true;
      void this.persistNowAsync()
        .catch(() => {})
        .finally(() => {
          window.location.reload();
        });
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-update-banner-close';
    closeBtn.setAttribute('aria-label', 'Dismiss update notification');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      this.dismissUpdateBanner();
    });

    banner.append(text, reloadBtn, closeBtn);
    this.uiRoot.appendChild(banner);
    this.updateBannerEl = banner;
  }

  private dismissUpdateBanner(): void {
    if (this.updateBannerEl) {
      this.updateBannerEl.remove();
      this.updateBannerEl = null;
    }
  }

  private flushKeepaliveSave(): void {
    this.idle.persist();
    if (
      this.logoutPending ||
      this.sessionDisplaced ||
      !this.repository.isAuthenticated()
    ) {
      return;
    }
    this.repository.savePlayerKeepalive(this.engine.getState());
  }

  private readonly handleBeforeUnload = (): void => {
    this.flushKeepaliveSave();
  };

  private readonly handlePageHide = (): void => {
    this.flushKeepaliveSave();
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.checkIdle()) return;
    if (document.visibilityState === 'hidden') {
      this.flushKeepaliveSave();
    } else if (document.visibilityState === 'visible') {
      this.pendingAfkCatchup = true;
    }
  };

  public dispose(): void {
    this.isDisposed = true;
    this.idle.stop();
    if (this.pendingActivityFlushTimer !== null) {
      clearTimeout(this.pendingActivityFlushTimer);
      this.pendingActivityFlushTimer = null;
    }
    for (const type of this.inputEvents)
      window.removeEventListener(type, this.trackInput, true);
    this.versionWatcher?.stop();
    this.versionWatcher = null;
    this.dismissUpdateBanner();
    if (this.displacedOverlayEl) {
      this.displacedOverlayEl.remove();
      this.displacedOverlayEl = null;
    }
    if (this.tabChannel) {
      this.tabChannel.close();
      this.tabChannel = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.afkHeartbeatId !== null) {
      window.clearInterval(this.afkHeartbeatId);
      this.afkHeartbeatId = null;
    }
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.flushKeepaliveSave();
    this.network?.disconnect();
    for (const entry of this.remotePlayers.values()) {
      entry.avatar.dispose();
    }
    this.remotePlayers.clear();
    this.localAvatar?.dispose();
    this.authModal?.destroy();
    this.creator?.destroy();
    this.shopModal?.destroy();
    this.minimap?.destroy();
    this.hud?.destroy();
    this.ambient.dispose();
    this.radio.dispose();
    this.sound.dispose();
    this.world?.dispose();
  }
}
