import { buildGideon } from './gideon';
import * as THREE from 'three';
import type { WorldFire, WorldInteractableNode } from '../types/contracts';
import { createGlowSprite } from './glowTexture';
import { tagInteractable, type WorldMaterialPalette } from './materials';
import {
  buildHoveringProbe,
  buildHoveringScv,
  buildProtossPylon,
  buildTerranBunkerOutpost,
  buildTerranSupplyDepot,
  buildVespeneGeyser,
  type StarCraftLandmarkHandle,
} from './starcraftBuilders';
import {
  BENCH_SEATS,
  getTerrainHeight,
  RIVER_OAK,
  STATIC_WORLD_NODES,
  WALKABLE_WATER_BRIDGES,
} from './worldLayout';

export interface AnimatedEnvironmentHandles {
  root: THREE.Group;
  groundMesh: THREE.Mesh;
  riverSurface: THREE.Mesh | null;
  update: (
    elapsedSec: number,
    deltaSec: number,
    daylight?: number,
    sunPos?: THREE.Vector3,
  ) => void;
  setGraphicsQuality: (tier: 'high' | 'low') => void;
  dispose: () => void;
}

interface CampfireVisual {
  fire: WorldFire;
  group: THREE.Group;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  /** Pooled light borrowed from CampfireManager; null when the light budget is exhausted. */
  light: THREE.PointLight | null;
  embers: Array<{ mesh: THREE.Mesh; phase: number; speed: number }>;
}

/**
 * Builds the non-pixelated 3D Oakbridge + Lofi Lobby Hybrid environment:
 * Castle Courtyard, Kitchen Cooking Range, Lofi Plaza Benches,
 * River Oak + Wooden Bridge + Fishing Pier + Fishing Spots, Yew Grove, Mineral Crystal Outcrop,
 * and StarCraft II Koprulu landmarks (Pylon, Vespene Geyser, Terran Bunker + Marine Guard,
 * Supply Depot, hovering Probe & SCV).
 * Strictly ZERO animals/creatures here (Cindermaw is built separately as the sole creature).
 */
