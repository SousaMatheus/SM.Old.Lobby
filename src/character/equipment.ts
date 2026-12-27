import * as THREE from 'three';
import type {
  AmuletId,
  ArmorTrim,
  CharacterBodyType,
  SkillcapeId,
} from '../types/contracts';
import { createGlowSprite } from '../world/glowTexture';
import { AMULETS, ARMOR_SETS, SKILLCAPES, type ArmorSetSpec } from './catalog';

export interface SkillcapeBuildResult {
  group: THREE.Group;
  updateLava?: (elapsedSec: number) => void;
}

function flatMat(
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
    metalness: options.metalness ?? 0.35,
    roughness: options.roughness ?? 0.42,
    emissive: options.emissive
      ? new THREE.Color(options.emissive)
      : new THREE.Color(0x000000),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.side ?? THREE.FrontSide,
  });
}

/**
 * Creates a raised 3D god/dragon emblem for chestplate and kiteshield.
 */
function createGodEmblemMesh(spec: ArmorSetSpec, scale = 1): THREE.Group | null {
  if (spec.emblem === 'none') {
    return null;
  }

  const group = new THREE.Group();
  group.name = `emblem_${spec.emblem}`;
  const primaryMat = flatMat(spec.emblemPrimaryColor, {
    metalness: 0.65,
    roughness: 0.25,
    emissive: spec.emblem === 'saradomin' ? '#854d0e' : '#000000',
    emissiveIntensity: spec.emblem === 'saradomin' ? 0.15 : 0,
  });
  const secondaryMat = flatMat(spec.emblemSecondaryColor, {
    metalness: 0.55,
    roughness: 0.3,
  });

  if (spec.emblem === 'saradomin') {
    // 4-pointed Saradomin Star: vertical & horizontal elongated diamonds + bright center jewel
    const vStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065 * scale, 0),
      primaryMat,
    );
    vStar.scale.set(0.32, 1.45, 0.22);
    group.add(vStar);

    const hStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065 * scale, 0),
      primaryMat,
    );
    hStar.scale.set(1.35, 0.32, 0.22);
    group.add(hStar);

    const center = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.028 * scale, 0),
      secondaryMat,
    );
    center.position.z = 0.012 * scale;
    group.add(center);
  } else if (spec.emblem === 'zamorak') {
    // Iconic Zamorak triple-pronged curved rune emblem
    const leftProng = new THREE.Mesh(
      new THREE.BoxGeometry(0.024 * scale, 0.14 * scale, 0.02 * scale),
      primaryMat,
    );
    leftProng.position.set(-0.045 * scale, 0.01 * scale, 0);
    leftProng.rotation.z = 0.28;
    group.add(leftProng);

    const midProng = new THREE.Mesh(
      new THREE.BoxGeometry(0.026 * scale, 0.16 * scale, 0.022 * scale),
      primaryMat,
    );
    midProng.position.set(0, 0.018 * scale, 0.004 * scale);
    group.add(midProng);

    const rightProng = new THREE.Mesh(
      new THREE.BoxGeometry(0.024 * scale, 0.14 * scale, 0.02 * scale),
      primaryMat,
    );
    rightProng.position.set(0.045 * scale, 0.01 * scale, 0);
    rightProng.rotation.z = -0.28;
    group.add(rightProng);

    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.11 * scale, 0.024 * scale, 0.024 * scale),
      secondaryMat,
    );
    crossBar.position.set(0, -0.025 * scale, 0.006 * scale);
    group.add(crossBar);

    const lowerBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.07 * scale, 0.02 * scale, 0.022 * scale),
      primaryMat,
    );
    lowerBar.position.set(0, -0.065 * scale, 0.004 * scale);
    group.add(lowerBar);
  } else if (spec.emblem === 'guthix') {
    // Guthix emerald balance swirl/ring + inner vertical balance bar
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.062 * scale, 0.015 * scale, 5, 8),
      primaryMat,
    );
    group.add(ring);

    const innerSpine = new THREE.Mesh(
      new THREE.BoxGeometry(0.022 * scale, 0.15 * scale, 0.022 * scale),
      secondaryMat,
    );
    innerSpine.rotation.z = 0.35;
    group.add(innerSpine);

    const leaf = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.03 * scale, 0),
      primaryMat,
    );
    leaf.position.set(0, 0, 0.01 * scale);
    group.add(leaf);
  } else if (spec.emblem === 'dragon') {
    // Dragon gilded chevron crest
    const leftWing = new THREE.Mesh(
      new THREE.BoxGeometry(0.07 * scale, 0.024 * scale, 0.022 * scale),
      primaryMat,
    );
    leftWing.position.set(-0.035 * scale, 0.015 * scale, 0);
    leftWing.rotation.z = -0.45;
    group.add(leftWing);

    const rightWing = new THREE.Mesh(
      new THREE.BoxGeometry(0.07 * scale, 0.024 * scale, 0.022 * scale),
      primaryMat,
    );
    rightWing.position.set(0.035 * scale, 0.015 * scale, 0);
    rightWing.rotation.z = 0.45;
    group.add(rightWing);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.028 * scale, 0),
      secondaryMat,
    );
    gem.position.set(0, -0.02 * scale, 0.008 * scale);
    group.add(gem);
  } else if (spec.emblem === 'terran' || spec.emblem === 'dominion') {
    // Terran Dominion winged chevron + glowing core (gold/cyan for Sovereign)
    const isDom = spec.emblem === 'dominion';
    const leftWing = new THREE.Mesh(
      new THREE.BoxGeometry(0.08 * scale, 0.024 * scale, 0.022 * scale),
      isDom ? primaryMat : secondaryMat,
    );
    leftWing.position.set(-0.04 * scale, 0.025 * scale, 0);
    leftWing.rotation.z = -0.35;
    group.add(leftWing);

    const rightWing = new THREE.Mesh(
      new THREE.BoxGeometry(0.08 * scale, 0.024 * scale, 0.022 * scale),
      isDom ? primaryMat : secondaryMat,
    );
    rightWing.position.set(0.04 * scale, 0.025 * scale, 0);
    rightWing.rotation.z = 0.35;
    group.add(rightWing);

    const coreColor = isDom ? spec.emblemSecondaryColor : spec.emblemPrimaryColor;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry((isDom ? 0.042 : 0.036) * scale, 0),
      flatMat(coreColor, {
        metalness: 0.4,
        roughness: 0.18,
        emissive: coreColor,
        emissiveIntensity: isDom ? 1.25 : 0.9,
      }),
    );
    core.position.set(0, -0.015 * scale, 0.01 * scale);
    group.add(core);
  }

  return group;
}

const VAU_LEATHER_PRIMARY = '#7d4829';
const VAU_LEATHER_DARK = '#4d2b18';
const VAU_LEATHER_LIGHT = '#9c5d37';
const VAU_BRASS = '#d6a34a';
const VAU_KINGFISHER = '#2a9d8f';

/**
 * Builds a refined faceted low-poly head with expressive eyes (sclera, iris, pupil, glint),
 * brow ridge, sculpted nose bridge, warm smile, ears, and layered 3D hair.
 */
