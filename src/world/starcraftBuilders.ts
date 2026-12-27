import * as THREE from 'three';
import {
  createHelmMesh,
  createKiteshieldMesh,
  createTorsoArmorMesh,
} from '../character/equipment';
import { createGlowSprite } from './glowTexture';
import type { WorldMaterialPalette } from './materials';

export interface StarCraftLandmarkHandle {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
}

/**
 * Builds a Protoss Pylon with floating crystalline core, golden Khalai prongs,
 * orbiting energy motes, and a translucent pulsing cyan Power Field ring.
 */
export function buildProtossPylon(
  palette: WorldMaterialPalette,
  pos: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'protoss-pylon';
  group.position.set(pos.x, pos.y, pos.z);

  // Octagonal stone-and-gold Khalai plinth
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.35, 0.42, 8),
    palette.castleStoneDark,
  );
  plinth.position.y = 0.21;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const goldRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.16, 8),
    palette.pylonGold,
  );
  goldRing.position.y = 0.46;
  group.add(goldRing);

  // Three curved golden framing prongs
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const prongGroup = new THREE.Group();
    prongGroup.rotation.y = angle;

    const lowerProng = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.25, 0.34),
      palette.pylonGold,
    );
    lowerProng.position.set(0.68, 1.0, 0);
    lowerProng.rotation.z = -0.24;
    lowerProng.castShadow = true;
    prongGroup.add(lowerProng);

    const upperProng = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.3, 0.24),
      palette.pylonGold,
    );
    upperProng.position.set(0.66, 2.15, 0);
    upperProng.rotation.z = 0.28;
    upperProng.castShadow = true;
    prongGroup.add(upperProng);

    const finTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.52, 4),
      palette.pylonGold,
    );
    finTip.position.set(0.45, 2.95, 0);
    finTip.rotation.z = 0.36;
    prongGroup.add(finTip);

    group.add(prongGroup);
  }

  // Floating rotating cyan khaydarin crystal core
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.62, 0),
    palette.pylonCrystal,
  );
  core.scale.set(0.8, 1.85, 0.8);
  core.position.y = 1.9;
  core.castShadow = true;
  group.add(core);

  const upperShard = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    palette.pylonCrystal,
  );
  upperShard.scale.set(0.7, 1.5, 0.7);
  upperShard.position.y = 3.2;
  group.add(upperShard);

  // Pulsing ground Power Field ring (radius 3.4)
  const powerField = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 3.4, 28),
    palette.pylonPowerField,
  );
  powerField.rotation.x = -Math.PI / 2;
  powerField.position.y = 0.04;
  group.add(powerField);

  const outerRim = new THREE.Mesh(
    new THREE.RingGeometry(3.25, 3.42, 28),
    palette.pylonCrystal,
  );
  outerRim.rotation.x = -Math.PI / 2;
  outerRim.position.y = 0.045;
  group.add(outerRim);

  // Orbiting cyan psionic motes
  const motes: Array<{ mesh: THREE.Mesh; phase: number; radius: number }> = [];
  for (let i = 0; i < 4; i++) {
    const mote = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      palette.pylonCrystal,
    );
    group.add(mote);
    motes.push({
      mesh: mote,
      phase: (i / 4) * Math.PI * 2,
      radius: 1.05 + (i % 2) * 0.28,
    });
  }

  const pylonGlow = createGlowSprite(0x38bdf8, 3.2, 0.42);
  pylonGlow.position.set(0, 2.05, 0);
  group.add(pylonGlow);

  const pylonLight = new THREE.PointLight(0x38bdf8, 1.65, 11, 1.6);
  pylonLight.position.set(0, 2.2, 0);
  group.add(pylonLight);

  return {
    group,
    update: (elapsedSec: number) => {
      core.position.y = 1.9 + Math.sin(elapsedSec * 2.1) * 0.14;
      core.rotation.y = elapsedSec * 1.15;
      upperShard.position.y = 3.25 + Math.cos(elapsedSec * 2.5) * 0.1;
      upperShard.rotation.y = -elapsedSec * 1.6;
      const pulse = 0.96 + Math.sin(elapsedSec * 2.8) * 0.04;
      powerField.scale.set(pulse, pulse, 1);
      palette.pylonPowerField.opacity = 0.16 + Math.sin(elapsedSec * 2.4) * 0.06;
      pylonLight.intensity = 1.45 + Math.sin(elapsedSec * 2.6) * 0.25;
      (pylonGlow.material as THREE.SpriteMaterial).opacity =
        0.34 + Math.sin(elapsedSec * 2.6) * 0.09;
      for (const mote of motes) {
        const a = elapsedSec * 1.35 + mote.phase;
        mote.mesh.position.set(
          Math.cos(a) * mote.radius,
          1.45 + Math.sin(elapsedSec * 2.2 + mote.phase) * 0.45,
          Math.sin(a) * mote.radius,
        );
        mote.mesh.rotation.y = a * 2;
      }
    },
  };
}