export function buildOakbridgeEnvironment(
  palette: WorldMaterialPalette,
): AnimatedEnvironmentHandles {
  const root = new THREE.Group();
  root.name = 'oakbridge-lofi-environment';

  const swayCanopies: Array<{ group: THREE.Object3D; phase: number }> = [];
  const wavingFlags: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const rippleRings: Array<{ mesh: THREE.Mesh; phase: number; baseScale: number }> = [];
  const bubbles: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = [];
  const sc2Handles: StarCraftLandmarkHandle[] = [];
  const runiteVeins: THREE.Mesh[] = [];
  const torchHalos: THREE.Sprite[] = [];
  let fountainJet: THREE.Mesh | null = null;
  let riverSurface: THREE.Mesh | null = null;
  let rangeEmberLight: THREE.PointLight | null = null;

  // -------------------------------------------------------------------------
  // 1. Ground Terrain (vertex-colored non-pixelated faceted Oakbridge grass)
  // -------------------------------------------------------------------------
  const groundGeo = new THREE.PlaneGeometry(84, 84, 42, 42);
  groundGeo.rotateX(-Math.PI / 2);

  const posAttr = groundGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cLight = new THREE.Color(0x72ab49);
  const cMid = new THREE.Color(0x5c943b);
  const cDark = new THREE.Color(0x467a2f);
  const cRiverbed = new THREE.Color(0x284e57);
  const cScorched = new THREE.Color(0x3a3234);
  const tempColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);

    // Carve River Oak channel on the east side
    if (vx > RIVER_OAK.minX && vx < RIVER_OAK.maxX) {
      const distFromCenter = Math.abs(vx - (RIVER_OAK.minX + RIVER_OAK.maxX) * 0.5);
      const halfWidth = (RIVER_OAK.maxX - RIVER_OAK.minX) * 0.5;
      const depthFactor = Math.max(0, 1 - distFromCenter / halfWidth);
      posAttr.setY(i, -1.25 * depthFactor);
      tempColor.copy(cRiverbed);
    } else if (vx < -11.5 && vz < -14.5) {
      // Scorched earth around Cindermaw's volcanic crag
      tempColor.copy(cScorched);
    } else {
      // Gentle rolling meadow outside the flat playable center
      const dist = Math.hypot(vx, vz);
      if (dist > 33) {
        const edgeHill =
          (dist - 33) * 0.25 + Math.sin(vx * 0.25) * 0.4 + Math.cos(vz * 0.25) * 0.4;
        posAttr.setY(i, Math.max(0, edgeHill));
      }
      const noise = Math.sin(vx * 0.31) * Math.cos(vz * 0.27);
      if (noise > 0.25) {
        tempColor.copy(cLight);
      } else if (noise < -0.25) {
        tempColor.copy(cDark);
      } else {
        tempColor.copy(cMid);
      }
    }

    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }

  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
  });

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.name = 'oakbridge-ground';
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // -------------------------------------------------------------------------
  // 2. Oakbridge Dirt Paths & Courtyard Cobblestone Paving
  // -------------------------------------------------------------------------
  const addPathStrip = (
    x: number,
    z: number,
    w: number,
    d: number,
    mat: THREE.Material,
    rotY = 0,
    y = 0.01,
  ): void => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mat);
    strip.position.set(x, y, z);
    strip.rotation.y = rotY;
    strip.receiveShadow = true;
    root.add(strip);
  };

  // Courtyard cobblestone plaza in front of Oakbridge Castle
  addPathStrip(-11.8, 0, 12.2, 16.5, palette.cobblestone, 0, 0.015);
  // Lofi Social Hangout Plaza central cobble pad
  addPathStrip(0.2, 0.4, 11.4, 13.6, palette.cobblestone, 0, 0.015);
  // Main East-West road from Lofi Plaza east edge -> Wooden Bridge -> East Bank
  addPathStrip(9.6, 0, 7.4, 3.6, palette.dirtPath, 0, 0.008);
  addPathStrip(26.5, 0, 9.0, 3.4, palette.dirtPath, 0, 0.008);
  // South footpath from Lofi Plaza south edge to Ancient Yew Grove
  addPathStrip(1.5, 14.0, 3.2, 13.6, palette.dirtPath, 0, 0.008);
  // North footpath from Lofi Plaza north edge to Runite Mining Outcrop
  addPathStrip(4.5, -12.45, 3.2, 12.1, palette.dirtPath, 0, 0.008);
  // Path to Cindermaw Overlook (tucks cleanly under Castle Courtyard)
  addPathStrip(-7.5, -11.8, 3.0, 7.2, palette.dirtPath, -0.35, 0.008);
  // Path from plaza south-east to Fishing Pier
  addPathStrip(8.5, 9.6, 8.2, 2.8, palette.dirtPath, 0.28, 0.008);

  // -------------------------------------------------------------------------
  // 3. Oakbridge Castle Courtyard, Twin Towers, Fountain & Kitchen Range
  // -------------------------------------------------------------------------
  const castleGroup = new THREE.Group();
  castleGroup.name = 'oakbridge-castle';

  // Main keep facade wall
  const keepWall = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 8.2, 20.5),
    palette.castleStone,
  );
  keepWall.position.set(-23.8, 4.1, 0);
  keepWall.castShadow = true;
  keepWall.receiveShadow = true;
  castleGroup.add(keepWall);

  // Gatehouse archway frame facing East (+X)
  const gateLeft = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 5.8, 2.6),
    palette.castleStoneDark,
  );
  gateLeft.position.set(-18.6, 2.9, -2.5);
  gateLeft.castShadow = true;
  castleGroup.add(gateLeft);

  const gateRight = gateLeft.clone();
  gateRight.position.z = 2.5;
  castleGroup.add(gateRight);

  const gateLintel = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 2.2, 7.8),
    palette.castleStone,
  );
  gateLintel.position.set(-18.6, 6.6, 0);
  gateLintel.castShadow = true;
  castleGroup.add(gateLintel);

  // Courtyard flanking battlement walls
  for (const wz of [-8.8, 8.8]) {
    const flankWall = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 4.2, 1.15),
      palette.castleStone,
    );
    flankWall.position.set(-14.2, 2.1, wz);
    flankWall.castShadow = true;
    flankWall.receiveShadow = true;
    castleGroup.add(flankWall);

    for (let wx = -16.8; wx <= -11.4; wx += 1.8) {
      const wallMerlon = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.75, 1.25),
        palette.castleStoneDark,
      );
      wallMerlon.position.set(wx, 4.55, wz);
      wallMerlon.castShadow = true;
      castleGroup.add(wallMerlon);
    }
  }

  // Gatehouse iron portcullis bars + torch sconces
  for (let bz = -1.3; bz <= 1.3; bz += 0.52) {
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 4.4, 5),
      palette.ironDark,
    );
    bar.position.set(-18.1, 2.8, bz);
    castleGroup.add(bar);
  }

  for (const tz of [-2.5, 2.5]) {
    const torch = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      palette.emberGlow,
    );
    torch.position.set(-17.1, 3.6, tz);
    castleGroup.add(torch);

    const torchHalo = createGlowSprite(0xff9f38, 2.1, 0.42);
    torchHalo.position.set(-17.1, 3.65, tz);
    castleGroup.add(torchHalo);
    torchHalos.push(torchHalo);
  }

  // Recessed dark oak castle doors
  const castleDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 4.4, 3.4),
    palette.woodDark,
  );
  castleDoor.position.set(-18.5, 2.2, 0);
  castleGroup.add(castleDoor);

  // Warm glowing castle keep windows facing the courtyard
  for (const wz of [-5.4, 5.4]) {
    const keepWin = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.4, 0.92),
      palette.windowWarmGlow,
    );
    keepWin.position.set(-18.52, 5.2, wz);
    castleGroup.add(keepWin);
  }

  // Battlement crenellations along keep roof
  for (let z = -9.2; z <= 9.2; z += 2.3) {
    const merlon = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.0, 1.2),
      palette.castleStoneDark,
    );
    merlon.position.set(-18.8, 8.7, z);
    merlon.castShadow = true;
    castleGroup.add(merlon);
  }

  // Twin iconic cylindrical front towers with blue conical roofs & Oakbridge flags
  for (const tz of [-7.5, 7.5]) {
    const tower = new THREE.Group();
    tower.position.set(-17.6, 0, tz);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(2.45, 2.65, 10.6, 10),
      palette.castleStone,
    );
    shaft.position.y = 5.3;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tower.add(shaft);

    // Warm tower windows facing east and southeast
    for (const wy of [4.6, 7.6]) {
      for (const ang of [0, 0.65, -0.65]) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.95, 0.56),
          palette.windowWarmGlow,
        );
        win.position.set(Math.cos(ang) * 2.54, wy, Math.sin(ang) * 2.54);
        win.rotation.y = -ang;
        tower.add(win);
      }
    }

    const trimRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.72, 2.72, 0.6, 10),
      palette.castleStoneDark,
    );
    trimRing.position.y = 10.4;
    tower.add(trimRing);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.95, 3.8, 10),
      palette.castleRoofBlue,
    );
    roof.position.y = 12.5;
    roof.castShadow = true;
    tower.add(roof);

    // Flagpole + waving Oakbridge blue/gold banner
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.8, 6),
      palette.ironDark,
    );
    pole.position.y = 15.1;
    tower.add(pole);

    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.95, 4, 1),
      palette.bannerBlue,
    );
    flag.position.set(0.98, 15.9, 0);
    tower.add(flag);
    wavingFlags.push({ mesh: flag, phase: tz });

    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      palette.bannerGold,
    );
    emblem.position.set(0, 16.55, 0);
    tower.add(emblem);

    castleGroup.add(tower);
  }

  // Courtyard Stone Fountain
  const fountain = new THREE.Group();
  fountain.position.set(-10.5, 0, 0);
  const basinOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.2, 0.72, 10),
    palette.castleStone,
  );
  basinOuter.position.y = 0.36;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  fountain.add(basinOuter);

  const basinWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.72, 1.72, 0.14, 10),
    palette.waterLum,
  );
  basinWater.position.y = 0.68;
  fountain.add(basinWater);

  const fountainPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.48, 1.65, 8),
    palette.castleStoneDark,
  );
  fountainPillar.position.y = 1.1;
  fountainPillar.castShadow = true;
  fountain.add(fountainPillar);

  fountainJet = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.95, 7),
    palette.waterRipple,
  );
  fountainJet.position.y = 2.15;
  fountain.add(fountainJet);
  castleGroup.add(fountain);

  // Accessible Oakbridge Castle Kitchen Corner + Cooking Range
  const cookingNode = STATIC_WORLD_NODES.find((n) => n.kind === 'cooking_range');
  if (cookingNode) {
    const kitchen = new THREE.Group();
    kitchen.name = 'oakbridge-kitchen-corner';
    kitchen.position.set(cookingNode.position.x, 0, cookingNode.position.z);

    // Stone back wall & chimney alcove
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 3.6, 1.1),
      palette.castleStone,
    );
    backWall.position.set(-0.6, 1.8, 1.4);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    kitchen.add(backWall);

    const rangeBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.15, 1.5),
      palette.castleStoneDark,
    );
    rangeBody.position.set(0, 0.58, 0);
    rangeBody.castShadow = true;
    rangeBody.receiveShadow = true;
    kitchen.add(rangeBody);

    // Iron grill grate & glowing embers inside hearth
    const hearthEmbers = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.25, 0.95),
      palette.emberGlow,
    );
    hearthEmbers.position.set(0, 1.15, -0.05);
    kitchen.add(hearthEmbers);

    const grate = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.08, 1.15),
      palette.ironDark,
    );
    grate.position.set(0, 1.28, -0.05);
    grate.userData.interactSurface = 'grate';
    kitchen.add(grate);

    // Copper simmering pot
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.32, 0.45, 8),
      palette.ironDark,
    );
    pot.position.set(0.35, 1.52, -0.05);
    pot.castShadow = true;
    kitchen.add(pot);

    // Stone chimney hood
    const chimney = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 1.15, 2.8, 4),
      palette.castleStoneDark,
    );
    chimney.rotation.y = Math.PI / 4;
    chimney.position.set(0, 3.4, 0.45);
    chimney.castShadow = true;
    kitchen.add(chimney);

    rangeEmberLight = new THREE.PointLight(0xff6b24, 1.9, 9, 1.7);
    rangeEmberLight.position.set(0, 1.65, -0.4);
    kitchen.add(rangeEmberLight);

    tagInteractable(kitchen, cookingNode.id);
    castleGroup.add(kitchen);
  }

  root.add(castleGroup);

  // -------------------------------------------------------------------------
  // 4. Lofi Social Hangout Plaza — Benches, Warm Lanterns
  // -------------------------------------------------------------------------
  const plazaGroup = new THREE.Group();
  plazaGroup.name = 'lofi-social-plaza';

  // Cozy Wooden Benches
  for (const benchNode of STATIC_WORLD_NODES.filter((n) => n.kind === 'bench')) {
    const seatSpec = BENCH_SEATS.find((s) => s.nodeId === benchNode.id);
    const bench = new THREE.Group();
    bench.position.set(benchNode.position.x, 0, benchNode.position.z);
    bench.rotation.y = seatSpec ? seatSpec.facingY : 0;

    const seatPlank = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.14, 0.68),
      palette.woodWarm,
    );
    seatPlank.position.y = 0.48;
    seatPlank.castShadow = true;
    seatPlank.receiveShadow = true;
    bench.add(seatPlank);

    const backrest = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.48, 0.12),
      palette.woodWarm,
    );
    backrest.position.set(0, 0.84, -0.3);
    backrest.rotation.x = -0.14;
    backrest.castShadow = true;
    bench.add(backrest);

    for (const lx of [-1.02, 1.02]) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.48, 0.62),
        palette.ironDark,
      );
      leg.position.set(lx, 0.24, 0);
      leg.castShadow = true;
      bench.add(leg);
    }

    tagInteractable(bench, benchNode.id);
    plazaGroup.add(bench);
  }

  // Warm Medieval Street Lanterns around the plaza
  const lanternCoords: Array<[number, number]> = [
    [-4.8, -5.2],
    [-4.8, 6.2],
    [5.8, 5.8],
    [10.2, -3.2],
  ];
  for (const [lx, lz] of lanternCoords) {
    const lantern = new THREE.Group();
    lantern.position.set(lx, 0, lz);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 3.2, 6),
      palette.ironDark,
    );
    post.position.y = 1.6;
    post.castShadow = true;
    lantern.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.1), palette.ironDark);
    arm.position.set(0.32, 3.05, 0);
    lantern.add(arm);

    const lampBox = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      palette.lanternGlow,
    );
    lampBox.position.set(0.62, 2.75, 0);
    lantern.add(lampBox);

    const light = new THREE.PointLight(0xffb85c, 1.4, 11, 1.8);
    light.position.set(0.62, 2.75, 0);
    lantern.add(light);

    plazaGroup.add(lantern);
  }

  root.add(plazaGroup);

  // -------------------------------------------------------------------------
  // 5. River Oak, Wooden Bridge, Fishing Pier & Infinite Fishing Spots
  // -------------------------------------------------------------------------
  const riverWidth = RIVER_OAK.maxX - RIVER_OAK.minX;
  const riverCenterX = (RIVER_OAK.minX + RIVER_OAK.maxX) * 0.5;
  const riverGeo = new THREE.PlaneGeometry(riverWidth, 84, 20, 56);
  riverGeo.rotateX(-Math.PI / 2);
  riverSurface = new THREE.Mesh(riverGeo, palette.waterShader);
  riverSurface.name = 'river-lum-water';
  riverSurface.position.set(riverCenterX, RIVER_OAK.waterY, 0);
  riverSurface.receiveShadow = true;
  riverSurface.userData.interactSurface = 'water';
  root.add(riverSurface);

  // Oakbridge Arched Wooden Bridge
  const bridgeBox = WALKABLE_WATER_BRIDGES[0];
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'oakbridge-wooden-bridge';
  const bridgeLen = bridgeBox.maxX - bridgeBox.minX;
  const bridgeMidX = (bridgeBox.minX + bridgeBox.maxX) * 0.5;
  const plankCount = 12;
  for (let i = 0; i < plankCount; i++) {
    const t = (i + 0.5) / plankCount;
    const px = bridgeBox.minX + t * bridgeLen;
    const archY = 0.1 + Math.sin(t * Math.PI) * 0.42;
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeLen / plankCount - 0.08, 0.22, 4.9),
      i % 2 === 0 ? palette.woodWarm : palette.woodDark,
    );
    plank.position.set(px, archY, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }
  // Bridge side railings & support posts
  for (const rz of [-2.35, 2.35]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeLen, 0.16, 0.18),
      palette.woodDark,
    );
    rail.position.set(bridgeMidX, 1.32, rz);
    rail.castShadow = true;
    bridgeGroup.add(rail);

    for (let px = bridgeBox.minX + 0.6; px <= bridgeBox.maxX - 0.4; px += 2.4) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 1.5, 0.22),
        palette.woodDark,
      );
      post.position.set(px, 0.68, rz);
      post.castShadow = true;
      bridgeGroup.add(post);
    }
  }
  root.add(bridgeGroup);

  // Wooden Fishing Pier jutting out over River Oak
  const pierBox = WALKABLE_WATER_BRIDGES[1];
  const pierGroup = new THREE.Group();
  pierGroup.name = 'oakbridge-fishing-pier';
  const pierW = pierBox.maxX - pierBox.minX;
  const pierD = pierBox.maxZ - pierBox.minZ;
  const pierDeck = new THREE.Mesh(
    new THREE.BoxGeometry(pierW, 0.22, pierD),
    palette.woodWarm,
  );
  pierDeck.position.set(
    (pierBox.minX + pierBox.maxX) * 0.5,
    0.1,
    (pierBox.minZ + pierBox.maxZ) * 0.5,
  );
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  pierGroup.add(pierDeck);

  // Pier wooden pilings in water
  for (const px of [pierBox.minX + 0.4, pierBox.maxX - 0.3]) {
    for (const pz of [pierBox.minZ + 0.4, pierBox.maxZ - 0.4]) {
      const piling = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.2, 1.6, 6),
        palette.woodDark,
      );
      piling.position.set(px, -0.35, pz);
      pierGroup.add(piling);
    }
  }
  root.add(pierGroup);

  // Infinite Tiered Fishing Spots (animated ripples & bubbles ONLY — zero fish animals!)
  const fishingKinds = new Set([
    'fishing_spot_net',
    'fishing_spot_fly',
    'fishing_spot_cage',
    'fishing_spot_harpoon',
    'fishing_spot_shark',
    'fishing_spot_angler',
  ]);
  const fishingNodes = STATIC_WORLD_NODES.filter((n) => fishingKinds.has(n.kind));
  for (let i = 0; i < fishingNodes.length; i++) {
    const fNode = fishingNodes[i];
    const spotGroup = new THREE.Group();
    spotGroup.name = fNode.id;
    spotGroup.position.set(fNode.position.x, RIVER_OAK.waterY + 0.05, fNode.position.z);

    const hitDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.45, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitDisc.position.y = 0.2;
    spotGroup.add(hitDisc);

    const rippleMat =
      fNode.kind === 'fishing_spot_fly'
        ? palette.waterRippleSilver
        : fNode.kind === 'fishing_spot_shark'
          ? palette.waterRippleDeep
          : fNode.kind === 'fishing_spot_angler'
            ? palette.waterRippleAngler
            : palette.waterRipple;

    const ringCount = fNode.kind === 'fishing_spot_shark' ? 3 : 2;
    for (let r = 0; r < ringCount; r++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(
          fNode.kind === 'fishing_spot_net' ? 0.35 : 0.45,
          fNode.kind === 'fishing_spot_net' ? 0.48 : 0.64,
          14,
        ),
        rippleMat,
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      spotGroup.add(ring);
      rippleRings.push({
        mesh: ring,
        phase: i * 1.3 + r * (Math.PI / (ringCount * 0.5)),
        baseScale: fNode.kind === 'fishing_spot_angler' ? 1.18 : 1,
      });
    }

    if (fNode.kind === 'fishing_spot_cage') {
      const buoy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.26, 7),
        palette.woodWarm,
      );
      buoy.position.y = 0.06;
      spotGroup.add(buoy);
    } else if (fNode.kind === 'fishing_spot_angler') {
      const glowBeacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        palette.mineralGold,
      );
      glowBeacon.position.y = 0.16;
      spotGroup.add(glowBeacon);
    }

    for (let b = 0; b < 3; b++) {
      const bubble = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), rippleMat);
      bubble.position.set((b - 1) * 0.35, 0.05, (b % 2 === 0 ? 1 : -1) * 0.28);
      spotGroup.add(bubble);
      bubbles.push({ mesh: bubble, phase: i * 1.7 + b * 2.1, baseY: 0.04 });
    }

    tagInteractable(spotGroup, fNode.id);
    root.add(spotGroup);
  }

  // -------------------------------------------------------------------------
  // 6. Tiered Woodcutting Grove — All 6 Tree Kinds with Wind Sway
  // -------------------------------------------------------------------------
  const treeKinds = new Set([
    'normal_tree',
    'oak_tree',
    'willow_tree',
    'maple_tree',
    'yew_tree',
    'magic_tree',
    'redwood_tree',
  ]);
  const treeNodes = STATIC_WORLD_NODES.filter((n) => treeKinds.has(n.kind));
  for (let i = 0; i < treeNodes.length; i++) {
    const node = treeNodes[i];
    const tree = buildTieredTree(palette, node, i);
    tagInteractable(tree.group, node.id);
    root.add(tree.group);
    swayCanopies.push({ group: tree.canopy, phase: i * 1.4 });
  }

  // -------------------------------------------------------------------------
  // 7. Tiered Mining Outcrop — Ores & Industrial Mineral Crystal Formations
  // -------------------------------------------------------------------------
  const rockKinds = new Set([
    'copper_rock',
    'tin_rock',
    'iron_rock',
    'coal_rock',
    'gold_rock',
    'mithril_rock',
    'adamantite_rock',
    'runite_rock',
    'blue_mineral_rock',
    'rich_mineral_shard_rock',
    'terrazine_vent',
    'khaydarin_crystal_rock',
    'rich_mineral_rock',
  ]);
  const rockNodes = STATIC_WORLD_NODES.filter((n) => rockKinds.has(n.kind));
  for (let i = 0; i < rockNodes.length; i++) {
    const node = rockNodes[i];
    const rock = buildTieredRock(palette, node, i);
    tagInteractable(rock.group, node.id);
    root.add(rock.group);
    runiteVeins.push(...rock.veins);
  }

  // -------------------------------------------------------------------------
  // 7b. Gideon — Human Merchant NPC & Oakbridge Market Stall + Free Barber Mirror
  // -------------------------------------------------------------------------
  const merchantNode = STATIC_WORLD_NODES.find((n) => n.kind === 'merchant_npc');
  if (merchantNode) {
    const stall = buildMerchantStallAndNpc(palette, merchantNode);
    tagInteractable(stall.group, merchantNode.id);
    root.add(stall.group);
    sc2Handles.push(stall);
  }

  const barberNode = STATIC_WORLD_NODES.find((n) => n.kind === 'barber_mirror');
  if (barberNode) {
    const mirror = buildBarberMirror(palette, barberNode.position);
    tagInteractable(mirror, barberNode.id);
    root.add(mirror);
  }

  // -------------------------------------------------------------------------
  // 8. StarCraft II Koprulu Landmarks & Collectible Vespene Geyser
  // -------------------------------------------------------------------------
  const landmarkBuilders: Record<
    string,
    (pos: { x: number; y: number; z: number }) => StarCraftLandmarkHandle
  > = {
    'protoss-pylon': (pos) => buildProtossPylon(palette, pos),
    'vespene-geyser': (pos) => buildVespeneGeyser(palette, pos),
    'terran-bunker-outpost': (pos) => buildTerranBunkerOutpost(palette, pos),
    'terran-supply-depot': (pos) => buildTerranSupplyDepot(palette, pos),
  };

  for (const node of STATIC_WORLD_NODES) {
    if (node.kind !== 'scenic_landmark' && node.kind !== 'vespene_geyser') continue;
    const builder = landmarkBuilders[node.id];
    if (!builder) continue;
    const handle = builder(node.position);
    tagInteractable(handle.group, node.id);
    root.add(handle.group);
    sc2Handles.push(handle);
  }

  const hoveringProbe = buildHoveringProbe(palette, { x: 8.6, y: 0, z: -13.2 });
  root.add(hoveringProbe.group);
  sc2Handles.push(hoveringProbe);

  const hoveringScv = buildHoveringScv(palette, { x: 9.2, y: 0, z: 5.2 });
  root.add(hoveringScv.group);
  sc2Handles.push(hoveringScv);

  // -------------------------------------------------------------------------
  // 9. Low-Poly Meadow Wildflowers & Grass Tufts (non-colliding accents)
  // -------------------------------------------------------------------------
  const flowerMaterials = [palette.flowerRed, palette.flowerYellow, palette.flowerBlue];
  const flowerGeo = new THREE.OctahedronGeometry(0.14, 0);
  const tuftGeo = new THREE.ConeGeometry(0.12, 0.32, 4);
  const flowerCoords: Array<[number, number]> = [
    [-6.8, 12.6],
    [-8.5, 14.2],
    [-1.2, 12.0],
    [6.4, 15.8],
    [10.2, 16.5],
    [7.8, 13.8],
    [-7.2, -16.0],
    [-4.2, -19.5],
    [0.5, -14.2],
    [-3.5, -22.8],
    [11.4, -12.5],
    [24.5, 14.0],
    [27.8, 12.5],
    [23.8, -11.8],
    [28.5, -12.4],
    [24.8, -21.2],
    [-9.4, 19.2],
    [2.8, 24.5],
  ];
  for (let i = 0; i < flowerCoords.length; i++) {
    const [fx, fz] = flowerCoords[i];
    const cluster = new THREE.Group();
    cluster.name = `wildflower-tuft-${i}`;
    cluster.position.set(fx, 0, fz);

    for (let j = 0; j < 3; j++) {
      const a = (j / 3) * Math.PI * 2 + i * 0.7;
      const dist = 0.22 + (j % 2) * 0.16;
      const stem = new THREE.Mesh(tuftGeo, palette.grassLight);
      stem.position.set(Math.cos(a) * dist, 0.14, Math.sin(a) * dist);
      cluster.add(stem);

      const bloom = new THREE.Mesh(
        flowerGeo,
        flowerMaterials[(i + j) % flowerMaterials.length],
      );
      bloom.position.set(Math.cos(a) * dist, 0.3, Math.sin(a) * dist);
      cluster.add(bloom);
    }
    root.add(cluster);
  }

  // -------------------------------------------------------------------------
  // 10. Decorative Perimeter Pine/Oak Silhouettes & Low Fences (non-interactable framing)
  // -------------------------------------------------------------------------
  const borderCoords: Array<[number, number]> = [
    [-26, 20],
    [-19, 25],
    [-11, 26],
    [16, 28],
    [29, 22],
    [30, 1],
    [29, -24],
    [18, -28],
    [-4, -28],
  ];
  for (let i = 0; i < borderCoords.length; i++) {
    const [bx, bz] = borderCoords[i];
    const deco = new THREE.Group();
    deco.position.set(bx, 0, bz);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.45, 2.2, 6),
      palette.yewBark,
    );
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    deco.add(trunk);

    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(1.85, 3.6, 7),
      i % 2 === 0 ? palette.grassDark : palette.yewLeavesDark,
    );
    crown.position.y = 3.6;
    crown.castShadow = true;
    deco.add(crown);
    root.add(deco);
  }

  // -------------------------------------------------------------------------
  // 10b. Instanced Meadow Grass Tufts (1 draw call, wind-sway GLSL shader)
  // -------------------------------------------------------------------------
  const createSeededRandom = (seed: number): (() => number) => {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const isOnClearGrass = (x: number, z: number): boolean => {
    // Keep clear of river channel + banks
    if (x > RIVER_OAK.minX - 1.1 && x < RIVER_OAK.maxX + 1.1) return false;
    // Keep clear of Castle & Courtyard
    if (x < -5.2 && z > -10.5 && z < 10.5) return false;
    if (x < -17.5) return false;
    // Keep clear of Cindermaw scorched volcanic crag
    if (x < -11.0 && z < -14.0) return false;
    // Keep clear of Lofi Plaza cobble pad
    if (x > -6.0 && x < 6.5 && z > -7.0 && z < 7.6) return false;
    // Keep clear of East-West road
    if (z > -2.3 && z < 2.3 && x > 5.0 && x < 31.5) return false;
    // Keep clear of South footpath to Yew grove
    if (x > -0.4 && x < 3.4 && z > 6.5 && z < 21.5) return false;
    // Keep clear of North footpath to Mining outcrop
    if (x > 2.6 && x < 6.4 && z < -6.0 && z > -19.0) return false;
    // Keep clear of Fishing pier diagonal path
    if (x > 4.8 && x < 12.6 && z > 7.4 && z < 12.2) return false;
    // Keep clear of Dragon overlook path
    if (x > -10.0 && x < -4.5 && z > -15.5 && z < -7.5) return false;
    // Keep inside playable meadow radius
    if (Math.hypot(x, z) > 31.5) return false;
    return true;
  };

  const bladePos = new Float32Array([
    // Blade 1 (tilted forward)
    -0.09, 0.0, 0.0, 0.09, 0.0, 0.0, 0.0, 0.44, 0.06,
    // Blade 2 (crossed rotated ~60 deg)
    -0.05, 0.0, -0.08, 0.05, 0.0, 0.08, -0.05, 0.38, 0.05,
    // Blade 3 (crossed rotated ~120 deg)
    0.05, 0.0, -0.08, -0.05, 0.0, 0.08, 0.06, 0.34, -0.06,
  ]);
  const grassGeo = new THREE.BufferGeometry();
  grassGeo.setAttribute('position', new THREE.BufferAttribute(bladePos, 3));
  grassGeo.computeVertexNormals();

  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uDaylight: { value: 0.5 },
      uBaseColor: { value: new THREE.Color(0x3f7126) },
      uTipColor: { value: new THREE.Color(0x88c452) },
    },
    vertexShader: `
      uniform float uTime;
      varying float vHeight;
      varying float vTint;
      void main() {
        vHeight = clamp(position.y / 0.44, 0.0, 1.0);
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vTint = fract(sin(dot(worldBase.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 displaced = position;
        float sway = sin(uTime * 1.65 + worldBase.x * 0.42 + worldBase.z * 0.37) * 0.095;
        displaced.x += sway * vHeight * vHeight;
        displaced.z += cos(uTime * 1.3 + worldBase.z * 0.48) * 0.05 * vHeight * vHeight;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uDaylight;
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      varying float vHeight;
      varying float vTint;
      void main() {
        vec3 col = mix(uBaseColor, uTipColor, vHeight);
        col *= 0.88 + vTint * 0.24;
        float lightMul = mix(0.42, 1.08, clamp(uDaylight, 0.0, 1.0));
        gl_FragColor = vec4(col * lightMul, 1.0);
      }
    `,
  });

  const maxGrassCount = 320;
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, maxGrassCount);
  grassMesh.name = 'meadow-instanced-grass';
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = true;

  const rng = createSeededRandom(20070222);
  const dummy = new THREE.Object3D();
  let placedGrass = 0;
  let attempts = 0;
  while (placedGrass < maxGrassCount && attempts < 2400) {
    attempts++;
    const gx = (rng() - 0.5) * 60;
    const gz = (rng() - 0.5) * 60;
    if (!isOnClearGrass(gx, gz)) continue;
    const scale = 0.72 + rng() * 0.68;
    dummy.position.set(gx, 0, gz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(scale, 0.75 + rng() * 0.6, scale);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placedGrass, dummy.matrix);
    placedGrass++;
  }
  grassMesh.count = placedGrass;
  grassMesh.instanceMatrix.needsUpdate = true;
  root.add(grassMesh);

  // -------------------------------------------------------------------------
  // 10c. Arcane & Mineral Ambient Motes (1 draw call around high-tier nodes)
  // -------------------------------------------------------------------------
  const moteSources = STATIC_WORLD_NODES.filter(
    (n) =>
      n.kind === 'magic_tree' ||
      n.kind === 'runite_rock' ||
      n.kind === 'rich_mineral_rock',
  );
  const motesPerSource = 8;
  const totalMotes = moteSources.length * motesPerSource;
  const motePositions = new Float32Array(Math.max(1, totalMotes) * 3);
  const moteColors = new Float32Array(Math.max(1, totalMotes) * 3);
  const moteMeta: Array<{
    ox: number;
    oz: number;
    radius: number;
    phase: number;
    speed: number;
    baseY: number;
  }> = [];

  for (let s = 0; s < moteSources.length; s++) {
    const src = moteSources[s];
    const color =
      src.kind === 'magic_tree'
        ? new THREE.Color(0xc084fc)
        : src.kind === 'rich_mineral_rock'
          ? new THREE.Color(0xfacc15)
          : new THREE.Color(0x38bdf8);
    for (let m = 0; m < motesPerSource; m++) {
      const idx = s * motesPerSource + m;
      const radius = 0.9 + rng() * 1.15;
      const phase = rng() * Math.PI * 2;
      const speed = 0.35 + rng() * 0.35;
      const baseY = src.kind === 'magic_tree' ? 2.2 : 0.8;
      moteMeta.push({
        ox: src.position.x,
        oz: src.position.z,
        radius,
        phase,
        speed,
        baseY,
      });
      motePositions[idx * 3] = src.position.x + Math.cos(phase) * radius;
      motePositions[idx * 3 + 1] = baseY + rng() * 1.6;
      motePositions[idx * 3 + 2] = src.position.z + Math.sin(phase) * radius;
      moteColors[idx * 3] = color.r;
      moteColors[idx * 3 + 1] = color.g;
      moteColors[idx * 3 + 2] = color.b;
    }
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.22,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const arcaneMotes = new THREE.Points(moteGeo, moteMat);
  arcaneMotes.name = 'arcane-mineral-motes';
  arcaneMotes.visible = totalMotes > 0;
  root.add(arcaneMotes);

  const setGraphicsQuality = (tier: 'high' | 'low'): void => {
    grassMesh.count = tier === 'low' ? Math.floor(placedGrass * 0.5) : placedGrass;
    arcaneMotes.visible = totalMotes > 0 && tier === 'high';
  };

  // -------------------------------------------------------------------------
  // Per-frame environment animation update
  // -------------------------------------------------------------------------
  const update = (
    elapsedSec: number,
    _deltaSec: number,
    daylight = 0.5,
    sunPos?: THREE.Vector3,
  ): void => {
    // Gentle wind sway on Yew tree canopies
    for (const item of swayCanopies) {
      item.group.rotation.z = Math.sin(elapsedSec * 1.15 + item.phase) * 0.006;
      item.group.rotation.x = Math.cos(elapsedSec * 0.85 + item.phase) * 0.004;
    }

    // Castle banners waving
    for (const flag of wavingFlags) {
      flag.mesh.rotation.y = Math.sin(elapsedSec * 2.8 + flag.phase) * 0.22;
    }

    // Courtyard fountain water jet pulse
    if (fountainJet) {
      fountainJet.scale.y = 0.85 + Math.sin(elapsedSec * 6.5) * 0.2;
      fountainJet.rotation.y = elapsedSec * 1.8;
    }

    // Cooking range hearth light flicker
    if (rangeEmberLight) {
      rangeEmberLight.intensity = 1.75 + Math.sin(elapsedSec * 11.0) * 0.28;
    }

    // Castle torch additive glow halos boosted gently at dusk/night
    const nightBoost = 1 - Math.max(0, Math.min(1, daylight));
    for (let i = 0; i < torchHalos.length; i++) {
      const mat = torchHalos[i].material as THREE.SpriteMaterial;
      mat.opacity =
        0.28 + nightBoost * 0.32 + Math.sin(elapsedSec * 8.5 + i * 2.1) * 0.06;
    }

    // Stylized River Oak GLSL water shader uniforms
    palette.waterShader.uniforms.uTime.value = elapsedSec;
    palette.waterShader.uniforms.uDaylight.value = daylight;
    if (sunPos) {
      palette.waterShader.uniforms.uSunDir.value.copy(sunPos).normalize();
    }
    if (riverSurface) {
      riverSurface.position.y = RIVER_OAK.waterY;
    }

    // Instanced meadow grass wind sway
    grassMat.uniforms.uTime.value = elapsedSec;
    grassMat.uniforms.uDaylight.value = daylight;

    // Arcane & mineral ambient motes
    if (arcaneMotes.visible && moteMeta.length > 0) {
      const attr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteMeta.length; i++) {
        const m = moteMeta[i];
        const cycle = (((elapsedSec * m.speed + m.phase) % 1) + 1) % 1;
        const a = elapsedSec * 0.65 + m.phase;
        attr.setXYZ(
          i,
          m.ox + Math.cos(a) * m.radius,
          m.baseY + cycle * 1.85,
          m.oz + Math.sin(a) * m.radius,
        );
      }
      attr.needsUpdate = true;
      moteMat.opacity = 0.45 + nightBoost * 0.35;
    }

    // Fishing spot expanding ripples & rising bubbles
    for (const r of rippleRings) {
      const cycle = (((elapsedSec * 0.75 + r.phase) % 1) + 1) % 1;
      const scale = r.baseScale * (0.55 + cycle * 1.35);
      r.mesh.scale.set(scale, scale, 1);
    }
    for (const b of bubbles) {
      const cycle = (((elapsedSec * 1.1 + b.phase) % 1) + 1) % 1;
      b.mesh.position.y = b.baseY + cycle * 0.52;
      const s = Math.sin(cycle * Math.PI);
      b.mesh.scale.setScalar(0.4 + s * 0.85);
    }

    // StarCraft II Koprulu landmarks
    for (const handle of sc2Handles) {
      handle.update(elapsedSec);
    }

    // Subtle Runite / Mineral Crystal shimmer
    const pulseEmissive = 0.92 + Math.sin(elapsedSec * 2.6) * 0.26;
    if (runiteVeins.length > 0) {
      palette.runiteVein.emissiveIntensity = pulseEmissive;
      palette.mineralBlue.emissiveIntensity = pulseEmissive + 0.2;
      palette.mineralGold.emissiveIntensity = pulseEmissive + 0.2;
    }
  };

  const dispose = (): void => {
    grassGeo.dispose();
    grassMat.dispose();
    moteGeo.dispose();
    moteMat.dispose();
    root.traverse((child) => {
      if (child instanceof THREE.Mesh && child.name.startsWith('gideon_')) {
        child.geometry.dispose();
        child.material.dispose();
      }
      if (child instanceof THREE.Sprite) {
        child.material.dispose();
      }
    });
  };

  return {
    root,
    groundMesh,
    riverSurface,
    update,
    setGraphicsQuality,
    dispose,
  };
}

