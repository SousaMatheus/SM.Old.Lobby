import * as THREE from 'three';
import type { ToolId } from '../types/contracts';
import { TOOLS } from './catalog';
import {
  getGlbAssetClone,
  isGlbAssetId,
  loadGlbAsset,
  type GlbAssetId,
} from './glbAssetCache';

function makeFlatMaterial(
  color: string,
  options: {
    metalness?: number;
    roughness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    side?: THREE.Side;
  } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    metalness: options.metalness ?? 0.25,
    roughness: options.roughness ?? 0.55,
    emissive: options.emissive
      ? new THREE.Color(options.emissive)
      : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.side ?? THREE.FrontSide,
  });
}

function buildAxe(toolId: ToolId): THREE.Group {
  const spec = TOOLS[toolId];
  const isDragon = toolId === 'dragon_axe';
  const group = new THREE.Group();
  group.name = `tool_${toolId}`;

  const handleMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.08,
    roughness: 0.8,
  });
  const bladeMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.62,
    roughness: 0.28,
  });
  const accentMat = makeFlatMaterial(spec.accentColor, {
    metalness: 0.72,
    roughness: 0.24,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.72, 6),
    handleMat,
  );
  shaft.position.set(0, 0.24, 0);
  shaft.castShadow = true;
  group.add(shaft);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), accentMat);
  pommel.position.set(0, -0.13, 0);
  group.add(pommel);

  const ferrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.08, 6),
    accentMat,
  );
  ferrule.position.set(0, 0.56, 0);
  group.add(ferrule);

  const bladeShape = new THREE.Shape();
  if (isDragon) {
    bladeShape.moveTo(0, -0.06);
    bladeShape.lineTo(0.16, -0.17);
    bladeShape.lineTo(0.24, -0.06);
    bladeShape.lineTo(0.25, 0.08);
    bladeShape.lineTo(0.18, 0.19);
    bladeShape.lineTo(0, 0.08);
    bladeShape.closePath();
  } else {
    bladeShape.moveTo(0, -0.05);
    bladeShape.lineTo(0.15, -0.13);
    bladeShape.lineTo(0.21, 0);
    bladeShape.lineTo(0.16, 0.13);
    bladeShape.lineTo(0, 0.06);
    bladeShape.closePath();
  }

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  bladeGeo.center();

  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.rotation.y = -Math.PI / 2;
  blade.position.set(0, 0.54, 0.1);
  blade.castShadow = true;
  group.add(blade);

  if (isDragon) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 4), bladeMat);
    spike.rotation.x = -Math.PI / 2;
    spike.position.set(0, 0.54, -0.08);
    group.add(spike);
  }

  return group;
}

function buildPickaxe(toolId: ToolId): THREE.Group {
  const spec = TOOLS[toolId];
  const isDragon = toolId === 'dragon_pickaxe';
  const group = new THREE.Group();
  group.name = `tool_${toolId}`;

  const handleMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.08,
    roughness: 0.8,
  });
  const headMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.62,
    roughness: 0.28,
  });
  const accentMat = makeFlatMaterial(spec.accentColor, {
    metalness: 0.72,
    roughness: 0.24,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.03, 0.74, 6),
    handleMat,
  );
  shaft.position.set(0, 0.25, 0);
  shaft.castShadow = true;
  group.add(shaft);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), accentMat);
  collar.position.set(0, 0.58, 0);
  group.add(collar);

  const frontTine = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.28, 4), headMat);
  frontTine.rotation.x = Math.PI / 2 + 0.28;
  frontTine.position.set(0, 0.55, 0.14);
  frontTine.castShadow = true;
  group.add(frontTine);

  const backTine = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 4), headMat);
  backTine.rotation.x = -Math.PI / 2 - 0.28;
  backTine.position.set(0, 0.55, -0.12);
  backTine.castShadow = true;
  group.add(backTine);

  if (isDragon) {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 4), accentMat);
    crest.position.set(0, 0.67, 0);
    group.add(crest);
  }

  return group;
}

