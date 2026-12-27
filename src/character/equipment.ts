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

export function createHelmMesh(
  armorTrim: ArmorTrim,
  bodyType: CharacterBodyType = 'male',
  hairColor = '#5c3317',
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
  const plumeMat = flatMat(spec.plumeColor, { metalness: 0.15, roughness: 0.65 });

  if (bodyType === 'female') {
    const hairMat = flatMat(hairColor, { roughness: 0.78, metalness: 0.05 });
    const hairGroup = new THREE.Group();
    hairGroup.name = 'hair_female';

    // Rounded hair crown
    const hairCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.165, 0.16, 8),
      hairMat,
    );
    hairCap.position.set(0, 0.095, -0.015);
    hairCap.castShadow = true;
    hairGroup.add(hairCap);

    // Side bangs framing the face
    for (const side of [-1, 1]) {
      const bang = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.24, 0.13), hairMat);
      bang.position.set(side * 0.125, -0.02, 0.055);
      bang.rotation.z = side * 0.08;
      bang.castShadow = true;
      hairGroup.add(bang);
    }

    // Back hair + segmented flowing ponytail
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.12), hairMat);
    backHair.position.set(0, 0.0, -0.13);
    backHair.castShadow = true;
    hairGroup.add(backHair);

    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.016, 5, 8), trimMat);
    tie.position.set(0, 0.04, -0.175);
    tie.rotation.x = Math.PI / 2;
    hairGroup.add(tie);

    const ponyUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.072, 0.19, 6),
      hairMat,
    );
    ponyUpper.position.set(0, -0.06, -0.2);
    ponyUpper.rotation.x = 0.28;
    ponyUpper.castShadow = true;
    hairGroup.add(ponyUpper);

    const ponyLower = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.21, 6), hairMat);
    ponyLower.position.set(0, -0.22, -0.235);
    ponyLower.rotation.x = Math.PI + 0.16;
    ponyLower.castShadow = true;
    hairGroup.add(ponyLower);

    group.add(hairGroup);

    // Expressive eyes on open face
    const eyeMat = flatMat('#111827', { roughness: 0.35, metalness: 0.05 });
    const glintMat = flatMat('#ffffff', {
      roughness: 0.1,
      emissive: '#ffffff',
      emissiveIntensity: 0.4,
    });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.018), eyeMat);
      eye.position.set(side * 0.055, 0.045, 0.125);
      group.add(eye);

      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.02), glintMat);
      glint.position.set(side * 0.055 + 0.008, 0.054, 0.127);
      group.add(glint);
    }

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
        new THREE.CylinderGeometry(0.168, 0.18, 0.14, 8),
        armorMat,
      );
      cowl.position.set(0, 0.115, -0.02);
      cowl.castShadow = true;
      group.add(cowl);

      const earL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.12), darkMat);
      earL.position.set(-0.165, 0.04, 0.01);
      group.add(earL);

      const earR = earL.clone();
      earR.position.x = 0.165;
      group.add(earR);

      const visorStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.055, 0.06),
        visorMat,
      );
      visorStrip.position.set(0, 0.072, 0.135);
      group.add(visorStrip);

      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.045, 6),
        flatMat('#fef08a', { emissive: '#facc15', emissiveIntensity: 1.0 }),
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0.12, 0.165, 0.125);
      group.add(lamp);

      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.011, 0.2, 5),
        darkMat,
      );
      antenna.position.set(-0.185, 0.22, -0.03);
      antenna.rotation.z = 0.12;
      group.add(antenna);

      return group;
    }

    // Ornate Valkyrie open-face armored circlet / tiara
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.162, 0.162, 0.045, 8),
      trimMat,
    );
    band.position.set(0, 0.115, 0);
    group.add(band);

    const diadem = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), armorMat);
    diadem.position.set(0, 0.17, 0.155);
    diadem.rotation.x = 0.22;
    group.add(diadem);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), plumeMat);
    gem.position.set(0, 0.145, 0.178);
    group.add(gem);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.095, 0.13), armorMat);
      wing.position.set(side * 0.165, 0.14, -0.01);
      wing.rotation.z = side * -0.22;
      wing.rotation.x = -0.18;
      group.add(wing);
    }

    if (spec.hasHorns) {
      const hornMat = flatMat('#fef3c7', { metalness: 0.2, roughness: 0.45 });
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.2, 5), hornMat);
        horn.position.set(side * 0.175, 0.21, 0.01);
        horn.rotation.z = side * -0.68;
        horn.rotation.x = 0.12;
        group.add(horn);
      }
    }

    return group;
  }

  if (armorTrim === 'none') {
    const hairMat = flatMat(hairColor, { roughness: 0.8, metalness: 0.04 });
    const hairGroup = new THREE.Group();
    hairGroup.name = 'hair_male';

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.095, 0.265), hairMat);
    topCap.position.set(0, 0.145, -0.005);
    topCap.castShadow = true;
    hairGroup.add(topCap);

    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.16, 0.08), hairMat);
    backHair.position.set(0, 0.055, -0.115);
    hairGroup.add(backHair);

    group.add(hairGroup);

    // Friendly open eyes on unarmored male face
    const eyeMat = flatMat('#111827', { roughness: 0.35, metalness: 0.05 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.03, 0.018), eyeMat);
      eye.position.set(side * 0.055, 0.042, 0.125);
      group.add(eye);
    }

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

  // Main faceted full helm dome
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.185, 0.24, 8),
    armorMat,
  );
  dome.position.y = 0.04;
  dome.castShadow = true;
  group.add(dome);

  // Crown cap
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.17, 0.08, 8),
    armorMat,
  );
  crown.position.y = 0.19;
  crown.castShadow = true;
  group.add(crown);

  // Visor slit
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.048, 0.06),
    flatMat('#111827', { roughness: 0.9 }),
  );
  visor.position.set(0, 0.03, 0.16);
  group.add(visor);

  // Vertical nose-guard
  const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.04), trimMat);
  noseGuard.position.set(0, 0.02, 0.185);
  group.add(noseGuard);

  // Brow trim band (highlighted on (t), (g), God, Dragon)
  const browBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.178, 0.178, 0.032, 8),
    trimMat,
  );
  browBand.position.y = 0.095;
  group.add(browBand);

  // Lower jaw guard trim
  const chinTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.188, 0.18, 0.032, 8),
    trimMat,
  );
  chinTrim.position.y = -0.065;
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
    // Classic OSRS Full Helm plume/crest
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.22), plumeMat);
    plume.position.set(0, 0.25, -0.02);
    group.add(plume);

    const plumeTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.12, 0.07),
      plumeMat,
    );
    plumeTail.position.set(0, 0.17, -0.15);
    plumeTail.rotation.x = 0.35;
    group.add(plumeTail);
  }

  return group;
}

