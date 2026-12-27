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
  waterShader: THREE.ShaderMaterial;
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
  pylonGold: THREE.MeshStandardMaterial;
  pylonCrystal: THREE.MeshStandardMaterial;
  pylonPowerField: THREE.MeshBasicMaterial;
  mineralBlue: THREE.MeshStandardMaterial;
  mineralGold: THREE.MeshStandardMaterial;
  vespenePool: THREE.MeshStandardMaterial;
  vespeneMist: THREE.MeshBasicMaterial;
  terranSteel: THREE.MeshStandardMaterial;
  terranBlue: THREE.MeshStandardMaterial;
  terranHazardYellow: THREE.MeshStandardMaterial;
  terranGlowAmber: THREE.MeshStandardMaterial;
  scvYellow: THREE.MeshStandardMaterial;
  windowWarmGlow: THREE.MeshStandardMaterial;
  flowerRed: THREE.MeshStandardMaterial;
  flowerYellow: THREE.MeshStandardMaterial;
  flowerBlue: THREE.MeshStandardMaterial;
  // Tiered tree materials
  normalBark: THREE.MeshStandardMaterial;
  normalLeaves: THREE.MeshStandardMaterial;
  oakBark: THREE.MeshStandardMaterial;
  oakLeaves: THREE.MeshStandardMaterial;
  willowBark: THREE.MeshStandardMaterial;
  willowLeaves: THREE.MeshStandardMaterial;
  magicBark: THREE.MeshStandardMaterial;
  magicLeaves: THREE.MeshStandardMaterial;
  magicSparkle: THREE.MeshStandardMaterial;
  redwoodBark: THREE.MeshStandardMaterial;
  redwoodLeaves: THREE.MeshStandardMaterial;
  // Tiered mining rock vein materials
  copperVein: THREE.MeshStandardMaterial;
  ironVein: THREE.MeshStandardMaterial;
  coalVein: THREE.MeshStandardMaterial;
  mithrilVein: THREE.MeshStandardMaterial;
  adamantiteVein: THREE.MeshStandardMaterial;
  // Colored campfire flames
  flameMagicOuter: THREE.MeshBasicMaterial;
  flameMagicInner: THREE.MeshBasicMaterial;
  flameRedwoodOuter: THREE.MeshBasicMaterial;
  flameRedwoodInner: THREE.MeshBasicMaterial;
  // Fishing spot tier accents
  waterRippleSilver: THREE.MeshBasicMaterial;
  waterRippleDeep: THREE.MeshBasicMaterial;
  waterRippleAngler: THREE.MeshBasicMaterial;
  // Merchant stall
  merchantAwningCream: THREE.MeshStandardMaterial;
  merchantAwningAmber: THREE.MeshStandardMaterial;
  merchantTunic: THREE.MeshStandardMaterial;
}