function createSculptedHeadAndFace(
  bodyType: CharacterBodyType,
  hairColor: string,
  skinColor: string,
  hairTieMat: THREE.Material,
): THREE.Group {
  const isFemale = bodyType === 'female';
  const headGroup = new THREE.Group();
  headGroup.name = isFemale ? 'head_face_female' : 'head_face_male';

  const skinMat = flatMat(skinColor, { roughness: 0.82, metalness: 0.04 });
  const skinShadeColor = new THREE.Color(skinColor).multiplyScalar(0.88).getStyle();
  const skinShadeMat = flatMat(skinShadeColor, { roughness: 0.85, metalness: 0.03 });
  const hairMat = flatMat(hairColor, { roughness: 0.78, metalness: 0.05 });
  const browColor = new THREE.Color(hairColor).multiplyScalar(0.72).getStyle();
  const browMat = flatMat(browColor, { roughness: 0.82, metalness: 0.04 });

  // Faceted octagonal cranium & tapered jawline (wraps innerHead cleanly with no z-fighting)
  const cranium = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isFemale ? 0.14 : 0.146,
      isFemale ? 0.122 : 0.13,
      0.215,
      8,
    ),
    skinMat,
  );
  cranium.position.set(0, 0.03, 0);
  cranium.scale.set(isFemale ? 0.94 : 0.98, 1, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Sculpted chin bevel
  const chin = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isFemale ? 0.112 : 0.122,
      isFemale ? 0.072 : 0.086,
      0.048,
      8,
    ),
    skinMat,
  );
  chin.position.set(0, -0.084, 0.008);
  chin.scale.set(0.92, 1, 0.92);
  headGroup.add(chin);

  // Faceted ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.064, 0.044), skinShadeMat);
    ear.position.set(side * (isFemale ? 0.136 : 0.144), 0.025, -0.006);
    ear.rotation.y = side * -0.18;
    headGroup.add(ear);
  }

  // Expressive eyes: sclera + iris + pupil + specular glint + brow ridge
  const scleraMat = flatMat('#f8fafc', { roughness: 0.25, metalness: 0.02 });
  const irisMat = flatMat('#2a6f68', { roughness: 0.3, metalness: 0.08 });
  const pupilMat = flatMat('#0f172a', { roughness: 0.2, metalness: 0.05 });
  const glintMat = flatMat('#ffffff', {
    roughness: 0.1,
    emissive: '#ffffff',
    emissiveIntensity: 0.45,
  });

  const eyeZ = isFemale ? 0.13 : 0.136;
  for (const side of [-1, 1]) {
    const eyeX = side * 0.054;
    const sclera = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.032, 0.012),
      scleraMat,
    );
    sclera.position.set(eyeX, 0.043, eyeZ);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.014), irisMat);
    iris.position.set(eyeX - side * 0.002, 0.042, eyeZ + 0.003);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.018, 0.016), pupilMat);
    pupil.position.set(eyeX - side * 0.002, 0.042, eyeZ + 0.005);
    headGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.017), glintMat);
    glint.position.set(eyeX + 0.006, 0.05, eyeZ + 0.006);
    headGroup.add(glint);

    // Expressive brow ridge
    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, isFemale ? 0.012 : 0.016, 0.018),
      browMat,
    );
    brow.position.set(eyeX, 0.074, eyeZ + 0.004);
    brow.rotation.z = side * (isFemale ? -0.08 : -0.05);
    headGroup.add(brow);
  }

  // Sculpted low-poly nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.044, 4), skinShadeMat);
  nose.position.set(0, 0.012, eyeZ + 0.01);
  nose.scale.set(0.85, 1, 0.72);
  nose.rotation.x = 0.22;
  headGroup.add(nose);

  // Warm friendly smile
  const mouthMat = flatMat(isFemale ? '#b35c54' : '#8c513c', {
    roughness: 0.72,
    metalness: 0.02,
  });
  const smileCenter = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.011, 0.014),
    mouthMat,
  );
  smileCenter.position.set(0, -0.036, eyeZ);
  headGroup.add(smileCenter);

  for (const side of [-1, 1]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.012), mouthMat);
    corner.position.set(side * 0.028, -0.031, eyeZ - 0.003);
    corner.rotation.z = side * 0.35;
    headGroup.add(corner);
  }

  // Layered 3D sculpted hair
  const hairGroup = new THREE.Group();
  hairGroup.name = isFemale ? 'hair_female' : 'hair_male';

  if (isFemale) {
    // Rounded faceted hair crown
    const hairCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.146, 0.166, 0.14, 8),
      hairMat,
    );
    hairCap.position.set(0, 0.115, -0.012);
    hairCap.castShadow = true;
    hairGroup.add(hairCap);

    // Top crown volume ridge
    const hairCrest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.146, 0.055, 8),
      hairMat,
    );
    hairCrest.position.set(0, 0.195, -0.015);
    hairGroup.add(hairCrest);

    // Swept parted front bangs
    const leftBang = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.058, 0.068),
      hairMat,
    );
    leftBang.position.set(-0.062, 0.118, 0.118);
    leftBang.rotation.z = 0.2;
    leftBang.rotation.y = -0.15;
    hairGroup.add(leftBang);

    const rightBang = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.052, 0.066),
      hairMat,
    );
    rightBang.position.set(0.068, 0.122, 0.116);
    rightBang.rotation.z = -0.22;
    rightBang.rotation.y = 0.15;
    hairGroup.add(rightBang);

    // Side locks framing the face
    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(
        new THREE.BoxGeometry(0.064, 0.24, 0.125),
        hairMat,
      );
      sideLock.position.set(side * 0.132, -0.015, 0.045);
      sideLock.rotation.z = side * 0.08;
      sideLock.castShadow = true;
      hairGroup.add(sideLock);
    }

    // Back hair volume + flowing segmented ponytail
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.22, 0.12), hairMat);
    backHair.position.set(0, 0.0, -0.132);
    backHair.castShadow = true;
    hairGroup.add(backHair);

    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.016, 5, 8), hairTieMat);
    tie.position.set(0, 0.038, -0.178);
    tie.rotation.x = Math.PI / 2;
    hairGroup.add(tie);

    const ponyUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.072, 0.19, 6),
      hairMat,
    );
    ponyUpper.position.set(0, -0.062, -0.205);
    ponyUpper.rotation.x = 0.28;
    ponyUpper.castShadow = true;
    hairGroup.add(ponyUpper);

    const ponyLower = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.21, 6), hairMat);
    ponyLower.position.set(0, -0.22, -0.24);
    ponyLower.rotation.x = Math.PI + 0.16;
    ponyLower.castShadow = true;
    hairGroup.add(ponyLower);
  } else {
    // Vau-inspired sculpted medieval adventurer hair
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.148, 0.168, 0.105, 8),
      hairMat,
    );
    topCap.position.set(0, 0.138, -0.01);
    topCap.castShadow = true;
    hairGroup.add(topCap);

    const crownVolume = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.146, 0.052, 8),
      hairMat,
    );
    crownVolume.position.set(0, 0.202, -0.014);
    hairGroup.add(crownVolume);

    // Swept front bangs (3 layered faceted locks curving across brow)
    const bangMain = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.056, 0.078), hairMat);
    bangMain.position.set(-0.025, 0.125, 0.122);
    bangMain.rotation.z = 0.16;
    bangMain.rotation.y = -0.1;
    bangMain.castShadow = true;
    hairGroup.add(bangMain);

    const bangRight = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, 0.052, 0.07),
      hairMat,
    );
    bangRight.position.set(0.088, 0.118, 0.112);
    bangRight.rotation.z = -0.24;
    bangRight.rotation.y = 0.22;
    hairGroup.add(bangRight);

    const bangTuft = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.085, 4), hairMat);
    bangTuft.position.set(0.035, 0.145, 0.145);
    bangTuft.rotation.z = -0.78;
    bangTuft.rotation.x = 0.25;
    hairGroup.add(bangTuft);

    // Layered side locks / temples framing ears
    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.135, 0.115),
        hairMat,
      );
      sideLock.position.set(side * 0.138, 0.068, -0.01);
      sideLock.rotation.z = side * 0.06;
      hairGroup.add(sideLock);
    }

    // Sculpted back hair volume
    const backHair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.14, 0.165, 8),
      hairMat,
    );
    backHair.position.set(0, 0.045, -0.055);
    backHair.scale.set(0.95, 1, 0.72);
    backHair.castShadow = true;
    hairGroup.add(backHair);

    // Short tied Vau ponytail at the nape with brass/leather band
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.013, 5, 7), hairTieMat);
    tie.position.set(0, -0.005, -0.165);
    tie.rotation.x = Math.PI / 2 - 0.35;
    hairGroup.add(tie);

    const shortPony = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.125, 6), hairMat);
    shortPony.position.set(0, -0.048, -0.195);
    shortPony.rotation.x = Math.PI + 0.42;
    shortPony.castShadow = true;
    hairGroup.add(shortPony);
  }

  headGroup.add(hairGroup);
  return headGroup;
}

