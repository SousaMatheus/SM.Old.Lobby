// @vitest-environment node
import * as THREE from 'three';
import { it, expect } from 'vitest';
import { OldLobbyApp } from '../src/App';
import { GameEngine } from '../src/engine/GameEngine';
import { xpForLevel } from '../src/engine/xpTable';
import { OSRSCharacterAvatar } from '../src/character/OSRSCharacterAvatar';
import { OakbridgeLobbyWorld } from '../src/world/OakbridgeLobbyWorld';
import {
  buildOakbridgeEnvironment,
  createWorldMaterialPalette,
  disposeMaterialPalette,
  STATIC_WORLD_NODES,
  isWalkable,
  getTerrainHeight,
} from '../src/world';
it('approaches real walkable trunk and stone surfaces before impact', () => {
  const palette = createWorldMaterialPalette();
  const env = buildOakbridgeEnvironment(palette);
  const world = Object.assign(Object.create(OakbridgeLobbyWorld.prototype), {
    environment: env,
    campfires: { firesGroup: new THREE.Group() },
    contactRaycaster: new THREE.Raycaster(),
    isWalkable,
  });
  const engine = new GameEngine({ nodes: [...STATIC_WORLD_NODES] });
  const app = Object.assign(Object.create(OldLobbyApp.prototype), {
    world,
    engine,
    processEngineEvents: () => {},
  });
  const state = engine.getState();
  for (const skill of Object.values(state.skills)) {
    skill.level = 99;
    skill.xp = xpForLevel(99);
  }
  const avatar = new OSRSCharacterAvatar({ armorTrim: 'rune' });
  const nodes = STATIC_WORLD_NODES.filter((n) => /_(tree|rock)$/.test(n.kind));
  const results = [];
  for (const node of nodes) {
    const tree = node.kind.endsWith('_tree');
    const tool = tree ? 'bronze_axe' : 'bronze_pickaxe';
    const action = tree ? 'woodcutting' : 'mining';
    const clip = tree ? 'talho' : 'veio';
    const frame = tree ? 19 : 20;
    const pos = state.position;
    pos.x = -2;
    pos.z = 2;
    pos.y = 0;
    app.interactWithWorldNode(node);
    for (let i = 0; i < 750 && state.activeAction.type === 'walking'; i++)
      engine.step(32, Date.now() + i * 32);
    pos.y = getTerrainHeight(pos.x, pos.z);
    avatar.group.position.set(pos.x, pos.y, pos.z);
    avatar.group.rotation.y = pos.rotationY;
    const hit = world.resolveSkillContactPoint(
      node.id,
      avatar.group.position,
      pos.y + (tree ? 0.97 : 0.6),
    );
    const ref = new THREE.Vector3(
      ...((tree ? [-0.11679, 0.9713, 0.99567] : [-0.06331, 0.60245, 0.96524]) as [
        number,
        number,
        number,
      ]),
    );
    const offset = avatar.group
      .worldToLocal(hit.point.clone())
      .sub(ref)
      .clampLength(0, 0.145);
    let gap = Infinity;
    for (let k = 0; k <= frame; k++) {
      const out = avatar.updateAnimation(
        action,
        results.length * 2 + k * 0.0375,
        tool,
        {
          startedAt: 1,
          targetNodeId: node.id,
          elapsedSkillMs: k * 37.5,
          tickDurationMs: 2400,
          contactOffsetLocal: offset,
        },
      );
      gap = hit.point.distanceTo(out.contactWorldPos!);
    }
    results.push({
      id: node.id,
      clip,
      action: state.activeAction.type,
      walkable: isWalkable(pos.x, pos.z),
      gap: +gap.toFixed(4),
    });
  }
  expect(results).toHaveLength(22);
  expect(
    results.filter(
      (x) =>
        !x.walkable || x.gap > 0.055 || !['mining', 'woodcutting'].includes(x.action),
    ),
  ).toEqual([]);
  avatar.dispose();
  env.dispose();
  disposeMaterialPalette(palette);
}, 30000);