export function createWorldMaterialPalette(): WorldMaterialPalette {
  return {
    grassLight: new THREE.MeshStandardMaterial({
      color: 0x6ba144,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    }),
    grassDark: new THREE.MeshStandardMaterial({
      color: 0x4c8031,
      roughness: 0.94,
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
      color: 0x2998b5,
      emissive: 0x0b3a50,
      emissiveIntensity: 0.3,
      roughness: 0.22,
      metalness: 0.18,
      transparent: true,
      opacity: 0.9,
      flatShading: true,
    }),
    waterShader: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDaylight: { value: 0.5 },
        uSunDir: { value: new THREE.Vector3(-0.6, 0.5, 0.55).normalize() },
        uDeepColor: { value: new THREE.Color(0x136a8a) },
        uShallowColor: { value: new THREE.Color(0x3cb6cc) },
        uFoamColor: { value: new THREE.Color(0xe6faff) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave =
            sin(pos.z * 0.65 + uTime * 1.9 + pos.x * 0.45) * 0.032 +
            cos(pos.x * 1.3 - uTime * 1.4 + pos.z * 0.35) * 0.018;
          pos.y += wave;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDaylight;
        uniform vec3 uSunDir;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          float edgeDist = min(vUv.x, 1.0 - vUv.x) * 2.0;
          float shallowMask = 1.0 - smoothstep(0.0, 0.48, edgeDist);

          // Flowing dual-layer procedural ripple shimmer
          float r1 = sin(vWorldPos.z * 1.4 + uTime * 1.6 + sin(vWorldPos.x * 1.8) * 1.1);
          float r2 = cos(vWorldPos.x * 2.3 - uTime * 1.1 + vWorldPos.z * 0.9);
          float ripple = smoothstep(0.58, 0.92, (r1 + r2) * 0.5);

          // Subtle night darkening while staying cozy and readable
          float lightMul = mix(0.46, 1.05, clamp(uDaylight, 0.0, 1.0));
          vec3 baseCol = mix(uDeepColor, uShallowColor, shallowMask) * lightMul;

          // Shoreline foam bands
          float shoreWave = sin(vWorldPos.z * 1.9 + uTime * 2.3) * 0.035;
          float shoreFoam = 1.0 - smoothstep(0.04, 0.16 + shoreWave, edgeDist);

          // Soft foam hugging bridge (z in [-2.6, 2.6]) and fishing pier edge (x < 16.5, z in [7, 13])
          float bridgeBand =
            (1.0 - smoothstep(0.0, 0.55, abs(abs(vWorldPos.z) - 2.45))) *
            (0.45 + 0.55 * sin(vWorldPos.x * 3.1 + uTime * 2.4));
          float pierBand =
            smoothstep(12.2, 13.0, vWorldPos.x) *
            (1.0 - smoothstep(15.9, 16.85, vWorldPos.x)) *
            (1.0 - smoothstep(0.0, 0.65, abs(vWorldPos.z - 10.0) - 2.65));

          float foam = clamp(shoreFoam * 0.72 + ripple * 0.24 + bridgeBand * 0.42 + pierBand * 0.4, 0.0, 1.0);
          vec3 col = mix(baseCol, uFoamColor * mix(0.65, 1.0, uDaylight), foam * 0.78);

          // Crisp stylized sun / twin-moon specular glint
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(vec3(0.0, 1.0, 0.0), halfVec), 0.0), 42.0);
          vec3 glintColor = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.93, 0.72), clamp(uDaylight, 0.0, 1.0));
          col += glintColor * spec * (0.35 + ripple * 0.45);

          gl_FragColor = vec4(col, 0.92);
        }
      `,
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
      color: 0x416e2c,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    }),
    yewLeavesLight: new THREE.MeshStandardMaterial({
      color: 0x67983a,
      roughness: 0.84,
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
    pylonGold: new THREE.MeshStandardMaterial({
      color: 0xd4a438,
      roughness: 0.36,
      metalness: 0.58,
      flatShading: true,
    }),
    pylonCrystal: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.25,
      flatShading: true,
    }),
    pylonPowerField: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    mineralBlue: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.35,
      flatShading: true,
    }),
    mineralGold: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 1.15,
      roughness: 0.24,
      metalness: 0.42,
      flatShading: true,
    }),
    vespenePool: new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.4,
      roughness: 0.3,
      flatShading: true,
    }),
    vespeneMist: new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    terranSteel: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.52,
      metalness: 0.58,
      flatShading: true,
    }),
    terranBlue: new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.46,
      metalness: 0.48,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
    terranHazardYellow: new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.55,
      metalness: 0.18,
      flatShading: true,
    }),
    terranGlowAmber: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.28,
      flatShading: true,
    }),
    scvYellow: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.48,
      metalness: 0.32,
      flatShading: true,
    }),
    windowWarmGlow: new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffb347,
      emissiveIntensity: 1.35,
      roughness: 0.28,
      flatShading: true,
    }),
    flowerRed: new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.72,
      flatShading: true,
    }),
    flowerYellow: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.72,
      flatShading: true,
    }),
    flowerBlue: new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.72,
      flatShading: true,
    }),
    normalBark: new THREE.MeshStandardMaterial({
      color: 0x7a5130,
      roughness: 0.92,
      flatShading: true,
    }),
    normalLeaves: new THREE.MeshStandardMaterial({
      color: 0x4ca645,
      roughness: 0.84,
      flatShading: true,
    }),
    oakBark: new THREE.MeshStandardMaterial({
      color: 0x5c3d22,
      roughness: 0.93,
      flatShading: true,
    }),
    oakLeaves: new THREE.MeshStandardMaterial({
      color: 0x3b7a2e,
      roughness: 0.86,
      flatShading: true,
    }),
    willowBark: new THREE.MeshStandardMaterial({
      color: 0x555e49,
      roughness: 0.9,
      flatShading: true,
    }),
    willowLeaves: new THREE.MeshStandardMaterial({
      color: 0x7da356,
      roughness: 0.84,
      flatShading: true,
    }),
    magicBark: new THREE.MeshStandardMaterial({
      color: 0x312e81,
      roughness: 0.65,
      metalness: 0.25,
      flatShading: true,
    }),
    magicLeaves: new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      flatShading: true,
    }),
    magicSparkle: new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      flatShading: true,
    }),
    redwoodBark: new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.86,
      flatShading: true,
    }),
    redwoodLeaves: new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.18,
      roughness: 0.78,
      flatShading: true,
    }),
    copperVein: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.65,
      roughness: 0.36,
      flatShading: true,
    }),
    ironVein: new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      metalness: 0.55,
      roughness: 0.48,
      flatShading: true,
    }),
    coalVein: new THREE.MeshStandardMaterial({
      color: 0x18181b,
      metalness: 0.18,
      roughness: 0.88,
      flatShading: true,
    }),
    mithrilVein: new THREE.MeshStandardMaterial({
      color: 0x4f46e5,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.35,
      metalness: 0.65,
      roughness: 0.3,
      flatShading: true,
    }),
    adamantiteVein: new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x14532d,
      emissiveIntensity: 0.3,
      metalness: 0.6,
      roughness: 0.34,
      flatShading: true,
    }),
    flameMagicOuter: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    }),
    flameMagicInner: new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
    }),
    flameRedwoodOuter: new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.9,
    }),
    flameRedwoodInner: new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
    }),
    waterRippleSilver: new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
    waterRippleDeep: new THREE.MeshBasicMaterial({
      color: 0x1d4ed8,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    }),
    waterRippleAngler: new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    }),
    merchantAwningCream: new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.78,
      flatShading: true,
    }),
    merchantAwningAmber: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.72,
      flatShading: true,
    }),
    merchantTunic: new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.8,
      flatShading: true,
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
