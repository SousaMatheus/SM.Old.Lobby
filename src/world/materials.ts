import * as THREE from 'three';

/**
 * Shared procedural non-pixelated OSRS low-poly material palette.
 * Strictly zero external textures or copyrighted assets.
 */
export interface WorldMaterialPalette {
  grassLight: THREE.MeshStandardMaterial;
  grassDark: THREE.MeshStandardMaterial;
  dirtPath: THREE.MeshStandardMaterial;
  cobblestone: THREE.MeshStandardMaterial;
  castleStone: THREE.MeshStandardMaterial;
  castleStoneDark: THREE.MeshStandardMaterial;
  castleRoofBlue: THREE.MeshStandardMaterial;
  bannerBlue: THREE.MeshStandardMaterial;
  bannerGold: THREE.MeshStandardMaterial;
  woodWarm: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  ironDark: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  waterLum: THREE.MeshStandardMaterial;
  waterRipple: THREE.MeshBasicMaterial;
  yewBark: THREE.MeshStandardMaterial;
  yewLeavesDark: THREE.MeshStandardMaterial;
  yewLeavesLight: THREE.MeshStandardMaterial;
  runiteRock: THREE.MeshStandardMaterial;
  runiteVein: THREE.MeshStandardMaterial;
  volcanicRock: THREE.MeshStandardMaterial;
  lavaGlow: THREE.MeshStandardMaterial;
  emberGlow: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshBasicMaterial;
  flameInner: THREE.MeshBasicMaterial;
  cindermawScale: THREE.MeshStandardMaterial;
  cindermawScaleDark: THREE.MeshStandardMaterial;
  cindermawBelly: THREE.MeshStandardMaterial;
  cindermawWing: THREE.MeshStandardMaterial;
  cindermawHorn: THREE.MeshStandardMaterial;
  cindermawEye: THREE.MeshBasicMaterial;
  noteParticle: THREE.MeshBasicMaterial;
}

export function createWorldMaterialPalette(): WorldMaterialPalette {
  return {
    grassLight: new THREE.MeshStandardMaterial({
      color: 0x5c8f3b,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    }),
    grassDark: new THREE.MeshStandardMaterial({
      color: 0x45742c,
      roughness: 0.95,
      metalness: 0.02,
      flatShading: true,
    }),
    dirtPath: new THREE.MeshStandardMaterial({
      color: 0x9b7e53,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    }),
    cobblestone: new THREE.MeshStandardMaterial({
      color: 0x8d8f8b,
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    }),
    castleStone: new THREE.MeshStandardMaterial({
      color: 0x9ba0a3,
      roughness: 0.85,
      metalness: 0.06,
      flatShading: true,
    }),
    castleStoneDark: new THREE.MeshStandardMaterial({
      color: 0x676d72,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    }),
    castleRoofBlue: new THREE.MeshStandardMaterial({
      color: 0x2d4f7c,
      roughness: 0.65,
      metalness: 0.12,
      flatShading: true,
    }),
    bannerBlue: new THREE.MeshStandardMaterial({
      color: 0x1d4f91,
      roughness: 0.75,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
    bannerGold: new THREE.MeshStandardMaterial({
      color: 0xe6b83a,
      roughness: 0.45,
      metalness: 0.35,
      flatShading: true,
    }),
    woodWarm: new THREE.MeshStandardMaterial({
      color: 0x7a502c,
      roughness: 0.84,
      metalness: 0.03,
      flatShading: true,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0x4d3119,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      color: 0x33373b,
      roughness: 0.5,
      metalness: 0.65,
      flatShading: true,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffd27d,
      emissive: 0xffa62b,
      emissiveIntensity: 1.4,
      roughness: 0.3,
      flatShading: true,
    }),
    waterLum: new THREE.MeshStandardMaterial({
      color: 0x247ba0,
      emissive: 0x0a2e42,
      emissiveIntensity: 0.25,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9,
      flatShading: true,
    }),
    waterRipple: new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
    yewBark: new THREE.MeshStandardMaterial({
      color: 0x463020,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    }),
    yewLeavesDark: new THREE.MeshStandardMaterial({
      color: 0x3a5a26,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    }),
    yewLeavesLight: new THREE.MeshStandardMaterial({
      color: 0x567b31,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    }),
    runiteRock: new THREE.MeshStandardMaterial({
      color: 0x3f464d,
      roughness: 0.86,
      metalness: 0.12,
      flatShading: true,
    }),
    runiteVein: new THREE.MeshStandardMaterial({
      color: 0x4fd4e0,
      emissive: 0x1ca3b5,
      emissiveIntensity: 0.95,
      roughness: 0.3,
      metalness: 0.45,
      flatShading: true,
    }),
    volcanicRock: new THREE.MeshStandardMaterial({
      color: 0x2b2629,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    }),
    lavaGlow: new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff3b00,
      emissiveIntensity: 1.6,
      roughness: 0.35,
      flatShading: true,
    }),
    emberGlow: new THREE.MeshStandardMaterial({
      color: 0xff6a1a,
      emissive: 0xff4500,
      emissiveIntensity: 1.4,
      roughness: 0.4,
      flatShading: true,
    }),
    flameOuter: new THREE.MeshBasicMaterial({
      color: 0xff6b12,
      transparent: true,
      opacity: 0.9,
    }),
    flameInner: new THREE.MeshBasicMaterial({
      color: 0xffe45e,
      transparent: true,
      opacity: 0.95,
    }),
    cindermawScale: new THREE.MeshStandardMaterial({
      color: 0x2f8a3c,
      roughness: 0.55,
      metalness: 0.14,
      flatShading: true,
    }),
    cindermawScaleDark: new THREE.MeshStandardMaterial({
      color: 0x1d5e27,
      roughness: 0.62,
      metalness: 0.12,
      flatShading: true,
    }),
    cindermawBelly: new THREE.MeshStandardMaterial({
      color: 0xc9b47a,
      roughness: 0.72,
      metalness: 0.05,
      flatShading: true,
    }),
    cindermawWing: new THREE.MeshStandardMaterial({
      color: 0x236b32,
      roughness: 0.65,
      metalness: 0.08,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
    cindermawHorn: new THREE.MeshStandardMaterial({
      color: 0xded3b2,
      roughness: 0.5,
      metalness: 0.1,
      flatShading: true,
    }),
    cindermawEye: new THREE.MeshBasicMaterial({
      color: 0xffdf33,
    }),
    noteParticle: new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.85,
    }),
  };
}

export function tagInteractable(object: THREE.Object3D, nodeId: string): void {
  object.userData.nodeId = nodeId;
  object.traverse((child) => {
    child.userData.nodeId = nodeId;
  });
}

export function disposeMaterialPalette(palette: WorldMaterialPalette): void {
  for (const material of Object.values(palette)) {
    material.dispose();
  }
}
