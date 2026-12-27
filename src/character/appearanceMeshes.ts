import * as THREE from 'three';
import type {
  BeardStyleId,
  BootsStyleId,
  BottomStyleId,
  CharacterBodyType,
  HairStyleId,
  TopStyleId,
} from '../types/contracts';

function flatMat(
  hex: string,
  roughness = 0.85,
  metalness = 0.05,
): THREE.MeshStandardMaterial {
  const color = hex.startsWith('#') ? hex : `#${hex}`;
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness,
    metalness,
  });
}

function addPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Distinct low-poly 3D geometry for all 11 male hair styles and 9 female hair styles.
 * Never attached when a closed helm is equipped (no hidden duplicate geometry).
 */
export function createAppearanceHairMesh(
  style: HairStyleId,
  hairColor: string,
  bodyType: CharacterBodyType,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `appearance_hair_${style}`;
  if (style === 'bald') {
    return group;
  }

  const mat = flatMat(hairColor, 0.82, 0.04);
  const topY = bodyType === 'female' ? 0.165 : 0.175;

  switch (style) {
    case 'buzz':
      addPart(
        group,
        new THREE.BoxGeometry(0.275, 0.08, 0.275),
        mat,
        0,
        topY - 0.02,
        -0.01,
      );
      break;
    case 'short':
      addPart(group, new THREE.BoxGeometry(0.285, 0.11, 0.29), mat, 0, topY, -0.015);
      addPart(group, new THREE.BoxGeometry(0.27, 0.12, 0.08), mat, 0, 0.08, -0.14);
      break;
    case 'medium':
      addPart(group, new THREE.BoxGeometry(0.3, 0.12, 0.3), mat, 0, topY + 0.01, -0.01);
      addPart(group, new THREE.BoxGeometry(0.31, 0.18, 0.12), mat, 0, 0.05, -0.13);
      break;
    case 'long':
      addPart(group, new THREE.BoxGeometry(0.3, 0.12, 0.3), mat, 0, topY + 0.01, -0.01);
      addPart(group, new THREE.BoxGeometry(0.3, 0.34, 0.12), mat, 0, -0.04, -0.14);
      break;
    case 'spiky':
      addPart(
        group,
        new THREE.BoxGeometry(0.28, 0.09, 0.28),
        mat,
        0,
        topY - 0.01,
        -0.01,
      );
      for (const [sx, sz, rz] of [
        [-0.08, 0.04, 0.25],
        [0, 0.06, 0],
        [0.08, 0.04, -0.25],
        [-0.06, -0.06, 0.18],
        [0.06, -0.06, -0.18],
      ]) {
        addPart(
          group,
          new THREE.ConeGeometry(0.055, 0.14, 4),
          mat,
          sx,
          topY + 0.08,
          sz,
          0,
          0,
          rz,
        );
      }
      break;
    case 'mohawk':
      addPart(
        group,
        new THREE.BoxGeometry(0.075, 0.15, 0.31),
        mat,
        0,
        topY + 0.05,
        -0.02,
      );
      addPart(group, new THREE.BoxGeometry(0.065, 0.18, 0.08), mat, 0, 0.06, -0.15);
      break;
    case 'dreads':
      addPart(group, new THREE.BoxGeometry(0.29, 0.1, 0.29), mat, 0, topY, -0.01);
      for (const dx of [-0.11, -0.04, 0.04, 0.11]) {
        addPart(
          group,
          new THREE.CylinderGeometry(0.028, 0.024, 0.34, 5),
          mat,
          dx,
          -0.03,
          -0.13,
        );
      }
      break;
    case 'military':
      addPart(group, new THREE.BoxGeometry(0.27, 0.075, 0.27), mat, 0, topY + 0.01, 0);
      break;
    case 'pilot':
      addPart(group, new THREE.BoxGeometry(0.3, 0.12, 0.31), mat, 0, topY + 0.01, 0.01);
      addPart(
        group,
        new THREE.BoxGeometry(0.24, 0.06, 0.12),
        mat,
        0,
        topY + 0.04,
        0.11,
        -0.2,
        0,
        0,
      );
      break;
    case 'sidecut':
      addPart(
        group,
        new THREE.BoxGeometry(0.22, 0.12, 0.29),
        mat,
        0.05,
        topY + 0.01,
        -0.01,
      );
      addPart(group, new THREE.BoxGeometry(0.11, 0.17, 0.22), mat, 0.13, 0.07, -0.02);
      break;
    case 'bun':
      addPart(group, new THREE.BoxGeometry(0.28, 0.1, 0.28), mat, 0, topY, -0.01);
      addPart(
        group,
        new THREE.DodecahedronGeometry(0.095, 0),
        mat,
        0,
        topY + 0.05,
        -0.16,
      );
      break;
    case 'ponytail':
      addPart(group, new THREE.BoxGeometry(0.29, 0.11, 0.29), mat, 0, topY, -0.01);
      addPart(
        group,
        new THREE.ConeGeometry(0.075, 0.32, 6),
        mat,
        0,
        0.01,
        -0.19,
        0.35,
        0,
        0,
      );
      break;
    case 'bob':
      addPart(group, new THREE.BoxGeometry(0.31, 0.11, 0.3), mat, 0, topY, -0.01);
      addPart(group, new THREE.BoxGeometry(0.33, 0.2, 0.22), mat, 0, 0.05, -0.06);
      break;
    case 'pigtails':
      addPart(group, new THREE.BoxGeometry(0.29, 0.1, 0.28), mat, 0, topY, -0.01);
      addPart(
        group,
        new THREE.CylinderGeometry(0.045, 0.035, 0.26, 6),
        mat,
        -0.18,
        0.03,
        -0.05,
        0,
        0,
        0.22,
      );
      addPart(
        group,
        new THREE.CylinderGeometry(0.045, 0.035, 0.26, 6),
        mat,
        0.18,
        0.03,
        -0.05,
        0,
        0,
        -0.22,
      );
      break;
    case 'braid':
      addPart(group, new THREE.BoxGeometry(0.29, 0.1, 0.29), mat, 0, topY, -0.01);
      for (let i = 0; i < 4; i += 1) {
        addPart(
          group,
          new THREE.OctahedronGeometry(0.052 - i * 0.006, 0),
          mat,
          0,
          0.08 - i * 0.08,
          -0.16 - i * 0.01,
        );
      }
      break;
    case 'high_pony':
      addPart(group, new THREE.BoxGeometry(0.28, 0.1, 0.28), mat, 0, topY, -0.01);
      addPart(
        group,
        new THREE.ConeGeometry(0.07, 0.34, 6),
        mat,
        0,
        topY + 0.04,
        -0.17,
        0.55,
        0,
        0,
      );
      break;
    case 'undercut':
      addPart(
        group,
        new THREE.BoxGeometry(0.24, 0.11, 0.3),
        mat,
        -0.04,
        topY + 0.02,
        0,
      );
      addPart(group, new THREE.BoxGeometry(0.12, 0.22, 0.18), mat, -0.14, 0.04, -0.04);
      break;
    case 'colony_braid':
      addPart(group, new THREE.BoxGeometry(0.3, 0.1, 0.29), mat, 0, topY, -0.01);
      for (let i = 0; i < 4; i += 1) {
        addPart(
          group,
          new THREE.BoxGeometry(0.075, 0.08, 0.075),
          mat,
          0.14,
          0.08 - i * 0.075,
          0.03 - i * 0.015,
        );
      }
      break;
  }

  return group;
}

