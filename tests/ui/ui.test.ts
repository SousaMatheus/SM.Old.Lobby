// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AmbientSoundscape,
  ClockSyncedOSRSRadio,
  OSRSSoundEngine,
  OSRS_RADIO_PLAYLIST,
  RADIO_STATIONS,
  computeClockSyncedPosition,
} from '../../src/audio';
import {
  CURRENT_ECONOMY_VERSION,
  type CharacterLoadout,
  type OwnedEquipment,
  type PlayerState,
} from '../../src/types/contracts';
import { createStarterOwnedEquipment } from '../../src/engine/shopCatalog';
import {
  AuthModal,
  CharacterCreatorModal,
  GameHUD,
  ShopModal,
  formatDuration,
  formatOSRSStackCount,
} from '../../src/ui';

function createMockPlayerState(overrides?: Partial<PlayerState>): PlayerState {
  return {
    id: 'player-1',
    combatLevel: 3,
    loadout: {
      username: 'Zezima',
      armorTrim: 'rune_g',
      amulet: 'amulet_of_glory',
      cape: 'woodcutting_cape',
      heldTool: 'rune_axe',
    },
    skills: {
      woodcutting: { skill: 'woodcutting', level: 1, xp: 0 },
      fishing: { skill: 'fishing', level: 1, xp: 0 },
      cooking: { skill: 'cooking', level: 1, xp: 0 },
      firemaking: { skill: 'firemaking', level: 1, xp: 0 },
      mining: { skill: 'mining', level: 1, xp: 0 },
    },
    inventory: {
      yew_logs: {
        itemId: 'yew_logs',
        noted: true,
        quantity: 242,
        totalAcquisitionMs: 872_000, // 14m 32s
        lastUnitAcquisitionMs: 3_600, // 3.6s
        firstAcquiredAt: 1_700_000_000_000,
        lastAcquiredAt: 1_700_000_872_000,
      },
      raw_lobster: {
        itemId: 'raw_lobster',
        noted: true,
        quantity: 12,
        totalAcquisitionMs: 42_500, // 42.5s
        lastUnitAcquisitionMs: 3_500,
        firstAcquiredAt: 1_700_000_000_000,
        lastAcquiredAt: 1_700_000_042_500,
      },
      runite_ore: {
        itemId: 'runite_ore',
        noted: true,
        quantity: 150_000,
        totalAcquisitionMs: 3_665_000,
        lastUnitAcquisitionMs: 4_200,
        firstAcquiredAt: 1_700_000_000_000,
        lastAcquiredAt: 1_700_003_665_000,
      },
    },
    coins: 12_500,
    ownedEquipment: createStarterOwnedEquipment(),
    economyVersion: CURRENT_ECONOMY_VERSION,
    position: { x: 0, y: 0, z: 0, rotationY: 0 },
    activeAction: { type: 'idle', startedAt: 0, elapsedSkillMs: 0 },
    updatedAt: 1_700_000_872_000,
    ...overrides,
  };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('OSRS Stack & Duration Formatting', () => {
  it('formats OSRS stack counts with authentic color thresholds', () => {
    expect(formatOSRSStackCount(99_999)).toEqual({
      text: '99999',
      colorClass: 'osrs-qty-yellow',
      colorHex: '#ffff00',
    });
    expect(formatOSRSStackCount(100_000)).toEqual({
      text: '100K',
      colorClass: 'osrs-qty-white',
      colorHex: '#ffffff',
    });
    expect(formatOSRSStackCount(12_500_000)).toEqual({
      text: '12M',
      colorClass: 'osrs-qty-green',
      colorHex: '#00ff80',
    });
  });

  it('formats acquisition durations cleanly', () => {
    expect(formatDuration(3_600)).toBe('3.6s');
    expect(formatDuration(42_500)).toBe('42.5s');
    expect(formatDuration(872_000)).toBe('14m 32s');
    expect(formatDuration(3_912_000)).toBe('1h 05m 12s');
  });
});

describe('CharacterCreatorModal', () => {
  it('renders Combat Level 3, updates owned loadout live, and confirms selection', () => {
    const onLoadoutChange = vi.fn();
    const onConfirm = vi.fn();
    const initial: CharacterLoadout = {
      username: 'PlayerOne',
      armorTrim: 'rune',
      amulet: 'amulet_of_glory',
      cape: 'woodcutting_cape',
      heldTool: 'rune_axe',
    };
    const ownedEquipment: OwnedEquipment = {
      armors: ['none', 'rune', 'saradomin'],
      amulets: ['none', 'amulet_of_glory', 'amulet_of_fury'],
      capes: ['none', 'woodcutting_cape', 'fire_cape'],
      tools: ['none', 'bronze_axe', 'rune_axe', 'dragon_axe'],
    };

    const modal = new CharacterCreatorModal({
      container: document.body,
      initialLoadout: initial,
      ownedEquipment,
      onLoadoutChange,
      onConfirm,
    });
    modal.open();

    expect(modal.isOpen()).toBe(true);
    expect(document.body.textContent).toContain('Combat Level: 3');

    const input = document.querySelector<HTMLInputElement>('[data-field="username"]');
    expect(input).not.toBeNull();
    input!.value = 'LumbySkiller';
    input!.dispatchEvent(new Event('input', { bubbles: true }));

    document
      .querySelector<HTMLButtonElement>(
        '[data-field="armorTrim"][data-value="saradomin"]',
      )
      ?.click();
    document
      .querySelector<HTMLButtonElement>(
        '[data-field="amulet"][data-value="amulet_of_fury"]',
      )
      ?.click();
    document
      .querySelector<HTMLButtonElement>('[data-field="cape"][data-value="fire_cape"]')
      ?.click();
    document
      .querySelector<HTMLButtonElement>(
        '[data-field="heldTool"][data-value="dragon_axe"]',
      )
      ?.click();

    expect(onLoadoutChange).toHaveBeenCalled();
    expect(modal.getLoadout()).toMatchObject({
      username: 'LumbySkiller',
      armorTrim: 'saradomin',
      amulet: 'amulet_of_fury',
      cape: 'fire_cape',
      heldTool: 'dragon_axe',
      bodyType: 'male',
    });

    document.querySelector<HTMLButtonElement>('[data-action="confirm"]')?.click();
    expect(modal.isOpen()).toBe(false);
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'LumbySkiller',
        armorTrim: 'saradomin',
        amulet: 'amulet_of_fury',
        cape: 'fire_cape',
        heldTool: 'dragon_axe',
        bodyType: 'male',
      }),
    );

    modal.destroy();
  });

  it('disables unowned armors and locked Lv 99 skillcapes for starter players', () => {
    const modal = new CharacterCreatorModal({
      container: document.body,
      initialLoadout: {
        username: 'Starter',
        armorTrim: 'none',
        amulet: 'none',
        cape: 'none',
        heldTool: 'bronze_axe',
      },
      ownedEquipment: createStarterOwnedEquipment(),
      onLoadoutChange: vi.fn(),
      onConfirm: vi.fn(),
    });
    modal.open();

    const sarBtn = document.querySelector<HTMLButtonElement>(
      '[data-field="armorTrim"][data-value="saradomin"]',
    );
    const maxBtn = document.querySelector<HTMLButtonElement>(
      '[data-field="cape"][data-value="max_cape"]',
    );
    expect(sarBtn?.disabled).toBe(true);
    expect(sarBtn?.classList.contains('is-locked')).toBe(true);
    expect(maxBtn?.disabled).toBe(true);

    sarBtn?.click();
    expect(modal.getLoadout().armorTrim).toBe('none');
    modal.destroy();
  });

  it('supports switching between Masculino and Feminino with custom hair color', () => {
    const onConfirm = vi.fn();
    const modal = new CharacterCreatorModal({
      container: document.body,
      initialLoadout: {
        username: 'Freya',
        armorTrim: 'terran_marine',
        amulet: 'amulet_of_fury',
        cape: 'mining_cape',
        heldTool: 'terran_cutter',
      },
      ownedEquipment: {
        armors: ['none', 'terran_marine'],
        amulets: ['none', 'amulet_of_fury'],
        capes: ['none', 'mining_cape'],
        tools: ['none', 'bronze_axe', 'terran_cutter'],
      },
      onLoadoutChange: vi.fn(),
      onConfirm,
    });
    modal.open();

    document
      .querySelector<HTMLButtonElement>('[data-field="bodyType"][data-value="female"]')
      ?.click();
    document
      .querySelector<HTMLButtonElement>(
        '[data-field="hairColor"][data-value="#eab308"]',
      )
      ?.click();

    expect(modal.getLoadout().bodyType).toBe('female');
    expect(modal.getLoadout().hairColor).toBe('#eab308');
    expect(document.body.textContent).toContain('Feminino');

    document.querySelector<HTMLButtonElement>('[data-action="confirm"]')?.click();
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'Freya',
        bodyType: 'female',
        hairColor: '#eab308',
      }),
    );

    modal.destroy();
  });
});

