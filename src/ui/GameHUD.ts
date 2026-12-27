import type { AmbientLevels } from '../audio/AmbientSoundscape';
import {
  RADIO_STATIONS,
  type RadioState,
  type RadioStationFilter,
  type RadioTrack,
} from '../audio/ClockSyncedOSRSRadio';
import {
  isCookableFishId,
  isLogItemId,
  type CookableFishId,
} from '../engine/inventory';
import { getGatherSuccessChance, type GatherNodeKind } from '../engine/recipes';
import { RESOURCE_SELL_PRICES, SHOP_ITEMS, formatGp } from '../engine/shopCatalog';
import { getSkillTickDurationMs } from '../engine/xpTable';
import type { TimeOfDayMode } from '../world/atmosphere';
import type { GraphicsQualityMode } from '../world/OakbridgeLobbyWorld';
import {
  EMOTE_LIST,
  type CharacterLoadout,
  type EmoteId,
  type LogItemId,
  type NotedItemStack,
  type PlayerState,
  type ResourceItemId,
  type SaveSyncStatus,
  type SkillId,
} from '../types/contracts';
import {
  RESOURCE_ORDER,
  SKILL_ORDER,
  formatDuration,
  formatOSRSStackCount,
  getAmuletLabel,
  getArmorTrimLabel,
  getBodyTypeLabel,
  getResourceDisplayName,
  getSkillDisplayName,
  getSkillIconSvg,
  getSkillcapeLabel,
  getTabIconSvg,
  getTinderboxSvg,
  getToolLabel,
  renderNotedItemSvg,
  xpForLevel,
} from './icons';

export type HUDTabId = 'inventory' | 'equipment' | 'skills' | 'radio';
export type PomodoroMode = 'focus' | 'break';

export interface PomodoroState {
  mode: PomodoroMode;
  running: boolean;
  remainingSec: number;
}

const POMODORO_FOCUS_SEC = 25 * 60;
const POMODORO_BREAK_SEC = 5 * 60;
const STORAGE_PANEL_COLLAPSED = 'sm-old-lobby:hud:panelCollapsed';
const STORAGE_CHAT_COLLAPSED = 'sm-old-lobby:hud:chatCollapsed';
export const MOBILE_VIEWPORT_BREAKPOINT = 760;
function isCompactHud(): boolean {
  return (
    window.innerWidth <= MOBILE_VIEWPORT_BREAKPOINT ||
    !!window.matchMedia?.('(orientation: landscape) and (max-height: 500px)').matches ||
    !!window.matchMedia?.(
      '(pointer: coarse) and (orientation: landscape) and (max-height: 600px)',
    ).matches
  );
}

function readBoolPref(key: string, fallback = false): boolean {
  try {
    const val = window.localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return fallback;
}

function writeBoolPref(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage access errors
  }
}

export interface ContextMenuOption {
  action: string;
  target?: string;
  targetColor?: string;
  onSelect: () => void;
}

export interface ChatMessage {
  id: string;
  kind: 'game' | 'public' | 'system';
  sender?: string;
  text: string;
  timestamp: number;
  tone?: 'normal' | 'success' | 'warning' | 'danger';
}

export interface GameHUDCallbacks {
  onLightFire: (logId?: LogItemId) => void;
  onCookItem: (itemId: CookableFishId) => void;
  onOpenCharacterCreator: () => void;
  onOpenShop?: () => void;
  onOpenAuth?: () => void;
  onLogoutAccount?: () => void;
  onUnpinGoal?: () => void;
  onSendChat: (text: string) => void;
  onSendEmote?: (emoteId: EmoteId) => void;
  onStatusChange?: (statusText: string) => void;
  onPomodoroComplete?: (finishedMode: PomodoroMode) => void;
  onRadioTogglePlay: () => void;
  onRadioToggleMute: () => void;
  onRadioSelectTrack: (trackIndex: number | null) => void;
  onRadioSelectStation?: (stationId: RadioStationFilter) => void;
  onRadioNextTrack: () => void;
  onRadioPrevTrack: () => void;
  onMusicVolumeChange: (volume: number) => void;
  onSfxVolumeChange: (volume: number) => void;
  onAmbientChange?: (partial: Partial<AmbientLevels>) => void;
  onPreviewLevelUp?: () => void;
  onCycleTimeMode?: () => void;
  onToggleRain?: () => void;
  onCycleGraphicsQuality?: () => void;
  onPlayUiClick?: () => void;
  /** Optional custom icon provider (e.g. from src/character) for noted items */
  getItemIconSvg?: (itemId: ResourceItemId) => string;
}

export interface GameHUDOptions {
  container: HTMLElement;
  callbacks: GameHUDCallbacks;
  playlist?: readonly RadioTrack[];
  initialMusicVolume?: number;
  initialSfxVolume?: number;
  initialAmbientLevels?: AmbientLevels;
  initialTimeMode?: TimeOfDayMode;
  initialIsRaining?: boolean;
  initialGraphicsQuality?: GraphicsQualityMode;
  initialPinnedGoalId?: string | null;
}

/**
 * Minimalist dark-amber glass OSRS × StarCraft II HUD:
 * - Top-left compact Radio & Weather bar + Action Hover Banner
 * - Top-right Focus Bar (Pomodoro 25/5, Status Preset, Zen Mode `Z`, Total XP)
 * - Collapsible Right-side Panel (28-slot Noted Inventory, Gear, Skills, Radio)
 * - Floating Bottom-Center Emote Bar (`1`–`6`)
 * - Collapsible Bottom-Left Lobby Chatbox
 */
export class GameHUD {
  private readonly container: HTMLElement;
  private readonly callbacks: GameHUDCallbacks;
  private readonly playlist: readonly RadioTrack[];

  private rootEl: HTMLDivElement | null = null;
  private hoverBannerEl: HTMLDivElement | null = null;
  private totalXpEl: HTMLElement | null = null;
  private gpPillEl: HTMLButtonElement | null = null;
  private savePillEl: HTMLElement | null = null;
  private xpDropsContainerEl: HTMLDivElement | null = null;
  private levelUpBannerEl: HTMLDivElement | null = null;
  private sidePanelEl: HTMLElement | null = null;
  private chatboxEl: HTMLElement | null = null;
  private mobileChatBtnEl: HTMLButtonElement | null = null;
  private tabContentEl: HTMLDivElement | null = null;
  private tooltipEl: HTMLDivElement | null = null;
  private contextMenuEl: HTMLDivElement | null = null;
  private chatLogEl: HTMLDivElement | null = null;
  private onlineBadgeEl: HTMLElement | null = null;
  private activityBadgeEl: HTMLElement | null = null;
  private accountBtnEl: HTMLButtonElement | null = null;
  private radioMiniTvEl: HTMLDivElement | null = null;
  private zenExitBtnEl: HTMLButtonElement | null = null;
  private topRadioPlayBtnEl: HTMLButtonElement | null = null;
  private topRadioLabelEl: HTMLElement | null = null;
  private topRadioMuteBtnEl: HTMLButtonElement | null = null;
  private topTimeBtnEl: HTMLButtonElement | null = null;
  private topRainBtnEl: HTMLButtonElement | null = null;
  private topTvBtnEl: HTMLButtonElement | null = null;
  private pomodoroTimeEl: HTMLElement | null = null;
  private pomodoroToggleBtnEl: HTMLButtonElement | null = null;
  private pomodoroModeBtnEl: HTMLButtonElement | null = null;
  private statusSelectEl: HTMLSelectElement | null = null;
  private panelToggleBtnEl: HTMLButtonElement | null = null;
  private chatToggleBtnEl: HTMLButtonElement | null = null;
  private chatFilter: 'all' | 'game' | 'public' = 'all';

  private activeTab: HUDTabId = 'inventory';
  private tinderboxArmed = false;
  private zenMode = false;
  private miniTvPinned = false;
  private panelCollapsed = false;
  private chatCollapsed = false;
  private mobileChatOpen = false;
  private pinnedGoalId: string | null = null;
  private xpPerHour = 0;
  private gpPerHour = 0;
  private pomodoroMode: PomodoroMode = 'focus';
  private pomodoroRunning = false;
  private pomodoroRemainingSec = POMODORO_FOCUS_SEC;
  private pomodoroInterval: ReturnType<typeof setInterval> | null = null;

  private playerState: PlayerState | null = null;
  private radioState: RadioState | null = null;
  private musicVolume: number;
  private sfxVolume: number;
  private ambientLevels: AmbientLevels;
  private timeMode: TimeOfDayMode;
  private isRaining: boolean;
  private graphicsQualityMode: GraphicsQualityMode;
  private onlineCount = 1;
  private levelUpTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly boundDocClick: (event: MouseEvent) => void;
  private readonly boundDocKeydown: (event: KeyboardEvent) => void;