export function createHelmMesh(
  armorTrim: ArmorTrim,
  bodyType: CharacterBodyType = 'male',
  hairColor = '#5c3317',
  skinColor = '#e5b887',
): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `helm_${armorTrim}`;

  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;
  const brassMat = flatMat(VAU_BRASS, { metalness: 0.72, roughness: 0.26 });
  const plumeMat = flatMat(spec.plumeColor, { metalness: 0.15, roughness: 0.65 });

  if (bodyType === 'female') {
    const tieMat = armorTrim === 'none' ? brassMat : trimMat;
    const faceAndHair = createSculptedHeadAndFace(
      'female',
      hairColor,
      skinColor,
      tieMat,
    );
    group.add(faceAndHair);

    if (armorTrim === 'none') {
      return group;
    }

    if (armorTrim === 'terran_marine' || armorTrim === 'dominion_sovereign') {
      const isDom = armorTrim === 'dominion_sovereign';
      const visorHex = isDom ? '#facc15' : '#38bdf8';
      const visorEmissive = isDom ? '#eab308' : '#0ea5e9';
      const visorMat = flatMat(visorHex, {
        metalness: 0.35,
        roughness: 0.12,
        emissive: visorEmissive,
        emissiveIntensity: isDom ? 1.15 : 0.9,
      });
      const cowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.172, 0.184, 0.14, 8),
        armorMat,
      );
      cowl.position.set(0, 0.12, -0.02);
      cowl.castShadow = true;
      group.add(cowl);

      const earL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.12), darkMat);
      earL.position.set(-0.17, 0.04, 0.01);
      group.add(earL);

      const earR = earL.clone();
      earR.position.x = 0.17;
      group.add(earR);

      const visorStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.245, 0.055, 0.06),
        visorMat,
      );
      visorStrip.position.set(0, 0.072, 0.142);
      group.add(visorStrip);

      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.045, 6),
        flatMat('#fef08a', { emissive: '#facc15', emissiveIntensity: 1.0 }),
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0.12, 0.17, 0.13);
      group.add(lamp);

      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.011, 0.2, 5),
        darkMat,
      );
      antenna.position.set(-0.188, 0.22, -0.03);
      antenna.rotation.z = 0.12;
      group.add(antenna);

      return group;
    }

    // Ornate Valkyrie open-face armored circlet / tiara with faceted diamond crest
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.168, 0.168, 0.046, 8),
      trimMat,
    );
    band.position.set(0, 0.118, 0);
    group.add(band);

    const diadem = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.145, 4), armorMat);
    diadem.position.set(0, 0.175, 0.16);
    diadem.rotation.x = 0.22;
    group.add(diadem);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), plumeMat);
    gem.position.set(0, 0.148, 0.184);
    group.add(gem);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.098, 0.135), armorMat);
      wing.position.set(side * 0.17, 0.142, -0.01);
      wing.rotation.z = side * -0.22;
      wing.rotation.x = -0.18;
      group.add(wing);
    }

    if (spec.hasHorns) {
      const hornMat = flatMat('#fef3c7', { metalness: 0.2, roughness: 0.45 });
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.2, 5), hornMat);
        horn.position.set(side * 0.18, 0.215, 0.01);
        horn.rotation.z = side * -0.68;
        horn.rotation.x = 0.12;
        group.add(horn);
      }
    }

    return group;
  }

  if (armorTrim === 'none') {
    const faceAndHair = createSculptedHeadAndFace(
      'male',
      hairColor,
      skinColor,
      brassMat,
    );
    group.add(faceAndHair);
    return group;
  }

  if (armorTrim === 'terran_marine' || armorTrim === 'dominion_sovereign') {
    const isDom = armorTrim === 'dominion_sovereign';
    const visorHex = isDom ? '#facc15' : '#38bdf8';
    const visorEmissive = isDom ? '#eab308' : '#0ea5e9';
    const visorMat = flatMat(visorHex, {
      metalness: 0.35,
      roughness: 0.12,
      emissive: visorEmissive,
      emissiveIntensity: isDom ? 1.2 : 0.95,
    });
    const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.215, 1), armorMat);
    shell.position.set(0, 0.06, -0.01);
    shell.scale.set(1.06, 1.02, 1.08);
    shell.castShadow = true;
    group.add(shell);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.08, 10),
      darkMat,
    );
    collar.position.set(0, -0.075, 0);
    group.add(collar);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.08), visorMat);
    visor.position.set(0, 0.055, 0.18);
    group.add(visor);

    const resp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.08), darkMat);
    resp.position.set(0, -0.025, 0.195);
    group.add(resp);

    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.05, 6),
      flatMat(isDom ? '#38bdf8' : '#fef08a', {
        emissive: isDom ? '#0ea5e9' : '#facc15',
        emissiveIntensity: 1.15,
      }),
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0.14, 0.16, 0.13);
    group.add(lamp);

    if (isDom) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.14, 0.26), trimMat);
      crest.position.set(0, 0.24, -0.01);
      group.add(crest);
    }

    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.012, 0.22, 5),
      darkMat,
    );
    antenna.position.set(-0.21, 0.22, -0.04);
    antenna.rotation.z = 0.12;
    group.add(antenna);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), visorMat);
    tip.position.set(-0.225, 0.33, -0.04);
    group.add(tip);

    return group;
  }

  // Refined Aço-inspired medieval faceted full helm
  const badgeMat = spec.trimColor ? trimMat : brassMat;

  // Main faceted full helm dome
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.172, 0.188, 0.235, 8),
    armorMat,
  );
  dome.position.y = 0.038;
  dome.castShadow = true;
  group.add(dome);

  // Tapered faceted crown cap
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.098, 0.172, 0.09, 8),
    armorMat,
  );
  crown.position.y = 0.195;
  crown.castShadow = true;
  group.add(crown);

  // Dark recessed visor slit
  const visorMat = flatMat('#0f172a', { roughness: 0.92, metalness: 0.15 });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.046, 0.056), visorMat);
  visor.position.set(0, 0.042, 0.162);
  group.add(visor);

  // Lower faceplate breathing grille slats
  for (const offsetX of [-0.048, 0, 0.048]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.068, 0.024), visorMat);
    slat.position.set(offsetX, -0.028, 0.174);
    group.add(slat);
  }

  // Vertical nose-guard ridge
  const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.155, 0.042), trimMat);
  noseGuard.position.set(0, 0.022, 0.186);
  group.add(noseGuard);

  // Faceted brass/trim diamond brow badge
  const browBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), badgeMat);
  browBadge.position.set(0, 0.1, 0.188);
  browBadge.scale.set(0.86, 1.15, 0.45);
  group.add(browBadge);

  // Brow trim band
  const browBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.03, 8),
    trimMat,
  );
  browBand.position.y = 0.098;
  group.add(browBand);

  // Sculpted side cheek guards & small brass diamond side bosses (aletas)
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.145, 0.12), darkMat);
    cheek.position.set(side * 0.176, -0.005, 0.032);
    cheek.rotation.y = side * -0.14;
    cheek.castShadow = true;
    group.add(cheek);

    const earBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), badgeMat);
    earBoss.position.set(side * 0.198, 0.032, 0.01);
    earBoss.scale.set(0.45, 1.0, 1.0);
    group.add(earBoss);
  }

  // Lower jaw / gorget trim band
  const chinTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.182, 0.034, 8),
    trimMat,
  );
  chinTrim.position.y = -0.068;
  group.add(chinTrim);

  if (spec.hasHorns) {
    // Iconic Dragon Med/Full Helm curved ivory-gold horns + central crimson crest
    const hornMat = flatMat('#fef3c7', { metalness: 0.2, roughness: 0.45 });
    const leftHorn = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 5), hornMat);
    leftHorn.position.set(-0.18, 0.19, 0.02);
    leftHorn.rotation.z = 0.65;
    leftHorn.rotation.x = 0.15;
    group.add(leftHorn);

    const rightHorn = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 5), hornMat);
    rightHorn.position.set(0.18, 0.19, 0.02);
    rightHorn.rotation.z = -0.65;
    rightHorn.rotation.x = 0.15;
    group.add(rightHorn);

    const dragonCrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.14, 0.24),
      plumeMat,
    );
    dragonCrest.position.set(0, 0.25, -0.02);
    group.add(dragonCrest);
  } else {
    // Swept medieval crest & layered plume tail
    const crestBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.048, 0.21),
      badgeMat,
    );
    crestBase.position.set(0, 0.235, -0.015);
    group.add(crestBase);

    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.23), plumeMat);
    plume.position.set(0, 0.272, -0.03);
    plume.rotation.x = -0.14;
    group.add(plume);

    const plumeTail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.15, 5), plumeMat);
    plumeTail.position.set(0, 0.19, -0.165);
    plumeTail.rotation.x = Math.PI + 0.48;
    group.add(plumeTail);
  }

  return group;
}

