import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { WorldFire } from '../../src/types/contracts';
import {
  BENCH_SEATS,
  buildCindermawLairAndDragon,
  buildOakbridgeEnvironment,
  CAMPFIRE_LIGHT_POOL_SIZE,
  CampfireManager,
  clampToWalkable,
  createWorldMaterialPalette,
  disposeMaterialPalette,
  findPath,
  getBenchSeatTransform,
  getInteractableNodes,
  getTerrainHeight,
  hasLineOfSight,
  isWalkable,
  PLAYER_SPAWN_POSITION,
  resolveGraphicsQualityTier,
  SkillParticleSystem,
  STATIC_WORLD_NODES,
  WORLD_BOUNDS,
  WORLD_CREATURES,
} from '../../src/world';
import { GameEngine } from '../../src/engine/GameEngine';
import { xpForLevel } from '../../src/engine/xpTable';

const FORBIDDEN_ANIMALS = [
  'cow',
  'chicken',
  'goblin',
  'cat',
  'capybara',
  'duck',
  'bird',
  'sheep',
  'dog',
  'rat',
  'spider',
  'frog',
];

describe('Oakbridge + Lofi Lobby 3D World Layout & Interactables', () => {
  it('registers all required OSRS + Lofi Lobby + StarCraft II interactable node kinds', () => {
    const kinds = new Set(STATIC_WORLD_NODES.map((n) => n.kind));

    expect(kinds.has('merchant_npc')).toBe(true);
    expect(kinds.has('normal_tree')).toBe(true);
    expect(kinds.has('oak_tree')).toBe(true);
    expect(kinds.has('willow_tree')).toBe(true);
    expect(kinds.has('yew_tree')).toBe(true);
    expect(kinds.has('magic_tree')).toBe(true);
    expect(kinds.has('redwood_tree')).toBe(true);
    expect(kinds.has('copper_rock')).toBe(true);
    expect(kinds.has('iron_rock')).toBe(true);
    expect(kinds.has('coal_rock')).toBe(true);
    expect(kinds.has('mithril_rock')).toBe(true);
    expect(kinds.has('adamantite_rock')).toBe(true);
    expect(kinds.has('runite_rock')).toBe(true);
    expect(kinds.has('rich_mineral_rock')).toBe(true);
    expect(kinds.has('fishing_spot_net')).toBe(true);
    expect(kinds.has('fishing_spot_fly')).toBe(true);
    expect(kinds.has('fishing_spot_cage')).toBe(true);
    expect(kinds.has('fishing_spot_harpoon')).toBe(true);
    expect(kinds.has('fishing_spot_shark')).toBe(true);
    expect(kinds.has('fishing_spot_angler')).toBe(true);
    expect(kinds.has('cooking_range')).toBe(true);
    expect(kinds.has('bench')).toBe(true);
    expect(kinds.has('radio_booth')).toBe(true);
    expect(kinds.has('verdant_dragon')).toBe(true);
    expect(kinds.has('scenic_landmark')).toBe(true);

    const ids = new Set(STATIC_WORLD_NODES.map((n) => n.id));
    expect(ids.has('merchant-gideon')).toBe(true);
    expect(ids.has('protoss-pylon')).toBe(true);
    expect(ids.has('vespene-geyser')).toBe(true);
    expect(ids.has('terran-bunker-outpost')).toBe(true);
    expect(ids.has('terran-supply-depot')).toBe(true);
  });

  it('marks every gathering and skilling station node as infinite: true', () => {
    const skillNodeKinds = new Set([
      'normal_tree',
      'oak_tree',
      'willow_tree',
      'yew_tree',
      'magic_tree',
      'redwood_tree',
      'copper_rock',
      'iron_rock',
      'coal_rock',
      'mithril_rock',
      'adamantite_rock',
      'runite_rock',
      'rich_mineral_rock',
      'fishing_spot_net',
      'fishing_spot_fly',
      'fishing_spot_cage',
      'fishing_spot_harpoon',
      'fishing_spot_shark',
      'fishing_spot_angler',
      'cooking_range',
    ]);
    const skillNodes = STATIC_WORLD_NODES.filter((n) => skillNodeKinds.has(n.kind));

    expect(skillNodes.length).toBeGreaterThanOrEqual(20);
    for (const node of skillNodes) {
      expect(node.infinite, `Expected ${node.id} to be infinite`).toBe(true);
    }
  });

  it('strictly enforces Cindermaw as the SOLE animal/creature in the entire world', () => {
    expect(WORLD_CREATURES).toEqual(['cindermaw-dragon']);

    const cindermawNodes = STATIC_WORLD_NODES.filter(
      (n) => n.kind === 'verdant_dragon',
    );
    expect(cindermawNodes).toHaveLength(1);
    expect(cindermawNodes[0].label).toContain('Cindermaw');
    expect(cindermawNodes[0].label).toContain('level-83');

    for (const node of STATIC_WORLD_NODES) {
      const hay = `${node.id} ${node.label} ${node.examineText}`.toLowerCase();
      for (const animal of FORBIDDEN_ANIMALS) {
        expect(hay).not.toContain(animal);
      }
    }
  });

  it('provides valid bench seat transforms for every plaza bench', () => {
    const benchNodes = STATIC_WORLD_NODES.filter((n) => n.kind === 'bench');
    expect(benchNodes.length).toBe(BENCH_SEATS.length);

    for (const bench of benchNodes) {
      const seat = getBenchSeatTransform(bench.id);
      expect(seat).not.toBeNull();
      expect(seat?.nodeId).toBe(bench.id);
    }
  });

  it('merges dynamic WorldFire campfires into interactable nodes and syncs 3D meshes', () => {
    const now = Date.now();
    const fires: WorldFire[] = [
      {
        id: 'fire-1',
        x: 1.5,
        z: 3.0,
        litBy: 'Zezima',
        createdAt: now,
        expiresAt: now + 60_000,
      },
      {
        id: 'fire-2',
        x: -2.0,
        z: 4.5,
        litBy: 'Hans',
        createdAt: now,
        expiresAt: now + 60_000,
      },
    ];

    const nodes = getInteractableNodes(fires);
    const campfires = nodes.filter((n) => n.kind === 'campfire');
    expect(campfires).toHaveLength(2);
    expect(campfires[0].id).toBe('fire-1');
    expect(campfires[0].examineText).toContain('Zezima');

    const palette = createWorldMaterialPalette();
    const manager = new CampfireManager(palette);
    manager.syncFires(fires);
    expect(manager.firesGroup.children).toHaveLength(2);
    expect(manager.firesGroup.children[0].userData.nodeId).toBe('fire-1');

    manager.update(1.25);

    // Expire one fire and confirm removal
    manager.syncFires([fires[0]]);
    expect(manager.firesGroup.children).toHaveLength(1);
    expect(manager.getActiveFires()).toHaveLength(1);

    manager.dispose();
    disposeMaterialPalette(palette);
  });

  it('keeps the scene light count constant when fires are lit or expire (no shader recompiles)', () => {
    const palette = createWorldMaterialPalette();
    const manager = new CampfireManager(palette);
    const countLights = (): number => {
      let count = 0;
      manager.root.traverse((obj) => {
        if (obj instanceof THREE.Light) count++;
      });
      return count;
    };
    const makeFire = (i: number): WorldFire => ({
      id: `fire-${i}`,
      x: i,
      z: 0,
      litBy: 'Zezima',
      createdAt: 0,
      expiresAt: 60_000,
    });

    expect(countLights()).toBe(CAMPFIRE_LIGHT_POOL_SIZE);
    const litIntensity = (): number =>
      manager.lightPool.filter((l) => l.intensity > 0).length;
    expect(litIntensity()).toBe(0);

    // Light more fires than the pool can serve
    const many = Array.from({ length: CAMPFIRE_LIGHT_POOL_SIZE + 2 }, (_, i) =>
      makeFire(i),
    );
    manager.syncFires(many);
    manager.update(0.5);
    expect(countLights()).toBe(CAMPFIRE_LIGHT_POOL_SIZE);
    expect(litIntensity()).toBe(CAMPFIRE_LIGHT_POOL_SIZE);
    expect(manager.firesGroup.children).toHaveLength(many.length);

    // Lights are positioned over their fires
    const lit = manager.lightPool[0];
    expect(lit.position.x).toBe(0);
    expect(lit.position.y).toBeGreaterThan(0);

    // Partial expiry: when lit fires expire, surviving lightless fires reuse the freed lights
    const survivors = many.slice(CAMPFIRE_LIGHT_POOL_SIZE);
    manager.syncFires(survivors);
    expect(countLights()).toBe(CAMPFIRE_LIGHT_POOL_SIZE);
    expect(litIntensity()).toBe(survivors.length);

    // All fires expire: pool remains, lights go dark and are reusable
    manager.syncFires([]);
    expect(countLights()).toBe(CAMPFIRE_LIGHT_POOL_SIZE);
    expect(litIntensity()).toBe(0);
    manager.syncFires([makeFire(9)]);
    expect(litIntensity()).toBe(1);

    manager.dispose();
    disposeMaterialPalette(palette);
  });

  it('shares campfire geometries across fires (incl. colored magic/redwood flames) instead of allocating per ignition', () => {
    const palette = createWorldMaterialPalette();
    const manager = new CampfireManager(palette);
    manager.syncFires([
      { id: 'a', x: 0, z: 0, litBy: 'x', createdAt: 0, expiresAt: 1, logType: 'logs' },
      {
        id: 'b',
        x: 2,
        z: 0,
        litBy: 'x',
        createdAt: 0,
        expiresAt: 1,
        logType: 'magic_logs',
      },
      {
        id: 'c',
        x: 4,
        z: 0,
        litBy: 'x',
        createdAt: 0,
        expiresAt: 1,
        logType: 'redwood_logs',
      },
    ]);
    const geometries = new Set<THREE.BufferGeometry>();
    manager.firesGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) geometries.add(obj.geometry);
    });
    expect(geometries.size).toBe(5);

    manager.dispose();
    disposeMaterialPalette(palette);
  });
});

