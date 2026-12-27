// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OSRS_RADIO_PLAYLIST } from '../../src/audio';
import { createStarterOwnedEquipment } from '../../src/engine/shopCatalog';
import { CURRENT_ECONOMY_VERSION, type PlayerState } from '../../src/types/contracts';
import { CharacterCreatorModal, GameHUD, ShopModal } from '../../src/ui';
import { OSRSCameraController } from '../../src/world/osrsCameraController';

function createMobileMockPlayerState(overrides?: Partial<PlayerState>): PlayerState {
  return {
    id: 'mobile-player-1',
    combatLevel: 3,
    loadout: {
      username: 'MobileSkiller',
      armorTrim: 'none',
      amulet: 'none',
      cape: 'none',
      heldTool: 'bronze_axe',
      bodyType: 'female',
      hairColor: '#eab308',
    },
    skills: {
      woodcutting: { skill: 'woodcutting', level: 1, xp: 0 },
      fishing: { skill: 'fishing', level: 1, xp: 0 },
      cooking: { skill: 'cooking', level: 1, xp: 0 },
      firemaking: { skill: 'firemaking', level: 1, xp: 0 },
      mining: { skill: 'mining', level: 1, xp: 0 },
    },
    inventory: {
      logs: {
        itemId: 'logs',
        noted: true,
        quantity: 25,
        totalAcquisitionMs: 90_000,
        lastUnitAcquisitionMs: 3_600,
        firstAcquiredAt: 1_700_000_000_000,
        lastAcquiredAt: 1_700_000_090_000,
      },
    },
    coins: 0,
    ownedEquipment: createStarterOwnedEquipment(),
    economyVersion: CURRENT_ECONOMY_VERSION,
    position: { x: 0, y: 0, z: 4, rotationY: 0 },
    activeAction: { type: 'idle', startedAt: 0, elapsedSkillMs: 0 },
    updatedAt: 1_700_000_090_000,
    ...overrides,
  };
}

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: height,
  });
}

function createTouchEvent(
  type: string,
  touches: Array<{ clientX: number; clientY: number }>,
  changedTouches?: Array<{ clientX: number; clientY: number }>,
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: touches });
  Object.defineProperty(event, 'changedTouches', {
    value: changedTouches ?? touches,
  });
  return event;
}

beforeEach(() => {
  window.localStorage.clear();
  setViewport(390, 844);
});

afterEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
  setViewport(1024, 768);
});