function buildTieredTree(
  palette: WorldMaterialPalette,
  node: WorldInteractableNode,
  seed: number,
): { group: THREE.Group; canopy: THREE.Group } {
  const group = new THREE.Group();
  group.name = node.id;
  group.position.set(node.position.x, 0, node.position.z);
  group.rotation.y = seed * 1.2;

  const isNormal = node.kind === 'normal_tree';
  const isOak = node.kind === 'oak_tree';
  const isWillow = node.kind === 'willow_tree';
  const isMaple = node.kind === 'maple_tree';
  const isMagic = node.kind === 'magic_tree';
  const isRedwood = node.kind === 'redwood_tree';

  const barkMat = isNormal
    ? palette.normalBark
    : isOak
      ? palette.oakBark
      : isWillow
        ? palette.willowBark
        : isMagic
          ? palette.magicBark
          : isRedwood
            ? palette.redwoodBark
            : palette.yewBark;

  const mapleDark = isMaple
    ? new THREE.MeshStandardMaterial({
        color: 0xc2410c,
        flatShading: true,
        roughness: 0.86,
      })
    : null;
  const mapleLight = isMaple
    ? new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        flatShading: true,
        roughness: 0.84,
      })
    : null;

  const leafDark = isNormal
    ? palette.normalLeaves
    : isOak
      ? palette.oakLeaves
      : isWillow
        ? palette.willowLeaves
        : isMaple && mapleDark
          ? mapleDark
          : isMagic
            ? palette.magicLeaves
            : isRedwood
              ? palette.redwoodLeaves
              : palette.yewLeavesDark;

  const leafLight = isNormal
    ? palette.grassLight
    : isMaple && mapleLight
      ? mapleLight
      : isMagic
        ? palette.magicSparkle
        : isRedwood
          ? palette.bannerGold
          : palette.yewLeavesLight;

  const trunkScale = isRedwood ? 1.45 : isNormal ? 0.72 : isOak ? 1.1 : 1.0;
  const trunkHeight = isRedwood ? 4.4 : isNormal ? 2.1 : isWillow ? 2.5 : 2.75;

  if (isRedwood) {
    // Walkable timber platform around monumental redwood base
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.75, 0.1, 10),
      palette.oakBark,
    );
    platform.position.y = 0.05;
    platform.receiveShadow = true;
    group.add(platform);
  }

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4 * trunkScale, 0.68 * trunkScale, trunkHeight, 7),
    barkMat,
  );
  trunk.position.y = trunkHeight * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  trunk.userData.interactSurface = 'trunk';
  if (isWillow) {
    trunk.rotation.z = 0.14;
  }
  group.add(trunk);

  if (!isNormal) {
    for (let r = 0; r < 4; r++) {
      const angle = (r / 4) * Math.PI * 2 + 0.4;
      const rootBranch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * trunkScale, 0.25 * trunkScale, 1.15, 5),
        barkMat,
      );
      rootBranch.position.set(
        Math.cos(angle) * 0.62 * trunkScale,
        0.35,
        Math.sin(angle) * 0.62 * trunkScale,
      );
      rootBranch.rotation.z = -Math.cos(angle) * 0.75;
      rootBranch.rotation.x = Math.sin(angle) * 0.75;
      group.add(rootBranch);
    }
  }

  const canopy = new THREE.Group();
  canopy.position.y = isRedwood ? 4.2 : isNormal ? 1.9 : 2.65;
  group.add(canopy);

  if (isWillow) {
    // Broad weeping willow dome + hanging foliage tendrils
    const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), leafDark);
    dome.position.y = 0.85;
    dome.scale.set(1.25, 0.68, 1.25);
    dome.castShadow = true;
    canopy.add(dome);
    for (let f = 0; f < 6; f++) {
      const a = (f / 6) * Math.PI * 2;
      const tendril = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.04, 1.75, 5),
        leafDark,
      );
      tendril.position.set(Math.cos(a) * 1.55, -0.25, Math.sin(a) * 1.55);
      canopy.add(tendril);
    }
    return { group, canopy };
  }

  const scale = isRedwood ? 1.32 : isNormal ? 0.68 : isOak ? 1.08 : 1.0;
  const puffSpecs: Array<[number, number, number, number, boolean]> = [
    [0, 1.05, 0, 1.9 * scale, false],
    [-1.1 * scale, 0.45 * scale, 0.52 * scale, 1.28 * scale, true],
    [1.1 * scale, 0.55 * scale, -0.45 * scale, 1.34 * scale, true],
    [0.25 * scale, 0.5 * scale, 1.1 * scale, 1.2 * scale, false],
    [0, 2.08 * scale, 0, 1.18 * scale, true],
  ];
  for (const [px, py, pz, radius, isLight] of puffSpecs) {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(radius, 0),
      isLight && !isMagic ? leafLight : leafDark,
    );
    puff.position.set(px, py, pz);
    puff.scale.y = isOak ? 0.92 : 0.78;
    puff.castShadow = true;
    puff.receiveShadow = true;
    canopy.add(puff);
  }

  if (isMagic) {
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        palette.magicSparkle,
      );
      gem.position.set(Math.cos(a) * 1.45, 0.8 + (s % 2) * 0.9, Math.sin(a) * 1.45);
      canopy.add(gem);
    }
  }

  return { group, canopy };
}