/**
 * Builds a StarCraft II Vespene Geyser with basalt vent mound, emerald pool,
 * and 6 rising translucent green gas puffs.
 */
export function buildVespeneGeyser(
  palette: WorldMaterialPalette,
  pos: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'vespene-geyser';
  group.position.set(pos.x, pos.y, pos.z);

  // Dark basalt vent rim segments
  const baseMound = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.78, 0.58, 9),
    palette.volcanicRock,
  );
  baseMound.position.y = 0.28;
  baseMound.castShadow = true;
  baseMound.receiveShadow = true;
  group.add(baseMound);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.25;
    const ridge = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.45 + (i % 2) * 0.16, 0),
      palette.volcanicRock,
    );
    ridge.position.set(Math.cos(angle) * 1.15, 0.52, Math.sin(angle) * 1.15);
    ridge.scale.y = 0.85;
    ridge.castShadow = true;
    group.add(ridge);
  }

  // Luminous emerald pool
  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.18, 9),
    palette.vespenePool,
  );
  pool.position.y = 0.54;
  group.add(pool);

  // Rising gas puffs
  const puffs: Array<{
    mesh: THREE.Mesh;
    phase: number;
    offsetX: number;
    offsetZ: number;
  }> = [];
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      palette.vespeneMist,
    );
    group.add(puff);
    puffs.push({
      mesh: puff,
      phase: i / 6,
      offsetX: Math.cos(i * 1.3) * 0.35,
      offsetZ: Math.sin(i * 1.3) * 0.35,
    });
  }

  const geyserLight = new THREE.PointLight(0x10b981, 1.35, 9, 1.6);
  geyserLight.position.set(0, 1.2, 0);
  group.add(geyserLight);

  return {
    group,
    update: (elapsedSec: number) => {
      for (const puff of puffs) {
        const cycle = (((elapsedSec * 0.42 + puff.phase) % 1) + 1) % 1;
        puff.mesh.position.set(
          puff.offsetX + Math.sin(elapsedSec * 1.6 + puff.phase * 6) * 0.2,
          0.65 + cycle * 2.8,
          puff.offsetZ + Math.cos(elapsedSec * 1.4 + puff.phase * 5) * 0.2,
        );
        const s = 0.45 + Math.sin(cycle * Math.PI) * 1.25;
        puff.mesh.scale.setScalar(s);
        puff.mesh.rotation.y = elapsedSec * 0.8 + puff.phase * 4;
      }
      geyserLight.intensity = 1.2 + Math.sin(elapsedSec * 3.1) * 0.2;
    },
  };
}

/**
 * Builds a peaceful Terran Marine Guard standing watch outside the Bunker Outpost,
 * reusing the player's CMC-300 dome helmet, armored torso, pauldrons, and shield.
 */