describe('ShopModal (Gideon Merchant)', () => {
  it('sells Noted stacks, triggers Vender Tudo, switches to Buy tab, and shows Lv 99 skillcape locks', async () => {
    const onSellItem = vi.fn().mockResolvedValue(undefined);
    const onSellAll = vi.fn().mockResolvedValue(undefined);
    const onBuyItem = vi.fn().mockResolvedValue(undefined);
    const onEquipItem = vi.fn();
    const modal = new ShopModal({
      container: document.body,
      callbacks: { onSellItem, onSellAll, onBuyItem, onEquipItem },
    });

    const state = createMockPlayerState({ coins: 1_500 });
    modal.open(state, 'sell');

    expect(modal.isOpen()).toBe(true);
    expect(document.body.textContent).toContain('1,500 GP');

    document
      .querySelector<HTMLButtonElement>('[data-sell-item="yew_logs"] [data-qty="10"]')
      ?.click();
    expect(onSellItem).toHaveBeenCalledWith('yew_logs', 10);

    document.querySelector<HTMLButtonElement>('[data-action="sell-all"]')?.click();
    expect(onSellAll).toHaveBeenCalledTimes(1);

    document.querySelector<HTMLButtonElement>('[data-shop-tab="buy"]')?.click();
    const buyIronAxe = document.querySelector<HTMLButtonElement>(
      '[data-shop-item="iron_axe"] button',
    );
    expect(buyIronAxe?.disabled).toBe(false);
    buyIronAxe?.click();
    expect(onBuyItem).toHaveBeenCalledWith('iron_axe');

    const wcCapeRow = document.querySelector('[data-shop-item="woodcutting_cape"]');
    expect(wcCapeRow?.textContent).toContain('99');
    expect(wcCapeRow?.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);

    const domRow = document.querySelector('[data-shop-item="dominion_sovereign"]');
    expect(domRow?.textContent).toContain('260,000,000');

    modal.destroy();
  });
});