function buildBarberMirror(
  palette: WorldMaterialPalette,
  pos: { x: number; y: number; z: number },
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'barber-mirror-1';
  group.position.set(pos.x, pos.y, pos.z);
  const frameMat = palette.oakBark;
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    flatShading: true,
    roughness: 0.18,
    metalness: 0.75,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.5), frameMat);
  base.position.y = 0.08;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.68, 0.12), frameMat);
  frame.position.y = 1.0;
  frame.castShadow = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.44, 0.14), glassMat);
  glass.position.y = 1.02;
  group.add(base, frame, glass);
  return group;
}

function buildTieredRock(
  palette: WorldMaterialPalette,
  node: WorldInteractableNode,
  seed: number,
): { group: THREE.Group; veins: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.name = node.id;
  group.position.set(node.position.x, 0, node.position.z);
  group.rotation.y = seed * 1.5;

  const isCrystal =
    node.kind === 'runite_rock' ||
    node.kind === 'rich_mineral_rock' ||
    node.kind === 'blue_mineral_rock' ||
    node.kind === 'rich_mineral_shard_rock' ||
    node.kind === 'khaydarin_crystal_rock';

  const boulder = new THREE.Mesh(
    new THREE.DodecahedronGeometry(isCrystal ? 1.18 : 1.0, 0),
    palette.runiteRock,
  );
  boulder.position.y = isCrystal ? 0.68 : 0.56;
  boulder.scale.set(1.15, isCrystal ? 0.65 : 0.82, 1.05);
  boulder.castShadow = true;
  boulder.receiveShadow = true;
  boulder.userData.interactSurface = 'rock';
  group.add(boulder);

  const sideRock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.62, 0),
    palette.runiteRock,
  );
  sideRock.position.set(0.74, 0.34, 0.38);
  sideRock.castShadow = true;
  sideRock.userData.interactSurface = 'rock';
  group.add(sideRock);

  const veins: THREE.Mesh[] = [];

  if (isCrystal) {
    const isAmber =
      node.kind === 'rich_mineral_rock' || node.kind === 'rich_mineral_shard_rock';
    const crystalMat = isAmber ? palette.mineralGold : palette.mineralBlue;
    const spireSpecs: Array<[number, number, number, number, number, number, number]> =
      [
        [0, 1.38, 0, 0.34, 2.05, 0.08, -0.06],
        [-0.56, 1.08, 0.35, 0.25, 1.52, -0.28, 0.36],
        [0.58, 1.02, -0.28, 0.24, 1.48, 0.3, -0.34],
        [0.24, 0.94, 0.62, 0.21, 1.24, 0.42, 0.16],
        [-0.4, 0.9, -0.58, 0.22, 1.32, -0.36, -0.22],
        [0.82, 0.72, 0.45, 0.18, 0.98, 0.25, -0.45],
      ];
    for (const [sx, sy, sz, radius, height, rotX, rotZ] of spireSpecs) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, radius, height, 6),
        crystalMat,
      );
      spire.position.set(sx, sy, sz);
      spire.rotation.set(rotX, sx + sz, rotZ);
      spire.castShadow = true;
      spire.userData.interactSurface = 'vein';
      group.add(spire);
      veins.push(spire);
    }
    if (node.kind === 'khaydarin_crystal_rock') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.06, 6, 10),
        palette.bannerGold,
      );
      band.position.set(0, 1.35, 0);
      band.rotation.x = Math.PI / 2;
      group.add(band);
    }
    const crystalGlow = createGlowSprite(isAmber ? 0xfacc15 : 0x38bdf8, 2.9, 0.34);
    crystalGlow.position.set(0, 1.55, 0);
    group.add(crystalGlow);
    return { group, veins };
  }

  // OSRS ore boulder & Terrazine fissure with distinct colored mineral chunks
  const veinMat =
    node.kind === 'copper_rock'
      ? palette.copperVein
      : node.kind === 'tin_rock'
        ? new THREE.MeshStandardMaterial({
            color: 0xcbd5e1,
            flatShading: true,
            roughness: 0.42,
            metalness: 0.45,
          })
        : node.kind === 'iron_rock'
          ? palette.ironVein
          : node.kind === 'coal_rock'
            ? palette.coalVein
            : node.kind === 'gold_rock'
              ? palette.mineralGold
              : node.kind === 'mithril_rock'
                ? palette.mithrilVein
                : node.kind === 'terrazine_vent'
                  ? new THREE.MeshStandardMaterial({
                      color: 0xa855f7,
                      emissive: 0x6b21a8,
                      emissiveIntensity: 0.45,
                      flatShading: true,
                      roughness: 0.35,
                    })
                  : palette.adamantiteVein;

  const veinOffsets: Array<[number, number, number, number]> = [
    [0.05, 1.12, 0.22, 0.36],
    [-0.58, 0.82, 0.48, 0.3],
    [0.62, 0.78, -0.32, 0.28],
    [0.12, 0.85, -0.64, 0.26],
  ];
  for (const [vx, vy, vz, rad] of veinOffsets) {
    const chunk = new THREE.Mesh(new THREE.OctahedronGeometry(rad, 0), veinMat);
    chunk.position.set(vx, vy, vz);
    chunk.scale.set(1.1, 0.75, 0.95);
    chunk.castShadow = true;
    chunk.userData.interactSurface = 'vein';
    group.add(chunk);
  }

  return { group, veins };
}

