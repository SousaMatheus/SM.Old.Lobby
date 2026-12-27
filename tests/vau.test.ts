// @vitest-environment jsdom
import * as THREE from 'three';
import { it, expect, vi } from 'vitest';
import { OldLobbyApp } from '../src/App';
import { GameEngine } from '../src/engine/GameEngine';
import { IdleSession, IDLE_LIMIT_MS } from '../src/idleSession';
import { OSRSCharacterAvatar } from '../src/character/OSRSCharacterAvatar';
import { GLB_ASSET_MARKERS } from '../src/character/skillPosesData';
import { sampleAtmosphereLook } from '../src/world/atmosphere';
import { SHOP_ITEMS, RESOURCE_SELL_PRICES } from '../src/engine/shopCatalog';
import { hasPreviewSource } from '../src/ui/ItemPreview';
import { buildGideon } from '../src/world/gideon';
import { isWalkable, STATIC_WORLD_NODES } from '../src/world/worldLayout';

it('expires after exactly 35 minutes, including restore and late input', () => {
  const idle = new IdleSession();
  idle.start('qa', 1000);
  expect(IDLE_LIMIT_MS).toBe(2_100_000);
  expect(idle.expired(2100999)).toBe(false);
  idle.touch(2101000);
  expect(idle.expired(2101000)).toBe(true);
  idle.stop();
  idle.start('qa', 2102000, true);
  expect(idle.expired(2102000)).toBe(true);
  idle.start('qa', 2102000);
  idle.touch(2103000);
  expect(idle.expired(4202999)).toBe(false);
  expect(idle.expired(4203000)).toBe(true);
  idle.stop();
  expect(idle.expired(5203000)).toBe(false);
});

it('interpolates the rain tint through the old threshold', () => {
  for (const phase of [0, 0.22, 0.45, 0.58, 0.76]) {
    const x = sampleAtmosphereLook(phase, 0.1999),
      y = sampleAtmosphereLook(phase, 0.2001);
    expect(Math.abs(x.fogFar - y.fogFar)).toBeLessThan(0.01);
    const a = sampleAtmosphereLook(phase, false),
      b = sampleAtmosphereLook(phase, true);
    expect(sampleAtmosphereLook(phase, 0.5).sunIntensity).toBeCloseTo(
      (a.sunIntensity + b.sunIntensity) / 2,
      6,
    );
  }
});

it('removes the central booth including its collision', () => {
  expect(isWalkable(4.8, -4.8)).toBe(true);
  expect(STATIC_WORLD_NODES.some((n) => n.kind === 'radio_booth')).toBe(false);
});

it('keeps the new merchant under the existing canopy', () => {
  const mesh = buildGideon();
  const box = new THREE.Box3().setFromObject(mesh);
  expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
  expect(box.max.y).toBeLessThan(2.18);
  expect(mesh.children.length).toBeLessThanOrEqual(10);
});

it('maps all trade goods to sources for the 3D view', () => {
  for (const id of Object.keys(RESOURCE_SELL_PRICES))
    expect(hasPreviewSource(id), id).toBe(true);
  for (const item of SHOP_ITEMS)
    expect(hasPreviewSource(item.itemId, item.slot), item.id).toBe(true);
});