describe('Mobile Touch Camera Controls (OSRSCameraController)', () => {
  it('orbits yaw & pitch on 1-finger drag (> 10px), clamps pitch, and flags drag state', () => {
    const canvas = document.createElement('canvas');
    const camera = new THREE.PerspectiveCamera(48, 390 / 844, 0.2, 220);
    const controller = new OSRSCameraController(camera, canvas, {
      initialYaw: 0,
      initialPitch: 0.56,
      minPitch: 0.26,
      maxPitch: 1.32,
    });

    canvas.dispatchEvent(
      createTouchEvent('touchstart', [{ clientX: 150, clientY: 300 }]),
    );
    canvas.dispatchEvent(
      createTouchEvent('touchmove', [{ clientX: 250, clientY: 360 }]),
    );

    expect(controller.getYaw()).toBeLessThan(0);
    expect(controller.getPitch()).toBeGreaterThan(0.56);
    expect(controller.wasRecentlyDragging()).toBe(true);

    // Extreme vertical drag clamps strictly at maxPitch
    canvas.dispatchEvent(
      createTouchEvent('touchmove', [{ clientX: 250, clientY: 1200 }]),
    );
    expect(controller.getPitch()).toBe(1.32);

    canvas.dispatchEvent(createTouchEvent('touchend', []));
    expect(controller.wasRecentlyDragging(500)).toBe(true);

    controller.dispose();
  });

  it('treats short 1-finger tap (< 10px) as tap without orbiting or dragging', () => {
    const canvas = document.createElement('canvas');
    const camera = new THREE.PerspectiveCamera(48, 390 / 844, 0.2, 220);
    const controller = new OSRSCameraController(camera, canvas, {
      initialYaw: 0.2,
      initialPitch: 0.56,
    });

    canvas.dispatchEvent(
      createTouchEvent('touchstart', [{ clientX: 150, clientY: 300 }]),
    );
    canvas.dispatchEvent(
      createTouchEvent('touchmove', [{ clientX: 154, clientY: 303 }]),
    );
    canvas.dispatchEvent(createTouchEvent('touchend', []));

    expect(controller.getYaw()).toBeCloseTo(0.2, 5);
    expect(controller.getPitch()).toBeCloseTo(0.56, 5);
    expect(controller.wasRecentlyDragging()).toBe(false);

    controller.dispose();
  });

  it('handles 2-finger pinch zoom in & out with min/max clamps and cleans up on touchcancel/dispose', () => {
    const canvas = document.createElement('canvas');
    const camera = new THREE.PerspectiveCamera(48, 390 / 844, 0.2, 220);
    const controller = new OSRSCameraController(camera, canvas, {
      initialDistance: 17,
      minDistance: 7,
      maxDistance: 34,
    });

    // Start pinch 200px apart
    canvas.dispatchEvent(
      createTouchEvent('touchstart', [
        { clientX: 100, clientY: 300 },
        { clientX: 300, clientY: 300 },
      ]),
    );
    // Pinch closer (100px apart) -> zoom out (distance increases)
    canvas.dispatchEvent(
      createTouchEvent('touchmove', [
        { clientX: 150, clientY: 300 },
        { clientX: 250, clientY: 300 },
      ]),
    );
    expect(controller.getTargetDistance()).toBeGreaterThan(17);
    expect(controller.wasRecentlyDragging()).toBe(true);

    // Spread very far apart -> zoom in clamped at minDistance
    canvas.dispatchEvent(
      createTouchEvent('touchmove', [
        { clientX: -500, clientY: 300 },
        { clientX: 900, clientY: 300 },
      ]),
    );
    expect(controller.getTargetDistance()).toBe(7);

    // Pinch very close together -> zoom out clamped at maxDistance
    canvas.dispatchEvent(
      createTouchEvent('touchmove', [
        { clientX: 199, clientY: 300 },
        { clientX: 201, clientY: 300 },
      ]),
    );
    expect(controller.getTargetDistance()).toBe(34);

    canvas.dispatchEvent(createTouchEvent('touchcancel', []));
    expect(() => controller.dispose()).not.toThrow();
  });
});