function buildMerchantStallAndNpc(
  palette: WorldMaterialPalette,
  node: WorldInteractableNode,
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'merchant-gideon-stall';
  group.position.set(node.position.x, 0, node.position.z);

  // Wooden counter table
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.92, 1.1),
    palette.woodWarm,
  );
  counter.position.set(0, 0.46, 0.52);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  // Corner support posts
  for (const px of [-1.2, 1.2]) {
    for (const pz of [-0.7, 0.95]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 2.35, 0.14),
        palette.woodDark,
      );
      post.position.set(px, 1.18, pz);
      post.castShadow = true;
      group.add(post);
    }
  }

  // Striped amber & cream medieval awning roof
  for (let s = 0; s < 5; s++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.12, 2.1),
      s % 2 === 0 ? palette.merchantAwningAmber : palette.merchantAwningCream,
    );
    stripe.position.set(-1.12 + s * 0.56, 2.38, 0.14);
    stripe.rotation.x = 0.16;
    stripe.castShadow = true;
    group.add(stripe);
  }

  // Gold coin stacks displayed on the counter
  for (let c = 0; c < 3; c++) {
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.1 + c * 0.08, 8),
      palette.bannerGold,
    );
    stack.position.set(-0.7 + c * 0.34, 0.97 + c * 0.04, 0.65);
    group.add(stack);
  }

  const npc = buildGideon();
  npc.position.set(0, 0, -0.25);

  // Floating spinning golden emblem above stall
  const coinSign = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    palette.mineralGold,
  );
  coinSign.position.set(0, 2.95, 0.2);
  group.add(coinSign);

  group.add(npc);

  return {
    group,
    update: (elapsedSec: number) => {
      npc.rotation.y = Math.sin(elapsedSec * 0.72) * 0.05;
      coinSign.rotation.y = elapsedSec * 0.55;
      coinSign.position.y = 2.95 + Math.sin(elapsedSec * 1.2) * 0.018;
    },
  };
}

