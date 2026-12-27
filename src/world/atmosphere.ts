import * as THREE from 'three';

export type TimeOfDayMode = 'auto' | 'golden' | 'day' | 'night';

export interface AtmosphereState {
  timeMode: TimeOfDayMode;
  isRaining: boolean;
  phase: number;
  daylight: number;
  duskAmount: number;
}

export interface AtmosphereLook {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  exposure: number;
  daylight: number;
  starOpacity: number;
  moonOpacity: number;
}

export const DEFAULT_CYCLE_MS = 10 * 60 * 1000;
export const AUTO_START_PHASE = 0.68; // Warm Golden Hour sunset on first impression

const TIME_MODES: readonly TimeOfDayMode[] = ['auto', 'golden', 'day', 'night'];
const STORAGE_KEY = 'sm-old-lobby:atmosphere:v1';

/**
 * Golden-hour warmth curve inspired by YudiG12/lofi-lobby (ADR 008).
 * Returns 0..1 peaking halfway between day and night.
 */
export function duskAt(daylight: number): number {
  return Math.max(0, 1 - Math.abs(daylight - 0.5) / 0.35);
}

interface LookKeyframe {
  phase: number;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  exposure: number;
  daylight: number;
  starOpacity: number;
  moonOpacity: number;
}

const KEYFRAMES: readonly LookKeyframe[] = [
  {
    // Deep Koprulu twin-moon night (0.0)
    phase: 0.0,
    skyTop: 0x161b3a,
    skyHorizon: 0x2c345e,
    fogColor: 0x283258,
    fogNear: 38,
    fogFar: 96,
    hemiSky: 0x7d98e8,
    hemiGround: 0x2f3c42,
    hemiIntensity: 0.78,
    sunColor: 0xbfd4ff,
    sunIntensity: 0.92,
    sunPos: [-22, 34, -18],
    exposure: 1.22,
    daylight: 0.0,
    starOpacity: 1.0,
    moonOpacity: 1.0,
  },
  {
    // Soft rose-gold dawn (0.25)
    phase: 0.25,
    skyTop: 0x5c72b8,
    skyHorizon: 0xf4b698,
    fogColor: 0xe3b19c,
    fogNear: 42,
    fogFar: 105,
    hemiSky: 0xffd5bc,
    hemiGround: 0x5b703d,
    hemiIntensity: 0.95,
    sunColor: 0xffcfa0,
    sunIntensity: 1.35,
    sunPos: [28, 22, 20],
    exposure: 1.14,
    daylight: 0.52,
    starOpacity: 0.25,
    moonOpacity: 0.45,
  },
  {
    // Crisp bright cozy morning/day (0.48)
    phase: 0.48,
    skyTop: 0x54a2e6,
    skyHorizon: 0xcbe8f7,
    fogColor: 0xb7dcf0,
    fogNear: 46,
    fogFar: 112,
    hemiSky: 0xdff2ff,
    hemiGround: 0x628c3a,
    hemiIntensity: 1.05,
    sunColor: 0xfff5dc,
    sunIntensity: 1.65,
    sunPos: [20, 40, 18],
    exposure: 1.12,
    daylight: 1.0,
    starOpacity: 0.0,
    moonOpacity: 0.12,
  },
  {
    // Warm Golden Hour twilight matching the Nano Banana concept art (0.68)
    phase: 0.68,
    skyTop: 0x4b4f8c,
    skyHorizon: 0xf4a56e,
    fogColor: 0xd89d7a,
    fogNear: 40,
    fogFar: 100,
    hemiSky: 0xffd2a8,
    hemiGround: 0x5c5b37,
    hemiIntensity: 0.96,
    sunColor: 0xffbe7d,
    sunIntensity: 1.62,
    sunPos: [-26, 18, 24],
    exposure: 1.18,
    daylight: 0.48,
    starOpacity: 0.45,
    moonOpacity: 0.95,
  },
  {
    // Lavender twilight (0.82)
    phase: 0.82,
    skyTop: 0x262958,
    skyHorizon: 0x9c6486,
    fogColor: 0x5d4a70,
    fogNear: 38,
    fogFar: 96,
    hemiSky: 0xb29ad9,
    hemiGround: 0x3b3d4a,
    hemiIntensity: 0.84,
    sunColor: 0xc4b5fd,
    sunIntensity: 0.98,
    sunPos: [-24, 28, -14],
    exposure: 1.2,
    daylight: 0.16,
    starOpacity: 0.88,
    moonOpacity: 1.0,
  },
  {
    // Wrap back to Koprulu twin-moon night (1.0)
    phase: 1.0,
    skyTop: 0x161b3a,
    skyHorizon: 0x2c345e,
    fogColor: 0x283258,
    fogNear: 38,
    fogFar: 96,
    hemiSky: 0x7d98e8,
    hemiGround: 0x2f3c42,
    hemiIntensity: 0.78,
    sunColor: 0xbfd4ff,
    sunIntensity: 0.92,
    sunPos: [-22, 34, -18],
    exposure: 1.22,
    daylight: 0.0,
    starOpacity: 1.0,
    moonOpacity: 1.0,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createEmptyLook(): AtmosphereLook {
  return {
    skyTop: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    fogColor: new THREE.Color(),
    fogNear: 40,
    fogFar: 100,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 1,
    sunColor: new THREE.Color(),
    sunIntensity: 1.5,
    sunPos: new THREE.Vector3(),
    exposure: 1.15,
    daylight: 0.5,
    starOpacity: 0,
    moonOpacity: 0,
  };
}

export function phaseForTimeMode(
  mode: TimeOfDayMode,
  autoPhase = AUTO_START_PHASE,
): number {
  switch (mode) {
    case 'golden':
      return 0.68;
    case 'day':
      return 0.48;
    case 'night':
      return 0.0;
    case 'auto':
      return ((autoPhase % 1) + 1) % 1;
  }
}

export function nextTimeOfDayMode(mode: TimeOfDayMode): TimeOfDayMode {
  const idx = TIME_MODES.indexOf(mode);
  return TIME_MODES[(idx + 1) % TIME_MODES.length];
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

export function sampleAtmosphereLook(
  phase: number,
  isRaining: number | boolean = false,
  target: AtmosphereLook = createEmptyLook(),
): AtmosphereLook {
  const wrapped = ((phase % 1) + 1) % 1;
  let a = KEYFRAMES[0];
  let b = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (wrapped >= KEYFRAMES[i].phase && wrapped <= KEYFRAMES[i + 1].phase) {
      a = KEYFRAMES[i];
      b = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.phase - a.phase);
  const rawT = Math.max(0, Math.min(1, (wrapped - a.phase) / span));
  const t = rawT * rawT * (3 - 2 * rawT); // smoothstep

  target.skyTop.copy(_cA.setHex(a.skyTop)).lerp(_cB.setHex(b.skyTop), t);
  target.skyHorizon.copy(_cA.setHex(a.skyHorizon)).lerp(_cB.setHex(b.skyHorizon), t);
  target.fogColor.copy(_cA.setHex(a.fogColor)).lerp(_cB.setHex(b.fogColor), t);
  target.fogNear = lerp(a.fogNear, b.fogNear, t);
  target.fogFar = lerp(a.fogFar, b.fogFar, t);
  target.hemiSky.copy(_cA.setHex(a.hemiSky)).lerp(_cB.setHex(b.hemiSky), t);
  target.hemiGround.copy(_cA.setHex(a.hemiGround)).lerp(_cB.setHex(b.hemiGround), t);
  target.hemiIntensity = lerp(a.hemiIntensity, b.hemiIntensity, t);
  target.sunColor.copy(_cA.setHex(a.sunColor)).lerp(_cB.setHex(b.sunColor), t);
  target.sunIntensity = lerp(a.sunIntensity, b.sunIntensity, t);
  target.sunPos.set(
    lerp(a.sunPos[0], b.sunPos[0], t),
    lerp(a.sunPos[1], b.sunPos[1], t),
    lerp(a.sunPos[2], b.sunPos[2], t),
  );
  target.exposure = lerp(a.exposure, b.exposure, t);
  target.daylight = lerp(a.daylight, b.daylight, t);
  target.starOpacity = lerp(a.starOpacity, b.starOpacity, t);
  target.moonOpacity = lerp(a.moonOpacity, b.moonOpacity, t);

  const wet = Math.max(0, Math.min(1, Number(isRaining)));
  if (wet > 0) {
    _cA.setHex(0x64748b);
    target.skyTop.lerp(_cA, 0.35 * wet);
    target.skyHorizon.lerp(_cA, 0.3 * wet);
    target.fogColor.lerp(_cA, 0.35 * wet);
    target.fogNear *= 1 - 0.22 * wet;
    target.fogFar *= 1 - 0.22 * wet;
    target.sunIntensity *= 1 - 0.3 * wet;
    target.starOpacity *= 1 - 0.75 * wet;
  }

  return target;
}

interface PersistedAtmosphere {
  timeMode: TimeOfDayMode;
  isRaining: boolean;
}

function loadAtmospherePrefs(): PersistedAtmosphere {
  try {
    if (typeof localStorage === 'undefined') {
      return { timeMode: 'golden', isRaining: false };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { timeMode: 'golden', isRaining: false };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedAtmosphere>;
    const validMode =
      parsed.timeMode && TIME_MODES.includes(parsed.timeMode)
        ? parsed.timeMode
        : 'golden';
    return {
      timeMode: validMode,
      isRaining: Boolean(parsed.isRaining),
    };
  } catch {
    return { timeMode: 'golden', isRaining: false };
  }
}

function saveAtmospherePrefs(prefs: PersistedAtmosphere): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Controls sky gradient dome, twin Koprulu moons, stars, cozy lighting,
 * drifting golden fireflies, and angled rain streaks.
 */
export class AtmosphereController {
  public readonly root = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly renderer: THREE.WebGLRenderer;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly starMat: THREE.PointsMaterial;
  private readonly moonPrimaryMat: THREE.MeshBasicMaterial;
  private readonly moonSecondaryMat: THREE.MeshBasicMaterial;
  private readonly moonHaloMat: THREE.MeshBasicMaterial;
  private readonly fireflies: THREE.Points;
  private readonly fireflyMat: THREE.PointsMaterial;
  private readonly fireflyBase: Float32Array;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainPositions: Float32Array;

  private readonly look = createEmptyLook();
  private readonly desired = createEmptyLook();
  private timeMode: TimeOfDayMode;
  private isRaining: boolean;
  private autoEpochMs: number;
  private currentPhase: number;
  private rainAmount = 0;

  public constructor(
    scene: THREE.Scene,
    hemiLight: THREE.HemisphereLight,
    sunLight: THREE.DirectionalLight,
    renderer: THREE.WebGLRenderer,
  ) {
    this.scene = scene;
    this.hemiLight = hemiLight;
    this.sunLight = sunLight;
    this.renderer = renderer;
    this.root.name = 'atmosphere-system';

    const prefs = loadAtmospherePrefs();
    this.timeMode = prefs.timeMode;
    this.isRaining = prefs.isRaining;
    this.rainAmount = this.isRaining ? 1 : 0;
    this.autoEpochMs = Date.now() - AUTO_START_PHASE * DEFAULT_CYCLE_MS;
    this.currentPhase = phaseForTimeMode(this.timeMode, AUTO_START_PHASE);

    // 1. Sky Dome (smooth vertical gradient)
    const skyGeo = new THREE.SphereGeometry(125, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x4b4f8c) },
        uHorizonColor: { value: new THREE.Color(0xf4a56e) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          float blend = pow(h, 0.58);
          vec3 col = mix(uHorizonColor, uTopColor, blend);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    skyDome.name = 'koprulu-sky-dome';
    this.root.add(skyDome);

    // 2. Twin Koprulu Moons (primary silver + smaller warm golden companion)
    this.moonPrimaryMat = new THREE.MeshBasicMaterial({
      color: 0xf4f1e8,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    const moonPrimary = new THREE.Mesh(
      new THREE.SphereGeometry(5.8, 14, 12),
      this.moonPrimaryMat,
    );
    moonPrimary.position.set(-48, 42, -72);
    moonPrimary.name = 'koprulu-moon-primary';
    this.root.add(moonPrimary);

    this.moonHaloMat = new THREE.MeshBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0.14,
      fog: false,
      depthWrite: false,
    });
    const moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(9.6, 12, 10),
      this.moonHaloMat,
    );
    moonHalo.position.copy(moonPrimary.position);
    this.root.add(moonHalo);

    this.moonSecondaryMat = new THREE.MeshBasicMaterial({
      color: 0xffd599,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    const moonSecondary = new THREE.Mesh(
      new THREE.SphereGeometry(3.1, 12, 10),
      this.moonSecondaryMat,
    );
    moonSecondary.position.set(-34, 34, -76);
    moonSecondary.name = 'koprulu-moon-secondary';
    this.root.add(moonSecondary);

    // 3. Starfield
    const starCount = 220;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.18 + Math.random() * 0.82);
      const radius = 112;
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.cos(phi);
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xfff8e7,
      size: 0.9,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      fog: false,
    });
    const stars = new THREE.Points(starGeo, this.starMat);
    stars.name = 'koprulu-stars';
    this.root.add(stars);

    // 4. Cozy Golden Fireflies
    const fireflyCount = 46;
    const ffPos = new Float32Array(fireflyCount * 3);
    this.fireflyBase = new Float32Array(fireflyCount * 3);
    for (let i = 0; i < fireflyCount; i++) {
      const fx = (Math.random() - 0.5) * 52;
      const fy = 0.7 + Math.random() * 3.2;
      const fz = (Math.random() - 0.5) * 52;
      ffPos[i * 3] = fx;
      ffPos[i * 3 + 1] = fy;
      ffPos[i * 3 + 2] = fz;
      this.fireflyBase[i * 3] = fx;
      this.fireflyBase[i * 3 + 1] = fy;
      this.fireflyBase[i * 3 + 2] = fz;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      color: 0xffe484,
      size: 0.28,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflies.name = 'meadow-fireflies';
    this.root.add(this.fireflies);

    // 5. Cozy Rain Streaks
    const dropCount = 260;
    this.rainPositions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      this.resetDrop(i, Math.random() * 24);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xbdd9f5,
      transparent: true,
      opacity: this.rainAmount * 0.45,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.name = 'cozy-rain';
    this.rainLines.visible = this.rainAmount > 0.01;
    this.root.add(this.rainLines);

    this.scene.add(this.root);
    this.applyLook(0);
  }

  public getState(): AtmosphereState {
    return {
      timeMode: this.timeMode,
      isRaining: this.isRaining,
      phase: this.currentPhase,
      daylight: this.look.daylight,
      duskAmount: duskAt(this.look.daylight),
    };
  }

  public getSunPosition(): THREE.Vector3 {
    return this.sunLight.position;
  }

  public setLowDetail(low: boolean): void {
    this.fireflies.geometry.setDrawRange(0, low ? 22 : 46);
    this.rainLines.geometry.setDrawRange(0, low ? 260 : 520);
  }

  public setTimeMode(mode: TimeOfDayMode): void {
    this.timeMode = mode;
    if (mode === 'auto') {
      this.autoEpochMs = Date.now() - AUTO_START_PHASE * DEFAULT_CYCLE_MS;
    }
    saveAtmospherePrefs({ timeMode: this.timeMode, isRaining: this.isRaining });
  }

  public cycleTimeMode(): TimeOfDayMode {
    const next = nextTimeOfDayMode(this.timeMode);
    this.setTimeMode(next);
    return next;
  }

  public setRaining(raining: boolean): void {
    this.isRaining = raining;
    saveAtmospherePrefs({ timeMode: this.timeMode, isRaining: this.isRaining });
  }

  public update(elapsedSec: number, deltaSec: number): void {
    const targetRain = this.isRaining ? 1 : 0;
    this.rainAmount +=
      (targetRain - this.rainAmount) * -Math.expm1(-Math.min(deltaSec, 0.1) / 1.65);

    this.applyLook(elapsedSec, -Math.expm1(-Math.min(deltaSec, 0.1) / 1.35));

    // Animate fireflies gently bobbing over the meadow
    const ffAttr = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
    const count = ffAttr.count;
    for (let i = 0; i < count; i++) {
      const bx = this.fireflyBase[i * 3];
      const by = this.fireflyBase[i * 3 + 1];
      const bz = this.fireflyBase[i * 3 + 2];
      const seed = i * 1.73;
      ffAttr.setXYZ(
        i,
        bx + Math.sin(elapsedSec * 0.45 + seed) * 0.85,
        by + Math.sin(elapsedSec * 0.9 + seed * 1.3) * 0.45,
        bz + Math.cos(elapsedSec * 0.38 + seed) * 0.85,
      );
    }
    ffAttr.needsUpdate = true;

    const nightWarmth = Math.max(0, Math.min(1, 1 - this.look.daylight * 1.4));
    this.fireflyMat.opacity =
      (0.25 + nightWarmth * 0.65) * (1 - this.rainAmount * 0.85);
    this.fireflies.visible = this.fireflyMat.opacity > 0.04;

    // Animate rain streaks
    this.rainMat.opacity = this.rainAmount * 0.48;
    this.rainLines.visible = this.rainAmount > 0.02;
    if (this.rainLines.visible) {
      const dropCount = this.rainPositions.length / 6;
      const fallSpeed = 24 * deltaSec;
      for (let i = 0; i < dropCount; i++) {
        const idx = i * 6;
        const nextY = this.rainPositions[idx + 1] - fallSpeed;
        if (nextY < -1) {
          this.resetDrop(i, 21 + Math.random() * 6);
        } else {
          this.rainPositions[idx] -= fallSpeed * 0.08;
          this.rainPositions[idx + 1] = nextY;
          this.rainPositions[idx + 3] = this.rainPositions[idx] - 0.14;
          this.rainPositions[idx + 4] = nextY - 1.15;
        }
      }
      const rainAttr = this.rainLines.geometry.attributes
        .position as THREE.BufferAttribute;
      rainAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.root.traverse((child) => {
      if (
        child instanceof THREE.Mesh ||
        child instanceof THREE.Points ||
        child instanceof THREE.LineSegments
      ) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          for (const mat of child.material) mat.dispose();
        } else {
          child.material.dispose();
        }
      }
    });
    this.scene.remove(this.root);
  }

  private applyLook(elapsedSec: number, alpha = 1): void {
    const autoPhase = ((Date.now() - this.autoEpochMs) / DEFAULT_CYCLE_MS) % 1;
    this.currentPhase = phaseForTimeMode(this.timeMode, autoPhase);
    const next = sampleAtmosphereLook(this.currentPhase, this.rainAmount, this.desired);
    const look = this.look;
    look.skyTop.lerp(next.skyTop, alpha);
    look.skyHorizon.lerp(next.skyHorizon, alpha);
    look.fogColor.lerp(next.fogColor, alpha);
    look.hemiSky.lerp(next.hemiSky, alpha);
    look.hemiGround.lerp(next.hemiGround, alpha);
    look.sunColor.lerp(next.sunColor, alpha);
    look.sunPos.lerp(next.sunPos, alpha);
    look.fogNear = lerp(look.fogNear, next.fogNear, alpha);
    look.fogFar = lerp(look.fogFar, next.fogFar, alpha);
    look.hemiIntensity = lerp(look.hemiIntensity, next.hemiIntensity, alpha);
    look.sunIntensity = lerp(look.sunIntensity, next.sunIntensity, alpha);
    look.exposure = lerp(look.exposure, next.exposure, alpha);
    look.daylight = lerp(look.daylight, next.daylight, alpha);
    look.starOpacity = lerp(look.starOpacity, next.starOpacity, alpha);
    look.moonOpacity = lerp(look.moonOpacity, next.moonOpacity, alpha);

    this.scene.background = this.look.fogColor;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.look.fogColor);
      this.scene.fog.near = this.look.fogNear;
      this.scene.fog.far = this.look.fogFar;
    } else {
      this.scene.fog = new THREE.Fog(
        this.look.fogColor,
        this.look.fogNear,
        this.look.fogFar,
      );
    }

    this.hemiLight.color.copy(this.look.hemiSky);
    this.hemiLight.groundColor.copy(this.look.hemiGround);
    this.hemiLight.intensity = this.look.hemiIntensity;
    this.sunLight.color.copy(this.look.sunColor);
    this.sunLight.intensity = this.look.sunIntensity;
    this.sunLight.position.copy(this.look.sunPos);
    this.renderer.toneMappingExposure = this.look.exposure;

    this.skyMat.uniforms.uTopColor.value.copy(this.look.skyTop);
    this.skyMat.uniforms.uHorizonColor.value.copy(this.look.skyHorizon);

    const twinkle = 0.85 + Math.sin(elapsedSec * 1.4) * 0.15;
    this.starMat.opacity = this.look.starOpacity * twinkle;
    this.moonPrimaryMat.opacity = this.look.moonOpacity * 0.95;
    this.moonSecondaryMat.opacity = this.look.moonOpacity * 0.88;
    this.moonHaloMat.opacity = this.look.moonOpacity * 0.15;
  }

  private resetDrop(index: number, y: number): void {
    const x = (Math.random() - 0.5) * 62;
    const z = (Math.random() - 0.5) * 62;
    const idx = index * 6;
    this.rainPositions[idx] = x;
    this.rainPositions[idx + 1] = y;
    this.rainPositions[idx + 2] = z;
    this.rainPositions[idx + 3] = x - 0.14;
    this.rainPositions[idx + 4] = y - 1.15;
    this.rainPositions[idx + 5] = z;
  }
}