export function createTorsoArmorMesh(
  armorTrim: ArmorTrim,
  bodyType: CharacterBodyType = 'male',
  skinColor = '#e5b887',
): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `platebody_${armorTrim}`;
  const isFemale = bodyType === 'female';

  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.08,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;
  const brassMat = flatMat(VAU_BRASS, { metalness: 0.72, roughness: 0.26 });
  const leatherMat = flatMat(VAU_LEATHER_PRIMARY, { metalness: 0.08, roughness: 0.76 });
  const leatherDarkMat = flatMat(VAU_LEATHER_DARK, {
    metalness: 0.06,
    roughness: 0.82,
  });
  const kingfisherMat = flatMat(VAU_KINGFISHER, {
    metalness: 0.3,
    roughness: 0.25,
    emissive: '#0f4c45',
    emissiveIntensity: 0.16,
  });

  // Tapered chest / tunic core (hourglass silhouette for female)
  const chest = new THREE.Mesh(
    isFemale
      ? new THREE.CylinderGeometry(0.205, 0.145, 0.54, 6)
      : new THREE.CylinderGeometry(0.242, 0.192, 0.56, 6),
    armorMat,
  );
  chest.scale.set(isFemale ? 1.06 : 1.12, 1, 0.74);
  chest.castShadow = true;
  group.add(chest);

  if (armorTrim === 'none') {
    const skinMat = flatMat(skinColor, { roughness: 0.82, metalness: 0.04 });

    // Tunic neckline & subtle collar depth
    const collarRim = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isFemale ? 0.135 : 0.148,
        isFemale ? 0.16 : 0.175,
        0.055,
        6,
      ),
      darkMat,
    );
    collarRim.position.set(0, 0.255, 0.01);
    collarRim.scale.set(1.05, 1, 0.78);
    group.add(collarRim);

    const neckV = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.095, 4), skinMat);
    neckV.position.set(0, 0.225, isFemale ? 0.138 : 0.155);
    neckV.rotation.x = Math.PI;
    neckV.scale.set(1.0, 1.0, 0.35);
    group.add(neckV);

    // Subtle medieval tunic chest fold & lower tunic hem
    const tunicFront = new THREE.Mesh(
      isFemale
        ? new THREE.BoxGeometry(0.31, 0.23, 0.115)
        : new THREE.BoxGeometry(0.37, 0.25, 0.125),
      armorMat,
    );
    tunicFront.position.set(0, 0.085, isFemale ? 0.085 : 0.092);
    tunicFront.castShadow = true;
    group.add(tunicFront);

    const tunicHem = new THREE.Mesh(
      isFemale
        ? new THREE.CylinderGeometry(0.155, 0.185, 0.09, 6)
        : new THREE.CylinderGeometry(0.2, 0.225, 0.09, 6),
      armorMat,
    );
    tunicHem.position.set(0, -0.285, 0);
    tunicHem.scale.set(isFemale ? 1.06 : 1.12, 1, 0.74);
    group.add(tunicHem);

    // Diagonal leather cross-strap (Vau tiracolo / bandolier) with brass buckle
    const strapFront = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, isFemale ? 0.52 : 0.57, 0.028),
      leatherMat,
    );
    strapFront.position.set(0, 0.02, isFemale ? 0.15 : 0.162);
    strapFront.rotation.z = -0.58;
    strapFront.castShadow = true;
    group.add(strapFront);

    const strapBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, isFemale ? 0.52 : 0.57, 0.026),
      leatherMat,
    );
    strapBack.position.set(0, 0.02, isFemale ? -0.135 : -0.148);
    strapBack.rotation.z = 0.58;
    group.add(strapBack);

    const strapBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.056, 0.036),
      brassMat,
    );
    strapBuckle.position.set(isFemale ? 0.055 : 0.068, 0.11, isFemale ? 0.158 : 0.17);
    strapBuckle.rotation.z = -0.58;
    group.add(strapBuckle);

    // Leather waist belt + central kingfisher diamond buckle + hip pouch
    const belt = new THREE.Mesh(
      isFemale
        ? new THREE.BoxGeometry(0.34, 0.068, 0.25)
        : new THREE.BoxGeometry(0.43, 0.074, 0.29),
      leatherDarkMat,
    );
    belt.position.set(0, -0.24, 0);
    group.add(belt);

    const buckleFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.092, 0.076, 0.042),
      brassMat,
    );
    buckleFrame.position.set(0, -0.24, isFemale ? 0.128 : 0.148);
    group.add(buckleFrame);

    const buckleGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.026, 0),
      kingfisherMat,
    );
    buckleGem.position.set(0, -0.24, isFemale ? 0.154 : 0.174);
    buckleGem.scale.set(0.9, 1.05, 0.45);
    group.add(buckleGem);

    const hipPouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.105, 0.065),
      leatherMat,
    );
    hipPouch.position.set(isFemale ? -0.165 : -0.205, -0.265, 0.085);
    hipPouch.rotation.y = -0.35;
    hipPouch.castShadow = true;
    group.add(hipPouch);

    const pouchClasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), brassMat);
    pouchClasp.position.set(isFemale ? -0.175 : -0.218, -0.255, 0.118);
    group.add(pouchClasp);

    // Layered leather shoulder pauldrons (Vau adventurer silhouette)
    const pauldronX = isFemale ? 0.242 : 0.288;
    const pauldronRadius = isFemale ? 0.102 : 0.12;
    for (const side of [-1, 1]) {
      const leatherPad = new THREE.Mesh(
        new THREE.DodecahedronGeometry(pauldronRadius, 0),
        leatherMat,
      );
      leatherPad.position.set(side * pauldronX, 0.2, 0);
      leatherPad.scale.set(1.06, 0.85, 1.04);
      leatherPad.castShadow = true;
      group.add(leatherPad);

      const lowerLame = new THREE.Mesh(
        new THREE.TorusGeometry(isFemale ? 0.095 : 0.112, 0.018, 4, 6),
        leatherDarkMat,
      );
      lowerLame.position.set(side * pauldronX, 0.155, 0);
      lowerLame.rotation.x = Math.PI / 2;
      group.add(lowerLame);

      const padStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), brassMat);
      padStud.position.set(side * (pauldronX + pauldronRadius * 0.96), 0.195, 0);
      padStud.scale.set(0.42, 1.0, 1.0);
      group.add(padStud);

      const padGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.015, 0),
        kingfisherMat,
      );
      padGem.position.set(side * (pauldronX + pauldronRadius * 1.04), 0.195, 0);
      padGem.scale.set(0.4, 0.9, 0.9);
      group.add(padGem);
    }

    return group;
  }

  // Armored sets: thicker faceted pectoral breastplate + beveled V-chest ridge
  const accentMat = spec.trimColor ? trimMat : brassMat;

  const breastplate = new THREE.Mesh(
    isFemale
      ? new THREE.BoxGeometry(0.33, 0.23, 0.155)
      : new THREE.BoxGeometry(0.4, 0.26, 0.165),
    armorMat,
  );
  breastplate.position.set(0, 0.105, isFemale ? 0.095 : 0.102);
  breastplate.castShadow = true;
  group.add(breastplate);

  // Faceted pectoral bevel chevron plates
  const bevelZ = isFemale ? 0.166 : 0.178;
  for (const side of [-1, 1]) {
    const chestBevel = new THREE.Mesh(
      new THREE.BoxGeometry(isFemale ? 0.155 : 0.185, 0.03, 0.032),
      accentMat,
    );
    chestBevel.position.set(side * (isFemale ? 0.072 : 0.088), 0.035, bevelZ);
    chestBevel.rotation.z = side * 0.34;
    group.add(chestBevel);
  }

  // Layered horizontal fauld / abdomen armor bands (Aço segmented cuirass)
  for (const [bandY, bandScale] of [
    [-0.068, 0.96],
    [-0.152, 0.9],
  ] as const) {
    const fauldBand = new THREE.Mesh(
      isFemale
        ? new THREE.CylinderGeometry(0.185 * bandScale, 0.175 * bandScale, 0.062, 6)
        : new THREE.CylinderGeometry(0.232 * bandScale, 0.22 * bandScale, 0.068, 6),
      darkMat,
    );
    fauldBand.position.set(0, bandY, 0.008);
    fauldBand.scale.set(isFemale ? 1.07 : 1.13, 1, 0.78);
    fauldBand.castShadow = true;
    group.add(fauldBand);
  }

  // Reinforced waist belt with faceted diamond buckle
  const belt = new THREE.Mesh(
    isFemale
      ? new THREE.BoxGeometry(0.34, 0.068, 0.25)
      : new THREE.BoxGeometry(0.43, 0.074, 0.29),
    leatherDarkMat,
  );
  belt.position.set(0, -0.24, 0);
  group.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.076, 0.044), accentMat);
  buckle.position.set(0, -0.24, isFemale ? 0.128 : 0.148);
  group.add(buckle);

  const buckleDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.026, 0),
    spec.emblem === 'none' ? flatMat(spec.plumeColor, { roughness: 0.35 }) : trimMat,
  );
  buckleDiamond.position.set(0, -0.24, isFemale ? 0.154 : 0.174);
  buckleDiamond.scale.set(0.9, 1.05, 0.45);
  group.add(buckleDiamond);

  // Layered faceted shoulder pauldrons
  const pauldronX = isFemale ? 0.245 : 0.29;
  const pauldronRadius = isFemale ? 0.11 : 0.128;

  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.DodecahedronGeometry(pauldronRadius, 0),
      armorMat,
    );
    pauldron.position.set(side * pauldronX, 0.205, 0);
    pauldron.scale.set(1.08, 0.9, 1.06);
    pauldron.castShadow = true;
    group.add(pauldron);

    const pauldronLame = new THREE.Mesh(
      new THREE.CylinderGeometry(
        pauldronRadius * 0.92,
        pauldronRadius * 1.02,
        0.048,
        6,
      ),
      darkMat,
    );
    pauldronLame.position.set(side * pauldronX, 0.145, 0);
    group.add(pauldronLame);

    const pauldronBoss = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.026, 0),
      accentMat,
    );
    pauldronBoss.position.set(side * (pauldronX + pauldronRadius * 1.02), 0.2, 0);
    pauldronBoss.scale.set(0.45, 1.05, 1.05);
    group.add(pauldronBoss);
  }

  // Trim borders on chest & pauldrons for trimmed/god/dragon sets
  if (spec.trimColor) {
    const trimX = isFemale ? 0.15 : 0.185;
    const trimW = isFemale ? 0.32 : 0.39;
    const trimZ = isFemale ? 0.168 : 0.178;

    const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.46, 0.03), trimMat);
    leftTrim.position.set(-trimX, 0.01, trimZ);
    group.add(leftTrim);

    const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.46, 0.03), trimMat);
    rightTrim.position.set(trimX, 0.01, trimZ);
    group.add(rightTrim);

    const collarTrim = new THREE.Mesh(
      new THREE.BoxGeometry(trimW, 0.034, 0.035),
      trimMat,
    );
    collarTrim.position.set(0, 0.235, trimZ);
    group.add(collarTrim);

    const hemTrim = new THREE.Mesh(new THREE.BoxGeometry(trimW, 0.034, 0.035), trimMat);
    hemTrim.position.set(0, -0.19, trimZ);
    group.add(hemTrim);

    for (const side of [-1, 1]) {
      const pauldronTrim = new THREE.Mesh(
        new THREE.TorusGeometry(isFemale ? 0.104 : 0.12, 0.018, 4, 6),
        trimMat,
      );
      pauldronTrim.position.set(side * pauldronX, 0.17, 0);
      pauldronTrim.rotation.x = Math.PI / 2;
      group.add(pauldronTrim);
    }
  }

  // Raised God / Dragon / Terran / Dominion emblem on chest, or Aço diamond boss when none
  const chestEmblem = createGodEmblemMesh(spec, isFemale ? 0.94 : 1.05);
  if (chestEmblem) {
    chestEmblem.position.set(0, 0.085, isFemale ? 0.182 : 0.192);
    group.add(chestEmblem);
  } else {
    const diamondBoss = new THREE.Mesh(
      new THREE.OctahedronGeometry(isFemale ? 0.038 : 0.044, 0),
      accentMat,
    );
    diamondBoss.position.set(0, 0.08, isFemale ? 0.178 : 0.19);
    diamondBoss.scale.set(0.88, 1.15, 0.48);
    group.add(diamondBoss);
  }

  if (armorTrim === 'terran_marine' || armorTrim === 'dominion_sovereign') {
    const isDom = armorTrim === 'dominion_sovereign';
    const glowHex = isDom ? '#facc15' : '#38bdf8';
    const glowEmissive = isDom ? '#d97706' : '#0ea5e9';
    const glowMat = flatMat(glowHex, {
      metalness: 0.25,
      roughness: 0.18,
      emissive: glowEmissive,
      emissiveIntensity: isDom ? 1.35 : 1.0,
    });
    const heavyX = isFemale ? 0.26 : 0.31;
    const heavyRad = isFemale ? 0.145 : 0.175;
    for (const side of [-1, 1]) {
      const heavyPauldron = new THREE.Mesh(
        new THREE.DodecahedronGeometry(heavyRad, 0),
        armorMat,
      );
      heavyPauldron.position.set(side * heavyX, 0.21, 0.01);
      heavyPauldron.scale.set(1.14, 1.0, 1.14);
      heavyPauldron.castShadow = true;
      group.add(heavyPauldron);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(isFemale ? 0.12 : 0.14, 0.04, 0.22),
        trimMat,
      );
      stripe.position.set(side * (heavyX + 0.01), 0.285, 0.01);
      group.add(stripe);
    }
    const packBase = new THREE.Mesh(
      new THREE.BoxGeometry(isFemale ? 0.29 : 0.34, 0.34, 0.15),
      darkMat,
    );
    packBase.position.set(0, 0.08, -0.19);
    packBase.castShadow = true;
    group.add(packBase);
    for (const side of [-1, 1]) {
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(
          isFemale ? 0.058 : 0.068,
          isFemale ? 0.068 : 0.078,
          0.36,
          7,
        ),
        armorMat,
      );
      cyl.position.set(side * (isFemale ? 0.1 : 0.12), 0.1, -0.23);
      cyl.castShadow = true;
      group.add(cyl);

      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.048, 0.04, 6),
        glowMat,
      );
      vent.position.set(side * (isFemale ? 0.1 : 0.12), -0.08, -0.23);
      group.add(vent);
    }
    if (isDom) {
      const chestGlow = createGlowSprite(0x38bdf8, 0.48, 0.34);
      chestGlow.position.set(0, 0.12, 0.16);
      group.add(chestGlow);
      for (const side of [-1, 1]) {
        const shoulderGlow = createGlowSprite(0xfacc15, 0.38, 0.24);
        shoulderGlow.position.set(side * heavyX, 0.25, 0.04);
        group.add(shoulderGlow);
      }
    }
  }

  return group;
}