describe('Mobile Responsive GameHUD (390×844 & 375×667)', () => {
  function createHud() {
    const callbacks = {
      onLogoutAccount: vi.fn(),
      onLightFire: vi.fn(),
      onCookItem: vi.fn(),
      onOpenCharacterCreator: vi.fn(),
      onOpenShop: vi.fn(),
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
    hud.updatePlayerState(createMobileMockPlayerState());
    return { hud, callbacks };
  }

  it('shows confirmed balances inside the bag and exposes sign out', () => {
    const { hud, callbacks } = createHud();
    hud.setActiveTab('inventory');
    hud.updateAccountStatus('Conta: Ana', true);
    for (const coins of [0, 62, 154000001, 1, 0]) {
      hud.updatePlayerState(createMobileMockPlayerState({ coins }));
      expect(document.querySelector('[data-role="bag-gp"]')?.textContent).toBe(
        coins.toLocaleString('pt-BR') + ' GP',
      );
    }
    const button = document.querySelector<HTMLButtonElement>(
      '[data-action="exit-session"]',
    )!;
    expect(button.hidden).toBe(false);
    button.click();
    expect(callbacks.onLogoutAccount).toHaveBeenCalledOnce();
    hud.updateAccountStatus('Entrar', false);
    expect(button.hidden).toBe(true);
    hud.destroy();
  });

  it('defaults side panel to collapsed on mobile (390×844) and expands when a tab is tapped', () => {
    const { hud } = createHud();
    const panel = document.querySelector<HTMLElement>('.osrs-stone-panel');
    expect(panel?.classList.contains('is-collapsed')).toBe(true);

    hud.setActiveTab('equipment');
    expect(panel?.classList.contains('is-collapsed')).toBe(false);

    document.querySelector<HTMLButtonElement>('[data-action="toggle-panel"]')?.click();
    expect(panel?.classList.contains('is-collapsed')).toBe(true);

    hud.destroy();
  });

  it('keeps side panel expanded by default on desktop (1280×720)', () => {
    setViewport(1280, 720);
    const { hud } = createHud();
    const panel = document.querySelector<HTMLElement>('.osrs-stone-panel');
    expect(panel?.classList.contains('is-collapsed')).toBe(false);
    hud.destroy();
  });

  it('opens ShopModal via GP pill tap and clamps context menu & tooltips inside 390×844', () => {
    const { hud, callbacks } = createHud();

    document.querySelector<HTMLButtonElement>('[data-role="gp-pill"]')?.click();
    expect(callbacks.onOpenShop).toHaveBeenCalledTimes(1);

    // Context menu requested near bottom-right corner clamps within mobile screen
    hud.showContextMenu(385, 835, [
      { action: 'Chop', target: 'Tree', onSelect: vi.fn() },
    ]);
    const menu = document.querySelector<HTMLDivElement>(
      '[data-testid="osrs-context-menu"]',
    )!;
    const menuLeft = parseFloat(menu.style.left);
    const menuTop = parseFloat(menu.style.top);
    expect(menuLeft).toBeGreaterThanOrEqual(8);
    expect(menuLeft).toBeLessThanOrEqual(190);
    expect(menuTop).toBeGreaterThanOrEqual(8);
    expect(menuTop).toBeLessThanOrEqual(604);

    // Tooltip requested at narrow screen edge clamps cleanly inside viewport
    hud.setActiveTab('inventory');
    const logSlot = document.querySelector<HTMLButtonElement>('[data-item-id="logs"]')!;
    logSlot.dispatchEvent(new MouseEvent('mouseenter', { clientX: 380, clientY: 700 }));
    const tooltip = document.querySelector<HTMLDivElement>(
      '[data-testid="osrs-tooltip"]',
    )!;
    const tipLeft = parseFloat(tooltip.style.left);
    expect(tipLeft).toBeGreaterThanOrEqual(8);
    expect(tipLeft).toBeLessThanOrEqual(390 - 260 - 8);

    hud.destroy();
  });
});

describe('Mobile ShopModal & CharacterCreatorModal (390×844)', () => {
  it('navigates ShopModal tabs, filters Armaduras/Capas, and closes on backdrop click', async () => {
    const modal = new ShopModal({
      container: document.body,
      callbacks: {
        onSellItem: vi.fn().mockResolvedValue(undefined),
        onSellAll: vi.fn().mockResolvedValue(undefined),
        onBuyItem: vi.fn().mockResolvedValue(undefined),
        onEquipItem: vi.fn(),
      },
    });
    modal.open(createMobileMockPlayerState(), 'sell');
    expect(modal.isOpen()).toBe(true);
    expect(document.querySelector('[data-preview="logs"]')).not.toBeNull();

    document.querySelector<HTMLButtonElement>('[data-shop-tab="buy"]')?.click();
    const currentRows = document.querySelectorAll('[data-shop-item]');
    expect(currentRows.length).toBeGreaterThan(0);
    currentRows.forEach((row) =>
      expect(row.querySelector<HTMLButtonElement>('[data-preview]')?.disabled).toBe(
        false,
      ),
    );
    const filterButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.osrs-shop-filters button'),
    );
    filterButtons.find((b) => b.textContent === 'Armaduras')?.click();
    expect(
      document.querySelector('[data-shop-item="dominion_sovereign"]'),
    ).not.toBeNull();
    expect(document.querySelector('[data-shop-item="iron_axe"]')).toBeNull();

    filterButtons.find((b) => b.textContent === 'Capas')?.click();
    expect(
      document.querySelector('[data-shop-item="woodcutting_cape"]'),
    ).not.toBeNull();
    expect(document.querySelector('[data-shop-item="max_cape"]')).not.toBeNull();

    // Backdrop click closes cleanly
    const overlay = document.querySelector<HTMLDivElement>('.osrs-shop-overlay')!;
    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(modal.isOpen()).toBe(false);

    modal.destroy();
  });

  it('switches Masculino/Feminino and enforces unowned locks in CharacterCreatorModal', () => {
    const onConfirm = vi.fn();
    const modal = new CharacterCreatorModal({
      container: document.body,
      initialLoadout: createMobileMockPlayerState().loadout,
      ownedEquipment: createStarterOwnedEquipment(),
      onLoadoutChange: vi.fn(),
      onConfirm,
    });
    modal.open();

    const domBtn = document.querySelector<HTMLButtonElement>(
      '[data-field="armorTrim"][data-value="dominion_sovereign"]',
    );
    expect(domBtn?.disabled).toBe(true);

    document
      .querySelector<HTMLButtonElement>('[data-field="bodyType"][data-value="male"]')
      ?.click();
    expect(modal.getLoadout().bodyType).toBe('male');

    document.querySelector<HTMLButtonElement>('[data-action="confirm"]')?.click();
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ bodyType: 'male' }),
    );
    modal.destroy();
  });
});