export function createTorsoArmorMesh(
  armorTrim: ArmorTrim,
  bodyType: CharacterBodyType = 'male',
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

  // Tapered OSRS platebody chest (hourglass cuirass for female)
  const chest = new THREE.Mesh(
    isFemale
      ? new THREE.CylinderGeometry(0.205, 0.142, 0.54, 6)
      : new THREE.CylinderGeometry(0.24, 0.19, 0.56, 6),
    armorMat,
  );
  chest.scale.set(isFemale ? 1.06 : 1.12, 1, 0.72);
  chest.castShadow = true;
  group.add(chest);

  // Sculpted pectoral breastplate ridge
  const breastplate = new THREE.Mesh(
    isFemale
      ? new THREE.BoxGeometry(0.32, 0.21, 0.14)
      : new THREE.BoxGeometry(0.38, 0.24, 0.14),
    armorMat,
  );
  breastplate.position.set(0, 0.1, isFemale ? 0.095 : 0.1);
  breastplate.castShadow = true;
  group.add(breastplate);

  // Waist belt (cinched for female)
  const belt = new THREE.Mesh(
    isFemale
      ? new THREE.BoxGeometry(0.33, 0.065, 0.24)
      : new THREE.BoxGeometry(0.42, 0.07, 0.28),
    darkMat,
  );
  belt.position.set(0, -0.24, 0);
  group.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, 0.04), trimMat);
  buckle.position.set(0, -0.24, isFemale ? 0.125 : 0.145);
  group.add(buckle);

  if (armorTrim !== 'none') {
    const pauldronX = isFemale ? 0.245 : 0.29;
    const pauldronRadius = isFemale ? 0.108 : 0.125;

    // Shoulder pauldrons
    const leftPauldron = new THREE.Mesh(
      new THREE.DodecahedronGeometry(pauldronRadius, 0),
      armorMat,
    );
    leftPauldron.position.set(-pauldronX, 0.2, 0);
    leftPauldron.scale.set(1.05, 0.88, 1.05);
    leftPauldron.castShadow = true;
    group.add(leftPauldron);

    const rightPauldron = new THREE.Mesh(
      new THREE.DodecahedronGeometry(pauldronRadius, 0),
      armorMat,
    );
    rightPauldron.position.set(pauldronX, 0.2, 0);
    rightPauldron.scale.set(1.05, 0.88, 1.05);
    rightPauldron.castShadow = true;
    group.add(rightPauldron);

    // Trim borders on chest & pauldrons for trimmed/god/dragon sets
    if (spec.trimColor) {
      const trimX = isFemale ? 0.145 : 0.18;
      const trimW = isFemale ? 0.31 : 0.38;
      const trimZ = isFemale ? 0.158 : 0.165;

      const leftTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.46, 0.03),
        trimMat,
      );
      leftTrim.position.set(-trimX, 0.01, trimZ);
      group.add(leftTrim);

      const rightTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.46, 0.03),
        trimMat,
      );
      rightTrim.position.set(trimX, 0.01, trimZ);
      group.add(rightTrim);

      const collarTrim = new THREE.Mesh(
        new THREE.BoxGeometry(trimW, 0.034, 0.035),
        trimMat,
      );
      collarTrim.position.set(0, 0.23, trimZ);
      group.add(collarTrim);

      const hemTrim = new THREE.Mesh(
        new THREE.BoxGeometry(trimW, 0.034, 0.035),
        trimMat,
      );
      hemTrim.position.set(0, -0.19, trimZ);
      group.add(hemTrim);

      const leftPauldronTrim = new THREE.Mesh(
        new THREE.TorusGeometry(isFemale ? 0.1 : 0.115, 0.018, 4, 6),
        trimMat,
      );
      leftPauldronTrim.position.set(-pauldronX, 0.17, 0);
      leftPauldronTrim.rotation.x = Math.PI / 2;
      group.add(leftPauldronTrim);

      const rightPauldronTrim = new THREE.Mesh(
        new THREE.TorusGeometry(isFemale ? 0.1 : 0.115, 0.018, 4, 6),
        trimMat,
      );
      rightPauldronTrim.position.set(pauldronX, 0.17, 0);
      rightPauldronTrim.rotation.x = Math.PI / 2;
      group.add(rightPauldronTrim);
    }
  }

  // Raised God / Dragon / Terran / Dominion emblem on chest
  const chestEmblem = createGodEmblemMesh(spec, isFemale ? 0.94 : 1.05);
  if (chestEmblem) {
    chestEmblem.position.set(0, 0.07, isFemale ? 0.175 : 0.182);
    group.add(chestEmblem);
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

  const shin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.07, 0.28, 6),
    armorMat,
  );
  shin.position.y = -0.15;
  shin.castShadow = true;
  group.add(shin);

  if (spec.trimColor) {
    const cuffTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.084, 0.032, 6),
      trimMat,
    );
    cuffTrim.position.y = -0.27;
    group.add(cuffTrim);
  }

  const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.24), darkMat);
  boot.position.set(0, -0.34, 0.04);
  boot.castShadow = true;
  group.add(boot);

  const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.03, 0.16), trimMat);
  bootTrim.position.set(0, -0.285, 0.01);
  group.add(bootTrim);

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

  const upper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.074, 0.064, 0.26, 6),
    armorMat,
  );
  upper.position.y = -0.13;
  upper.castShadow = true;
  group.add(upper);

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
  const skinMat = flatMat(skinColor, { metalness: 0.05, roughness: 0.85 });

  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.056, 0.24, 6),
    armorMat,
  );
  forearm.position.y = -0.12;
  forearm.castShadow = true;
  group.add(forearm);

  if (spec.trimColor) {
    const wristTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.03, 6),
      trimMat,
    );
    wristTrim.position.y = -0.22;
    group.add(wristTrim);
  }

  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.095, 0.095), skinMat);
  hand.position.y = -0.28;
  hand.castShadow = true;
  group.add(hand);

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
    metalness: 0.12,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const trimMat = flatMat(spec.trimColor, {
    metalness: 0.28,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  // Iconic OSRS Skillcape shoulder mantle & flared pads
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.16), primaryMat);
  collar.position.set(0, 0.02, -0.04);
  group.add(collar);

  const leftPad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.22), trimMat);
  leftPad.position.set(-0.27, 0.04, 0.0);
  leftPad.rotation.z = 0.18;
  group.add(leftPad);

  const rightPad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.22), trimMat);
  rightPad.position.set(0.27, 0.04, 0.0);
  rightPad.rotation.z = -0.18;
  group.add(rightPad);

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

  // Standard flared Skillcape drape (trapezoidal extruded sheet)
  const drapeShape = new THREE.Shape();
  drapeShape.moveTo(-0.2, 0);
  drapeShape.lineTo(0.2, 0);
  drapeShape.lineTo(0.29, -0.88);
  drapeShape.lineTo(-0.29, -0.88);
  drapeShape.closePath();

  const drapeGeo = new THREE.ExtrudeGeometry(drapeShape, {
    depth: 0.03,
    bevelEnabled: false,
  });
  const drape = new THREE.Mesh(drapeGeo, primaryMat);
  drape.position.set(0, -0.01, -0.1);
  drape.rotation.x = 0.12;
  drape.castShadow = true;
  group.add(drape);

  // Side vertical trim stripes
  const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.88, 0.036), trimMat);
  leftStripe.position.set(-0.215, -0.45, -0.14);
  leftStripe.rotation.x = 0.12;
  leftStripe.rotation.z = -0.1;
  group.add(leftStripe);

  const rightStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.88, 0.036),
    trimMat,
  );
  rightStripe.position.set(0.215, -0.45, -0.14);
  rightStripe.rotation.x = 0.12;
  rightStripe.rotation.z = 0.1;
  group.add(rightStripe);

  // Bottom hem trim
  const bottomTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.055, 0.038), trimMat);
  bottomTrim.position.set(0, -0.87, -0.19);
  bottomTrim.rotation.x = 0.12;
  group.add(bottomTrim);

  // Back Skill Crest
  const crest = createCapeCrestMesh(capeId);
  if (crest) {
    crest.position.set(0, -0.44, -0.165);
    crest.rotation.x = 0.12;
    group.add(crest);
  }

  return { group };
}
