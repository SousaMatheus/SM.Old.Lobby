import * as THREE from 'three';
import { tagInteractable, type WorldMaterialPalette } from './materials';

interface BreathParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  active: boolean;
}

export interface CindermawRig {
  root: THREE.Group;
  dragonGroup: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  tailSegments: THREE.Group[];
  breathCone: THREE.Mesh;
  breathLight: THREE.PointLight;
  update: (elapsedSec: number, deltaSec: number) => void;
  triggerBreathBurst: () => void;
}

/**
 * Builds the Embercrag-style volcanic crag overlook + Cindermaw (Dragon Slayer I Green Dragon).
 * Cindermaw is the SOLE animal/creature in the entire Oakbridge + Lofi Lobby world.
 */
export function buildCindermawLairAndDragon(
  palette: WorldMaterialPalette,
  nodeId: string,
  position: { x: number; y: number; z: number },
): CindermawRig {
  const root = new THREE.Group();
  root.name = 'cindermaw-embercrag-overlook';
  root.position.set(position.x, 0, position.z);

  // 1. Embercrag-style scorched volcanic crag & glowing magma chasm
  const lavaPool = new THREE.Mesh(
    new THREE.CylinderGeometry(7.8, 8.6, 0.35, 12),
    palette.lavaGlow,
  );
  lavaPool.position.set(0, -0.1, 0);
  root.add(lavaPool);

  // Central towering obsidian crag where Cindermaw perches
  const mainCrag = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 5.4, 2.7, 9),
    palette.volcanicRock,
  );
  mainCrag.position.set(0, 1.35, 0);
  mainCrag.castShadow = true;
  mainCrag.receiveShadow = true;
  root.add(mainCrag);

  // Surrounding jagged basalt spires
  const spireSpecs: Array<[number, number, number, number, number]> = [
    [-4.8, 2.1, -3.5, 1.6, 4.4],
    [4.4, 1.8, -4.2, 1.4, 3.8],
    [-5.2, 1.5, 2.8, 1.3, 3.1],
    [5.1, 1.3, 2.2, 1.1, 2.6],
    [-1.6, 1.2, -5.2, 1.5, 3.4],
  ];
  for (const [sx, sy, sz, radius, height] of spireSpecs) {
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 6),
      palette.volcanicRock,
    );
    spire.position.set(sx, sy, sz);
    spire.rotation.y = sx * 0.7;
    spire.castShadow = true;
    spire.receiveShadow = true;
    root.add(spire);
  }

  // Glowing magma veins along the crag base
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const vein = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.25, 2.6),
      palette.lavaGlow,
    );
    vein.position.set(Math.cos(angle) * 4.4, 0.12, Math.sin(angle) * 4.4);
    vein.rotation.y = -angle + Math.PI / 2;
    root.add(vein);
  }

  // Stone/timber overlook safety balustrade along the SE rim so players can safely examine Cindermaw
  const overlookRail = new THREE.Group();
  overlookRail.name = 'cindermaw-overlook-rail';
  for (let i = 0; i < 6; i++) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.2, 0.32),
      palette.castleStoneDark,
    );
    post.position.set(-2.5 + i * 2.1, 0.6, 7.6);
    post.castShadow = true;
    overlookRail.add(post);
  }
  const railBeam = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 0.2, 0.24),
    palette.woodDark,
  );
  railBeam.position.set(2.75, 1.05, 7.6);
  railBeam.castShadow = true;
  overlookRail.add(railBeam);

  // Side overlook rail along the eastern chasm rim
  for (let i = 0; i < 5; i++) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.2, 0.32),
      palette.castleStoneDark,
    );
    post.position.set(7.9, 0.6, 6.2 - i * 2.4);
    post.castShadow = true;
    overlookRail.add(post);
  }
  const eastBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.2, 10.2),
    palette.woodDark,
  );
  eastBeam.position.set(7.9, 1.05, 1.4);
  eastBeam.castShadow = true;
  overlookRail.add(eastBeam);
  root.add(overlookRail);

  // Warm magma underlight illuminating Cindermaw from below
  const magmaLight = new THREE.PointLight(0xff4d1a, 2.4, 16, 1.6);
  magmaLight.position.set(0, 1.6, 2.5);
  root.add(magmaLight);

  // 2. Cindermaw (Green Dragon) articulated procedural low-poly rig
  const dragonGroup = new THREE.Group();
  dragonGroup.name = 'cindermaw-dragon-rig';
  dragonGroup.position.set(0, position.y, 0);
  // Face South-East toward Oakbridge Courtyard & Plaza
  dragonGroup.rotation.y = Math.PI * 0.25;
  root.add(dragonGroup);

  // Torso (faceted emerald scales + tan ribbed belly)
  const chest = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.45, 0),
    palette.cindermawScale,
  );
  chest.scale.set(0.92, 0.86, 1.48);
  chest.position.set(0, 1.35, 0.1);
  chest.castShadow = true;
  dragonGroup.add(chest);

  const belly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.92, 2.35, 7),
    palette.cindermawBelly,
  );
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, 0.85, 0.1);
  dragonGroup.add(belly);

  // Dorsal spine ridges along the back
  for (let i = 0; i < 5; i++) {
    const ridge = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.65, 4),
      palette.cindermawHorn,
    );
    ridge.position.set(0, 2.35 - i * 0.08, 1.05 - i * 0.62);
    ridge.rotation.x = -0.35;
    dragonGroup.add(ridge);
  }

  // Four sturdy clawed dragon legs perched on the crag
  const legPositions: Array<[number, number, boolean]> = [
    [-1.05, 1.05, true],
    [1.05, 1.05, true],
    [-1.15, -1.05, false],
    [1.15, -1.05, false],
  ];
  for (const [lx, lz, isFront] of legPositions) {
    const legGroup = new THREE.Group();
    legGroup.position.set(lx, 0.9, lz);

    const upperLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.05, 0.62),
      palette.cindermawScaleDark,
    );
    upperLeg.position.set(0, -0.35, 0);
    upperLeg.rotation.x = isFront ? -0.18 : 0.2;
    upperLeg.castShadow = true;
    legGroup.add(upperLeg);

    const paw = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.28, 0.82),
      palette.cindermawScale,
    );
    paw.position.set(0, -0.82, 0.16);
    legGroup.add(paw);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.34, 4),
        palette.cindermawHorn,
      );
      claw.rotation.x = Math.PI * 0.45;
      claw.position.set(c * 0.2, -0.86, 0.62);
      legGroup.add(claw);
    }

    dragonGroup.add(legGroup);
  }

  // Articulated Neck & Horned Head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.75, 1.55);
  dragonGroup.add(neckPivot);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.72, 1.85, 7),
    palette.cindermawScale,
  );
  neckMesh.position.set(0, 0.72, 0.45);
  neckMesh.rotation.x = 0.52;
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  const neckBelly = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 1.65, 0.28),
    palette.cindermawBelly,
  );
  neckBelly.position.set(0, 0.58, 0.72);
  neckBelly.rotation.x = 0.52;
  neckPivot.add(neckBelly);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.48, 0.92);
  neckPivot.add(headPivot);

  const skull = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.72, 1.32),
    palette.cindermawScale,
  );
  skull.position.set(0, 0.14, 0.45);
  skull.castShadow = true;
  headPivot.add(skull);

  const snout = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.44, 1.05),
    palette.cindermawScaleDark,
  );
  snout.position.set(0, 0.06, 1.32);
  snout.castShadow = true;
  headPivot.add(snout);

  // Glowing amber-yellow dragon eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      palette.cindermawEye,
    );
    eye.position.set(side * 0.46, 0.26, 0.78);
    headPivot.add(eye);

    // Swept-back curved horns
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.25, 5),
      palette.cindermawHorn,
    );
    horn.position.set(side * 0.46, 0.68, -0.18);
    horn.rotation.x = -0.95;
    horn.rotation.z = side * -0.25;
    headPivot.add(horn);
  }

  // Articulated lower jaw (opens during dragonfire breath)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.16, 0.48);
  headPivot.add(jawPivot);

  const lowerJaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.24, 1.25),
    palette.cindermawBelly,
  );
  lowerJaw.position.set(0, -0.08, 0.65);
  jawPivot.add(lowerJaw);

  // Dragonfire breath cone + point light + green/orange ember particles
  const breathConeMat = new THREE.MeshBasicMaterial({
    color: 0x6dff4f,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const breathCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 5.2, 8, 1, true),
    breathConeMat,
  );
  breathCone.rotation.x = -Math.PI / 2;
  breathCone.position.set(0, -0.02, 4.15);
  headPivot.add(breathCone);

  const breathLight = new THREE.PointLight(0x80ff38, 0, 14, 1.5);
  breathLight.position.set(0, 0.0, 2.4);
  headPivot.add(breathLight);

  const breathParticles: BreathParticle[] = [];
  const breathGeo = new THREE.OctahedronGeometry(0.22, 0);
  const breathGreenMat = new THREE.MeshBasicMaterial({
    color: 0x58ff3a,
    transparent: true,
    opacity: 0.9,
  });
  const breathOrangeMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1c,
    transparent: true,
    opacity: 0.9,
  });
  for (let i = 0; i < 18; i++) {
    const pMesh = new THREE.Mesh(
      breathGeo,
      i % 2 === 0 ? breathGreenMat : breathOrangeMat,
    );
    pMesh.visible = false;
    headPivot.add(pMesh);
    breathParticles.push({
      mesh: pMesh,
      velocity: new THREE.Vector3(),
      age: 0,
      maxAge: 0.65,
      active: false,
    });
  }

  // Articulated Majestic Dragon Wings
  const buildWing = (side: -1 | 1): THREE.Group => {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 1.15, 1.95, 0.55);

    const armBone = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.24, 0.24),
      palette.cindermawScaleDark,
    );
    armBone.position.set(side * 1.3, 0.45, -0.1);
    armBone.rotation.z = side * 0.34;
    armBone.castShadow = true;
    wingPivot.add(armBone);

    const outerBone = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.18, 0.18),
      palette.cindermawScaleDark,
    );
    outerBone.position.set(side * 3.6, 0.42, -0.45);
    outerBone.rotation.z = side * -0.32;
    outerBone.castShadow = true;
    wingPivot.add(outerBone);

    const wingClaw = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.48, 4),
      palette.cindermawHorn,
    );
    wingClaw.position.set(side * 2.52, 0.98, 0.05);
    wingClaw.rotation.x = 0.5;
    wingPivot.add(wingClaw);

    // Triangular faceted wing membrane panels
    const innerMembrane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 2.2),
      palette.cindermawWing,
    );
    innerMembrane.position.set(side * 1.45, -0.1, -0.85);
    innerMembrane.rotation.x = -Math.PI * 0.32;
    innerMembrane.rotation.z = side * 0.22;
    wingPivot.add(innerMembrane);

    const outerMembrane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.4),
      palette.cindermawWing,
    );
    outerMembrane.position.set(side * 3.55, -0.18, -1.25);
    outerMembrane.rotation.x = -Math.PI * 0.3;
    outerMembrane.rotation.z = side * -0.26;
    wingPivot.add(outerMembrane);

    return wingPivot;
  };

  const leftWingPivot = buildWing(-1);
  const rightWingPivot = buildWing(1);
  dragonGroup.add(leftWingPivot, rightWingPivot);

  // Articulated Multi-Segment Swaying Tail
  const tailSegments: THREE.Group[] = [];
  let parentTail: THREE.Object3D = dragonGroup;
  for (let i = 0; i < 4; i++) {
    const segPivot = new THREE.Group();
    segPivot.position.set(0, i === 0 ? 1.15 : 0, i === 0 ? -1.85 : -1.18);
    const radiusTop = Math.max(0.16, 0.55 - i * 0.11);
    const radiusBottom = Math.max(0.24, 0.68 - i * 0.12);
    const segMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, 1.25, 6),
      i % 2 === 0 ? palette.cindermawScale : palette.cindermawScaleDark,
    );
    segMesh.rotation.x = Math.PI / 2;
    segMesh.position.set(0, 0, -0.58);
    segMesh.castShadow = true;
    segPivot.add(segMesh);

    if (i === 3) {
      // Spaded dragon tail tip
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.95, 4),
        palette.cindermawHorn,
      );
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0, 0, -1.35);
      segPivot.add(tip);
    }

    parentTail.add(segPivot);
    tailSegments.push(segPivot);
    parentTail = segPivot;
  }

  // Tag Cindermaw & her crag so players can click/hover/examine Cindermaw (level-83) easily
  tagInteractable(dragonGroup, nodeId);
  tagInteractable(mainCrag, nodeId);

  let forcedBreathTimer = 0;
  let particleCursor = 0;

  const triggerBreathBurst = (): void => {
    forcedBreathTimer = 2.2;
  };

  const update = (elapsedSec: number, deltaSec: number): void => {
    // Periodic dragonfire cycle (breathes for 2.2s every 7.5s, or when triggered)
    if (forcedBreathTimer > 0) {
      forcedBreathTimer = Math.max(0, forcedBreathTimer - deltaSec);
    }
    const cyclePos = elapsedSec % 7.5;
    const isBreathing = forcedBreathTimer > 0 || (cyclePos > 4.6 && cyclePos < 6.8);

    // Majestic wing flapping (slightly faster during dragonfire)
    const flapSpeed = isBreathing ? 4.4 : 2.3;
    const flapAmp = isBreathing ? 0.52 : 0.36;
    const flap = Math.sin(elapsedSec * flapSpeed) * flapAmp;
    leftWingPivot.rotation.z = -0.18 + flap;
    rightWingPivot.rotation.z = 0.18 - flap;
    leftWingPivot.rotation.y = Math.cos(elapsedSec * flapSpeed) * 0.12;
    rightWingPivot.rotation.y = -Math.cos(elapsedSec * flapSpeed) * 0.12;

    // Subtle breathing body heave
    dragonGroup.position.y = position.y + Math.sin(elapsedSec * 2.1) * 0.08;

    // Head turning & neck scanning across Oakbridge
    neckPivot.rotation.y = Math.sin(elapsedSec * 0.65) * 0.32;
    headPivot.rotation.y = Math.sin(elapsedSec * 0.95 + 0.5) * 0.22;
    headPivot.rotation.x = isBreathing
      ? -0.12 + Math.sin(elapsedSec * 14) * 0.03
      : Math.sin(elapsedSec * 1.1) * 0.08;

    // Jaw opens wide during dragonfire
    const targetJaw = isBreathing ? 0.48 : 0.06 + Math.sin(elapsedSec * 2.2) * 0.04;
    jawPivot.rotation.x +=
      (targetJaw - jawPivot.rotation.x) * Math.min(1, deltaSec * 10);

    // Tail swaying smoothly
    for (let i = 0; i < tailSegments.length; i++) {
      tailSegments[i].rotation.y =
        Math.sin(elapsedSec * 1.8 - i * 0.65) * (0.18 + i * 0.05);
      tailSegments[i].rotation.x = Math.cos(elapsedSec * 1.4 - i * 0.5) * 0.06;
    }

    // Dragonfire cone & light
    if (isBreathing) {
      const flicker = 0.72 + Math.sin(elapsedSec * 36) * 0.22;
      breathConeMat.opacity = 0.42 * flicker;
      breathCone.scale.set(
        0.88 + Math.sin(elapsedSec * 28) * 0.14,
        1.0,
        0.92 + Math.cos(elapsedSec * 24) * 0.15,
      );
      breathLight.intensity = 3.8 * flicker;

      // Spawn a breath particle each frame
      const p = breathParticles[particleCursor % breathParticles.length];
      particleCursor += 1;
      if (!p.active || p.age > p.maxAge * 0.65) {
        p.active = true;
        p.age = 0;
        p.maxAge = 0.45 + ((particleCursor * 37) % 10) * 0.03;
        p.mesh.visible = true;
        p.mesh.position.set((((particleCursor * 19) % 10) - 5) * 0.04, -0.06, 1.75);
        p.velocity.set(
          (((particleCursor * 29) % 10) - 5) * 0.35,
          (((particleCursor * 13) % 10) - 4) * 0.25,
          7.5 + ((particleCursor * 7) % 5) * 0.6,
        );
      }
    } else {
      breathConeMat.opacity = Math.max(0, breathConeMat.opacity - deltaSec * 2.5);
      breathLight.intensity = Math.max(0, breathLight.intensity - deltaSec * 12);
    }

    // Advance active dragonfire particles
    for (const p of breathParticles) {
      if (!p.active) continue;
      p.age += deltaSec;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.velocity, deltaSec);
      const t = p.age / p.maxAge;
      const scale = 0.75 + t * 1.4;
      p.mesh.scale.setScalar(scale);
      p.mesh.rotation.x += deltaSec * 5;
      p.mesh.rotation.y += deltaSec * 4;
    }

    // Subtle magma pulse
    magmaLight.intensity = 2.2 + Math.sin(elapsedSec * 3.1) * 0.35;
  };

  return {
    root,
    dragonGroup,
    leftWingPivot,
    rightWingPivot,
    neckPivot,
    headPivot,
    jawPivot,
    tailSegments,
    breathCone,
    breathLight,
    update,
    triggerBreathBurst,
  };
}