describe('GameHUD Inventory Tooltip, Firemaking & Cooking Flows', () => {
  function createHudWithSpies() {
    const callbacks = {
      onLightFire: vi.fn(),
      onCookItem: vi.fn(),
      onOpenCharacterCreator: vi.fn(),
      onSendChat: vi.fn(),
      onRadioTogglePlay: vi.fn(),
      onRadioToggleMute: vi.fn(),
      onRadioSelectTrack: vi.fn(),
      onRadioNextTrack: vi.fn(),
      onRadioPrevTrack: vi.fn(),
      onMusicVolumeChange: vi.fn(),
      onSfxVolumeChange: vi.fn(),
    };
    const hud = new GameHUD({
      container: document.body,
      callbacks,
      playlist: OSRS_RADIO_PLAYLIST,
    });
    hud.updatePlayerState(createMockPlayerState());
    return { hud, callbacks };
  }

  it('displays Noted hover tooltip with cumulative acquisition time on mouseenter', () => {
    const { hud } = createHudWithSpies();

    const yewSlot = document.querySelector<HTMLButtonElement>(
      '[data-item-id="yew_logs"]',
    );
    expect(yewSlot).not.toBeNull();

    const tooltip = document.querySelector<HTMLDivElement>(
      '[data-testid="osrs-tooltip"]',
    );
    expect(tooltip).not.toBeNull();
    expect(tooltip!.hidden).toBe(true);

    yewSlot!.dispatchEvent(
      new MouseEvent('mouseenter', { clientX: 500, clientY: 300 }),
    );

    expect(tooltip!.hidden).toBe(false);
    expect(tooltip!.textContent).toContain('Yew logs');
    expect(tooltip!.textContent).toContain('(Noted)');
    expect(tooltip!.textContent).toContain('242');
    expect(tooltip!.textContent).toContain('Tempo gasto para adquirir:');
    expect(tooltip!.textContent).toContain('14m 32s');
    expect(tooltip!.textContent).toContain('Último obtido em:');
    expect(tooltip!.textContent).toContain('3.6s');

    yewSlot!.dispatchEvent(new MouseEvent('mouseleave'));
    expect(tooltip!.hidden).toBe(true);

    hud.destroy();
  });

  it('supports Tinderbox -> Yew logs firemaking flow and Raw lobster cooking click flow', () => {
    const { hud, callbacks } = createHudWithSpies();

    // 1. Tinderbox -> Yew logs
    const tinderSlot = document.querySelector<HTMLButtonElement>(
      '[data-slot="tinderbox"]',
    );
    expect(tinderSlot).not.toBeNull();
    tinderSlot!.click();
    expect(hud.isTinderboxArmed()).toBe(true);

    const yewSlot = document.querySelector<HTMLButtonElement>(
      '[data-item-id="yew_logs"]',
    );
    yewSlot!.click();
    expect(callbacks.onLightFire).toHaveBeenCalledTimes(1);
    expect(hud.isTinderboxArmed()).toBe(false);

    // 2. Clicking caught Raw lobster triggers onCookItem
    const rawLobsterSlot = document.querySelector<HTMLButtonElement>(
      '[data-item-id="raw_lobster"]',
    );
    expect(rawLobsterSlot).not.toBeNull();
    rawLobsterSlot!.click();
    expect(callbacks.onCookItem).toHaveBeenCalledWith('raw_lobster');

    hud.destroy();
  });

  it('renders Equipment tab with Combat Level 3 and Skills tab starting at 1 / 1 with XP hover breakdown', () => {
    const { hud, callbacks } = createHudWithSpies();

    hud.setActiveTab('equipment');
    expect(document.body.textContent).toContain('Combat Level: 3');
    expect(document.body.textContent).toContain('Rune (g)');
    expect(document.body.textContent).toContain('12,500 GP');
    document.querySelector<HTMLButtonElement>('[data-action="edit-gear"]')?.click();
    expect(callbacks.onOpenCharacterCreator).toHaveBeenCalledTimes(1);

    hud.setActiveTab('skills');
    expect(document.body.textContent).toContain('Combat Lvl: 3');
    const wcTile = document.querySelector<HTMLElement>(
      '.osrs-skill-tile[data-skill="woodcutting"]',
    );
    expect(wcTile?.textContent).toContain('1 / 1');
    wcTile?.dispatchEvent(new MouseEvent('mouseenter', { clientX: 400, clientY: 200 }));

    const tooltip = document.querySelector<HTMLDivElement>(
      '[data-testid="osrs-tooltip"]',
    );
    expect(tooltip?.hidden).toBe(false);
    expect(tooltip?.textContent).toContain('XP atual:');
    expect(tooltip?.textContent).toContain('Próximo nível:');
    expect(tooltip?.textContent).toContain('Restante:');

    hud.destroy();
  });

  it('renders Context Menu, XP drops, Level-Up banner, and Chat input', () => {
    const { hud, callbacks } = createHudWithSpies();
    const chopSpy = vi.fn();

    hud.showContextMenu(120, 140, [
      { action: 'Chop down', target: 'Yew tree', onSelect: chopSpy },
    ]);
    const menu = document.querySelector<HTMLDivElement>(
      '[data-testid="osrs-context-menu"]',
    );
    expect(menu?.hidden).toBe(false);
    expect(menu?.textContent).toContain('Choose Option');
    expect(menu?.textContent).toContain('Chop down Yew tree');
    expect(menu?.textContent).toContain('Cancel');

    menu?.querySelector<HTMLButtonElement>('.osrs-context-item')?.click();
    expect(chopSpy).toHaveBeenCalledTimes(1);
    expect(menu?.hidden).toBe(true);

    hud.pushXpDrop('woodcutting', 175);
    expect(document.querySelector('.osrs-xp-drop')?.textContent).toContain('+175');

    hud.showLevelUp('woodcutting', 2);
    const levelBanner = document.querySelector<HTMLDivElement>(
      '[data-testid="levelup-banner"]',
    );
    expect(levelBanner?.hidden).toBe(false);
    expect(levelBanner?.textContent).toContain('Woodcutting');
    expect(levelBanner?.textContent).toContain('2');

    const chatInput = document.querySelector<HTMLInputElement>(
      '[data-role="chat-input"]',
    );
    const chatForm = document.querySelector<HTMLFormElement>('[data-role="chat-form"]');
    chatInput!.value = 'wc lvls?';
    chatForm!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(callbacks.onSendChat).toHaveBeenCalledWith('wc lvls?');

    hud.destroy();
  });

  it('supports Zen Mode (Z key ignored in inputs), collapsible panels, Pomodoro timer, Status, and Emotes', () => {
    vi.useFakeTimers();
    try {
      const onSendEmote = vi.fn();
      const onStatusChange = vi.fn();
      const onPomodoroComplete = vi.fn();
      const hud = new GameHUD({
        container: document.body,
        callbacks: {
          onLightFire: vi.fn(),
          onCookItem: vi.fn(),
          onOpenCharacterCreator: vi.fn(),
          onSendChat: vi.fn(),
          onSendEmote,
          onStatusChange,
          onPomodoroComplete,
          onRadioTogglePlay: vi.fn(),
          onRadioToggleMute: vi.fn(),
          onRadioSelectTrack: vi.fn(),
          onRadioNextTrack: vi.fn(),
          onRadioPrevTrack: vi.fn(),
          onMusicVolumeChange: vi.fn(),
          onSfxVolumeChange: vi.fn(),
        },
        playlist: OSRS_RADIO_PLAYLIST,
      });

      // Typing z or 1 inside chat input must NOT trigger Zen Mode or emotes
      const chatInput = document.querySelector<HTMLInputElement>(
        '[data-role="chat-input"]',
      )!;
      chatInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', bubbles: true }),
      );
      chatInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', bubbles: true }),
      );
      expect(hud.isZenMode()).toBe(false);
      expect(onSendEmote).not.toHaveBeenCalled();

      // Global Z toggles Zen Mode on and off
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z' }));
      expect(hud.isZenMode()).toBe(true);
      expect(document.body.classList.contains('is-zen-mode')).toBe(true);
      expect(
        document.querySelector<HTMLButtonElement>('[data-action="exit-zen"]')?.hidden,
      ).toBe(false);
      document.querySelector<HTMLButtonElement>('[data-action="exit-zen"]')?.click();
      expect(hud.isZenMode()).toBe(false);

      // Collapsible side panel & chatbox
      expect(hud.togglePanelCollapsed()).toBe(true);
      expect(
        document.querySelector('.osrs-stone-panel')?.classList.contains('is-collapsed'),
      ).toBe(true);
      hud.setActiveTab('skills');
      expect(
        document.querySelector('.osrs-stone-panel')?.classList.contains('is-collapsed'),
      ).toBe(false);

      expect(hud.toggleChatCollapsed()).toBe(true);
      expect(
        document.querySelector('.osrs-chatbox')?.classList.contains('is-collapsed'),
      ).toBe(true);
      expect(hud.toggleChatCollapsed()).toBe(false);

      // Status selector callback
      const statusSelect = document.querySelector<HTMLSelectElement>(
        '[data-role="status-select"]',
      )!;
      statusSelect.value = 'Codando';
      statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
      expect(onStatusChange).toHaveBeenCalledWith('Codando');

      // Emote button & number key shortcut (1-6)
      document.querySelector<HTMLButtonElement>('[data-emote="pylon"]')?.click();
      expect(onSendEmote).toHaveBeenCalledWith('pylon');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
      expect(onSendEmote).toHaveBeenCalledWith('vibe');

      // Pomodoro timer toggle, tick, complete, and reset
      expect(hud.getPomodoroState().remainingSec).toBe(25 * 60);
      document.querySelector<HTMLButtonElement>('[data-pomodoro="toggle"]')?.click();
      expect(hud.getPomodoroState().running).toBe(true);
      vi.advanceTimersByTime(25 * 60 * 1000);
      expect(onPomodoroComplete).toHaveBeenCalledWith('focus');
      expect(hud.getPomodoroState().mode).toBe('break');
      expect(hud.getPomodoroState().remainingSec).toBe(5 * 60);
      document.querySelector<HTMLButtonElement>('[data-pomodoro="mode"]')?.click();
      expect(hud.getPomodoroState().mode).toBe('focus');
      document.querySelector<HTMLButtonElement>('[data-pomodoro="reset"]')?.click();
      expect(hud.getPomodoroState().remainingSec).toBe(25 * 60);

      hud.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ClockSyncedOSRSRadio, AmbientSoundscape & OSRSSoundEngine', () => {
  it('computes identical deterministic track & beat positions for the same wall-clock timestamp', () => {
    const timestamp = Date.UTC(2026, 5, 10, 12, 0, 0);
    const posA = computeClockSyncedPosition(timestamp, OSRS_RADIO_PLAYLIST);
    const posB = computeClockSyncedPosition(timestamp, OSRS_RADIO_PLAYLIST);

    expect(posA).toEqual(posB);
    expect(posA.trackIndex).toBeGreaterThanOrEqual(0);
    expect(posA.trackIndex).toBeLessThan(OSRS_RADIO_PLAYLIST.length);
    expect(posA.progressRatio).toBeGreaterThanOrEqual(0);
    expect(posA.progressRatio).toBeLessThanOrEqual(1);
    expect(RADIO_STATIONS.map((s) => s.id)).toEqual(['lofi', 'terran', 'osrs']);
  });

  it('rotates through curated YouTube stations deterministically from epoch', () => {
    const epoch = Date.UTC(2026, 0, 1, 0, 0, 0);
    const pos0 = computeClockSyncedPosition(epoch, OSRS_RADIO_PLAYLIST);
    expect(pos0.trackIndex).toBe(0);
    expect(pos0.track.id).toBe('lofi_lobby_mix');
    expect(pos0.track.youtubeVideoId).toBe('x6ujm9B-vAc');

    const t1 = epoch + OSRS_RADIO_PLAYLIST[0].durationSec * 1000 + 500;
    const pos1 = computeClockSyncedPosition(t1, OSRS_RADIO_PLAYLIST);
    expect(pos1.trackIndex).toBe(1);
    expect(pos1.track.id).toBe('lofi_1am_study');

    // Manual track override keeps position sync while pinning track index
    const pinned = computeClockSyncedPosition(epoch + 10_000, OSRS_RADIO_PLAYLIST, 3);
    expect(pinned.trackIndex).toBe(3);
    expect(pinned.track.stationId).toBe('terran');
    expect(pinned.stepIndex).toBeGreaterThan(0);
  });

  it('runs OSRSSoundEngine, AmbientSoundscape, and ClockSyncedOSRSRadio safely in headless jsdom', () => {
    const sfx = new OSRSSoundEngine();
    sfx.setVolume(0.8);
    expect(sfx.getVolume()).toBe(0.8);
    expect(() => {
      sfx.playSkillTick('woodcutting', true);
      sfx.playSkillTick('mining', true);
      sfx.playSkillTick('fishing', true);
      sfx.playSkillTick('firemaking', true);
      sfx.playSkillTick('cooking', true);
      sfx.playLevelUp();
      sfx.playCindermawRoar();
      sfx.playUiClick();
      sfx.playEquip();
    }).not.toThrow();
    sfx.dispose();

    const ambient = new AmbientSoundscape();
    ambient.setLevels({ rain: 0.4, campfire: 0.25, breeze: 0.1 });
    expect(ambient.getLevels()).toEqual({ rain: 0.4, campfire: 0.25, breeze: 0.1 });
    ambient.setMuted(true);
    expect(ambient.isMuted()).toBe(true);
    ambient.dispose();

    const radio = new ClockSyncedOSRSRadio();
    radio.setVolume(0.4);
    expect(radio.getVolume()).toBe(0.4);
    radio.selectStation('terran');
    expect(radio.getStationId()).toBe('terran');
    expect(radio.getPosition().track.stationId).toBe('terran');
    radio.start();
    expect(radio.isPlaying()).toBe(true);
    radio.nextTrack();
    expect(radio.getState().autoClockSync).toBe(false);
    radio.selectTrack(null);
    expect(radio.getState().autoClockSync).toBe(true);
    radio.stop();
    expect(radio.isPlaying()).toBe(false);
    radio.dispose();
  });
});

describe('AuthModal (Login Required)', () => {
  it('omits Guest mode button and renders unreachable backend notice on open', async () => {
    const onLogin = vi.fn().mockResolvedValue({ ok: true });
    const onRegister = vi.fn().mockResolvedValue({ ok: true });
    const modal = new AuthModal({
      container: document.body,
      callbacks: { onLogin, onRegister },
    });

    modal.open(
      'login',
      null,
      'Backend API is currently unreachable. Login is required to enter the lobby and save progress.',
    );

    expect(modal.isOpen()).toBe(true);
    expect(document.querySelector('[data-auth-guest]')).toBeNull();
    expect(document.body.textContent).not.toContain('Convidado');
    expect(document.querySelector('[data-auth-error]')?.textContent).toContain(
      'Backend API is currently unreachable',
    );

    const userInput = document.querySelector<HTMLInputElement>('[data-auth-user]');
    const passInput = document.querySelector<HTMLInputElement>('[data-auth-pass]');
    const form = document.querySelector<HTMLFormElement>('[data-auth-form]');
    userInput!.value = 'OakSkiller';
    passInput!.value = 'secret123';
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await Promise.resolve();
    expect(onLogin).toHaveBeenCalledWith('OakSkiller', 'secret123');

    modal.destroy();
  });
});

describe('PR C — Shop Goals, Live Rates & Gear Logout', () => {
  it('toggles pinned Shop goal via Meta/Fixado buttons in ShopModal', () => {
    const onTogglePinGoal = vi.fn();
    const modal = new ShopModal({
      container: document.body,
      initialPinnedGoalId: null,
      callbacks: {
        onSellItem: vi.fn().mockResolvedValue(undefined),
        onSellAll: vi.fn().mockResolvedValue(undefined),
        onBuyItem: vi.fn().mockResolvedValue(undefined),
        onEquipItem: vi.fn(),
        onTogglePinGoal,
      },
    });
    modal.open(createMockPlayerState(), 'buy');

    const pinBtn = document.querySelector<HTMLButtonElement>(
      'button[data-pin-goal="iron_axe"]',
    );
    expect(pinBtn).not.toBeNull();
    expect(pinBtn?.textContent).toContain('Meta');
    pinBtn?.click();
    expect(onTogglePinGoal).toHaveBeenCalledWith('iron_axe');

    modal.setPinnedGoal('iron_axe');
    const pinnedBtn = document.querySelector<HTMLButtonElement>(
      'button[data-pin-goal="iron_axe"]',
    );
    expect(pinnedBtn?.textContent).toContain('Fixado');
    pinnedBtn?.click();
    expect(onTogglePinGoal).toHaveBeenCalledWith(null);

    modal.destroy();
  });

  it('displays live XP/h, GP/h, pinned Shop goal progress card, and unpin button in Skills tab', () => {
    const onUnpinGoal = vi.fn();
    const onLogoutAccount = vi.fn();
    const hud = new GameHUD({
      container: document.body,
      initialPinnedGoalId: 'iron_axe',
      callbacks: {
        onLightFire: vi.fn(),
        onCookItem: vi.fn(),
        onOpenCharacterCreator: vi.fn(),
        onLogoutAccount,
        onUnpinGoal,
        onSendChat: vi.fn(),
        onRadioTogglePlay: vi.fn(),
        onRadioToggleMute: vi.fn(),
        onRadioSelectTrack: vi.fn(),
        onRadioNextTrack: vi.fn(),
        onRadioPrevTrack: vi.fn(),
        onMusicVolumeChange: vi.fn(),
        onSfxVolumeChange: vi.fn(),
      },
    });
    hud.updatePlayerState(createMockPlayerState({ coins: 100 }));
    hud.updateRates(12500, 2000);
    hud.setActiveTab('skills');

    expect(document.querySelector('[data-role="rate-xp"]')?.textContent).toContain(
      '12,500 XP/h',
    );
    expect(document.querySelector('[data-role="rate-gp"]')?.textContent).toContain(
      '2,000 GP/h',
    );
    const goalCard = document.querySelector<HTMLElement>('.osrs-goal-card');
    expect(goalCard).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-action="unpin-goal"]')?.click();
    expect(onUnpinGoal).toHaveBeenCalledTimes(1);

    // Gear tab logout / switch account button
    hud.setActiveTab('equipment');
    const logoutBtn = document.querySelector<HTMLButtonElement>(
      '[data-action="logout-account"]',
    );
    expect(logoutBtn).not.toBeNull();
    expect(logoutBtn?.textContent).toContain('Trocar de Conta / Sair');
    logoutBtn?.click();
    expect(onLogoutAccount).toHaveBeenCalledTimes(1);

    hud.destroy();
  });
});