function buildSmallNet(): THREE.Group {
  const spec = TOOLS.small_net;
  const group = new THREE.Group();
  group.name = 'tool_small_net';

  const woodMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.05,
    roughness: 0.85,
  });
  const meshMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.04,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.022, 0.78, 6),
    woodMat,
  );
  handle.position.set(0, 0.28, 0.04);
  group.add(handle);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 5, 10), woodMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(0, 0.74, 0.18);
  group.add(hoop);

  const basket = new THREE.Mesh(
    new THREE.ConeGeometry(0.155, 0.28, 8, 1, true),
    meshMat,
  );
  basket.rotation.x = Math.PI;
  basket.position.set(0, 0.6, 0.18);
  group.add(basket);

  return group;
}

function buildFlyFishingRod(): THREE.Group {
  const spec = TOOLS.fly_fishing_rod;
  const group = new THREE.Group();
  group.name = 'tool_fly_fishing_rod';

  const rodMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.06,
    roughness: 0.78,
  });
  const gripMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.05,
    roughness: 0.86,
  });
  const lineMat = makeFlatMaterial(spec.accentColor, {
    metalness: 0.15,
    roughness: 0.35,
  });

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.26, 6),
    gripMat,
  );
  grip.position.set(0, 0.08, 0.02);
  group.add(grip);

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.024, 1.38, 6), rodMat);
  rod.position.set(0, 0.76, 0.18);
  rod.rotation.x = 0.22;
  rod.castShadow = true;
  group.add(rod);

  const line = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.62, 4),
    lineMat,
  );
  line.position.set(0, 1.08, 0.34);
  group.add(line);

  return group;
}

function buildHarpoon(): THREE.Group {
  const spec = TOOLS.harpoon;
  const group = new THREE.Group();
  group.name = 'tool_harpoon';

  const handleMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.08,
    roughness: 0.78,
  });
  const steelMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.7,
    roughness: 0.25,
  });

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 1.15, 6),
    handleMat,
  );
  pole.position.set(0, 0.38, 0);
  pole.castShadow = true;
  group.add(pole);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), steelMat);
  tip.position.set(0, 1.04, 0);
  tip.castShadow = true;
  group.add(tip);

  const leftBarb = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 4), steelMat);
  leftBarb.position.set(-0.045, 0.92, 0);
  leftBarb.rotation.z = 2.6;
  group.add(leftBarb);

  const rightBarb = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 4), steelMat);
  rightBarb.position.set(0.045, 0.92, 0);
  rightBarb.rotation.z = -2.6;
  group.add(rightBarb);

  return group;
}

function buildLobsterPot(): THREE.Group {
  const spec = TOOLS.lobster_pot;
  const group = new THREE.Group();
  group.name = 'tool_lobster_pot';

  const wickerMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.05,
    roughness: 0.88,
  });
  const rimMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.05,
    roughness: 0.85,
  });
  const interiorMat = makeFlatMaterial(spec.accentColor, {
    metalness: 0.05,
    roughness: 0.95,
  });

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.19, 0.28, 8),
    wickerMat,
  );
  body.position.set(0, -0.06, 0.08);
  body.castShadow = true;
  group.add(body);

  const topHoop = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 5, 8), rimMat);
  topHoop.rotation.x = Math.PI / 2;
  topHoop.position.set(0, 0.08, 0.08);
  group.add(topHoop);

  const bottomHoop = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 5, 8), rimMat);
  bottomHoop.rotation.x = Math.PI / 2;
  bottomHoop.position.set(0, -0.2, 0.08);
  group.add(bottomHoop);

  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.1, 0.06, 8),
    interiorMat,
  );
  funnel.position.set(0, 0.09, 0.08);
  group.add(funnel);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.015, 5, 8, Math.PI),
    rimMat,
  );
  handle.position.set(0, 0.08, 0.08);
  group.add(handle);

  return group;
}

function buildTinderbox(): THREE.Group {
  const spec = TOOLS.tinderbox;
  const group = new THREE.Group();
  group.name = 'tool_tinderbox';

  const boxMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.5,
    roughness: 0.4,
  });
  const lidMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.35,
    roughness: 0.5,
  });
  const sparkMat = makeFlatMaterial(spec.accentColor, {
    metalness: 0.7,
    roughness: 0.2,
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.18), boxMat);
  box.position.set(0, 0.02, 0.04);
  box.castShadow = true;
  group.add(box);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.024, 0.185), lidMat);
  lid.position.set(0, 0.072, 0.04);
  group.add(lid);

  const flint = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), sparkMat);
  flint.position.set(0, 0.09, 0.08);
  group.add(flint);

  return group;
}