function buildTerranMarineGuard(palette: WorldMaterialPalette): THREE.Group {
  const marine = new THREE.Group();
  marine.name = 'terran-marine-guard';

  const torso = createTorsoArmorMesh('terran_marine');
  torso.position.y = 0.96;
  marine.add(torso);

  const helm = createHelmMesh('terran_marine');
  helm.position.y = 1.56;
  marine.add(helm);

  const shield = createKiteshieldMesh('terran_marine');
  shield.position.set(-0.46, 0.98, 0.14);
  shield.rotation.y = -0.35;
  marine.add(shield);

  // Heavy armored boots & legs
  for (const lx of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.62, 0.28),
      palette.terranBlue,
    );
    leg.position.set(lx, 0.36, 0);
    leg.castShadow = true;
    marine.add(leg);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 0.38),
      palette.terranSteel,
    );
    boot.position.set(lx, 0.09, 0.05);
    boot.castShadow = true;
    marine.add(boot);
  }

  // Stylized Terran shoulder/arm silhouette + peaceful standing baton/beacon rifle
  const rightArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.56, 0.24),
    palette.terranBlue,
  );
  rightArm.position.set(0.42, 1.0, 0.08);
  rightArm.rotation.x = -0.35;
  rightArm.castShadow = true;
  marine.add(rightArm);

  const rifleBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.22, 0.85),
    palette.ironDark,
  );
  rifleBody.position.set(0.46, 0.96, 0.38);
  rifleBody.rotation.x = 0.48;
  rifleBody.castShadow = true;
  marine.add(rifleBody);

  const rifleRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.62),
    palette.terranSteel,
  );
  rifleRail.position.set(0.46, 1.07, 0.44);
  rifleRail.rotation.x = 0.48;
  marine.add(rifleRail);

  const beaconTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 6, 5),
    palette.pylonCrystal,
  );
  beaconTip.position.set(0.46, 0.86, 0.78);
  marine.add(beaconTip);

  marine.scale.setScalar(1.08);
  return marine;
}

/**
 * Builds the Terran Bunker Outpost on the east bank: octagonal armored bunker,
 * amber firing slits, hazard trim, slowly rotating radar dish, sandbags, floodlight beacon,
 * fluttering Terran banner, and a peaceful standing Terran Marine Guard.
 */
export function buildTerranBunkerOutpost(
  palette: WorldMaterialPalette,
  pos: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'terran-bunker-outpost';
  group.position.set(pos.x, pos.y, pos.z);
  group.rotation.y = -Math.PI * 0.68;

  // Heavy concrete & steel octagonal pad
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.35, 0.36, 8),
    palette.castleStoneDark,
  );
  pad.position.y = 0.18;
  pad.castShadow = true;
  pad.receiveShadow = true;
  group.add(pad);

  // Main sloped Terran Bunker hull
  const hull = new THREE.Mesh(
    new THREE.CylinderGeometry(1.52, 1.98, 1.55, 8),
    palette.terranSteel,
  );
  hull.position.y = 1.08;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Terran Dominion blue armor band + hazard yellow stripes
  const armorCap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38, 1.56, 0.38, 8),
    palette.terranBlue,
  );
  armorCap.position.y = 1.96;
  armorCap.castShadow = true;
  group.add(armorCap);

  const hazardBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.94, 2.02, 0.18, 8),
    palette.terranHazardYellow,
  );
  hazardBand.position.y = 0.42;
  group.add(hazardBand);

  // Amber glowing visor / observation slits around the bunker
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const slit = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.22, 0.16),
      palette.terranGlowAmber,
    );
    slit.position.set(Math.sin(angle) * 1.66, 1.32, Math.cos(angle) * 1.66);
    slit.rotation.y = angle;
    group.add(slit);
  }

  // Steel buttress ribs
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 1.52, 0.48),
      palette.ironDark,
    );
    rib.position.set(Math.sin(angle) * 1.66, 1.05, Math.cos(angle) * 1.66);
    rib.rotation.y = angle;
    rib.rotation.x = 0.14;
    rib.castShadow = true;
    group.add(rib);
  }

  // Rotating roof radar dish
  const radarPivot = new THREE.Group();
  radarPivot.position.set(0.32, 2.2, -0.2);
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.9, 6),
    palette.ironDark,
  );
  mast.position.y = 0.45;
  radarPivot.add(mast);

  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 0.34, 8, 1, true),
    palette.terranSteel,
  );
  dish.position.set(0, 0.95, 0.16);
  dish.rotation.x = -Math.PI * 0.38;
  radarPivot.add(dish);

  const dishCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 6, 5),
    palette.pylonCrystal,
  );
  dishCore.position.set(0, 1.05, 0.34);
  radarPivot.add(dishCore);
  group.add(radarPivot);

  // Floodlight beacon
  const beaconMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    palette.terranGlowAmber,
  );
  beaconMesh.position.set(-0.78, 2.42, 0.45);
  group.add(beaconMesh);

  // Fluttering Terran outpost banner
  const flagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6),
    palette.ironDark,
  );
  flagPole.position.set(-1.1, 2.9, -0.75);
  group.add(flagPole);

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.68, 3, 1),
    palette.terranBlue,
  );
  banner.position.set(-0.42, 3.65, -0.75);
  group.add(banner);

  const bannerTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.12, 0.04),
    palette.terranHazardYellow,
  );
  bannerTrim.position.set(-0.42, 3.31, -0.75);
  group.add(bannerTrim);

  // Sandbag perimeter cluster
  for (let i = 0; i < 6; i++) {
    const angle = -0.8 + i * 0.34;
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.24, 0.34),
      palette.dirtPath,
    );
    bag.position.set(Math.sin(angle) * 2.22, 0.14, Math.cos(angle) * 2.22);
    bag.rotation.y = angle;
    bag.castShadow = true;
    group.add(bag);
  }

  // Peaceful Terran Marine Guard standing watch out front
  const marineGuard = buildTerranMarineGuard(palette);
  marineGuard.position.set(1.25, 0, 1.98);
  marineGuard.rotation.y = 0.2;
  group.add(marineGuard);

  return {
    group,
    update: (elapsedSec: number) => {
      radarPivot.rotation.y = elapsedSec * 0.72;
      banner.rotation.y = Math.sin(elapsedSec * 2.9) * 0.22;
      bannerTrim.rotation.y = Math.sin(elapsedSec * 2.9) * 0.22;
      beaconMesh.rotation.y = elapsedSec * 1.8;
      // Gentle idle breathing motion for the Marine Guard
      marineGuard.position.y = Math.sin(elapsedSec * 1.7) * 0.02;
    },
  };
}