/**
 * Maximum number of campfires that emit dynamic light at the same time.
 * Fires beyond this budget still render flames/embers, just without a PointLight.
 */
export const CAMPFIRE_LIGHT_POOL_SIZE = 4;

const CAMPFIRE_LIGHT_HEIGHT = 0.9;
const CAMPFIRE_LIGHT_BASE_INTENSITY = 2.0;

/**
 * Manages dynamic 3D Firemaking campfires synchronized with WorldFire[].
 * Every lit fire becomes a clickable 'campfire' node for Cooking.
 *
 * Performance notes (see ADR 004):
 * - Three.js bakes the number of lights into every lit shader program, so adding or
 *   removing a PointLight forces ALL lit materials in the scene to recompile, which
 *   caused a massive frame hitch whenever a fire was lit or expired. Lights therefore
 *   come from a fixed-size pool that is always in the scene (idle lights sit at
 *   intensity 0), keeping the light count constant.
 * - Campfire geometries are shared across all fires instead of being re-created
 *   (and leaked) for every ignition.
 */
export class CampfireManager {
  readonly root: THREE.Group;
  /** Holds only the per-fire visual groups (one child per active fire). */
  readonly firesGroup: THREE.Group;
  /** Fixed pool of PointLights that never changes size after construction. */
  readonly lightPool: readonly THREE.PointLight[];