/**
 * Iconic flared octagonal OSRS Plateskirt worn by female characters.
 */
export function createPlateskirtMesh(armorTrim: ArmorTrim): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `plateskirt_${armorTrim}`;

  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.08,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.285, 0.42, 8),
    armorMat,
  );
  skirt.scale.set(1.08, 1, 0.88);
  skirt.position.y = -0.19;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  group.add(skirt);

  const waistBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.188, 0.195, 0.06, 8),
    darkMat,
  );
  waistBand.scale.set(1.08, 1, 0.88);
  waistBand.position.y = 0.0;
  group.add(waistBand);

  const hemTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.292, 0.055, 8),
    trimMat,
  );
  hemTrim.scale.set(1.08, 1, 0.88);
  hemTrim.position.y = -0.37;
  group.add(hemTrim);

  const pleatMat =
    armorTrim === 'terran_marine'
      ? flatMat('#38bdf8', {
          metalness: 0.35,
          roughness: 0.2,
          emissive: '#0ea5e9',
          emissiveIntensity: 0.75,
        })
      : armorTrim === 'dominion_sovereign'
        ? flatMat('#facc15', {
            metalness: 0.55,
            roughness: 0.18,
            emissive: '#d97706',
            emissiveIntensity: 0.9,
          })
        : armorTrim === 'none'
          ? flatMat('#6b5b47', {
              metalness: 0.02,
              roughness: 0.95,
            })
          : darkMat;

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.39, 0.04), pleatMat);
    pleat.position.set(Math.sin(angle) * 0.24, -0.19, Math.cos(angle) * 0.2);
    pleat.rotation.y = angle;
    pleat.rotation.x = -0.21;
    group.add(pleat);
  }

  return group;
}