/**
 * Builds a Terran Supply Depot with lowered beveled steel roof, hazard corners,
 * pulsing cyan LEDs, and neatly stacked supply boxes.
 */
export function buildTerranSupplyDepot(
  palette: WorldMaterialPalette,
  pos: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'terran-supply-depot';
  group.position.set(pos.x, pos.y, pos.z);
  group.rotation.y = 0.22;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 0.42, 2.35),
    palette.terranSteel,
  );
  base.position.y = 0.21;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(2.25, 0.72, 1.88),
    palette.terranSteel,
  );
  upper.position.y = 0.72;
  upper.castShadow = true;
  upper.receiveShadow = true;
  group.add(upper);

  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.22, 1.4),
    palette.terranBlue,
  );
  roofCap.position.y = 1.15;
  roofCap.castShadow = true;
  group.add(roofCap);

  // Hazard yellow corner bumpers
  for (const cx of [-1.22, 1.22]) {
    for (const cz of [-1.02, 1.02]) {
      const bumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.48, 0.42),
        palette.terranHazardYellow,
      );
      bumper.position.set(cx, 0.25, cz);
      bumper.castShadow = true;
      group.add(bumper);
    }
  }

  // Pulsing cyan LED strips
  const leds: THREE.Mesh[] = [];
  for (const sideZ of [-0.96, 0.96]) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.1, 0.08),
      palette.pylonCrystal,
    );
    led.position.set(0, 0.76, sideZ);
    group.add(led);
    leds.push(led);
  }

  // Adjacent Terran supply boxes
  const boxA = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.52, 0.58),
    palette.terranBlue,
  );
  boxA.position.set(-1.15, 0.26, 1.45);
  boxA.rotation.y = 0.18;
  boxA.castShadow = true;
  group.add(boxA);

  const boxB = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.44, 0.52),
    palette.terranHazardYellow,
  );
  boxB.position.set(-0.55, 0.22, 1.56);
  boxB.rotation.y = -0.25;
  boxB.castShadow = true;
  group.add(boxB);

  return {
    group,
    update: (elapsedSec: number) => {
      const scaleX = 0.92 + Math.sin(elapsedSec * 3.0) * 0.08;
      for (const led of leds) {
        led.scale.x = scaleX;
      }
    },
  };
}