describe('Mobile HTML & CSS Layout Contracts', () => {
  it('declares safe-area viewport, touch-action: none, overlay pointer-events, and <=760px rules', () => {
    const rootDir = resolve(__dirname, '../..');
    const html = readFileSync(resolve(rootDir, 'index.html'), 'utf8');
    const css = readFileSync(resolve(rootDir, 'src/styles/osrs-theme.css'), 'utf8');

    expect(html).toContain('viewport-fit=cover');
    expect(css).toContain('touch-action: none;');

    // Verify base modal overlays explicitly re-enable pointer-events inside ui-root (pointer-events: none)
    for (const selector of [
      '.osrs-creator-overlay',
      '.osrs-auth-overlay',
      '.osrs-shop-overlay',
      '.osrs-displaced-overlay',
    ]) {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = css.match(new RegExp(`^${escaped} \\{([^}]*)\\}`, 'm'));
      expect(match, `Missing base rule for ${selector}`).not.toBeNull();
      expect(match![1], `${selector} must have pointer-events: auto`).toContain(
        'pointer-events: auto;',
      );
    }

    const mediaIdx = css.indexOf('@media (max-width: 760px)');
    expect(mediaIdx).toBeGreaterThan(-1);
    const mobileCss = css.slice(mediaIdx);
    for (const required of [
      '.osrs-top-bar-left',
      '.osrs-xp-tracker',
      '.osrs-minimap-wrap',
      '.osrs-stone-panel',
      '.osrs-radio-tv',
      '.osrs-shop-panel',
      '.osrs-save-pill',
      '.osrs-mobile-chat-btn',
      '.is-mobile-chat-open .osrs-chatbox',
      '.is-mobile-chat-open .osrs-emote-bar',
    ]) {
      expect(mobileCss, `Missing mobile rule for ${required}`).toContain(required);
    }

    // Custom SVG favicon must exist and be linked in index.html
    expect(existsSync(resolve(rootDir, 'public/favicon.svg'))).toBe(true);
    expect(html).toContain('href="./favicon.svg"');

    // Mobile chatbox must stack header & body vertically
    const chatDrawerMatch = mobileCss.match(
      /\.is-mobile-chat-open \.osrs-chatbox \{([^}]*)\}/,
    );
    expect(chatDrawerMatch).not.toBeNull();
    expect(chatDrawerMatch![1]).toContain('flex-direction: column;');
  });

  it('toggles mobile chat/emote drawer mutually exclusively with stone panel and hides mini-TV on <=760px', () => {
    setViewport(390, 844);
    const hud = new GameHUD({
      container: document.body,
      playlist: OSRS_RADIO_PLAYLIST,
      callbacks: {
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
      },
    });
    const chatBtn = document.querySelector<HTMLButtonElement>(
      '[data-action="toggle-mobile-chat"]',
    );
    const panel = document.querySelector<HTMLElement>('.osrs-stone-panel');
    const miniTv = document.querySelector<HTMLElement>('[data-role="radio-mini-tv"]');
    expect(chatBtn).not.toBeNull();

    // Opening mobile chat drawer collapses stone panel and hides mini-TV
    chatBtn?.click();
    expect(hud.isMobileChatOpen()).toBe(true);
    expect(panel?.classList.contains('is-collapsed')).toBe(true);
    expect(miniTv?.classList.contains('is-visible')).toBe(false);

    // Expanding stone panel (e.g. Radio tab) closes mobile chat drawer and keeps mini-TV hidden
    hud.setActiveTab('radio');
    expect(hud.isMobileChatOpen()).toBe(false);
    expect(panel?.classList.contains('is-collapsed')).toBe(false);
    expect(miniTv?.classList.contains('is-visible')).toBe(false);

    hud.destroy();
  });
});