describe('Walkability & Collision Bounds', () => {
  it('allows walking on spawn, courtyard, plaza, wooden bridge, and fishing pier', () => {
    expect(isWalkable(PLAYER_SPAWN_POSITION.x, PLAYER_SPAWN_POSITION.z)).toBe(true);
    expect(isWalkable(-7.5, 0)).toBe(true); // Castle courtyard
    expect(isWalkable(2.0, 1.0)).toBe(true); // Lofi plaza
    expect(isWalkable(17.5, 0)).toBe(true); // Oakbridge wooden bridge over River Oak
    expect(isWalkable(14.5, 10.0)).toBe(true); // Wooden fishing pier
    expect(getTerrainHeight(17.5, 0)).toBeGreaterThan(0.3); // Arched bridge elevation
  });

  it('blocks River Oak open water, castle keep, Cindermaw crag lair, trees, rocks, and out-of-bounds', () => {
    expect(isWalkable(17.5, -10)).toBe(false); // River Oak water north of bridge
    expect(isWalkable(17.5, 20)).toBe(false); // River Oak water south of pier
    expect(isWalkable(-23, 0)).toBe(false); // Inside Oakbridge Castle Keep
    expect(isWalkable(-17.6, -7.5)).toBe(false); // Inside North Castle Tower
    expect(isWalkable(-10.5, 0)).toBe(false); // Inside Courtyard Fountain
    expect(isWalkable(-19, -22)).toBe(false); // Inside Cindermaw's volcanic crag lair
    expect(isWalkable(-3.2, 17.2)).toBe(false); // Inside Yew tree trunk
    expect(isWalkable(3.2, -18.2)).toBe(false); // Inside Runite rock
    expect(isWalkable(9.2, -8.8)).toBe(false); // Inside Protoss Pylon
    expect(isWalkable(10.8, -24.2)).toBe(false); // Inside Vespene Geyser
    expect(isWalkable(27.0, 4.2)).toBe(false); // Inside Terran Bunker Outpost
    expect(isWalkable(9.2, 5.2)).toBe(false); // Inside Terran Supply Depot
    expect(isWalkable(WORLD_BOUNDS.maxX + 5, 0)).toBe(false); // Out of bounds
    expect(isWalkable(0, WORLD_BOUNDS.minZ - 5)).toBe(false); // Out of bounds
  });

  it('clamps unwalkable destinations to the nearest walkable point', () => {
    const clamped = clampToWalkable(-10.5, 0);
    expect(isWalkable(clamped.x, clamped.z)).toBe(true);

    const clampedOut = clampToWalkable(999, -999);
    expect(isWalkable(clampedOut.x, clampedOut.z)).toBe(true);
  });
});