/**
 * Builds the Mar Sara Cantina Jukebox Bar (replacing the plain wooden radio booth)
 * blending warm oak tavern timbers with Terran steel awning, string lights, barrels,
 * amber jukebox, equalizer bars, and rising musical note crystals.
 */
export function buildMarSaraCantinaBooth(
  palette: WorldMaterialPalette,
  pos: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'mar-sara-cantina-booth';
  group.position.set(pos.x, pos.y, pos.z);

  // Timber & steel hybrid bar counter
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 1.15, 2.2),
    palette.woodWarm,
  );
  counter.position.y = 0.58;
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  const counterTrim = new THREE.Mesh(
    new THREE.BoxGeometry(2.74, 0.16, 2.28),
    palette.terranSteel,
  );
  counterTrim.position.y = 1.16;
  group.add(counterTrim);

  // Corner posts + pitched steel-and-blue awning roof
  for (const px of [-1.16, 1.16]) {
    for (const pz of [-0.95, 0.95]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 2.65, 0.18),
        palette.ironDark,
      );
      pillar.position.set(px, 1.38, pz);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }

  const roofMain = new THREE.Mesh(
    new THREE.ConeGeometry(2.25, 1.18, 4),
    palette.terranBlue,
  );
  roofMain.rotation.y = Math.PI / 4;
  roofMain.position.y = 3.28;
  roofMain.castShadow = true;
  group.add(roofMain);

  const roofSignBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.34, 0.18),
    palette.terranHazardYellow,
  );
  roofSignBar.position.set(0, 2.72, 1.05);
  group.add(roofSignBar);

  // Retro Mar Sara glowing amber jukebox + vinyl deck
  const jukebox = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 1.08, 0.62),
    palette.ironDark,
  );
  jukebox.position.set(-0.56, 1.72, -0.2);
  jukebox.castShadow = true;
  group.add(jukebox);

  const jukeboxArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.44, 0.62, 10, 1, false, 0, Math.PI),
    palette.terranGlowAmber,
  );
  jukeboxArch.rotation.x = Math.PI / 2;
  jukeboxArch.rotation.z = Math.PI / 2;
  jukeboxArch.position.set(-0.56, 2.24, -0.2);
  group.add(jukeboxArch);

  // Brass acoustic speaker horn
  const horn = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.82, 8, 1, true),
    palette.bannerGold,
  );
  horn.position.set(0.58, 1.74, 0.08);
  horn.rotation.z = -0.62;
  group.add(horn);

  // Cozy oak tavern barrel beside the counter
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 0.72, 8),
    palette.woodDark,
  );
  barrel.position.set(0.95, 0.36, 1.18);
  barrel.castShadow = true;
  group.add(barrel);

  // Overhead warm string lights along front eave
  for (let i = 0; i < 5; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 6, 5),
      palette.lanternGlow,
    );
    bulb.position.set(-0.96 + i * 0.48, 2.52, 1.06);
    group.add(bulb);
  }

  // Pulsing lofi equalizer bars on front fascia
  const equalizerBars: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < 5; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.42, 0.14),
      i % 2 === 0 ? palette.terranGlowAmber : palette.pylonCrystal,
    );
    bar.position.set(-0.7 + i * 0.35, 1.44, 1.08);
    group.add(bar);
    equalizerBars.push({ mesh: bar, phase: i * 0.9 });
  }

  // Floating musical note particles rising above the cantina
  const noteParticles: Array<{
    mesh: THREE.Mesh;
    phase: number;
    origin: THREE.Vector3;
  }> = [];
  for (let i = 0; i < 6; i++) {
    const note = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      palette.noteParticle,
    );
    const origin = new THREE.Vector3(
      Math.cos(i * 1.1) * 0.85,
      2.35,
      Math.sin(i * 1.1) * 0.85,
    );
    note.position.copy(origin);
    group.add(note);
    noteParticles.push({ mesh: note, phase: i * 1.05, origin });
  }

  const boothLight = new THREE.PointLight(0xffbe66, 1.85, 11, 1.6);
  boothLight.position.set(0, 2.35, 0.75);
  group.add(boothLight);

  return {
    group,
    update: (elapsedSec: number) => {
      for (const eq of equalizerBars) {
        eq.mesh.scale.y = 0.38 + Math.abs(Math.sin(elapsedSec * 4.4 + eq.phase)) * 1.18;
      }
      for (const n of noteParticles) {
        const cycle = (((elapsedSec * 0.48 + n.phase) % 1) + 1) % 1;
        n.mesh.position.set(
          n.origin.x + Math.sin(elapsedSec * 2.0 + n.phase) * 0.32,
          n.origin.y + cycle * 2.5,
          n.origin.z + Math.cos(elapsedSec * 1.7 + n.phase) * 0.32,
        );
        n.mesh.rotation.y = elapsedSec * 2.4 + n.phase;
        n.mesh.scale.setScalar(Math.sin(cycle * Math.PI) * 1.05 + 0.15);
      }
    },
  };
}