export function createLegArmorMesh(armorTrim: ArmorTrim): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `plateleg_${armorTrim}`;

  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;

  // Upper thigh plate
  const thigh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.082, 0.34, 6),
    armorMat,
  );
  thigh.position.y = -0.17;
  thigh.castShadow = true;
  group.add(thigh);

  // Knee poleyn
  const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), trimMat);
  knee.position.set(0, -0.34, 0.045);
  knee.scale.set(0.95, 0.85, 0.7);
  group.add(knee);

  // Lower greave
  const shin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.07, 0.28, 6),
    armorMat,
  );
  shin.position.y = -0.49;
  shin.castShadow = true;
  group.add(shin);

  if (spec.trimColor) {
    const cuffTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.084, 0.032, 6),
      trimMat,
    );
    cuffTrim.position.y = -0.61;
    group.add(cuffTrim);
  }

  // Armored boot
  const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.24), darkMat);
  boot.position.set(0, -0.68, 0.04);
  boot.castShadow = true;
  group.add(boot);

  const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.03, 0.16), trimMat);
  bootTrim.position.set(0, -0.625, 0.01);
  group.add(bootTrim);

  return group;
}

export function createThighArmorMesh(armorTrim: ArmorTrim): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `thigh_${armorTrim}`;
  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;

  const thigh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.082, 0.34, 6),
    armorMat,
  );
  thigh.position.y = -0.17;
  thigh.castShadow = true;
  group.add(thigh);

  const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), trimMat);
  knee.position.set(0, -0.34, 0.045);
  knee.scale.set(0.95, 0.85, 0.7);
  group.add(knee);

  return group;
}

export function createShinArmorMesh(armorTrim: ArmorTrim): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `shin_${armorTrim}`;
  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;
  const brassMat = flatMat(VAU_BRASS, { metalness: 0.72, roughness: 0.26 });
  const leatherMat = flatMat(VAU_LEATHER_PRIMARY, { metalness: 0.08, roughness: 0.76 });
  const leatherLightMat = flatMat(VAU_LEATHER_LIGHT, {
    metalness: 0.08,
    roughness: 0.74,
  });
  const leatherDarkMat = flatMat(VAU_LEATHER_DARK, {
    metalness: 0.06,
    roughness: 0.82,
  });
  const kingfisherMat = flatMat(VAU_KINGFISHER, {
    metalness: 0.3,
    roughness: 0.25,
    emissive: '#0f4c45',
    emissiveIntensity: 0.14,
  });

  // Tapered shin greave / leg wrap spanning knee (Y = 0) down to ankle (Y = -0.32)
  const shin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.068, 0.31, 6),
    armorTrim === 'none' ? leatherMat : armorMat,
  );
  shin.position.y = -0.16;
  shin.castShadow = true;
  group.add(shin);

  // Crisp faceted diamond knee-guard (Vau/Aço poleyn)
  const kneeBezel = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.062, 0),
    armorTrim === 'none' ? leatherDarkMat : spec.trimColor ? trimMat : brassMat,
  );
  kneeBezel.position.set(0, -0.022, 0.056);
  kneeBezel.scale.set(0.92, 1.05, 0.42);
  kneeBezel.castShadow = true;
  group.add(kneeBezel);

  const kneeCrest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042, 0),
    armorTrim === 'none' ? leatherLightMat : armorMat,
  );
  kneeCrest.position.set(0, -0.022, 0.066);
  kneeCrest.scale.set(0.84, 0.96, 0.48);
  group.add(kneeCrest);

  const kneeStud = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.018, 0),
    armorTrim === 'none' ? brassMat : spec.trimColor ? trimMat : kingfisherMat,
  );
  kneeStud.position.set(0, -0.022, 0.082);
  kneeStud.scale.set(0.85, 0.95, 0.45);
  group.add(kneeStud);

  if (armorTrim === 'none') {
    // Vau strapped leather shin wraps
    for (const strapY of [-0.155, -0.278]) {
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.078, 0.074, 0.032, 6),
        leatherDarkMat,
      );
      strap.position.y = strapY;
      group.add(strap);

      const strapBuckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.028, 0.028),
        brassMat,
      );
      strapBuckle.position.set(0.074, strapY, 0.01);
      group.add(strapBuckle);
    }
  } else {
    // Faceted front greave ridge & layered calf/ankle bands
    const shinRidge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.23, 0.03), darkMat);
    shinRidge.position.set(0, -0.175, 0.058);
    group.add(shinRidge);

    const calfBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.076, 0.034, 6),
      darkMat,
    );
    calfBand.position.y = -0.14;
    group.add(calfBand);

    const ankleCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.078, 0.038, 6),
      spec.trimColor ? trimMat : brassMat,
    );
    ankleCuff.position.y = -0.295;
    group.add(ankleCuff);
  }

  return group;
}

export function createUpperArmArmorMesh(armorTrim: ArmorTrim): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `upper_arm_${armorTrim}`;
  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;
  const brassMat = flatMat(VAU_BRASS, { metalness: 0.72, roughness: 0.26 });
  const leatherMat = flatMat(VAU_LEATHER_PRIMARY, { metalness: 0.08, roughness: 0.76 });
  const leatherDarkMat = flatMat(VAU_LEATHER_DARK, {
    metalness: 0.06,
    roughness: 0.82,
  });

  const upper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.064, 0.255, 6),
    armorMat,
  );
  upper.position.y = -0.128;
  upper.castShadow = true;
  group.add(upper);

  if (armorTrim === 'none') {
    // Layered leather upper shoulder guard & bicep cuff (Vau sleeve silhouette)
    const leatherGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.083, 0.076, 0.072, 6),
      leatherMat,
    );
    leatherGuard.position.y = -0.052;
    leatherGuard.castShadow = true;
    group.add(leatherGuard);

    const bicepStrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.069, 0.032, 6),
      leatherDarkMat,
    );
    bicepStrap.position.y = -0.195;
    group.add(bicepStrap);
  } else {
    // Reinforced layered pauldron lame & bicep trim band
    const upperLame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.08, 0.068, 6),
      darkMat,
    );
    upperLame.position.y = -0.044;
    upperLame.castShadow = true;
    group.add(upperLame);

    const bicepBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.071, 0.032, 6),
      spec.trimColor ? trimMat : brassMat,
    );
    bicepBand.position.y = -0.185;
    group.add(bicepBand);
  }

  return group;
}