function buildTerranCutter(): THREE.Group {
  const spec = TOOLS.terran_cutter;
  const group = new THREE.Group();
  group.name = 'tool_terran_cutter';

  const bodyMat = makeFlatMaterial(spec.primaryColor, {
    metalness: 0.45,
    roughness: 0.35,
  });
  const steelMat = makeFlatMaterial(spec.handleColor, {
    metalness: 0.72,
    roughness: 0.3,
  });
  const plasmaMat = makeFlatMaterial(spec.accentColor, {
    metalness: 0.2,
    roughness: 0.15,
    emissive: '#0ea5e9',
    emissiveIntensity: 1.25,
  });

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.14), steelMat);
  grip.position.set(0, 0.06, 0.02);
  grip.castShadow = true;
  group.add(grip);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.26), bodyMat);
  body.position.set(0, 0.26, 0.08);
  body.castShadow = true;
  group.add(body);

  for (const side of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.05, 0.22), steelMat);
    prong.position.set(side * 0.055, 0.26, 0.28);
    group.add(prong);
  }

  const emitter = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), plasmaMat);
  emitter.position.set(0, 0.26, 0.34);
  group.add(emitter);

  return group;
}

function buildProceduralToolMesh(toolId: ToolId): THREE.Group {
  switch (toolId) {
    case 'bronze_axe':
    case 'iron_axe':
    case 'steel_axe':
    case 'mithril_axe':
    case 'adamant_axe':
    case 'rune_axe':
    case 'dragon_axe':
      return buildAxe(toolId);
    case 'bronze_pickaxe':
    case 'iron_pickaxe':
    case 'steel_pickaxe':
    case 'mithril_pickaxe':
    case 'adamant_pickaxe':
    case 'rune_pickaxe':
    case 'dragon_pickaxe':
      return buildPickaxe(toolId);
    case 'terran_cutter':
    case 'zerg_drone_talons':
    case 'protoss_probe_beam':
    case 'gas_siphon': {
      const cutter = buildTerranCutter();
      cutter.name = `tool_${toolId}`;
      return cutter;
    }
    case 'small_net':
      return buildSmallNet();
    case 'fly_fishing_rod':
    case 'fishing_rod': {
      const rod = buildFlyFishingRod();
      rod.name = `tool_${toolId}`;
      return rod;
    }
    case 'harpoon':
    case 'dragon_harpoon': {
      const harpoon = buildHarpoon();
      harpoon.name = `tool_${toolId}`;
      return harpoon;
    }
    case 'lobster_pot':
      return buildLobsterPot();
    case 'tinderbox':
      return buildTinderbox();
    case 'none':
    default: {
      const empty = new THREE.Group();
      empty.name = 'tool_none';
      return empty;
    }
  }
}

export function createToolMesh(toolId: ToolId): THREE.Group {
  if (toolId === 'none') {
    const empty = new THREE.Group();
    empty.name = 'tool_none';
    empty.userData.isGlbTool = false;
    return empty;
  }

  if (isGlbAssetId(toolId)) {
    const glbClone = getGlbAssetClone(toolId);
    if (glbClone) {
      const wrapper = new THREE.Group();
      wrapper.name = `tool_${toolId}`;
      wrapper.userData.isGlbTool = true;
      wrapper.add(glbClone);
      return wrapper;
    }

    void loadGlbAsset(toolId);
  }
  const fallback = buildProceduralToolMesh(toolId);
  fallback.userData.isGlbTool = false;
  return fallback;
}

