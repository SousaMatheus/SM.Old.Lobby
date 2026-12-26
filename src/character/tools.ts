import * as THREE from 'three';
import type { ToolId } from '../types/contracts';
import { TOOLS } from './catalog';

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

export function createToolMesh(toolId: ToolId): THREE.Group {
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
      return buildTerranCutter();
    case 'small_net':
      return buildSmallNet();
    case 'fly_fishing_rod':
      return buildFlyFishingRod();
    case 'harpoon':
      return buildHarpoon();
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