  public constructor(options: GameHUDOptions) {
    this.container = options.container;
    this.callbacks = options.callbacks;
    this.playlist = options.playlist ?? [];
    this.musicVolume = options.initialMusicVolume ?? 0.45;
    this.sfxVolume = options.initialSfxVolume ?? 0.65;
    this.ambientLevels = options.initialAmbientLevels
      ? { ...options.initialAmbientLevels }
      : { rain: 0, campfire: 0.18, breeze: 0.12 };
    this.timeMode = options.initialTimeMode ?? 'golden';
    this.isRaining = options.initialIsRaining ?? false;
    this.graphicsQualityMode = options.initialGraphicsQuality ?? 'auto';
    this.pinnedGoalId = options.initialPinnedGoalId ?? null;
    const defaultPanelCollapsed = typeof window !== 'undefined' && isCompactHud();
    this.panelCollapsed = readBoolPref(STORAGE_PANEL_COLLAPSED, defaultPanelCollapsed);
    this.chatCollapsed = readBoolPref(STORAGE_CHAT_COLLAPSED, false);

    this.boundDocClick = (event: MouseEvent) => {
      if (
        this.contextMenuEl &&
        !this.contextMenuEl.hidden &&
        !this.contextMenuEl.contains(event.target as Node)
      ) {
        this.hideContextMenu();
      }
    };
    this.boundDocKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.hideContextMenu();
        if (this.tinderboxArmed) {
          this.setTinderboxArmed(false);
        }
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      if (
        document.querySelector('.osrs-auth-overlay:not([hidden])') ||
        document.querySelector('.osrs-creator-overlay:not([hidden])') ||
        document.querySelector('.osrs-shop-overlay:not([hidden])')
      ) {
        return;
      }

      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        this.toggleZenMode();
        return;
      }