  private readonly palette: WorldMaterialPalette;
  private readonly visuals = new Map<string, CampfireVisual>();
  private readonly freeLights: THREE.PointLight[];
  private readonly geometries = {
    log: new THREE.CylinderGeometry(0.11, 0.12, 1.05, 6),
    coals: new THREE.CylinderGeometry(0.42, 0.5, 0.12, 7),
    outerFlame: new THREE.ConeGeometry(0.46, 1.05, 6),
    innerFlame: new THREE.ConeGeometry(0.26, 0.72, 5),
    ember: new THREE.OctahedronGeometry(0.065, 0),
  };

  constructor(palette: WorldMaterialPalette) {
    this.palette = palette;
    this.root = new THREE.Group();
    this.root.name = 'dynamic-campfires';

    this.firesGroup = new THREE.Group();
    this.firesGroup.name = 'campfire-visuals';

    const lightsGroup = new THREE.Group();
    lightsGroup.name = 'campfire-light-pool';
    const lights: THREE.PointLight[] = [];
    for (let i = 0; i < CAMPFIRE_LIGHT_POOL_SIZE; i++) {
      const light = new THREE.PointLight(0xff7b29, 0, 9.5, 1.8);
      light.name = `campfire-light-${i}`;
      lightsGroup.add(light);
      lights.push(light);
    }
    this.lightPool = lights;
    this.freeLights = [...lights].reverse();

    this.root.add(this.firesGroup, lightsGroup);
  }