describe('Procedural 3D Environment & Cindermaw Dragon Rig', () => {
  it('constructs Oakbridge environment and Cindermaw rig with zero non-Cindermaw animals and animates cleanly', () => {
    const palette = createWorldMaterialPalette();
    const env = buildOakbridgeEnvironment(palette);
    const cindermaw = buildCindermawLairAndDragon(palette, 'cindermaw-dragon', {
      x: -19,
      y: 2.6,
      z: -22,
    });

    // Verify scene graph contains zero forbidden animal names
    const allNames: string[] = [];
    env.root.traverse((obj) => {
      if (obj.name) allNames.push(obj.name.toLowerCase());
    });
    for (const name of allNames) {
      for (const animal of FORBIDDEN_ANIMALS) {
        expect(name).not.toContain(animal);
      }
    }

    // Verify Cindermaw animations update smoothly
    const initialWingZ = cindermaw.leftWingPivot.rotation.z;
    cindermaw.triggerBreathBurst();
    cindermaw.update(1.4, 0.016);
    env.update(1.4, 0.016);

    expect(cindermaw.leftWingPivot.rotation.z).not.toBe(initialWingZ);
    expect(cindermaw.breathLight.intensity).toBeGreaterThan(0);
    expect(cindermaw.dragonGroup.userData.nodeId).toBe('cindermaw-dragon');

    const particles = new SkillParticleSystem();
    expect(() => {
      particles.spawn('mining', { x: 3.2, z: -18.2 });
      particles.spawnLevelUpBurst({ x: 0, z: 0 });
      particles.spawnWarpInEffect({ x: 2, z: 2 });
      particles.update(0.2);
      particles.dispose();
    }).not.toThrow();

    disposeMaterialPalette(palette);
  });

  it('routes around River Oak via the wooden bridge when walking from the fishing pier to a west-side tree', () => {
    const startX = 21.5;
    const startZ = -2;
    const yewTree = STATIC_WORLD_NODES.find(
      (n) => n.kind === 'yew_tree' && n.position.x < 13.5,
    );
    expect(yewTree).toBeDefined();

    const path = findPath(startX, startZ, yewTree!.position.x, yewTree!.position.z);
    expect(path.length).toBeGreaterThan(1);

    // Every segment along the path must remain walkable (never cut through river water)
    let prevX = startX;
    let prevZ = startZ;
    for (const pt of path) {
      expect(isWalkable(pt.x, pt.z)).toBe(true);
      expect(hasLineOfSight(prevX, prevZ, pt.x, pt.z, isWalkable)).toBe(true);
      prevX = pt.x;
      prevZ = pt.z;
    }

    // Engine should walk the path without getting stuck and start woodcutting on arrival
    const engine = new GameEngine({
      nodes: [...STATIC_WORLD_NODES],
    });
    const state = engine.getState();
    state.position.x = startX;
    state.position.z = startZ;
    state.skills.woodcutting = {
      skill: 'woodcutting',
      level: 60,
      xp: xpForLevel(60),
    };

    engine.interactWithNode(yewTree!.id, 1000);
    expect(engine.getState().activeAction.type).toBe('walking');

    for (let step = 0; step < 300; step++) {
      engine.step(50, 1000 + (step + 1) * 50);
      const pos = engine.getState().position;
      expect(isWalkable(pos.x, pos.z)).toBe(true);
      if (engine.getState().activeAction.type === 'woodcutting') {
        break;
      }
    }

    expect(engine.getState().activeAction.type).toBe('woodcutting');
  });

  it('routes around circular and box obstacles from any walkable location', () => {
    // Route across the central fountain / plaza area
    const pathAcrossCenter = findPath(-8, 0, 8, 0);
    expect(pathAcrossCenter.length).toBeGreaterThanOrEqual(1);
    let prevX = -8;
    let prevZ = 0;
    for (const pt of pathAcrossCenter) {
      expect(isWalkable(pt.x, pt.z)).toBe(true);
      expect(hasLineOfSight(prevX, prevZ, pt.x, pt.z, isWalkable)).toBe(true);
      prevX = pt.x;
      prevZ = pt.z;
    }

    // Route from west side to east side of River Oak
    const pathToEast = findPath(-2, 2, 25, -4);
    expect(pathToEast.length).toBeGreaterThan(1);
    prevX = -2;
    prevZ = 2;
    for (const pt of pathToEast) {
      expect(isWalkable(pt.x, pt.z)).toBe(true);
      expect(hasLineOfSight(prevX, prevZ, pt.x, pt.z, isWalkable)).toBe(true);
      prevX = pt.x;
      prevZ = pt.z;
    }
  });

  it('emits a warning and does not get stuck when target is completely unreachable', () => {
    const engine = new GameEngine({
      isWalkable: (x, z) => x < 0 && z >= -32 && z <= 32 && x >= -32,
    });
    engine.getState().position.x = -5;
    engine.getState().position.z = 0;

    const events = engine.walkTo(20, 0, 1000);
    expect(
      events.some((e) => e.type === 'game_message' && e.category === 'warning'),
    ).toBe(true);
    expect(engine.getState().activeAction.type).toBe('idle');
  });

  it('uses a stylized GLSL water shader with animated uniforms on River Oak', () => {
    const palette = createWorldMaterialPalette();
    const env = buildOakbridgeEnvironment(palette);
    const river = env.root.getObjectByName('river-lum-water') as THREE.Mesh | undefined;
    expect(river).toBeDefined();
    expect(river?.material).toBeInstanceOf(THREE.ShaderMaterial);
    const mat = river?.material as THREE.ShaderMaterial;
    expect(mat.uniforms.uTime).toBeDefined();
    expect(mat.uniforms.uDaylight).toBeDefined();
    expect(mat.uniforms.uSunDir).toBeDefined();

    env.update(2.5, 0.05, 0.25, new THREE.Vector3(10, 20, 5));
    expect(mat.uniforms.uTime.value).toBeCloseTo(2.5);
    expect(mat.uniforms.uDaylight.value).toBeCloseTo(0.25);

    env.dispose();
    disposeMaterialPalette(palette);
  });

  it('adds instanced meadow grass tufts and scales density for low graphics preset', () => {
    const palette = createWorldMaterialPalette();
    const env = buildOakbridgeEnvironment(palette);
    const grass = env.root.getObjectByName('meadow-instanced-grass') as
      THREE.InstancedMesh | undefined;
    expect(grass).toBeInstanceOf(THREE.InstancedMesh);
    const fullCount = grass?.count ?? 0;
    expect(fullCount).toBeGreaterThanOrEqual(200);

    env.setGraphicsQuality('low');
    expect(grass?.count).toBe(Math.floor(fullCount * 0.5));
    const motes = env.root.getObjectByName('arcane-mineral-motes');
    expect(motes?.visible).toBe(false);

    env.setGraphicsQuality('high');
    expect(grass?.count).toBe(fullCount);
    expect(motes?.visible).toBe(true);

    env.dispose();
    disposeMaterialPalette(palette);
  });

  it('shakes a resource node on triggerNodeHit and settles back to base position', () => {
    const palette = createWorldMaterialPalette();
    const env = buildOakbridgeEnvironment(palette);
    const treeNode = STATIC_WORLD_NODES.find((n) => n.kind === 'yew_tree');
    expect(treeNode).toBeDefined();
    const treeObj = env.root.getObjectByName(treeNode!.id);
    expect(treeObj).toBeDefined();
    const baseX = treeObj!.position.x;
    const baseZ = treeObj!.position.z;

    env.triggerNodeHit(treeNode!.id);
    env.update(0.1, 0.03, 0.5);
    expect(treeObj!.scale.y).toBeLessThan(1);

    // Advance past 0.22s shake duration so node returns cleanly to exact base transform
    env.update(0.5, 0.3, 0.5);
    expect(treeObj!.position.x).toBe(baseX);
    expect(treeObj!.position.z).toBe(baseZ);
    expect(treeObj!.scale.y).toBe(1);

    env.dispose();
    disposeMaterialPalette(palette);
  });

  it('spawns tier-specific particles for all tree and rock node kinds without throwing', () => {
    const particles = new SkillParticleSystem();
    const prewarm = particles.createPrewarmGroup();
    expect(prewarm.children.length).toBeGreaterThan(10);

    const treeKinds = [
      'normal_tree',
      'oak_tree',
      'willow_tree',
      'yew_tree',
      'magic_tree',
      'redwood_tree',
    ] as const;
    for (const kind of treeKinds) {
      expect(() => particles.spawn('woodcutting', { x: 0, z: 0 }, kind)).not.toThrow();
    }

    const rockKinds = [
      'copper_rock',
      'iron_rock',
      'coal_rock',
      'mithril_rock',
      'adamantite_rock',
      'runite_rock',
      'rich_mineral_rock',
    ] as const;
    for (const kind of rockKinds) {
      expect(() => particles.spawn('mining', { x: 0, z: 0 }, kind)).not.toThrow();
    }

    particles.dispose();
  });

  it('resolves GraphicsQualityMode tiers cleanly for explicit and auto modes', () => {
    expect(resolveGraphicsQualityTier('high')).toBe('high');
    expect(resolveGraphicsQualityTier('low')).toBe('low');
    const origWidth = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
      expect(resolveGraphicsQualityTier('auto')).toBe('low');
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
      expect(resolveGraphicsQualityTier('auto')).toBe('high');
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: origWidth,
      });
    }
  });
});