for (const bodyType of ['male', 'female'] as const) {
  it('right hand weapon and left shield from all four directions · ' + bodyType, () => {
    const a = new OSRSCharacterAvatar({
      bodyType,
      armorTrim: 'rune',
      heldTool: 'bronze_axe',
    });
    a.updateAnimation('idle', 0);
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      a.group.rotation.y = yaw;
      const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const right = forward.cross(new THREE.Vector3(0, 1, 0));
      for (const [name, sign] of [
        ['tool_anchor', 1],
        ['shield_anchor', -1],
      ] as const) {
        const part = a.group.getObjectByName(name)!;
        expect(part.visible).toBe(true);
        expect(
          part.getWorldPosition(new THREE.Vector3()).dot(right) * sign,
        ).toBeGreaterThan(0.12);
      }
    }
    a.dispose();
  });
  for (const action of ['mining', 'woodcutting'] as const) {
    it(
      'keeps both hands on the handle through impact · ' + bodyType + ' ' + action,
      () => {
        const tool = action === 'mining' ? 'bronze_pickaxe' : 'bronze_axe';
        const a = new OSRSCharacterAvatar({
          bodyType,
          armorTrim: 'rune',
          heldTool: tool,
        });
        a.updateAnimation('idle', 0);
        const anchor = a.group.getObjectByName('tool_anchor')!;
        const before = anchor.getWorldPosition(new THREE.Vector3());
        const tip = new THREE.Vector3(...GLB_ASSET_MARKERS[tool].contact);
        const beforeTip = anchor.localToWorld(tip.clone());
        let peak = 0;
        const slot = a.group.getObjectByName('action_tool_slot')!;
        for (let i = 0; i < 193; i++) {
          const t = (i + 1) / 60;
          a.updateAnimation(action, t, tool, {
            startedAt: 100,
            tickDurationMs: 2400,
            elapsedSkillMs: t * 1000,
            contactOffsetLocal: new THREE.Vector3(0.02, -0.04, 0.05),
          });
          expect(a.group.getObjectByName('shield_anchor')!.visible).toBe(false);
          if (i === 0) {
            expect(
              slot.getWorldPosition(new THREE.Vector3()).distanceTo(before),
            ).toBeLessThan(0.055);
            expect(slot.localToWorld(tip.clone()).distanceTo(beforeTip)).toBeLessThan(
              0.1,
            );
          }
          for (const side of ['R', 'L']) {
            if (side === 'L' && t < 0.16) continue;
            const wrist = a.group.getObjectByName(
              (side === 'R' ? 'right' : 'left') + '_wrist_pivot',
            )!;
            const grip = slot.localToWorld(
              new THREE.Vector3(...GLB_ASSET_MARKERS[tool]['grip_' + side]),
            );
            peak = Math.max(
              peak,
              grip.distanceTo(wrist.getWorldPosition(new THREE.Vector3())),
            );
          }
        }
        expect(peak).toBeLessThanOrEqual(0.005);
        const oldHandle = slot.getWorldPosition(new THREE.Vector3());
        a.updateAnimation(action, 194 / 60, tool, {
          startedAt: 200,
          elapsedSkillMs: 0,
          tickDurationMs: 2400,
        });
        expect(
          slot.getWorldPosition(new THREE.Vector3()).distanceTo(oldHandle),
        ).toBeLessThan(0.055);
        a.dispose();
      },
    );
  }
}

it('saves once, closes shop and signs out once on concurrent inactivity and manual exit', async () => {
  vi.useFakeTimers();
  try {
    const now = 10000000;
    vi.setSystemTime(now);
    const idle = new IdleSession();
    idle.start('localQA', now);
    const log: string[] = [];
    const app = Object.assign(Object.create(OldLobbyApp.prototype), {
      idle,
      engine: new GameEngine(),
      remotePlayers: new Map(),
      world: { getInteractableNodes: () => [] },
      sessionDisplaced: false,
      isDisposed: false,
      logoutPending: null,
      accountSessionCounter: 1,
      saveRevision: 1,
      failedSaveRevision: 0,
      saveQueued: false,
      inFlightSave: null,
      saveTimer: setTimeout(() => {}, 350),
      repository: {
        isAuthenticated: () => true,
        savePlayer: async () => {
          log.push('save');
        },
        logout: async () => {
          log.push('logout');
        },
      },
      shopModal: { close: () => log.push('shop') },
      localAvatar: { setLoadout: vi.fn() },
      creator: { close: vi.fn() },
      hud: {
        updateOnlineCount: vi.fn(),
        updateSaveStatus: vi.fn(),
        updateRates: vi.fn(),
        updatePlayerState: vi.fn(),
        updateAccountStatus: vi.fn(),
      },
      network: { disconnect: () => log.push('disconnect') },
      authModal: { open: vi.fn() },
    });
    vi.setSystemTime(now + IDLE_LIMIT_MS - 1);
    expect(app.checkIdle()).toBe(false);
    vi.setSystemTime(now + IDLE_LIMIT_MS);
    expect(app.checkIdle()).toBe(true);
    await app.performLogout();
    expect(log).toEqual(['shop', 'save', 'logout', 'disconnect']);
    expect(app.authModal.open).toHaveBeenCalledWith(
      'login',
      null,
      expect.stringContaining('35 minutos'),
    );
    expect(app.checkIdle()).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