  syncFires(fires: readonly WorldFire[]): void {
    const activeIds = new Set(fires.map((f) => f.id));

    // Remove expired/missing fires and return their lights to the pool
    for (const [id, visual] of this.visuals.entries()) {
      if (!activeIds.has(id)) {
        this.firesGroup.remove(visual.group);
        this.releaseLight(visual.light);
        this.visuals.delete(id);
      }
    }

    // Add or update active fires
    for (const fire of fires) {
      const existing = this.visuals.get(fire.id);
      if (existing) {
        const terrainY = getTerrainHeight(fire.x, fire.z);
        existing.fire = fire;
        existing.group.position.set(fire.x, terrainY, fire.z);
        if (!existing.light) {
          existing.light = this.acquireLight(fire);
        } else {
          existing.light.position.set(fire.x, terrainY + CAMPFIRE_LIGHT_HEIGHT, fire.z);
        }
        continue;
      }

      const visual = this.createCampfireVisual(fire);
      visual.light = this.acquireLight(fire);
      this.visuals.set(fire.id, visual);
      this.firesGroup.add(visual.group);
    }
  }

  /**
   * Builds a detached campfire visual (no light) so the renderer can pre-compile the
   * campfire materials during world start-up instead of on the first ignition.
   */
  createPrewarmVisual(): THREE.Group {
    const visual = this.createCampfireVisual({
      id: 'campfire:prewarm',
      x: 0,
      z: 0,
      litBy: 'prewarm',
      createdAt: 0,
      expiresAt: 0,
    });
    return visual.group;
  }

  dispose(): void {
    for (const visual of this.visuals.values()) {
      this.firesGroup.remove(visual.group);
    }
    this.visuals.clear();
    for (const geometry of Object.values(this.geometries)) {
      geometry.dispose();
    }
    for (const light of this.lightPool) {
      light.dispose();
    }
  }

  private acquireLight(fire: WorldFire): THREE.PointLight | null {
    const light = this.freeLights.pop() ?? null;
    if (light) {
      const terrainY = getTerrainHeight(fire.x, fire.z);
      light.position.set(fire.x, terrainY + CAMPFIRE_LIGHT_HEIGHT, fire.z);
      light.intensity = CAMPFIRE_LIGHT_BASE_INTENSITY;
    }
    return light;
  }

  private releaseLight(light: THREE.PointLight | null): void {
    if (!light) return;
    light.intensity = 0;
    this.freeLights.push(light);
  }

  getActiveFires(): WorldFire[] {
    return Array.from(this.visuals.values()).map((v) => v.fire);
  }

  update(elapsedSec: number): void {
    for (const visual of this.visuals.values()) {
      const flicker = 0.88 + Math.sin(elapsedSec * 18 + visual.fire.x) * 0.16;
      visual.outerFlame.scale.set(
        0.92 + Math.cos(elapsedSec * 14) * 0.1,
        flicker * 1.12,
        0.92 + Math.sin(elapsedSec * 16) * 0.1,
      );
      visual.outerFlame.rotation.y = elapsedSec * 2.2;

      visual.innerFlame.scale.set(
        0.9 + Math.sin(elapsedSec * 21) * 0.12,
        flicker,
        0.9 + Math.cos(elapsedSec * 19) * 0.12,
      );
      visual.innerFlame.rotation.y = -elapsedSec * 3.1;

      if (visual.light) {
        visual.light.intensity = CAMPFIRE_LIGHT_BASE_INTENSITY * flicker;
      }

      for (const ember of visual.embers) {
        const t = (((elapsedSec * ember.speed + ember.phase) % 1) + 1) % 1;
        ember.mesh.position.set(
          Math.sin(elapsedSec * 3 + ember.phase * 5) * 0.28,
          0.35 + t * 1.35,
          Math.cos(elapsedSec * 2.6 + ember.phase * 4) * 0.28,
        );
        ember.mesh.scale.setScalar((1 - t) * 0.9 + 0.15);
      }
    }
  }

  private createCampfireVisual(fire: WorldFire): CampfireVisual {
    const group = new THREE.Group();
    group.name = `campfire-${fire.id}`;
    group.position.set(fire.x, getTerrainHeight(fire.x, fire.z), fire.z);

    // Crossed Yew logs
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(this.geometries.log, this.palette.yewBark);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.12;
      log.castShadow = true;
      group.add(log);
    }

    // Glowing coal bed
    const coals = new THREE.Mesh(this.geometries.coals, this.palette.emberGlow);
    coals.position.y = 0.08;
    group.add(coals);

    // Multi-layered low-poly OSRS flames (material swapped by logType — geometries stay shared!)
    const outerMat =
      fire.logType === 'magic_logs'
        ? this.palette.flameMagicOuter
        : fire.logType === 'redwood_logs'
          ? this.palette.flameRedwoodOuter
          : this.palette.flameOuter;
    const innerMat =
      fire.logType === 'magic_logs'
        ? this.palette.flameMagicInner
        : fire.logType === 'redwood_logs'
          ? this.palette.flameRedwoodInner
          : this.palette.flameInner;

    const outerFlame = new THREE.Mesh(this.geometries.outerFlame, outerMat);
    outerFlame.position.y = 0.58;
    group.add(outerFlame);

    const innerFlame = new THREE.Mesh(this.geometries.innerFlame, innerMat);
    innerFlame.position.y = 0.48;
    group.add(innerFlame);

    // Rising ember particles
    const embers: CampfireVisual['embers'] = [];
    for (let i = 0; i < 5; i++) {
      const ember = new THREE.Mesh(this.geometries.ember, innerMat);
      group.add(ember);
      embers.push({
        mesh: ember,
        phase: i * 0.23,
        speed: 0.75 + (i % 3) * 0.22,
      });
    }

    tagInteractable(group, fire.id);

    // Light is assigned from the fixed pool by syncFires (never created per fire).
    return { fire, group, outerFlame, innerFlame, light: null, embers };
  }
}