export function createForearmArmorMesh(
  armorTrim: ArmorTrim,
  skinColor: string,
): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `forearm_${armorTrim}`;
  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;
  const brassMat = flatMat(VAU_BRASS, { metalness: 0.72, roughness: 0.26 });
  const leatherMat = flatMat(VAU_LEATHER_PRIMARY, { metalness: 0.08, roughness: 0.76 });
  const leatherDarkMat = flatMat(VAU_LEATHER_DARK, {
    metalness: 0.06,
    roughness: 0.82,
  });
  const skinMat = flatMat(skinColor, { metalness: 0.05, roughness: 0.85 });

  if (armorTrim === 'none') {
    // Cloth upper sleeve transitioning into a strapped leather bracer (Y = 0 to -0.255)
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.06, 0.105, 6),
      armorMat,
    );
    sleeve.position.y = -0.052;
    sleeve.castShadow = true;
    group.add(sleeve);

    const bracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.056, 0.145, 6),
      leatherMat,
    );
    bracer.position.y = -0.172;
    bracer.castShadow = true;
    group.add(bracer);

    const wristStrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.061, 0.059, 0.03, 6),
      leatherDarkMat,
    );
    wristStrap.position.y = -0.228;
    group.add(wristStrap);

    const bracerStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.015, 0), brassMat);
    bracerStud.position.set(0, -0.165, 0.058);
    bracerStud.scale.set(0.85, 0.85, 0.45);
    group.add(bracerStud);

    // Subtle inner wrist skin collar joining cleanly to articulated glove_L / glove_R
    const wristCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.045, 0.018, 6),
      skinMat,
    );
    wristCollar.position.y = -0.246;
    group.add(wristCollar);
  } else {
    // Faceted armored vambrace spanning elbow (Y = 0) down to wrist (Y = -0.255)
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.056, 0.245, 6),
      armorMat,
    );
    forearm.position.y = -0.124;
    forearm.castShadow = true;
    group.add(forearm);

    // Faceted elbow couter cap
    const couter = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), darkMat);
    couter.position.set(0, -0.016, -0.032);
    couter.scale.set(0.92, 0.68, 0.72);
    group.add(couter);

    const wristTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.063, 0.061, 0.034, 6),
      spec.trimColor ? trimMat : brassMat,
    );
    wristTrim.position.y = -0.228;
    group.add(wristTrim);

    // Recessed dark-iron inner wrist collar joining cleanly to articulated glove_L / glove_R
    const wristInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.046, 0.016, 6),
      darkMat,
    );
    wristInner.position.y = -0.247;
    group.add(wristInner);
  }

  return group;
}

export function createArmArmorMesh(
  armorTrim: ArmorTrim,
  skinColor: string,
): THREE.Group {
  const spec = ARMOR_SETS[armorTrim];
  const group = new THREE.Group();
  group.name = `arm_${armorTrim}`;

  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const darkMat = flatMat(spec.secondaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness + 0.1,
  });
  const trimMat = spec.trimColor
    ? flatMat(spec.trimColor, { metalness: 0.72, roughness: 0.22 })
    : darkMat;
  const skinMat = flatMat(skinColor, { metalness: 0.05, roughness: 0.85 });

  // Upper arm plate
  const upper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.064, 0.26, 6),
    armorMat,
  );
  upper.position.y = -0.14;
  upper.castShadow = true;
  group.add(upper);

  // Vambrace / forearm
  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.056, 0.24, 6),
    armorMat,
  );
  forearm.position.y = -0.37;
  forearm.castShadow = true;
  group.add(forearm);

  if (spec.trimColor) {
    const wristTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.03, 6),
      trimMat,
    );
    wristTrim.position.y = -0.47;
    group.add(wristTrim);
  }

  // Hand
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.095, 0.095), skinMat);
  hand.position.y = -0.53;
  hand.castShadow = true;
  group.add(hand);

  return group;
}

export function createKiteshieldMesh(armorTrim: ArmorTrim): THREE.Group {
  const group = new THREE.Group();
  group.name = `kiteshield_${armorTrim}`;
  if (armorTrim === 'none') {
    return group;
  }

  const spec = ARMOR_SETS[armorTrim];

  const armorMat = flatMat(spec.primaryColor, {
    metalness: spec.metalness,
    roughness: spec.roughness,
  });
  const borderMat = flatMat(spec.trimColor ?? spec.secondaryColor, {
    metalness: 0.72,
    roughness: 0.22,
  });

  // Classic OSRS Kiteshield silhouette
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.28);
  shieldShape.lineTo(0.22, 0.22);
  shieldShape.lineTo(0.2, -0.02);
  shieldShape.lineTo(0.11, -0.22);
  shieldShape.lineTo(0, -0.32);
  shieldShape.lineTo(-0.11, -0.22);
  shieldShape.lineTo(-0.2, -0.02);
  shieldShape.lineTo(-0.22, 0.22);
  shieldShape.closePath();

  const outerGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  outerGeo.center();

  const borderMesh = new THREE.Mesh(outerGeo, borderMat);
  borderMesh.castShadow = true;
  group.add(borderMesh);

  // Inner face plate slightly raised
  const innerPlate = new THREE.Mesh(outerGeo, armorMat);
  innerPlate.scale.set(0.84, 0.85, 1.08);
  innerPlate.position.z = 0.006;
  group.add(innerPlate);

  // Raised God / Dragon emblem on kiteshield face
  const emblem = createGodEmblemMesh(spec, 1.25);
  if (emblem) {
    emblem.position.set(0, 0.02, 0.042);
    group.add(emblem);
  }

  if (spec.hasShieldSpikes) {
    const spikeMat = flatMat('#fef3c7', { metalness: 0.4, roughness: 0.35 });
    const spikePositions: [number, number][] = [
      [-0.14, 0.14],
      [0.14, 0.14],
      [0, -0.18],
    ];
    for (const [sx, sy] of spikePositions) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.085, 4), spikeMat);
      spike.rotation.x = Math.PI / 2;
      spike.position.set(sx, sy, 0.055);
      group.add(spike);
    }
  }

  if (armorTrim === 'terran_marine' || armorTrim === 'dominion_sovereign') {
    const isDom = armorTrim === 'dominion_sovereign';
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.04, 0.055),
      flatMat(isDom ? '#facc15' : '#38bdf8', {
        metalness: 0.3,
        roughness: 0.2,
        emissive: isDom ? '#d97706' : '#0ea5e9',
        emissiveIntensity: isDom ? 1.25 : 0.95,
      }),
    );
    strip.position.set(0, 0.14, 0.032);
    group.add(strip);
  }

  group.scale.setScalar(1.12);
  return group;
}

export function createAmuletMesh(amuletId: AmuletId): THREE.Group {
  const group = new THREE.Group();
  group.name = `amulet_${amuletId}`;

  if (amuletId === 'none') {
    return group;
  }

  const spec = AMULETS[amuletId];
  const cordMat = flatMat(spec.cordColor, { metalness: 0.65, roughness: 0.3 });
  const bezelMat = flatMat(spec.bezelColor, { metalness: 0.78, roughness: 0.22 });
  const gemMat = flatMat(spec.gemColor, {
    metalness: 0.25,
    roughness: 0.15,
    emissive: spec.gemEmissive ?? '#000000',
    emissiveIntensity: amuletId === 'amulet_of_torture' ? 0.65 : 0.22,
  });

  // 3D neck collar / chain
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.015, 5, 10), cordMat);
  cord.rotation.x = Math.PI / 2 + 0.25;
  cord.position.set(0, 0.02, 0.02);
  group.add(cord);

  // V-drop chain segments down to chest pendant
  const leftDrop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.14, 5),
    cordMat,
  );
  leftDrop.position.set(-0.045, -0.055, 0.155);
  leftDrop.rotation.z = 0.55;
  group.add(leftDrop);

  const rightDrop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.14, 5),
    cordMat,
  );
  rightDrop.position.set(0.045, -0.055, 0.155);
  rightDrop.rotation.z = -0.55;
  group.add(rightDrop);

  // Pendant bezel
  const bezel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), bezelMat);
  bezel.position.set(0, -0.115, 0.175);
  bezel.scale.set(1.0, 1.15, 0.45);
  group.add(bezel);

  // Faceted gemstone
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), gemMat);
  gem.position.set(0, -0.115, 0.192);
  gem.scale.set(0.92, 1.08, 0.55);
  group.add(gem);

  if (spec.hasFangs) {
    // Amulet of Torture golden fangs
    const leftFang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 4), bezelMat);
    leftFang.position.set(-0.048, -0.125, 0.185);
    leftFang.rotation.z = 2.85;
    group.add(leftFang);

    const rightFang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 4), bezelMat);
    rightFang.position.set(0.048, -0.125, 0.185);
    rightFang.rotation.z = -2.85;
    group.add(rightFang);
  }

  return group;
}