/**
 * Distinct low-poly 3D geometry for all 9 male beard styles.
 * Never attached on female body or when a closed helm is equipped.
 */
export function createAppearanceBeardMesh(
  style: BeardStyleId,
  hairColor: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `appearance_beard_${style}`;
  if (style === 'none') {
    return group;
  }

  const mat = flatMat(hairColor, 0.88, 0.03);
  switch (style) {
    case 'moustache':
      addPart(group, new THREE.BoxGeometry(0.15, 0.036, 0.04), mat, 0, -0.025, 0.145);
      break;
    case 'goatee':
      addPart(group, new THREE.BoxGeometry(0.09, 0.09, 0.05), mat, 0, -0.08, 0.135);
      break;
    case 'short':
      addPart(group, new THREE.BoxGeometry(0.23, 0.09, 0.1), mat, 0, -0.07, 0.105);
      break;
    case 'medium':
      addPart(group, new THREE.BoxGeometry(0.24, 0.14, 0.11), mat, 0, -0.095, 0.105);
      break;
    case 'long':
      addPart(group, new THREE.BoxGeometry(0.24, 0.12, 0.11), mat, 0, -0.08, 0.105);
      addPart(
        group,
        new THREE.ConeGeometry(0.11, 0.22, 5),
        mat,
        0,
        -0.21,
        0.12,
        Math.PI,
        0,
        0,
      );
      break;
    case 'woodsman':
      addPart(group, new THREE.BoxGeometry(0.27, 0.16, 0.13), mat, 0, -0.09, 0.1);
      addPart(group, new THREE.BoxGeometry(0.21, 0.14, 0.11), mat, 0, -0.19, 0.11);
      break;
    case 'stubble':
      addPart(group, new THREE.BoxGeometry(0.245, 0.07, 0.06), mat, 0, -0.065, 0.12);
      break;
    case 'sideburns':
      addPart(group, new THREE.BoxGeometry(0.045, 0.13, 0.07), mat, -0.13, -0.02, 0.04);
      addPart(group, new THREE.BoxGeometry(0.045, 0.13, 0.07), mat, 0.13, -0.02, 0.04);
      break;
  }

  return group;
}