/**
 * Builds a hovering Protoss Probe gracefully orbiting the Pylon and Mineral Field.
 */
export function buildHoveringProbe(
  palette: WorldMaterialPalette,
  center: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'hovering-probe';

  const probe = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    palette.pylonGold,
  );
  shell.scale.set(0.95, 0.78, 1.25);
  shell.castShadow = true;
  probe.add(shell);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 7, 6),
    palette.pylonCrystal,
  );
  eye.position.set(0, 0.04, 0.42);
  probe.add(eye);

  const stabilizer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.24, 0.42, 6),
    palette.pylonCrystal,
  );
  stabilizer.rotation.x = Math.PI / 2;
  stabilizer.position.set(0, -0.05, -0.48);
  probe.add(stabilizer);

  group.add(probe);

  return {
    group,
    update: (elapsedSec: number) => {
      const orbitAngle = elapsedSec * 0.42;
      const rx = center.x + Math.cos(orbitAngle) * 3.1;
      const rz = center.z + Math.sin(orbitAngle) * 2.8;
      const ry = center.y + 1.45 + Math.sin(elapsedSec * 2.6) * 0.18;
      probe.position.set(rx, ry, rz);
      probe.rotation.y = -orbitAngle;
    },
  };
}

/**
 * Builds a hovering Terran SCV hovering near the Supply Depot with yellow hull,
 * thruster glow, utility arms, and periodic welding spark pulse.
 */
export function buildHoveringScv(
  palette: WorldMaterialPalette,
  center: { x: number; y: number; z: number },
): StarCraftLandmarkHandle {
  const group = new THREE.Group();
  group.name = 'hovering-scv';

  const scv = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.62, 0.72),
    palette.scvYellow,
  );
  hull.castShadow = true;
  scv.add(hull);

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.34, 0.3),
    palette.pylonCrystal,
  );
  canopy.position.set(0, 0.08, 0.34);
  scv.add(canopy);

  // Utility arms
  for (const ax of [-0.46, 0.46]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.56),
      palette.terranSteel,
    );
    arm.position.set(ax, -0.08, 0.42);
    scv.add(arm);
  }

  // Rear thruster glow
  const thruster = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.45, 6),
    palette.terranGlowAmber,
  );
  thruster.rotation.x = Math.PI;
  thruster.position.set(0, -0.45, -0.1);
  scv.add(thruster);

  // Welding spark node
  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.12, 0),
    palette.flameInner,
  );
  spark.position.set(0.46, -0.08, 0.74);
  scv.add(spark);

  group.add(scv);

  return {
    group,
    update: (elapsedSec: number) => {
      const orbitAngle = elapsedSec * 0.32 + 1.1;
      scv.position.set(
        center.x + Math.cos(orbitAngle) * 2.25,
        center.y + 0.92 + Math.sin(elapsedSec * 3.2) * 0.12,
        center.z + Math.sin(orbitAngle) * 1.9,
      );
      scv.rotation.y = -orbitAngle + Math.PI / 2;
      const sparkOn = Math.sin(elapsedSec * 9.5) > 0.35;
      spark.visible = sparkOn;
      spark.scale.setScalar(
        sparkOn ? 0.65 + Math.abs(Math.sin(elapsedSec * 22)) * 0.95 : 0.01,
      );
      thruster.scale.y = 0.78 + Math.sin(elapsedSec * 16) * 0.25;
    },
  };
}