function createCapeCrestMesh(capeId: SkillcapeId): THREE.Group | null {
  const spec = SKILLCAPES[capeId];
  if (capeId === 'none' || capeId === 'fire_cape') {
    return null;
  }

  const group = new THREE.Group();
  group.name = `cape_crest_${capeId}`;
  const crestMat = flatMat(spec.crestColor, { metalness: 0.35, roughness: 0.45 });
  const accentMat = flatMat(spec.crestSecondaryColor, {
    metalness: 0.35,
    roughness: 0.45,
  });

  if (capeId === 'woodcutting_cape') {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.02), crestMat);
    trunk.position.y = -0.05;
    group.add(trunk);
    const canopy = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), accentMat);
    canopy.position.y = 0.04;
    canopy.scale.set(1.1, 0.9, 0.3);
    group.add(canopy);
  } else if (capeId === 'fishing_cape') {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), crestMat);
    body.scale.set(1.4, 0.65, 0.25);
    group.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.07, 3), accentMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = -0.1;
    group.add(tail);
  } else if (capeId === 'cooking_cape') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.055, 0.11, 6),
      crestMat,
    );
    pot.scale.set(1, 1, 0.3);
    group.add(pot);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.025), accentMat);
    rim.position.y = 0.06;
    group.add(rim);
  } else if (capeId === 'firemaking_cape') {
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.18, 5),
      accentMat,
    );
    outerFlame.scale.set(1, 1, 0.3);
    group.add(outerFlame);
    const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 5), crestMat);
    innerFlame.position.set(0, -0.015, -0.012);
    innerFlame.scale.set(1, 1, 0.3);
    group.add(innerFlame);
  } else if (capeId === 'mining_cape') {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.02), accentMat);
    handle.rotation.z = -0.45;
    group.add(handle);
    const pickHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.032, 0.022),
      crestMat,
    );
    pickHead.position.set(0.03, 0.06, -0.005);
    pickHead.rotation.z = -0.45;
    group.add(pickHead);
  } else if (capeId === 'obsidian_cape') {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), crestMat);
    shard.scale.set(0.85, 1.35, 0.25);
    group.add(shard);
  } else if (capeId === 'max_cape') {
    const starV = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), accentMat);
    starV.scale.set(0.45, 1.35, 0.25);
    group.add(starV);
    const starH = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), crestMat);
    starH.scale.set(1.35, 0.45, 0.25);
    group.add(starH);
  }

  return group;
}

export function createSkillcapeMesh(capeId: SkillcapeId): SkillcapeBuildResult {
  const group = new THREE.Group();
  group.name = `skillcape_${capeId}`;

  if (capeId === 'none') {
    return { group };
  }

  const spec = SKILLCAPES[capeId];
  const primaryMat = flatMat(spec.primaryColor, {
    metalness: 0.1,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const primaryShadeColor = new THREE.Color(spec.primaryColor)
    .multiplyScalar(0.82)
    .getStyle();
  const primaryShadeMat = flatMat(primaryShadeColor, {
    metalness: 0.08,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const trimMat = flatMat(spec.trimColor, {
    metalness: 0.36,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  const goldHemMat = flatMat(VAU_BRASS, {
    metalness: 0.65,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });

  // Tailored medieval shoulder mantle & clasps
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.078, 0.155), primaryMat);
  collar.position.set(0, 0.02, -0.042);
  group.add(collar);

  const collarPiping = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.02, 0.162),
    trimMat,
  );
  collarPiping.position.set(0, 0.056, -0.042);
  group.add(collarPiping);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.085, 0.21), trimMat);
    pad.position.set(side * 0.265, 0.04, 0.0);
    pad.rotation.z = side * -0.18;
    group.add(pad);

    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), goldHemMat);
    clasp.position.set(side * 0.225, 0.045, 0.095);
    clasp.scale.set(0.9, 1.05, 0.45);
    group.add(clasp);
  }

  if (spec.animatedLava) {
    // Fire Cape: 5 articulated horizontal lava bands with animated emissive flow!
    const lavaBands: THREE.MeshStandardMaterial[] = [];
    const bandCount = 5;
    const totalHeight = 0.88;
    const bandHeight = totalHeight / bandCount;

    for (let i = 0; i < bandCount; i++) {
      const t = i / (bandCount - 1);
      const width = 0.4 + t * 0.18;
      const mat = flatMat('#ea580c', {
        metalness: 0.1,
        roughness: 0.45,
        emissive: '#f97316',
        emissiveIntensity: 0.75,
        side: THREE.DoubleSide,
      });
      lavaBands.push(mat);

      const band = new THREE.Mesh(
        new THREE.BoxGeometry(width, bandHeight + 0.01, 0.036),
        mat,
      );
      band.position.set(0, -0.08 - i * bandHeight, -0.09 - t * 0.08);
      band.rotation.x = 0.12;
      band.castShadow = true;
      group.add(band);
    }

    const updateLava = (elapsedSec: number): void => {
      for (let i = 0; i < lavaBands.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 3.4 - i * 0.95);
        const mat = lavaBands[i];
        mat.color.setRGB(0.88 + 0.12 * wave, 0.24 + 0.46 * wave, 0.04 + 0.08 * wave);
        mat.emissive.setRGB(0.95, 0.35 + 0.5 * wave, 0.04);
        mat.emissiveIntensity = 0.55 + 0.5 * wave;
      }
    };

    return { group, updateLava };
  }

  // Tailored flared medieval cape drape (trapezoidal extruded sheet)
  const drapeShape = new THREE.Shape();
  drapeShape.moveTo(-0.2, 0);
  drapeShape.lineTo(0.2, 0);
  drapeShape.lineTo(0.295, -0.88);
  drapeShape.lineTo(-0.295, -0.88);
  drapeShape.closePath();

  const drapeGeo = new THREE.ExtrudeGeometry(drapeShape, {
    depth: 0.028,
    bevelEnabled: false,
  });
  const drape = new THREE.Mesh(drapeGeo, primaryMat);
  drape.position.set(0, -0.01, -0.1);
  drape.rotation.x = 0.12;
  drape.castShadow = true;
  group.add(drape);

  // Subtle vertical tailored cloth pleats along the back
  for (const pleatX of [-0.1, 0.1]) {
    const pleat = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.84, 0.032),
      primaryShadeMat,
    );
    pleat.position.set(pleatX * 1.15, -0.44, -0.142);
    pleat.rotation.x = 0.12;
    pleat.rotation.z = pleatX < 0 ? -0.04 : 0.04;
    group.add(pleat);
  }

  // Crisp side vertical trim borders
  const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.035), trimMat);
  leftStripe.position.set(-0.22, -0.45, -0.142);
  leftStripe.rotation.x = 0.12;
  leftStripe.rotation.z = -0.105;
  group.add(leftStripe);

  const rightStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.035), trimMat);
  rightStripe.position.set(0.22, -0.45, -0.142);
  rightStripe.rotation.x = 0.12;
  rightStripe.rotation.z = 0.105;
  group.add(rightStripe);

  // Tailored bottom trim hem + subtle upper gold piping
  const bottomTrim = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.05, 0.038), trimMat);
  bottomTrim.position.set(0, -0.87, -0.19);
  bottomTrim.rotation.x = 0.12;
  group.add(bottomTrim);

  const bottomPiping = new THREE.Mesh(
    new THREE.BoxGeometry(0.57, 0.018, 0.04),
    goldHemMat,
  );
  bottomPiping.position.set(0, -0.835, -0.186);
  bottomPiping.rotation.x = 0.12;
  group.add(bottomPiping);

  // Kingfisher-inspired diamond & V-chevron lower-drape accent
  const chevronGroup = new THREE.Group();
  chevronGroup.position.set(0, -0.66, -0.188);
  chevronGroup.rotation.x = 0.12;

  const hemDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), goldHemMat);
  hemDiamond.position.set(0, 0.025, 0);
  hemDiamond.scale.set(0.85, 1.15, 0.32);
  chevronGroup.add(hemDiamond);

  for (const side of [-1, 1]) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.018, 0.016), goldHemMat);
    vBar.position.set(side * 0.038, -0.025, 0);
    vBar.rotation.z = side * 0.58;
    chevronGroup.add(vBar);
  }
  group.add(chevronGroup);

  // Back Skill Crest
  const crest = createCapeCrestMesh(capeId);
  if (crest) {
    crest.position.set(0, -0.4, -0.162);
    crest.rotation.x = 0.12;
    group.add(crest);
  }

  return { group };
}