function buildGloveFallback(assetId: 'glove_L' | 'glove_R'): THREE.Group {
  const isLeft = assetId === 'glove_L';
  const sideSign = isLeft ? 1 : -1;
  const group = new THREE.Group();
  group.name = `asset_${assetId}`;

  const leatherMat = makeFlatMaterial('#5c3a21', {
    metalness: 0.08,
    roughness: 0.82,
  });
  const cuffMat = makeFlatMaterial('#3e2715', {
    metalness: 0.1,
    roughness: 0.88,
  });

  const body = new THREE.Group();
  body.name = 'body';
  const palmMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.095, 0.045),
    leatherMat,
  );
  palmMesh.castShadow = true;
  palmMesh.receiveShadow = true;
  body.add(palmMesh);

  const cuffMesh = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.036, 0.052), cuffMat);
  cuffMesh.position.set(0, 0.05, 0);
  cuffMesh.castShadow = true;
  body.add(cuffMesh);
  group.add(body);

  const fingers = new THREE.Group();
  fingers.name = 'fingers';
  fingers.position.set(0, -0.052, 0.008);
  const fingersMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.078, 0.058, 0.032),
    leatherMat,
  );
  fingersMesh.position.set(0, -0.025, 0);
  fingersMesh.castShadow = true;
  fingers.add(fingersMesh);
  group.add(fingers);

  const thumb = new THREE.Group();
  thumb.name = 'thumb';
  thumb.position.set(sideSign * 0.048, -0.015, 0.016);
  const thumbMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.045, 0.028),
    leatherMat,
  );
  thumbMesh.position.set(sideSign * 0.006, -0.014, 0.008);
  thumbMesh.castShadow = true;
  thumb.add(thumbMesh);
  group.add(thumb);

  return group;
}

function buildBootFallback(assetId: 'boot_L' | 'boot_R'): THREE.Group {
  const group = new THREE.Group();
  group.name = `asset_${assetId}`;

  const bootMat = makeFlatMaterial('#4a2f1b', {
    metalness: 0.08,
    roughness: 0.84,
  });
  const soleMat = makeFlatMaterial('#2b1c10', {
    metalness: 0.05,
    roughness: 0.92,
  });

  const heel = new THREE.Group();
  heel.name = 'heel';
  const shaftMesh = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.13, 0.14), bootMat);
  shaftMesh.position.set(0, -0.015, 0);
  shaftMesh.castShadow = true;
  shaftMesh.receiveShadow = true;
  heel.add(shaftMesh);

  const heelSole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.146), soleMat);
  heelSole.position.set(0, -0.072, 0);
  heelSole.castShadow = true;
  heel.add(heelSole);
  group.add(heel);

  const toe = new THREE.Group();
  toe.name = 'toe';
  toe.position.set(0, -0.065, 0.083);
  const toeBox = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.064, 0.095), bootMat);
  toeBox.position.set(0, 0.02, 0.032);
  toeBox.castShadow = true;
  toeBox.receiveShadow = true;
  toe.add(toeBox);

  const toeSole = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.022, 0.1), soleMat);
  toeSole.position.set(0, -0.008, 0.032);
  toeSole.castShadow = true;
  toe.add(toeSole);
  group.add(toe);

  return group;
}

function buildStrikerFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'asset_striker';
  const steelMat = makeFlatMaterial('#94a3b8', { metalness: 0.72, roughness: 0.28 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.02), steelMat);
  bar.castShadow = true;
  group.add(bar);
  return group;
}

function buildTurnerFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'asset_turner';
  const handleMat = makeFlatMaterial('#6b4423', { metalness: 0.08, roughness: 0.82 });
  const bladeMat = makeFlatMaterial('#94a3b8', { metalness: 0.7, roughness: 0.3 });

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.016, 0.24, 6),
    handleMat,
  );
  handle.position.set(0, 0.1, 0);
  handle.castShadow = true;
  group.add(handle);

  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.012), bladeMat);
  paddle.position.set(0, 0.26, 0.01);
  paddle.castShadow = true;
  group.add(paddle);
  return group;
}

function buildFireGridFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'asset_fire_grid';
  const ironMat = makeFlatMaterial('#334155', { metalness: 0.65, roughness: 0.42 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.32), ironMat);
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  for (const offset of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.18, 5),
      ironMat,
    );
    leg.position.set(offset, -0.09, 0);
    group.add(leg);
  }
  return group;
}

function buildBoardFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'asset_board';
  const woodMat = makeFlatMaterial('#a16207', { metalness: 0.05, roughness: 0.85 });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.2), woodMat);
  plank.castShadow = true;
  plank.receiveShadow = true;
  group.add(plank);
  return group;
}

function buildFloatFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'asset_float';
  const redMat = makeFlatMaterial('#dc2626', { metalness: 0.1, roughness: 0.45 });
  const whiteMat = makeFlatMaterial('#f8fafc', { metalness: 0.1, roughness: 0.5 });

  const top = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 6), redMat);
  top.position.set(0, 0.028, 0);
  top.castShadow = true;
  group.add(top);

  const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 6), whiteMat);
  bottom.rotation.x = Math.PI;
  bottom.position.set(0, -0.028, 0);
  group.add(bottom);
  return group;
}

const LOG_FALLBACK_COLORS: Record<
  'logs' | 'oak_logs' | 'willow_logs' | 'yew_logs' | 'magic_logs' | 'redwood_logs',
  { bark: string; core: string; emissive?: string }
> = {
  logs: { bark: '#6d4c2f', core: '#b68a5a' },
  oak_logs: { bark: '#7c552e', core: '#c89e69' },
  willow_logs: { bark: '#5b563a', core: '#a39a6d' },
  yew_logs: { bark: '#59361f', core: '#b46936' },
  magic_logs: { bark: '#4c5f7a', core: '#93c5fd', emissive: '#38bdf8' },
  redwood_logs: { bark: '#7f2d1f', core: '#c2593f' },
};

function buildLogFallback(assetId: keyof typeof LOG_FALLBACK_COLORS): THREE.Group {
  const palette = LOG_FALLBACK_COLORS[assetId];
  const group = new THREE.Group();
  group.name = `asset_${assetId}`;

  const barkMat = makeFlatMaterial(palette.bark, {
    metalness: 0.05,
    roughness: 0.88,
    emissive: palette.emissive,
    emissiveIntensity: palette.emissive ? 0.35 : 0,
  });
  const coreMat = makeFlatMaterial(palette.core, {
    metalness: 0.05,
    roughness: 0.82,
  });

  const logGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.34, 6);
  const logMesh = new THREE.Mesh(logGeo, barkMat);
  logMesh.rotation.z = Math.PI / 2;
  logMesh.castShadow = true;
  logMesh.receiveShadow = true;
  group.add(logMesh);

  const capGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.346, 6);
  const capMesh = new THREE.Mesh(capGeo, coreMat);
  capMesh.rotation.z = Math.PI / 2;
  group.add(capMesh);

  return group;
}

const ORE_FALLBACK_COLORS: Record<
  | 'copper_ore'
  | 'iron_ore'
  | 'coal_ore'
  | 'mithril_ore'
  | 'adamantite_ore'
  | 'runite_ore'
  | 'rich_mineral_ore',
  { rock: string; vein: string; emissive?: string }
> = {
  copper_ore: { rock: '#64748b', vein: '#d97706' },
  iron_ore: { rock: '#52525b', vein: '#7c2d12' },
  coal_ore: { rock: '#27272a', vein: '#18181b' },
  mithril_ore: { rock: '#475569', vein: '#4338ca' },
  adamantite_ore: { rock: '#475569', vein: '#15803d' },
  runite_ore: { rock: '#475569', vein: '#0891b2' },
  rich_mineral_ore: { rock: '#1e293b', vein: '#f59e0b', emissive: '#fbbf24' },
};

function buildOreFallback(assetId: keyof typeof ORE_FALLBACK_COLORS): THREE.Group {
  const palette = ORE_FALLBACK_COLORS[assetId];
  const group = new THREE.Group();
  group.name = `asset_${assetId}`;

  const rockMat = makeFlatMaterial(palette.rock, { metalness: 0.12, roughness: 0.88 });
  const veinMat = makeFlatMaterial(palette.vein, {
    metalness: 0.55,
    roughness: 0.35,
    emissive: palette.emissive,
    emissiveIntensity: palette.emissive ? 0.55 : 0,
  });

  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), rockMat);
  rock.scale.set(1.15, 0.85, 1);
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);

  const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), veinMat);
  vein.position.set(0.05, 0.04, 0.04);
  vein.castShadow = true;
  group.add(vein);

  return group;
}

const FISH_FALLBACK_COLORS: Record<
  | 'raw_shrimps'
  | 'shrimps'
  | 'raw_trout'
  | 'trout'
  | 'raw_lobster'
  | 'lobster'
  | 'raw_swordfish'
  | 'swordfish'
  | 'raw_shark'
  | 'shark'
  | 'raw_anglerfish'
  | 'anglerfish',
  { body: string; fin: string; scale: number }