      const emote = EMOTE_LIST.find((item) => item.key === event.key);
      if (emote) {
        this.callbacks.onPlayUiClick?.();
        this.callbacks.onSendEmote?.(emote.id);
      }
    };

    this.mount();
    document.addEventListener('click', this.boundDocClick);
    document.addEventListener('keydown', this.boundDocKeydown);
  }

  public getRadioPlayerContainer(): HTMLElement | null {
    return this.radioMiniTvEl;
  }

  public isZenMode(): boolean {
    return this.zenMode;
  }

  public toggleZenMode(force?: boolean): boolean {
    this.zenMode = force !== undefined ? force : !this.zenMode;
    this.rootEl?.classList.toggle('is-zen-mode', this.zenMode);
    this.container.classList.toggle('is-zen-mode', this.zenMode);
    if (this.zenExitBtnEl) {
      this.zenExitBtnEl.hidden = !this.zenMode;
    }
    this.syncMiniTvVisibility();
    return this.zenMode;
  }

  public togglePanelCollapsed(force?: boolean): boolean {
    this.panelCollapsed = force !== undefined ? force : !this.panelCollapsed;
    writeBoolPref(STORAGE_PANEL_COLLAPSED, this.panelCollapsed);
    if (!this.panelCollapsed && typeof window !== 'undefined' && isCompactHud()) {
      this.mobileChatOpen = false;
    }
    this.syncCollapseState();
    return this.panelCollapsed;
  }

  public isMobileChatOpen(): boolean {
    return this.mobileChatOpen;
  }

  public toggleMobileChat(force?: boolean): boolean {
    this.mobileChatOpen = force !== undefined ? force : !this.mobileChatOpen;
    if (this.mobileChatOpen) {
      this.panelCollapsed = true;
      this.chatCollapsed = false;
    }
    this.syncCollapseState();
    return this.mobileChatOpen;
  }

  public setPinnedGoal(itemId: string | null): void {
    this.pinnedGoalId = itemId;
    if (this.activeTab === 'skills') {
      this.renderActiveTab();
    }
  }

  public updateRates(xpPerHour: number, gpPerHour: number): void {
    this.xpPerHour = Math.max(0, xpPerHour);
    this.gpPerHour = Math.max(0, gpPerHour);
    if (this.activeTab === 'skills') {
      this.renderActiveTab();
    }
  }

  public toggleChatCollapsed(force?: boolean): boolean {
    this.chatCollapsed = force !== undefined ? force : !this.chatCollapsed;
    writeBoolPref(STORAGE_CHAT_COLLAPSED, this.chatCollapsed);
    this.syncCollapseState();
    return this.chatCollapsed;
  }

  public getPomodoroState(): PomodoroState {
    return {
      mode: this.pomodoroMode,
      running: this.pomodoroRunning,
      remainingSec: this.pomodoroRemainingSec,
    };
  }

  public updateAtmosphereState(timeMode: TimeOfDayMode, isRaining: boolean): void {
    this.timeMode = timeMode;
    this.isRaining = isRaining;
    this.syncTopControls();
    if (this.activeTab === 'radio') {
      this.renderActiveTab();
    }
  }

  public updateGraphicsQuality(mode: GraphicsQualityMode): void {
    this.graphicsQualityMode = mode;
    if (this.activeTab === 'radio') {
      this.renderActiveTab();
    }
  }

  public updateAmbientLevels(levels: AmbientLevels): void {
    this.ambientLevels = { ...levels };
    if (this.activeTab === 'radio') {
      this.renderActiveTab();
    }
  }

  public updatePlayerState(state: PlayerState): void {
    this.playerState = state;
    this.updateTotalXpDisplay();
    this.updateActivityBadge();
    if (
      this.activeTab === 'inventory' ||
      this.activeTab === 'equipment' ||
      this.activeTab === 'skills'
    ) {
      this.renderActiveTab();
    }
  }

  public updateRadioState(state: RadioState): void {
    this.radioState = state;
    this.musicVolume = state.volume;
    this.syncTopControls();
    this.syncMiniTvVisibility();
    if (this.activeTab === 'radio') {
      this.renderActiveTab();
    }
  }

  public updateOnlineCount(count: number): void {
    this.onlineCount = Math.max(1, Math.floor(count));
    if (this.onlineBadgeEl) {
      this.onlineBadgeEl.textContent = `Online: ${this.onlineCount}`;
    }
  }

  public updateAccountStatus(label: string, isAuthenticated: boolean): void {
    if (!this.accountBtnEl) return;
    const exit = this.rootEl?.querySelector<HTMLButtonElement>(
      '[data-action="exit-session"]',
    );
    if (exit) exit.hidden = !isAuthenticated;
    this.accountBtnEl.textContent = label;
    this.accountBtnEl.classList.toggle('is-authenticated', isAuthenticated);
  }

  public updateSaveStatus(status: SaveSyncStatus, detail?: string): void {
    if (!this.savePillEl) return;
    this.savePillEl.classList.remove(
      'is-saved',
      'is-saving',
      'is-unsaved',
      'is-conflict',
    );
    this.savePillEl.classList.add(`is-${status}`);
    const iconEl = this.savePillEl.querySelector('.osrs-save-icon');
    const textEl = this.savePillEl.querySelector('.osrs-save-text');
    const config: Record<
      SaveSyncStatus,
      { icon: string; text: string; title: string }
    > = {
      saved: {
        icon: '✓',
        text: 'Salvo',
        title: 'Progresso salvo na nuvem',
      },
      saving: {
        icon: '⟳',
        text: 'Salvando...',
        title: 'Salvando progresso na nuvem...',
      },
      unsaved: {
        icon: '⚠',
        text: 'Offline',
        title: 'Falha ao salvar — tentando novamente',
      },
      conflict: {
        icon: '✕',
        text: 'Sessão',
        title: 'Conta aberta em outro dispositivo ou conflito de sessão',
      },
    };
    const next = config[status];
    if (iconEl) iconEl.textContent = next.icon;
    if (textEl) textEl.textContent = next.text;
    this.savePillEl.title = detail || next.title;
  }

  public setActiveTab(tab: HUDTabId): void {
    if (this.activeTab !== tab) {
      this.activeTab = tab;
      this.hideTooltip();
    }
    if (this.panelCollapsed) {
      this.panelCollapsed = false;
      writeBoolPref(STORAGE_PANEL_COLLAPSED, false);
      if (typeof window !== 'undefined' && isCompactHud()) {
        this.mobileChatOpen = false;
      }
      this.syncCollapseState();
    }
    this.syncTabButtons();
    this.renderActiveTab();
  }

  public getActiveTab(): HUDTabId {
    return this.activeTab;
  }

  public isTinderboxArmed(): boolean {
    return this.tinderboxArmed;
  }

  public setTinderboxArmed(armed: boolean): void {
    this.tinderboxArmed = armed;
    if (armed) {
      this.setHoverAction('Use', 'Tinderbox ->', '#ff981f');
    } else {
      this.setHoverAction(null);
    }
    if (this.activeTab === 'inventory') {
      this.renderActiveTab();
    }
  }

  /** Top-left classic Classic / classic skilling HUD hover action banner */
  public setHoverAction(
    actionText: string | null,
    targetName?: string,
    targetColor = '#00ffff',
  ): void {
    if (!this.hoverBannerEl) return;
    if (!actionText) {
      if (this.tinderboxArmed) {
        this.hoverBannerEl.hidden = false;
        this.hoverBannerEl.innerHTML = `<span class="osrs-hover-action">Use</span> <span style="color:#ff981f;">Tinderbox -&gt;</span>`;
        return;
      }
      this.hoverBannerEl.hidden = true;
      this.hoverBannerEl.innerHTML = '';
      return;
    }
    this.hoverBannerEl.hidden = false;
    const safeAction = this.escapeHtml(actionText);
    const safeTarget = targetName
      ? ` <span style="color:${this.escapeHtml(targetColor)};">${this.escapeHtml(targetName)}</span>`
      : '';
    this.hoverBannerEl.innerHTML = `<span class="osrs-hover-action">${safeAction}</span>${safeTarget}`;
  }

  /** classic skilling HUD-style floating XP drop in top-right */
  public pushXpDrop(skill: SkillId, amount: number): void {
    if (!this.xpDropsContainerEl || amount <= 0) return;

    const drop = document.createElement('div');
    drop.className = 'osrs-xp-drop';
    drop.dataset.skill = skill;
    drop.innerHTML = `
      <span class="osrs-xp-drop-icon">${getSkillIconSvg(skill, 18)}</span>
      <span class="osrs-xp-drop-value">+${Math.round(amount).toLocaleString('en-US')}</span>
    `;
    this.xpDropsContainerEl.appendChild(drop);

    setTimeout(() => {
      if (drop.parentElement) {
        drop.parentElement.removeChild(drop);
      }
    }, 2200);
  }

  /** Celebratory OSRS Level-Up Banner */
  public showLevelUp(skill: SkillId, newLevel: number): void {
    if (!this.levelUpBannerEl) return;
    const skillName = getSkillDisplayName(skill);
    this.levelUpBannerEl.hidden = false;
    this.levelUpBannerEl.innerHTML = `
      <div class="osrs-levelup-inner">
        <span class="osrs-levelup-icon">${getSkillIconSvg(skill, 28)}</span>
        <div class="osrs-levelup-text">
          <strong style="color:#ff981f;">Congratulations, you just advanced a ${this.escapeHtml(skillName)} level!</strong>
          <span>Your ${this.escapeHtml(skillName)} level is now <strong>${newLevel}</strong>.</span>
        </div>
        <button type="button" class="osrs-levelup-close" aria-label="Dismiss level up">✕</button>
      </div>
    `;
    const closeBtn = this.levelUpBannerEl.querySelector('.osrs-levelup-close');
    closeBtn?.addEventListener('click', () => {
      if (this.levelUpBannerEl) {
        this.levelUpBannerEl.hidden = true;
      }
    });

    if (this.levelUpTimer !== null) {
      clearTimeout(this.levelUpTimer);
    }
    this.levelUpTimer = setTimeout(() => {
      if (this.levelUpBannerEl) {
        this.levelUpBannerEl.hidden = true;
      }
    }, 5500);
  }

  /** Classic OSRS Right-Click Context Menu ("Choose Option") */
  public showContextMenu(x: number, y: number, options: ContextMenuOption[]): void {
    if (!this.contextMenuEl) return;

    const listEl = this.contextMenuEl.querySelector('.osrs-context-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const fullOptions: ContextMenuOption[] = [
      ...options,
      {
        action: 'Cancel',
        onSelect: () => {
          this.hideContextMenu();
        },
      },
    ];

    for (const opt of fullOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'osrs-context-item';
      const targetHtml = opt.target
        ? ` <span style="color:${this.escapeHtml(opt.targetColor ?? '#00ffff')};">${this.escapeHtml(opt.target)}</span>`
        : '';
      btn.innerHTML = `<span>${this.escapeHtml(opt.action)}</span>${targetHtml}`;
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        this.callbacks.onPlayUiClick?.();
        this.hideContextMenu();
        opt.onSelect();
      });
      listEl.appendChild(btn);
    }

    const maxX =
      typeof window !== 'undefined' ? Math.max(8, window.innerWidth - 200) : x;
    const maxY =
      typeof window !== 'undefined' ? Math.max(8, window.innerHeight - 240) : y;
    this.contextMenuEl.style.left = `${Math.min(Math.max(8, x), maxX)}px`;
    this.contextMenuEl.style.top = `${Math.min(Math.max(8, y), maxY)}px`;
    this.contextMenuEl.hidden = false;
  }

  public hideContextMenu(): void {
    if (this.contextMenuEl) {
      this.contextMenuEl.hidden = true;
    }
  }

  public addGameMessage(
    text: string,
    tone: 'normal' | 'success' | 'warning' | 'danger' = 'normal',
  ): void {
    this.appendChatLine({
      id: `game-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'game',
      text,
      timestamp: Date.now(),
      tone,
    });
  }

  public addChatMessage(sender: string, text: string): void {
    this.appendChatLine({
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'public',
      sender,
      text,
      timestamp: Date.now(),
    });
  }

  public destroy(): void {
    document.removeEventListener('click', this.boundDocClick);
    document.removeEventListener('keydown', this.boundDocKeydown);
    if (this.levelUpTimer !== null) {
      clearTimeout(this.levelUpTimer);
    }
    this.stopPomodoroTimer();
    this.container.classList.remove('is-zen-mode');
    if (this.rootEl && this.rootEl.parentElement) {
      this.rootEl.parentElement.removeChild(this.rootEl);
    }
    this.rootEl = null;
  }

  private mount(): void {
    const root = document.createElement('div');
    root.className = 'osrs-hud-root';

    const emoteButtonsHtml = EMOTE_LIST.map(
      (emote) => `
        <button type="button" class="osrs-emote-btn" data-emote="${emote.id}" title="${this.escapeHtml(emote.label)} (${emote.key})">
          <span class="osrs-emote-key">${emote.key}</span>
          <span class="osrs-emote-emoji">${emote.emoji}</span>
        </button>
      `,
    ).join('');

    root.innerHTML = `
      <div class="osrs-top-bar-left" data-role="top-bar-left" aria-label="Radio and Weather Controls">
        <button type="button" class="osrs-pill-btn" data-top-radio="play" title="Play / Pause Radio">▶</button>
        <span class="osrs-top-radio-label" data-role="top-radio-label">Lofi Lobby</span>
        <button type="button" class="osrs-pill-btn" data-top-radio="mute" title="Mute / Unmute">🔊</button>
        <span class="osrs-bar-divider" aria-hidden="true"></span>
        <button type="button" class="osrs-pill-btn" data-top-atmo="time" title="Ciclo Dia / Noite">🌅</button>
        <button type="button" class="osrs-pill-btn" data-top-atmo="rain" title="Chuva On / Off">☀</button>
        <button type="button" class="osrs-pill-btn" data-top-radio="tv" title="Mini-TV YouTube">TV</button>
      </div>

      <div class="osrs-hover-banner" data-testid="hover-action-banner" hidden></div>

      <div class="osrs-xp-tracker">
        <div class="osrs-focus-bar" data-role="focus-bar" aria-label="Focus and Status Bar">
          <div class="osrs-pomodoro-pill" data-role="pomodoro-widget">
            <button type="button" class="osrs-pill-btn osrs-pomo-mode-btn" data-pomodoro="mode" title="Alternar Foco / Pausa">Foco</button>
            <strong class="osrs-pomo-time" data-role="pomodoro-time">25:00</strong>
            <button type="button" class="osrs-pill-btn" data-pomodoro="toggle" title="Iniciar / Pausar Pomodoro">▶</button>
            <button type="button" class="osrs-pill-btn" data-pomodoro="reset" title="Reiniciar Pomodoro">↺</button>
          </div>
          <select class="osrs-status-select" data-role="status-select" aria-label="Status">
            <option value="">Livre</option>
            <option value="Codando">Codando</option>
            <option value="Estudando">Estudando</option>
            <option value="Café">Café</option>
            <option value="AFK">AFK</option>
          </select>
          <button type="button" class="osrs-pill-btn osrs-zen-btn" data-action="toggle-zen" title="Modo Zen (Z)">Zen</button>
          <button type="button" class="osrs-pill-btn exit-session" data-action="exit-session" aria-label="Sair da conta" hidden>Sair</button>
          <button type="button" class="osrs-gp-pill" data-role="gp-pill" title="Abrir Loja de Gideon">🪙 0 GP</button>
          <div class="osrs-total-xp-pill">
            <span class="osrs-total-xp-label">Total XP</span>
            <strong class="osrs-total-xp-val" data-role="total-xp">0</strong>
          </div>
          <span class="osrs-save-pill is-saved" data-role="save-pill" title="Progresso salvo na nuvem">
            <span class="osrs-save-icon" aria-hidden="true">✓</span>
            <span class="osrs-save-text">Salvo</span>
          </span>
        </div>
        <div class="osrs-xp-drops" data-role="xp-drops"></div>
      </div>

      <button type="button" class="osrs-zen-exit-pill" data-action="exit-zen" hidden>Sair do Zen (Z)</button>

      <div class="osrs-levelup-banner" data-testid="levelup-banner" hidden></div>

      <aside class="osrs-stone-panel" aria-label="Old Lobby Side Panel">
        <nav class="osrs-tab-bar" role="tablist">
          <button type="button" class="osrs-tab-btn" role="tab" data-tab="inventory" title="Inventory">
            ${getTabIconSvg('inventory')}
            <span>Bag</span>
          </button>
          <button type="button" class="osrs-tab-btn" role="tab" data-tab="equipment" title="Worn Equipment">
            ${getTabIconSvg('equipment')}
            <span>Gear</span>
          </button>
          <button type="button" class="osrs-tab-btn" role="tab" data-tab="skills" title="Skills">
            ${getTabIconSvg('skills')}
            <span>Skills</span>
          </button>
          <button type="button" class="osrs-tab-btn" role="tab" data-tab="radio" title="Old Lobby Lofi Radio">
            ${getTabIconSvg('radio')}
            <span>Radio</span>
          </button>
          <button type="button" class="osrs-collapse-btn" data-action="toggle-panel" aria-label="Minimizar painel" title="Minimizar / Expandir">▾</button>
        </nav>
        <div class="osrs-tab-content" data-role="tab-content"></div>
      </aside>

      <div class="osrs-radio-tv" data-role="radio-mini-tv" aria-label="YouTube Radio Player"></div>

      <button type="button" class="osrs-mobile-chat-btn" data-action="toggle-mobile-chat" aria-label="Abrir chat e emotes" aria-expanded="false" title="Chat e Emotes">💬</button>

      <div class="osrs-emote-bar" data-role="emote-bar" role="group" aria-label="Emotes">
        ${emoteButtonsHtml}
      </div>

      <section class="osrs-chatbox" aria-label="Old Lobby Chatbox">
        <div class="osrs-chat-header">
          <span class="osrs-chat-title">Oakbridge Lobby Chat</span>
          <div class="osrs-chat-badges">
            <button type="button" class="osrs-account-pill" data-role="account-pill">Entrar / Login</button>
            <span class="osrs-activity-badge" data-role="activity-badge">Idle</span>
            <span class="osrs-online-badge" data-role="online-badge">Online: 1</span>
            <button type="button" class="osrs-collapse-btn" data-action="toggle-chat" aria-label="Minimizar chat" title="Minimizar / Expandir">▾</button>
          </div>
        </div>
        <div class="osrs-chat-body" data-role="chat-body">
          <div class="osrs-chat-log" data-role="chat-log" aria-live="polite"></div>
          <form class="osrs-chat-form" data-role="chat-form">
            <input
              type="text"
              class="osrs-chat-input"
              data-role="chat-input"
              maxlength="120"
              placeholder="Press Enter to chat (yellow overhead text)..."
              autocomplete="off"
            />
            <button type="submit" class="osrs-btn osrs-btn-small">Send</button>
          </form>
          <div class="osrs-chat-filters" role="tablist" aria-label="Chat Filters">
            <button type="button" class="osrs-chat-filter-btn is-active" data-chat-filter="all">All</button>
            <button type="button" class="osrs-chat-filter-btn" data-chat-filter="game">Game</button>
            <button type="button" class="osrs-chat-filter-btn" data-chat-filter="public">Public</button>
          </div>
        </div>
      </section>

      <div class="osrs-item-tooltip" data-testid="osrs-tooltip" role="tooltip" hidden></div>

      <div class="osrs-context-menu" data-testid="osrs-context-menu" hidden>
        <div class="osrs-context-title">Choose Option</div>
        <div class="osrs-context-list"></div>
      </div>
    `;

    this.rootEl = root;
    this.hoverBannerEl = root.querySelector('.osrs-hover-banner');
    this.totalXpEl = root.querySelector('[data-role="total-xp"]');
    this.gpPillEl = root.querySelector('[data-role="gp-pill"]');
    this.savePillEl = root.querySelector('[data-role="save-pill"]');
    this.xpDropsContainerEl = root.querySelector('[data-role="xp-drops"]');
    this.gpPillEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onOpenShop?.();
    });
    this.levelUpBannerEl = root.querySelector('.osrs-levelup-banner');
    this.sidePanelEl = root.querySelector('.osrs-stone-panel');
    this.chatboxEl = root.querySelector('.osrs-chatbox');
    this.tabContentEl = root.querySelector('[data-role="tab-content"]');
    this.radioMiniTvEl = root.querySelector('[data-role="radio-mini-tv"]');
    this.tooltipEl = root.querySelector('.osrs-item-tooltip');
    this.contextMenuEl = root.querySelector('.osrs-context-menu');
    this.chatLogEl = root.querySelector('[data-role="chat-log"]');
    this.onlineBadgeEl = root.querySelector('[data-role="online-badge"]');
    this.activityBadgeEl = root.querySelector('[data-role="activity-badge"]');
    this.accountBtnEl = root.querySelector('[data-role="account-pill"]');
    this.zenExitBtnEl = root.querySelector('[data-action="exit-zen"]');
    this.topRadioPlayBtnEl = root.querySelector('[data-top-radio="play"]');
    this.topRadioLabelEl = root.querySelector('[data-role="top-radio-label"]');
    this.topRadioMuteBtnEl = root.querySelector('[data-top-radio="mute"]');
    this.topTimeBtnEl = root.querySelector('[data-top-atmo="time"]');
    this.topRainBtnEl = root.querySelector('[data-top-atmo="rain"]');
    this.topTvBtnEl = root.querySelector('[data-top-radio="tv"]');
    this.pomodoroTimeEl = root.querySelector('[data-role="pomodoro-time"]');
    this.pomodoroToggleBtnEl = root.querySelector('[data-pomodoro="toggle"]');
    this.pomodoroModeBtnEl = root.querySelector('[data-pomodoro="mode"]');
    this.statusSelectEl = root.querySelector('[data-role="status-select"]');
    this.panelToggleBtnEl = root.querySelector('[data-action="toggle-panel"]');
    this.chatToggleBtnEl = root.querySelector('[data-action="toggle-chat"]');
    this.mobileChatBtnEl = root.querySelector('[data-action="toggle-mobile-chat"]');
    this.mobileChatBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.toggleMobileChat();
    });

    root
      .querySelector('[data-action="exit-session"]')
      ?.addEventListener('click', () => {
        this.callbacks.onLogoutAccount?.();
      });
    this.accountBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onOpenAuth?.();
    });

    this.topRadioPlayBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onRadioTogglePlay();
    });
    this.topRadioMuteBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onRadioToggleMute();
    });
    this.topTimeBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onCycleTimeMode?.();
    });
    this.topRainBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onToggleRain?.();
    });
    this.topTvBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.miniTvPinned = !this.miniTvPinned;
      this.syncMiniTvVisibility();
      this.syncTopControls();
    });

    root.querySelector('[data-pomodoro="toggle"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.togglePomodoro();
    });
    root.querySelector('[data-pomodoro="reset"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.resetPomodoro();
    });
    root.querySelector('[data-pomodoro="mode"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.switchPomodoroMode(this.pomodoroMode === 'focus' ? 'break' : 'focus');
    });

    this.statusSelectEl?.addEventListener('change', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onStatusChange?.(this.statusSelectEl?.value ?? '');
    });

    root.querySelector('[data-action="toggle-zen"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.toggleZenMode();
    });
    this.zenExitBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.toggleZenMode(false);
    });

    this.panelToggleBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.togglePanelCollapsed();
    });
    this.chatToggleBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.toggleChatCollapsed();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emoteId = btn.dataset.emote as EmoteId | undefined;
        if (!emoteId) return;
        this.callbacks.onPlayUiClick?.();
        this.callbacks.onSendEmote?.(emoteId);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-chat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextFilter = btn.dataset.chatFilter as
          'all' | 'game' | 'public' | undefined;
        if (!nextFilter) return;
        this.chatFilter = nextFilter;
        root.querySelectorAll<HTMLButtonElement>('[data-chat-filter]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.chatFilter === nextFilter);
        });
        this.applyChatFilter();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('.osrs-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as HUDTabId | undefined;
        if (tab) {
          this.callbacks.onPlayUiClick?.();
          if (isCompactHud() && !this.panelCollapsed && this.activeTab === tab) {
            this.togglePanelCollapsed(true);
          } else this.setActiveTab(tab);
        }
      });
    });

    const chatForm = root.querySelector<HTMLFormElement>('[data-role="chat-form"]');
    const chatInput = root.querySelector<HTMLInputElement>('[data-role="chat-input"]');
    chatForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = chatInput?.value.trim() ?? '';
      if (!text) return;
      if (chatInput) {
        chatInput.value = '';
      }
      this.callbacks.onSendChat(text);
    });

    this.container.appendChild(root);
    this.syncCollapseState();
    this.syncTopControls();
    this.syncPomodoroDisplay();
    this.syncTabButtons();
    this.renderActiveTab();
  }

  private syncMiniTvVisibility(): void {
    if (!this.radioMiniTvEl) return;
    const isMobile = typeof window !== 'undefined' && isCompactHud();
    const blockedOnMobile = isMobile && (!this.panelCollapsed || this.mobileChatOpen);
    const showTv =
      !this.zenMode &&
      !blockedOnMobile &&
      (this.miniTvPinned || this.activeTab === 'radio');
    this.radioMiniTvEl.classList.toggle('is-visible', showTv);
  }

  private syncCollapseState(): void {
    this.rootEl?.classList.toggle('is-mobile-panel-open', !this.panelCollapsed);
    this.rootEl?.classList.toggle('is-mobile-chat-open', this.mobileChatOpen);
    if (this.mobileChatBtnEl) {
      this.mobileChatBtnEl.classList.toggle('is-open', this.mobileChatOpen);
      this.mobileChatBtnEl.setAttribute('aria-expanded', String(this.mobileChatOpen));
    }
    this.sidePanelEl?.classList.toggle('is-collapsed', this.panelCollapsed);
    if (this.panelToggleBtnEl) {
      this.panelToggleBtnEl.textContent = this.panelCollapsed ? '▴' : '▾';
      this.panelToggleBtnEl.setAttribute(
        'aria-label',
        this.panelCollapsed ? 'Expandir painel' : 'Minimizar painel',
      );
    }
    this.chatboxEl?.classList.toggle('is-collapsed', this.chatCollapsed);
    if (this.chatToggleBtnEl) {
      this.chatToggleBtnEl.textContent = this.chatCollapsed ? '▴' : '▾';
      this.chatToggleBtnEl.setAttribute(
        'aria-label',
        this.chatCollapsed ? 'Expandir chat' : 'Minimizar chat',
      );
    }
    this.syncMiniTvVisibility();
  }

  private syncTopControls(): void {
    const rs = this.radioState;
    if (this.topRadioPlayBtnEl) {
      this.topRadioPlayBtnEl.textContent = rs?.playing ? '⏸' : '▶';
    }
    if (this.topRadioLabelEl) {
      const stationId = rs?.stationId ?? 'all';
      const station = RADIO_STATIONS.find((s) => s.id === stationId);
      const rawLabel =
        station?.shortLabel ?? rs?.track.title ?? this.playlist[0]?.title ?? 'Lofi';
      this.topRadioLabelEl.textContent = rawLabel.slice(0, 18);
    }
    if (this.topRadioMuteBtnEl) {
      this.topRadioMuteBtnEl.textContent = rs?.muted ? '🔇' : '🔊';
    }
    if (this.topTimeBtnEl) {
      const timeIcons: Record<TimeOfDayMode, string> = {
        auto: '🔄',
        golden: '🌅',
        day: '☀️',
        night: '🌙',
      };
      this.topTimeBtnEl.textContent = timeIcons[this.timeMode];
    }
    if (this.topRainBtnEl) {
      this.topRainBtnEl.textContent = this.isRaining ? '🌧' : '☀';
      this.topRainBtnEl.classList.toggle('is-active', this.isRaining);
    }
    if (this.topTvBtnEl) {
      this.topTvBtnEl.classList.toggle('is-active', this.miniTvPinned);
    }
  }

  private togglePomodoro(): void {
    if (this.pomodoroRunning) {
      this.stopPomodoroTimer();
    } else {
      this.pomodoroRunning = true;
      this.pomodoroInterval = setInterval(() => this.tickPomodoro(), 1000);
    }
    this.syncPomodoroDisplay();
  }

  private stopPomodoroTimer(): void {
    this.pomodoroRunning = false;
    if (this.pomodoroInterval !== null) {
      clearInterval(this.pomodoroInterval);
      this.pomodoroInterval = null;
    }
  }

  private resetPomodoro(): void {
    this.stopPomodoroTimer();
    this.pomodoroRemainingSec =
      this.pomodoroMode === 'focus' ? POMODORO_FOCUS_SEC : POMODORO_BREAK_SEC;
    this.syncPomodoroDisplay();
  }

  private switchPomodoroMode(nextMode: PomodoroMode): void {
    this.stopPomodoroTimer();
    this.pomodoroMode = nextMode;
    this.pomodoroRemainingSec =
      nextMode === 'focus' ? POMODORO_FOCUS_SEC : POMODORO_BREAK_SEC;
    this.syncPomodoroDisplay();
  }

  private tickPomodoro(): void {
    if (!this.pomodoroRunning) return;
    if (this.pomodoroRemainingSec > 1) {
      this.pomodoroRemainingSec -= 1;
      this.syncPomodoroDisplay();
      return;
    }
    const finished = this.pomodoroMode;
    const nextMode: PomodoroMode = finished === 'focus' ? 'break' : 'focus';
    this.stopPomodoroTimer();
    this.pomodoroMode = nextMode;
    this.pomodoroRemainingSec =
      nextMode === 'focus' ? POMODORO_FOCUS_SEC : POMODORO_BREAK_SEC;
    this.syncPomodoroDisplay();
    this.callbacks.onPomodoroComplete?.(finished);
  }

  private syncPomodoroDisplay(): void {
    if (this.pomodoroTimeEl) {
      const mins = Math.floor(this.pomodoroRemainingSec / 60);
      const secs = this.pomodoroRemainingSec % 60;
      this.pomodoroTimeEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    if (this.pomodoroToggleBtnEl) {
      this.pomodoroToggleBtnEl.textContent = this.pomodoroRunning ? '⏸' : '▶';
    }
    if (this.pomodoroModeBtnEl) {
      this.pomodoroModeBtnEl.textContent =
        this.pomodoroMode === 'focus' ? 'Foco' : 'Pausa';
      this.pomodoroModeBtnEl.classList.toggle(
        'is-break',
        this.pomodoroMode === 'break',
      );
    }
  }

  private syncTabButtons(): void {
    if (!this.rootEl) return;
    this.rootEl.querySelectorAll<HTMLButtonElement>('.osrs-tab-btn').forEach((btn) => {
      const isSelected = btn.dataset.tab === this.activeTab;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
  }

  private renderActiveTab(): void {
    this.syncMiniTvVisibility();
    if (!this.tabContentEl) return;
    switch (this.activeTab) {
      case 'inventory':
        this.renderInventoryTab(this.tabContentEl);
        break;
      case 'equipment':
        this.renderEquipmentTab(this.tabContentEl);
        break;
      case 'skills':
        this.renderSkillsTab(this.tabContentEl);
        break;
      case 'radio':
        this.renderRadioTab(this.tabContentEl);
        break;
    }
  }

  private renderInventoryTab(container: HTMLElement): void {
    container.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'osrs-panel-heading';
    header.innerHTML = `
      <span>Bolsa</span>
      <strong data-role="bag-gp" role="status" aria-label="Saldo em moedas">${Math.max(0, Math.floor(this.playerState?.coins ?? 0)).toLocaleString('pt-BR')} GP</strong>
    `;
    container.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'osrs-inventory-grid';
    grid.setAttribute('data-testid', 'inventory-grid');

    // Slot 0: Permanent interactive Tinderbox
    const tinderSlot = document.createElement('button');
    tinderSlot.type = 'button';
    tinderSlot.className = `osrs-inv-slot osrs-inv-tinderbox${this.tinderboxArmed ? ' is-armed' : ''}`;
    tinderSlot.dataset.slot = 'tinderbox';
    tinderSlot.setAttribute('aria-label', 'Tinderbox');
    tinderSlot.innerHTML = `${getTinderboxSvg(30)}`;
    tinderSlot.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.setTinderboxArmed(!this.tinderboxArmed);
    });
    tinderSlot.addEventListener('mouseenter', (event) => {
      this.showSimpleTooltip(
        event.clientX,
        event.clientY,
        'Tinderbox',
        'Clique no Tinderbox e depois em Yew logs (Noted) para acender uma fogueira em qualquer lugar!',
      );
    });
    tinderSlot.addEventListener('mousemove', (event) => {
      this.positionTooltip(event.clientX, event.clientY);
    });
    tinderSlot.addEventListener('mouseleave', () => this.hideTooltip());
    grid.appendChild(tinderSlot);

    // Noted resource stacks
    const inventory = this.playerState?.inventory ?? {};
    const activeStacks: NotedItemStack[] = [];
    for (const itemId of RESOURCE_ORDER) {
      const stack = inventory[itemId];
      if (stack && stack.quantity > 0) {
        activeStacks.push(stack);
      }
    }

    for (const stack of activeStacks) {
      const slot = this.createNotedItemSlot(stack);
      grid.appendChild(slot);
    }

    // Pad remaining slots to classic 28-slot OSRS grid (4 columns x 7 rows)
    const filled = 1 + activeStacks.length;
    const totalSlots = 28;
    for (let i = filled; i < totalSlots; i++) {
      const empty = document.createElement('div');
      empty.className = 'osrs-inv-slot is-empty';
      empty.setAttribute('aria-hidden', 'true');
      grid.appendChild(empty);
    }

    container.appendChild(grid);
  }

  private createNotedItemSlot(stack: NotedItemStack): HTMLButtonElement {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'osrs-inv-slot osrs-inv-noted';
    slot.dataset.itemId = stack.itemId;
    slot.dataset.noted = 'true';

    const displayName = getResourceDisplayName(stack.itemId);
    const count = formatOSRSStackCount(stack.quantity);
    const iconSvg = this.callbacks.getItemIconSvg
      ? this.callbacks.getItemIconSvg(stack.itemId)
      : renderNotedItemSvg(stack.itemId, 34);

    slot.setAttribute('aria-label', `${displayName} (Noted) x${stack.quantity}`);
    slot.innerHTML = `
      <span class="osrs-inv-qty ${count.colorClass}" style="color:${count.colorHex};">${count.text}</span>
      <span class="osrs-inv-icon">${iconSvg}</span>
    `;

    slot.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      if (this.tinderboxArmed && isLogItemId(stack.itemId)) {
        this.setTinderboxArmed(false);
        this.callbacks.onLightFire(stack.itemId);
        return;
      }
      if (isCookableFishId(stack.itemId)) {
        this.callbacks.onCookItem(stack.itemId);
        return;
      }
      if (isLogItemId(stack.itemId)) {
        this.addGameMessage(
          'Dica: clique no Tinderbox e depois em qualquer tronco para acender uma fogueira!',
          'normal',
        );
      }
    });

    slot.addEventListener('mouseenter', (event) => {
      this.showNotedItemTooltip(stack, event.clientX, event.clientY);
    });
    slot.addEventListener('mousemove', (event) => {
      this.positionTooltip(event.clientX, event.clientY);
    });
    slot.addEventListener('focus', () => {
      const rect = slot.getBoundingClientRect();
      this.showNotedItemTooltip(stack, rect.left, rect.top);
    });
    slot.addEventListener('mouseleave', () => this.hideTooltip());
    slot.addEventListener('blur', () => this.hideTooltip());

    return slot;
  }

  private renderEquipmentTab(container: HTMLElement): void {
    const loadout: CharacterLoadout = this.playerState?.loadout ?? {
      username: 'Adventurer',
      armorTrim: 'rune',
      amulet: 'amulet_of_glory',
      cape: 'woodcutting_cape',
      heldTool: 'rune_axe',
    };

    container.innerHTML = `
      <div class="osrs-panel-heading">
        <span>Worn Equipment</span>
        <span class="osrs-combat-inline">Combat Level: <strong>3</strong></span>
      </div>

      <div class="osrs-equipment-list">
        <div class="osrs-equip-row">
          <span class="osrs-equip-slot-label">Adventurer</span>
          <strong class="osrs-equip-val">${this.escapeHtml(loadout.username)}</strong>
        </div>
        <div class="osrs-equip-row">
          <span class="osrs-equip-slot-label">Personagem</span>
          <strong class="osrs-equip-val">${this.escapeHtml(getBodyTypeLabel(loadout.bodyType))}</strong>
        </div>
        <div class="osrs-equip-row">
          <span class="osrs-equip-slot-label">Armor Set</span>
          <strong class="osrs-equip-val">${this.escapeHtml(getArmorTrimLabel(loadout.armorTrim))}</strong>
        </div>
        <div class="osrs-equip-row">
          <span class="osrs-equip-slot-label">Amulet</span>
          <strong class="osrs-equip-val">${this.escapeHtml(getAmuletLabel(loadout.amulet))}</strong>
        </div>
        <div class="osrs-equip-row">
          <span class="osrs-equip-slot-label">Skillcape</span>
          <strong class="osrs-equip-val">${this.escapeHtml(getSkillcapeLabel(loadout.cape))}</strong>
        </div>
        <div class="osrs-equip-row">
          <span class="osrs-equip-slot-label">Held Tool</span>
          <strong class="osrs-equip-val">${this.escapeHtml(getToolLabel(loadout.heldTool))}</strong>
        </div>
      </div>

      <button type="button" class="osrs-btn osrs-btn-primary osrs-equip-edit-btn" data-action="edit-gear">
        Trocar Equipamento
      </button>
      <button type="button" class="osrs-btn osrs-btn-small osrs-equip-logout-btn" data-action="logout-account">
        🚪 Trocar de Conta / Sair
      </button>
    `;

    const editBtn = container.querySelector<HTMLButtonElement>(
      '[data-action="edit-gear"]',
    );
    editBtn?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onOpenCharacterCreator();
    });

    const logoutBtn = container.querySelector<HTMLButtonElement>(
      '[data-action="logout-account"]',
    );
    logoutBtn?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onLogoutAccount?.();
    });
  }

  private renderSkillsTab(container: HTMLElement): void {
    container.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'osrs-panel-heading';
    header.innerHTML = `
      <span>Skills</span>
      <span class="osrs-combat-inline">Combat Lvl: <strong>3</strong></span>
    `;
    container.appendChild(header);

    const ratesStrip = document.createElement('div');
    ratesStrip.className = 'osrs-rates-strip';
    ratesStrip.innerHTML = `
      <span data-role="rate-xp">⚡ ${Math.round(this.xpPerHour).toLocaleString('en-US')} XP/h</span>
      <span data-role="rate-gp">🪙 ${formatGp(Math.round(this.gpPerHour))} GP/h</span>
    `;
    container.appendChild(ratesStrip);

    if (this.pinnedGoalId) {
      const goalItem = SHOP_ITEMS.find((i) => i.id === this.pinnedGoalId);
      if (goalItem) {
        const coins = Math.max(0, Math.floor(this.playerState?.coins ?? 0));
        const pct = Math.min(
          100,
          Math.round((coins / Math.max(1, goalItem.price)) * 100),
        );
        const remaining = Math.max(0, goalItem.price - coins);
        const etaText =
          remaining === 0
            ? '✅ Pronto!'
            : this.gpPerHour > 0
              ? `ETA ~${(remaining / this.gpPerHour).toFixed(1)}h`
              : `${pct}%`;

        const goalCard = document.createElement('div');
        goalCard.className = 'osrs-goal-card';
        goalCard.dataset.goalItem = goalItem.id;
        goalCard.innerHTML = `
          <div class="osrs-goal-card-head">
            <strong>📌 ${this.escapeHtml(goalItem.name)}</strong>
            <button type="button" class="osrs-goal-unpin" data-action="unpin-goal" aria-label="Remover meta">✕</button>
          </div>
          <div class="osrs-goal-bar">
            <div class="osrs-goal-bar-fill" style="width:${pct}%;"></div>
          </div>
          <div class="osrs-goal-meta">
            <span>${formatGp(coins)} / ${formatGp(goalItem.price)} GP</span>
            <span>${etaText}</span>
          </div>
        `;
        goalCard
          .querySelector('[data-action="unpin-goal"]')
          ?.addEventListener('click', () => {
            this.callbacks.onPlayUiClick?.();
            this.callbacks.onUnpinGoal?.();
          });
        container.appendChild(goalCard);
      }
    }

    const grid = document.createElement('div');
    grid.className = 'osrs-skills-grid';
    grid.setAttribute('data-testid', 'skills-grid');

    let totalLevel = 0;

    for (const skillId of SKILL_ORDER) {
      const progress = this.playerState?.skills[skillId] ?? {
        skill: skillId,
        level: 1,
        xp: 0,
      };
      totalLevel += progress.level;

      const tile = document.createElement('div');
      tile.className = 'osrs-skill-tile';
      tile.dataset.skill = skillId;
      tile.tabIndex = 0;
      tile.innerHTML = `
        <span class="osrs-skill-icon">${getSkillIconSvg(skillId, 20)}</span>
        <div class="osrs-skill-info">
          <span class="osrs-skill-name">${this.escapeHtml(getSkillDisplayName(skillId))}</span>
          <strong class="osrs-skill-lvl">${progress.level} / ${progress.level}</strong>
        </div>
      `;

      const showBreakdown = (x: number, y: number) => {
        const currentXp = Math.floor(progress.xp);
        const isMax = progress.level >= 99;
        const nextLevelXp = isMax ? xpForLevel(99) : xpForLevel(progress.level + 1);
        const remaining = isMax ? 0 : Math.max(0, nextLevelXp - currentXp);
        const gatherNodeMap: Partial<Record<SkillId, GatherNodeKind>> = {
          woodcutting: 'yew_tree',
          mining: 'runite_rock',
          fishing: 'fishing_spot_cage',
        };
        const nodeKind = gatherNodeMap[skillId];
        const gatherChancePct = nodeKind
          ? Math.round(
              getGatherSuccessChance(
                nodeKind,
                progress.level,
                this.playerState?.loadout.heldTool,
              ) * 100,
            )
          : undefined;
        const tickSec = (
          getSkillTickDurationMs(
            skillId,
            progress.level,
            this.playerState?.loadout.heldTool,
          ) / 1000
        ).toFixed(2);
        this.showSkillTooltip(
          getSkillDisplayName(skillId),
          progress.level,
          currentXp,
          nextLevelXp,
          remaining,
          x,
          y,
          gatherChancePct,
          tickSec,
        );
      };

      tile.addEventListener('mouseenter', (event) =>
        showBreakdown(event.clientX, event.clientY),
      );
      tile.addEventListener('mousemove', (event) =>
        this.positionTooltip(event.clientX, event.clientY),
      );
      tile.addEventListener('focus', () => {
        const rect = tile.getBoundingClientRect();
        showBreakdown(rect.left, rect.top);
      });
      tile.addEventListener('mouseleave', () => this.hideTooltip());
      tile.addEventListener('blur', () => this.hideTooltip());

      grid.appendChild(tile);
    }

    // Combat Lvl 3 + Total Level summary tile
    const summaryTile = document.createElement('div');
    summaryTile.className = 'osrs-skill-tile osrs-skill-summary';
    summaryTile.innerHTML = `
      <span class="osrs-skill-icon">${getSkillIconSvg('combat', 20)}</span>
      <div class="osrs-skill-info">
        <span class="osrs-skill-name">Combat Lvl: 3</span>
        <strong class="osrs-skill-lvl">Total: ${totalLevel}</strong>
      </div>
    `;
    grid.appendChild(summaryTile);

    container.appendChild(grid);
  }

  private renderRadioTab(container: HTMLElement): void {
    const rs = this.radioState;
    const trackTitle =
      rs?.track.title ?? this.playlist[0]?.title ?? 'Lofi Lobby Chill Mix';
    const trackSubtitle =
      rs?.track.subtitle ?? this.playlist[0]?.subtitle ?? 'Clock-Synced YouTube Radio';
    const progressPct = Math.round((rs?.progressRatio ?? 0) * 100);
    const isPlaying = rs?.playing ?? false;
    const isMuted = rs?.muted ?? false;
    const isAutoSync = rs?.autoClockSync ?? true;
    const activeStation = rs?.stationId ?? 'all';

    const stationPillsHtml = [
      `<button type="button" class="osrs-station-pill${activeStation === 'all' ? ' is-active' : ''}" data-station="all">All</button>`,
      ...RADIO_STATIONS.map(
        (st) =>
          `<button type="button" class="osrs-station-pill${activeStation === st.id ? ' is-active' : ''}" data-station="${st.id}">${this.escapeHtml(st.shortLabel)}</button>`,
      ),
    ].join('');

    const optionsHtml = [
      `<option value="auto" ${isAutoSync ? 'selected' : ''}>⏱ Auto Clock-Sync (Lobby)</option>`,
      ...this.playlist.map(
        (t, idx) =>
          `<option value="${idx}" ${!isAutoSync && rs?.trackIndex === idx ? 'selected' : ''}>${this.escapeHtml(t.title)}</option>`,
      ),
    ].join('');

    const timeLabels: Record<TimeOfDayMode, string> = {
      auto: '🔄 Ciclo Auto',
      golden: '🌅 Pôr do Sol',
      day: '☀️ Dia',
      night: '🌙 Noite',
    };

    const qualityLabels: Record<GraphicsQualityMode, string> = {
      auto: '🖥️ Gráficos: Auto',
      high: '✨ Gráficos: Bonito',
      low: '⚡ Gráficos: Leve',
    };

    container.innerHTML = `
      <div class="osrs-panel-heading">
        <span>Old Lobby Radio</span>
        <span class="osrs-panel-sub">${isAutoSync ? 'Clock-Synced' : 'Manual Track'}</span>
      </div>

      <div class="osrs-radio-card">
        <div class="osrs-station-row" role="group" aria-label="Radio Stations">
          ${stationPillsHtml}
        </div>

        <div class="osrs-radio-track-title">${this.escapeHtml(trackTitle)}</div>
        <div class="osrs-radio-track-sub">${this.escapeHtml(trackSubtitle)}</div>
        <div class="osrs-radio-progress">
          <div class="osrs-radio-progress-fill" style="width:${progressPct}%;"></div>
        </div>

        <div class="osrs-radio-controls">
          <button type="button" class="osrs-btn osrs-btn-small" data-radio="prev" title="Previous Track">⏮</button>
          <button type="button" class="osrs-btn osrs-btn-primary osrs-btn-small" data-radio="play">
            ${isPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
          <button type="button" class="osrs-btn osrs-btn-small" data-radio="next" title="Next Track">⏭</button>
          <button type="button" class="osrs-btn osrs-btn-small" data-radio="mute" title="Mute Music">
            ${isMuted ? '🔇' : '🔊'}
          </button>
        </div>

        <label class="osrs-radio-select-wrap">
          <span>Station / Mix</span>
          <select class="osrs-select" data-radio="track-select">
            ${optionsHtml}
          </select>
        </label>

        <label class="osrs-slider-row">
          <span>Music (${Math.round(this.musicVolume * 100)}%)</span>
          <input type="range" min="0" max="100" value="${Math.round(this.musicVolume * 100)}" data-radio="music-vol" />
        </label>

        <label class="osrs-slider-row">
          <span>Skilling SFX (${Math.round(this.sfxVolume * 100)}%)</span>
          <input type="range" min="0" max="100" value="${Math.round(this.sfxVolume * 100)}" data-radio="sfx-vol" />
        </label>

        <div class="osrs-ambient-section">
          <div class="osrs-ambient-title">Ambiente & Clima</div>
          <label class="osrs-slider-row">
            <span>🌧 Chuva (${Math.round(this.ambientLevels.rain * 100)}%)</span>
            <input type="range" min="0" max="100" value="${Math.round(this.ambientLevels.rain * 100)}" data-ambient="rain" />
          </label>
          <label class="osrs-slider-row">
            <span>🔥 Fogueira (${Math.round(this.ambientLevels.campfire * 100)}%)</span>
            <input type="range" min="0" max="100" value="${Math.round(this.ambientLevels.campfire * 100)}" data-ambient="campfire" />
          </label>
          <label class="osrs-slider-row">
            <span>🍃 Brisa (${Math.round(this.ambientLevels.breeze * 100)}%)</span>
            <input type="range" min="0" max="100" value="${Math.round(this.ambientLevels.breeze * 100)}" data-ambient="breeze" />
          </label>
          <div class="osrs-atmosphere-btns">
            <button type="button" class="osrs-btn osrs-btn-small" data-atmo="time">${timeLabels[this.timeMode]}</button>
            <button type="button" class="osrs-btn osrs-btn-small${this.isRaining ? ' is-active' : ''}" data-atmo="rain">${this.isRaining ? '🌧 Chuva ON' : '☀ Chuva OFF'}</button>
          </div>
          <button type="button" class="osrs-btn osrs-btn-small" style="width:100%;margin-top:6px;" data-atmo="graphics">${qualityLabels[this.graphicsQualityMode]}</button>
          <button type="button" class="osrs-btn osrs-btn-small" style="width:100%;margin-top:6px;" data-radio="preview-lvl">✨ Testar Som de Level-Up</button>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-station]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const station = btn.dataset.station as RadioStationFilter | undefined;
        if (!station) return;
        this.callbacks.onPlayUiClick?.();
        this.callbacks.onRadioSelectStation?.(station);
      });
    });

    container.querySelector('[data-radio="play"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onRadioTogglePlay();
    });
    container.querySelector('[data-radio="mute"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onRadioToggleMute();
    });
    container.querySelector('[data-radio="prev"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onRadioPrevTrack();
    });
    container.querySelector('[data-radio="next"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onRadioNextTrack();
    });
    container
      .querySelector('[data-radio="preview-lvl"]')
      ?.addEventListener('click', () => {
        this.callbacks.onPreviewLevelUp?.();
      });

    container.querySelector('[data-atmo="time"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onCycleTimeMode?.();
    });
    container.querySelector('[data-atmo="rain"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onToggleRain?.();
    });
    container.querySelector('[data-atmo="graphics"]')?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.callbacks.onCycleGraphicsQuality?.();
    });

    const selectEl = container.querySelector<HTMLSelectElement>(
      '[data-radio="track-select"]',
    );
    selectEl?.addEventListener('change', () => {
      if (selectEl.value === 'auto') {
        this.callbacks.onRadioSelectTrack(null);
      } else {
        const parsed = Number.parseInt(selectEl.value, 10);
        if (!Number.isNaN(parsed)) {
          this.callbacks.onRadioSelectTrack(parsed);
        }
      }
    });

    const musicSlider = container.querySelector<HTMLInputElement>(
      '[data-radio="music-vol"]',
    );
    musicSlider?.addEventListener('input', () => {
      const vol = Number(musicSlider.value) / 100;
      this.musicVolume = vol;
      this.callbacks.onMusicVolumeChange(vol);
    });

    const sfxSlider = container.querySelector<HTMLInputElement>(
      '[data-radio="sfx-vol"]',
    );
    sfxSlider?.addEventListener('input', () => {
      const vol = Number(sfxSlider.value) / 100;
      this.sfxVolume = vol;
      this.callbacks.onSfxVolumeChange(vol);
    });

    container.querySelectorAll<HTMLInputElement>('[data-ambient]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.ambient as keyof AmbientLevels | undefined;
        if (!key) return;
        const val = Number(input.value) / 100;
        this.ambientLevels[key] = val;
        const labelSpan = input.parentElement?.querySelector('span');
        if (labelSpan) {
          const names: Record<keyof AmbientLevels, string> = {
            rain: '🌧 Chuva',
            campfire: '🔥 Fogueira',
            breeze: '🍃 Brisa',
          };
          labelSpan.textContent = `${names[key]} (${Math.round(val * 100)}%)`;
        }
        this.callbacks.onAmbientChange?.({ [key]: val });
      });
    });
  }

  private showNotedItemTooltip(
    stack: NotedItemStack,
    clientX: number,
    clientY: number,
  ): void {
    if (!this.tooltipEl) return;
    const itemName = getResourceDisplayName(stack.itemId);
    const totalTime = formatDuration(stack.totalAcquisitionMs);
    const lastUnitTime = formatDuration(stack.lastUnitAcquisitionMs);
    const avgTime = formatDuration(
      stack.totalAcquisitionMs / Math.max(1, stack.quantity),
    );

    let hint = 'Venda em Gideon por GP ou mantenha em formato Noted.';
    if (isCookableFishId(stack.itemId)) {
      hint = 'Clique para cozinhar este peixe e aumentar seu valor de venda!';
    } else if (isLogItemId(stack.itemId)) {
      hint = 'Use o Tinderbox aqui para acender uma fogueira 3D.';
    }
    const unitGp = RESOURCE_SELL_PRICES[stack.itemId] ?? 0;

    this.tooltipEl.innerHTML = `
      <div class="osrs-tooltip-title">
        <strong>${this.escapeHtml(itemName)}</strong>
        <span class="osrs-tooltip-noted">(Noted)</span>
      </div>
      <div class="osrs-tooltip-row">
        <span>Quantidade exata:</span>
        <strong>${stack.quantity.toLocaleString('en-US')}</strong>
      </div>
      <div class="osrs-tooltip-row">
        <span>Valor no Gideon:</span>
        <strong>🪙 ${unitGp.toLocaleString('en-US')} GP/un</strong>
      </div>
      <div class="osrs-tooltip-row">
        <span>Tempo gasto para adquirir:</span>
        <strong data-testid="tooltip-total-time">${this.escapeHtml(totalTime)}</strong>
      </div>
      <div class="osrs-tooltip-row">
        <span>Último obtido em:</span>
        <strong>${this.escapeHtml(lastUnitTime)}</strong>
      </div>
      <div class="osrs-tooltip-row">
        <span>Média por item:</span>
        <strong>${this.escapeHtml(avgTime)}</strong>
      </div>
      <div class="osrs-tooltip-hint">${this.escapeHtml(hint)}</div>
    `;

    this.tooltipEl.hidden = false;
    this.positionTooltip(clientX, clientY);
  }

  private showSkillTooltip(
    skillName: string,
    level: number,
    currentXp: number,
    nextLevelXp: number,
    remaining: number,
    clientX: number,
    clientY: number,
    gatherChancePct?: number,
    tickSec?: string,
  ): void {
    if (!this.tooltipEl) return;
    const speedRow =
      tickSec !== undefined
        ? `<div class="osrs-tooltip-row">
            <span>Velocidade:</span>
            <strong>${this.escapeHtml(tickSec)}s / tentativa</strong>
          </div>`
        : '';
    const chanceRow =
      gatherChancePct !== undefined
        ? `<div class="osrs-tooltip-row">
            <span>Chance de coleta:</span>
            <strong>${gatherChancePct}%</strong>
          </div>`
        : '';
    this.tooltipEl.innerHTML = `
      <div class="osrs-tooltip-title">
        <strong>${this.escapeHtml(skillName)}</strong>
        <span class="osrs-tooltip-noted">Lvl ${level}</span>
      </div>
      <div class="osrs-tooltip-row">
        <span>XP atual:</span>
        <strong>${currentXp.toLocaleString('en-US')}</strong>
      </div>
      <div class="osrs-tooltip-row">
        <span>Próximo nível:</span>
        <strong>${nextLevelXp.toLocaleString('en-US')}</strong>
      </div>
      <div class="osrs-tooltip-row">
        <span>Restante:</span>
        <strong>${remaining.toLocaleString('en-US')}</strong>
      </div>
      ${speedRow}
      ${chanceRow}
    `;
    this.tooltipEl.hidden = false;
    this.positionTooltip(clientX, clientY);
  }

  private showSimpleTooltip(
    clientX: number,
    clientY: number,
    title: string,
    body: string,
  ): void {
    if (!this.tooltipEl) return;
    this.tooltipEl.innerHTML = `
      <div class="osrs-tooltip-title"><strong>${this.escapeHtml(title)}</strong></div>
      <div class="osrs-tooltip-hint">${this.escapeHtml(body)}</div>
    `;
    this.tooltipEl.hidden = false;
    this.positionTooltip(clientX, clientY);
  }

  private positionTooltip(clientX: number, clientY: number): void {
    if (!this.tooltipEl || this.tooltipEl.hidden) return;
    const offset = 14;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 720;
    const tooltipMaxW = Math.min(260, viewportW - 16);
    const left = Math.min(
      Math.max(8, clientX - tooltipMaxW / 2),
      Math.max(8, viewportW - tooltipMaxW - 8),
    );
    const top = Math.min(Math.max(8, clientY + offset), Math.max(8, viewportH - 170));
    this.tooltipEl.style.left = `${left}px`;
    this.tooltipEl.style.top = `${top}px`;
  }

  private hideTooltip(): void {
    if (this.tooltipEl) {
      this.tooltipEl.hidden = true;
    }
  }

  private updateTotalXpDisplay(): void {
    if (!this.playerState) return;
    if (this.totalXpEl) {
      let sum = 0;
      for (const skillId of SKILL_ORDER) {
        sum += this.playerState.skills[skillId]?.xp ?? 0;
      }
      this.totalXpEl.textContent = Math.floor(sum).toLocaleString('en-US');
    }
    if (this.gpPillEl) {
      const coins = Math.max(0, Math.floor(this.playerState.coins ?? 0));
      this.gpPillEl.textContent = `🪙 ${formatGp(coins)} GP`;
      this.gpPillEl.title = `Abrir Loja de Gideon (${coins.toLocaleString('en-US')} GP)`;
    }
  }

  private updateActivityBadge(): void {
    if (!this.activityBadgeEl || !this.playerState) return;
    const type = this.playerState.activeAction.type;
    const labelMap: Record<string, string> = {
      idle: 'Idle',
      walking: 'Walking',
      sitting: 'Resting',
      woodcutting: 'Woodcutting',
      fishing: 'Fishing',
      cooking: 'Cooking',
      firemaking: 'Firemaking',
      mining: 'Mining',
    };
    this.activityBadgeEl.textContent = labelMap[type] ?? type;
  }

  private appendChatLine(msg: ChatMessage): void {
    if (!this.chatLogEl) return;
    const line = document.createElement('div');
    line.className = `osrs-chat-line is-${msg.kind}${msg.tone ? ` tone-${msg.tone}` : ''}`;
    line.dataset.kind = msg.kind;
    if (this.chatFilter !== 'all' && msg.kind !== this.chatFilter) {
      line.hidden = true;
    }

    if (msg.kind === 'public' && msg.sender) {
      line.innerHTML = `<strong class="osrs-chat-sender">${this.escapeHtml(msg.sender)}:</strong> <span class="osrs-chat-body">${this.escapeHtml(msg.text)}</span>`;
    } else {
      line.textContent = msg.text;
    }

    this.chatLogEl.appendChild(line);
    // Keep last 80 lines
    while (this.chatLogEl.children.length > 80) {
      this.chatLogEl.removeChild(this.chatLogEl.firstChild as Node);
    }
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  private applyChatFilter(): void {
    if (!this.chatLogEl) return;
    this.chatLogEl.querySelectorAll<HTMLElement>('.osrs-chat-line').forEach((line) => {
      const kind = line.dataset.kind ?? 'game';
      line.hidden = this.chatFilter !== 'all' && kind !== this.chatFilter;
    });
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