/**
 * Distinct low-poly overlay for all 11 unarmored top styles.
 * Hidden automatically when a closed armor chestplate is equipped.
 */
export function createAppearanceTopOverlay(
  style: TopStyleId,
  topColor: string,
  bodyType: CharacterBodyType,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `appearance_top_${style}`;
  const mat = flatMat(topColor, 0.85, 0.05);
  const trimMat = flatMat('d9be85', 0.78, 0.08);
  const darkMat = flatMat('212836', 0.8, 0.12);
  const width = bodyType === 'female' ? 0.42 : 0.48;

  // Base cloth wrap over unarmored torso
  addPart(group, new THREE.BoxGeometry(width, 0.52, 0.275), mat, 0, 0.01, 0);

  switch (style) {
    case 'simple':
      break;
    case 'tunic':
      addPart(group, new THREE.BoxGeometry(width + 0.02, 0.12, 0.29), mat, 0, -0.24, 0);
      addPart(
        group,
        new THREE.BoxGeometry(width + 0.03, 0.055, 0.295),
        darkMat,
        0,
        -0.14,
        0,
      );
      break;
    case 'buttoned':
      for (const by of [0.14, 0.04, -0.06, -0.16]) {
        addPart(group, new THREE.BoxGeometry(0.03, 0.03, 0.02), trimMat, 0, by, 0.145);
      }
      break;
    case 'leather':
      addPart(
        group,
        new THREE.BoxGeometry(width + 0.02, 0.06, 0.29),
        darkMat,
        0,
        0.24,
        0,
      );
      addPart(
        group,
        new THREE.BoxGeometry(0.07, 0.54, 0.295),
        darkMat,
        0,
        0.01,
        0,
        0,
        0,
        0.55,
      );
      break;
    case 'apron':
      addPart(
        group,
        new THREE.BoxGeometry(width * 0.72, 0.56, 0.04),
        trimMat,
        0,
        -0.06,
        0.145,
      );
      break;
    case 'torn':
      addPart(
        group,
        new THREE.BoxGeometry(width * 0.4, 0.09, 0.29),
        mat,
        -0.1,
        -0.26,
        0,
        0,
        0,
        0.18,
      );
      addPart(
        group,
        new THREE.BoxGeometry(width * 0.35, 0.07, 0.29),
        mat,
        0.12,
        -0.25,
        0,
        0,
        0,
        -0.22,
      );
      break;
    case 'tied':
      addPart(
        group,
        new THREE.BoxGeometry(width + 0.03, 0.065, 0.295),
        trimMat,
        0,
        -0.18,
        0,
      );
      addPart(
        group,
        new THREE.BoxGeometry(0.08, 0.14, 0.05),
        trimMat,
        0.14,
        -0.24,
        0.14,
        0,
        0,
        -0.2,
      );
      break;
    case 'colonist_tank':
      addPart(
        group,
        new THREE.BoxGeometry(width * 0.55, 0.14, 0.29),
        darkMat,
        0,
        0.18,
        0,
      );
      break;
    case 'pilot_jacket':
      addPart(
        group,
        new THREE.BoxGeometry(width + 0.04, 0.12, 0.31),
        trimMat,
        0,
        0.24,
        -0.01,
      );
      addPart(group, new THREE.BoxGeometry(0.045, 0.5, 0.29), darkMat, 0, 0.01, 0.01);
      break;
    case 'work_suit':
      addPart(group, new THREE.BoxGeometry(0.06, 0.5, 0.295), trimMat, -0.12, 0.01, 0);
      addPart(group, new THREE.BoxGeometry(0.06, 0.5, 0.295), trimMat, 0.12, 0.01, 0);
      break;
    case 'hoodie':
      addPart(
        group,
        new THREE.BoxGeometry(width * 0.85, 0.14, 0.16),
        mat,
        0,
        0.25,
        -0.14,
      );
      addPart(
        group,
        new THREE.BoxGeometry(width * 0.65, 0.14, 0.05),
        darkMat,
        0,
        -0.12,
        0.145,
      );
      break;
  }

  return group;
}