> = {
  raw_shrimps: { body: '#cbd5e1', fin: '#94a3b8', scale: 0.72 },
  shrimps: { body: '#fb923c', fin: '#ea580c', scale: 0.72 },
  raw_trout: { body: '#94a3b8', fin: '#64748b', scale: 0.9 },
  trout: { body: '#d97706', fin: '#92400e', scale: 0.9 },
  raw_lobster: { body: '#7c2d12', fin: '#431407', scale: 0.95 },
  lobster: { body: '#dc2626', fin: '#991b1b', scale: 0.95 },
  raw_swordfish: { body: '#64748b', fin: '#475569', scale: 1.1 },
  swordfish: { body: '#b45309', fin: '#78350f', scale: 1.1 },
  raw_shark: { body: '#475569', fin: '#334155', scale: 1.2 },
  shark: { body: '#9a3412', fin: '#7c2d12', scale: 1.2 },
  raw_anglerfish: { body: '#581c87', fin: '#3b0764', scale: 1.15 },
  anglerfish: { body: '#c2410c', fin: '#9a3412', scale: 1.15 },
};

function buildFishFallback(assetId: keyof typeof FISH_FALLBACK_COLORS): THREE.Group {
  const palette = FISH_FALLBACK_COLORS[assetId];
  const group = new THREE.Group();
  group.name = `asset_${assetId}`;

  const bodyMat = makeFlatMaterial(palette.body, { metalness: 0.14, roughness: 0.55 });
  const finMat = makeFlatMaterial(palette.fin, { metalness: 0.1, roughness: 0.65 });

  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.08 * palette.scale, 0),
    bodyMat,
  );
  body.scale.set(1.6, 0.7, 0.55);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.048 * palette.scale, 0.08 * palette.scale, 4),
    finMat,
  );
  tail.rotation.z = -Math.PI / 2;
  tail.position.set(-0.13 * palette.scale, 0, 0);
  tail.castShadow = true;
  group.add(tail);

  return group;
}

function buildPropOrResourceFallback(assetId: GlbAssetId): THREE.Group {
  switch (assetId) {
    case 'glove_L':
    case 'glove_R':
      return buildGloveFallback(assetId);
    case 'boot_L':
    case 'boot_R':
      return buildBootFallback(assetId);
    case 'striker':
      return buildStrikerFallback();
    case 'turner':
      return buildTurnerFallback();
    case 'fire_grid':
      return buildFireGridFallback();
    case 'board':
      return buildBoardFallback();
    case 'float':
      return buildFloatFallback();
    case 'logs':
    case 'oak_logs':
    case 'willow_logs':
    case 'yew_logs':
    case 'magic_logs':
    case 'redwood_logs':
      return buildLogFallback(assetId);
    case 'copper_ore':
    case 'iron_ore':
    case 'coal_ore':
    case 'mithril_ore':
    case 'adamantite_ore':
    case 'runite_ore':
    case 'rich_mineral_ore':
      return buildOreFallback(assetId);
    case 'raw_shrimps':
    case 'shrimps':
    case 'raw_trout':
    case 'trout':
    case 'raw_lobster':
    case 'lobster':
    case 'raw_swordfish':
    case 'swordfish':
    case 'raw_shark':
    case 'shark':
    case 'raw_anglerfish':
    case 'anglerfish':
      return buildFishFallback(assetId);
    default: {
      const toolFallback = buildProceduralToolMesh(assetId);
      toolFallback.name = `asset_${assetId}`;
      return toolFallback;
    }
  }
}

export function createGlbPropOrResourceMesh(assetId: GlbAssetId): THREE.Group | null {
  const glbClone = getGlbAssetClone(assetId);
  if (glbClone) {
    const wrapper = new THREE.Group();
    wrapper.name = `asset_${assetId}`;
    wrapper.userData.isGlbAsset = true;
    wrapper.add(glbClone);
    return wrapper;
  }

  void loadGlbAsset(assetId);
  const fallback = buildPropOrResourceFallback(assetId);
  fallback.userData.isGlbAsset = false;
  return fallback;
}