/**
 * Distinct low-poly overlay for all 10 unarmored bottom styles.
 * Skirt variants attach at hip/pelvis level; trouser variants attach per thigh.
 */
export function createAppearanceBottomOverlay(
  style: BottomStyleId,
  bottomColor: string,
  slot: 'pelvis' | 'thigh',
): THREE.Group {
  const group = new THREE.Group();
  group.name = `appearance_bottom_${style}_${slot}`;
  const mat = flatMat(bottomColor, 0.88, 0.04);
  const pocketMat = flatMat('212836', 0.85, 0.08);

  if (slot === 'pelvis') {
    if (style === 'skirt') {
      addPart(group, new THREE.CylinderGeometry(0.2, 0.28, 0.32, 8), mat, 0, -0.14, 0);
    } else if (style === 'long_skirt') {
      addPart(group, new THREE.CylinderGeometry(0.2, 0.32, 0.56, 8), mat, 0, -0.26, 0);
    }
    return group;
  }

  // Per-thigh trousers/shorts
  switch (style) {
    case 'basic':
      addPart(group, new THREE.BoxGeometry(0.185, 0.36, 0.195), mat, 0, -0.16, 0);
      break;
    case 'flared':
      addPart(
        group,
        new THREE.CylinderGeometry(0.095, 0.135, 0.38, 6),
        mat,
        0,
        -0.17,
        0,
      );
      break;
    case 'shorts':
    case 'bar_shorts':
      addPart(group, new THREE.BoxGeometry(0.19, 0.2, 0.2), mat, 0, -0.09, 0);
      break;
    case 'bermuda':
      addPart(group, new THREE.BoxGeometry(0.19, 0.28, 0.2), mat, 0, -0.13, 0);
      break;
    case 'torn':
      addPart(
        group,
        new THREE.BoxGeometry(0.185, 0.3, 0.195),
        mat,
        0,
        -0.14,
        0,
        0,
        0,
        0.06,
      );
      break;
    case 'cargo':
      addPart(group, new THREE.BoxGeometry(0.195, 0.36, 0.205), mat, 0, -0.16, 0);
      addPart(
        group,
        new THREE.BoxGeometry(0.22, 0.11, 0.12),
        pocketMat,
        0,
        -0.16,
        0.02,
      );
      break;
    case 'work_suit':
      addPart(group, new THREE.BoxGeometry(0.195, 0.38, 0.205), mat, 0, -0.17, 0);
      addPart(group, new THREE.BoxGeometry(0.2, 0.05, 0.21), pocketMat, 0, -0.28, 0);
      break;
    case 'skirt':
    case 'long_skirt':
      break;
  }

  return group;
}

/**
 * Distinct low-poly overlay for all 3 unarmored boots styles, preserving exact foot contact point.
 */
export function createAppearanceBootsOverlay(
  style: BootsStyleId,
  bootsColor: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `appearance_boots_${style}`;
  const mat = flatMat(bootsColor, 0.78, 0.08);
  const soleMat = flatMat('18181b', 0.9, 0.05);

  switch (style) {
    case 'leather':
      addPart(group, new THREE.BoxGeometry(0.175, 0.18, 0.24), mat, 0, -0.28, 0.03);
      addPart(group, new THREE.BoxGeometry(0.18, 0.04, 0.25), soleMat, 0, -0.36, 0.03);
      break;
    case 'sandals':
      addPart(
        group,
        new THREE.BoxGeometry(0.17, 0.045, 0.24),
        soleMat,
        0,
        -0.355,
        0.03,
      );
      addPart(group, new THREE.BoxGeometry(0.175, 0.04, 0.06), mat, 0, -0.31, 0.07);
      addPart(group, new THREE.BoxGeometry(0.175, 0.04, 0.05), mat, 0, -0.29, -0.02);
      break;
    case 'combat':
      addPart(group, new THREE.BoxGeometry(0.185, 0.24, 0.255), mat, 0, -0.25, 0.03);
      addPart(
        group,
        new THREE.BoxGeometry(0.195, 0.055, 0.265),
        soleMat,
        0,
        -0.355,
        0.03,
      );
      break;
  }

  return group;
}
