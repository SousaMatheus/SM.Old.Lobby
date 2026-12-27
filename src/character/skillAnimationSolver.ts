import * as THREE from 'three';
import type {
  PlayerActionType,
  ToolId,
  WorldInteractableKind,
} from '../types/contracts';
import {
  SKILL_CLIPS,
  type SkillClipId,
  type SkillPoseFrame,
  type Vec3Tuple,
} from './skillPosesData';

const DEG2RAD = Math.PI / 180;
const POS_SCALE = 0.01; // Poses are stored in hundredths of scene units (100 = 1.0 unit)
const FRAME_COUNT = 33; // F00..F32 (F32 repeats F00 as interpolation boundary)
const LOOP_FRAMES = 32; // F00..F31 active loop span

// ---------------------------------------------------------------------------
// 1. Clip Resolution
// ---------------------------------------------------------------------------

export function resolveSkillClipId(
  actionType: PlayerActionType,
  toolId: ToolId,
  nodeKind?: WorldInteractableKind | null,
  heatSourceKind?: 'cooking_range' | 'campfire' | null,
): SkillClipId | null {
  switch (actionType) {
    case 'woodcutting':
      return toolId === 'terran_cutter' ||
        toolId === 'zerg_drone_talons' ||
        toolId === 'protoss_probe_beam'
        ? 'cutter_lenha'
        : 'talho';
    case 'mining':
      return toolId === 'terran_cutter' ||
        toolId === 'zerg_drone_talons' ||
        toolId === 'protoss_probe_beam' ||
        toolId === 'gas_siphon'
        ? 'cutter_pedra'
        : 'veio';
    case 'fishing': {
      if (nodeKind === 'fishing_spot_net') return 'rede';
      if (nodeKind === 'fishing_spot_fly') return 'mosca';
      if (nodeKind === 'fishing_spot_cage') return 'covo';
      if (nodeKind === 'fishing_spot_harpoon') return 'arpao_espada';
      if (nodeKind === 'fishing_spot_shark') return 'arpao_tubarao';
      if (nodeKind === 'fishing_spot_angler') return 'arpao_abissal';
      if (toolId === 'small_net') return 'rede';
      if (toolId === 'fly_fishing_rod' || toolId === 'fishing_rod') return 'mosca';
      if (toolId === 'lobster_pot') return 'covo';
      if (toolId === 'harpoon' || toolId === 'dragon_harpoon') return 'arpao_espada';
      return 'rede';
    }
    case 'firemaking':
      return 'pederneira';
    case 'cooking':
      if (
        heatSourceKind === 'campfire' ||
        (heatSourceKind == null && nodeKind === 'campfire')
      ) {
        return 'braseiro';
      }
      return 'chapa';
    case 'idle':
    case 'walking':
    case 'sitting':
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// 2. Continuous Frame Interpolation (Monotonic Cubic Hermite + Short-Arc Slerp)
// ---------------------------------------------------------------------------

export interface EvaluatedSkillPose {
  clipId: SkillClipId;
  frameFloat: number;
  hip: THREE.Vector3;
  chestQuat: THREE.Quaternion;
  headQuat: THREE.Quaternion;
  capeRad: number;
  handR: THREE.Vector3;
  handL: THREE.Vector3;
  objectPos: THREE.Vector3;
  objectQuat: THREE.Quaternion;
  tipPos: THREE.Vector3;
  gripR: number;
  gripL: number;
  heelRRad: number;
}

export function createEvaluatedSkillPose(): EvaluatedSkillPose {
  return {
    clipId: 'talho',
    frameFloat: 0,
    hip: new THREE.Vector3(),
    chestQuat: new THREE.Quaternion(),
    headQuat: new THREE.Quaternion(),
    capeRad: 0,
    handR: new THREE.Vector3(),
    handL: new THREE.Vector3(),
    objectPos: new THREE.Vector3(),
    objectQuat: new THREE.Quaternion(),
    tipPos: new THREE.Vector3(),
    gripR: 0,
    gripL: 0,
    heelRRad: 0,
  };
}

interface ScalarTrack {
  values: Float64Array;
  tangents: Float64Array;
}

interface Vec3Track {
  x: ScalarTrack;
  y: ScalarTrack;
  z: ScalarTrack;
}

export interface ClipEventMarker {
  readonly frame: number;
  readonly phase: number;
  readonly event: string;
}

interface CompiledClip {
  readonly id: SkillClipId;
  readonly repeat: number;
  readonly hip: Vec3Track;
  readonly handR: Vec3Track;
  readonly handL: Vec3Track;
  readonly objectPos: Vec3Track;
  readonly tipPos: Vec3Track;
  readonly chestQuats: readonly THREE.Quaternion[];
  readonly headQuats: readonly THREE.Quaternion[];
  readonly objectQuats: readonly THREE.Quaternion[];
  readonly capeRad: ScalarTrack;
  readonly gripR: ScalarTrack;
  readonly gripL: ScalarTrack;
  readonly heelRRad: ScalarTrack;
  readonly markers: readonly ClipEventMarker[];
}

/**
 * Computes monotonic cubic Hermite tangents for a 33-sample periodic track (F00..F32).
 * Uses harmonic mean `2ab/(a+b)` when adjacent secant slopes share sign, and `0` on
 * sign changes, local extrema, or flat pauses (Oficina-do-Vau §2.3).
 */
function buildMonotonicTrack(values: Float64Array): ScalarTrack {
  const n = values.length; // 33
  const tangents = new Float64Array(n);
  const lastInterval = n - 2; // 31 (interval F31->F32)

  for (let i = 0; i < n; i++) {
    const a =
      i === 0 ? values[n - 1] - values[lastInterval] : values[i] - values[i - 1];
    const b = i === n - 1 ? values[1] - values[0] : values[i + 1] - values[i];
    if (a * b > 0) {
      tangents[i] = (2 * a * b) / (a + b);
    } else {
      tangents[i] = 0;
    }
  }
  return { values, tangents };
}

function evalScalarTrack(
  track: ScalarTrack,
  i0: number,
  i1: number,
  t: number,
): number {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return (
    h00 * track.values[i0] +
    h10 * track.tangents[i0] +
    h01 * track.values[i1] +
    h11 * track.tangents[i1]
  );
}

function buildVec3Track(
  frames: readonly SkillPoseFrame[],
  getter: (frame: SkillPoseFrame) => Vec3Tuple,
  scale: number,
): Vec3Track {
  const vx = new Float64Array(FRAME_COUNT);
  const vy = new Float64Array(FRAME_COUNT);
  const vz = new Float64Array(FRAME_COUNT);
  for (let i = 0; i < FRAME_COUNT; i++) {
    const tuple = getter(frames[i]);
    vx[i] = tuple[0] * scale;
    vy[i] = tuple[1] * scale;
    vz[i] = tuple[2] * scale;
  }
  return {
    x: buildMonotonicTrack(vx),
    y: buildMonotonicTrack(vy),
    z: buildMonotonicTrack(vz),
  };
}

function evalVec3Track(
  track: Vec3Track,
  i0: number,
  i1: number,
  t: number,
  out: THREE.Vector3,
): void {
  out.set(
    evalScalarTrack(track.x, i0, i1, t),
    evalScalarTrack(track.y, i0, i1, t),
    evalScalarTrack(track.z, i0, i1, t),
  );
}

const _compileEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function buildQuatTrack(
  frames: readonly SkillPoseFrame[],
  getter: (frame: SkillPoseFrame) => Vec3Tuple,
): THREE.Quaternion[] {
  const quats: THREE.Quaternion[] = new Array(FRAME_COUNT);
  for (let i = 0; i < FRAME_COUNT; i++) {
    const deg = getter(frames[i]);
    _compileEuler.set(deg[0] * DEG2RAD, deg[1] * DEG2RAD, deg[2] * DEG2RAD, 'YXZ');
    quats[i] = new THREE.Quaternion().setFromEuler(_compileEuler);
  }
  return quats;
}

const compiledClipCache = new Map<SkillClipId, CompiledClip>();

function getCompiledClip(clipId: SkillClipId): CompiledClip {
  const cached = compiledClipCache.get(clipId);
  if (cached) return cached;

  const spec = SKILL_CLIPS[clipId];
  const frames = spec.frames;

  const capeVals = new Float64Array(FRAME_COUNT);
  const gripRVals = new Float64Array(FRAME_COUNT);
  const gripLVals = new Float64Array(FRAME_COUNT);
  const heelRVals = new Float64Array(FRAME_COUNT);
  const markers: ClipEventMarker[] = [];

  for (let i = 0; i < FRAME_COUNT; i++) {
    const fr = frames[i];
    capeVals[i] = fr.cape * DEG2RAD;
    gripRVals[i] = fr.grip[0];
    gripLVals[i] = fr.grip[1];
    heelRVals[i] = fr.heelR * DEG2RAD;
    if (i < LOOP_FRAMES && fr.event.length > 0) {
      markers.push({
        frame: fr.f,
        phase: fr.f / LOOP_FRAMES,
        event: fr.event,
      });
    }
  }

  const compiled: CompiledClip = {
    id: clipId,
    repeat: spec.repeat,
    hip: buildVec3Track(frames, (f) => f.hip, POS_SCALE),
    handR: buildVec3Track(frames, (f) => f.R, POS_SCALE),
    handL: buildVec3Track(frames, (f) => f.L, POS_SCALE),
    objectPos: buildVec3Track(frames, (f) => f.object, POS_SCALE),
    tipPos: buildVec3Track(frames, (f) => f.tip, POS_SCALE),
    chestQuats: buildQuatTrack(frames, (f) => f.chest),
    headQuats: buildQuatTrack(frames, (f) => f.head),
    objectQuats: buildQuatTrack(frames, (f) => f.angles),
    capeRad: buildMonotonicTrack(capeVals),
    gripR: buildMonotonicTrack(gripRVals),
    gripL: buildMonotonicTrack(gripLVals),
    heelRRad: buildMonotonicTrack(heelRVals),
    markers,
  };

  compiledClipCache.set(clipId, compiled);
  return compiled;
}

export function getClipEventMarkers(clipId: SkillClipId): readonly ClipEventMarker[] {
  return getCompiledClip(clipId).markers;
}

export function evaluateSkillClipPose(
  clipId: SkillClipId,
  normalizedPhase: number,
  out?: EvaluatedSkillPose,
): EvaluatedSkillPose {
  const result = out ?? createEvaluatedSkillPose();
  const clip = getCompiledClip(clipId);

  const wrappedPhase = ((normalizedPhase % 1) + 1) % 1;
  const frameFloat = wrappedPhase * LOOP_FRAMES;
  const i0 = Math.min(LOOP_FRAMES - 1, Math.floor(frameFloat));
  const i1 = i0 + 1;
  const t = frameFloat - i0;

  result.clipId = clipId;
  result.frameFloat = frameFloat;

  evalVec3Track(clip.hip, i0, i1, t, result.hip);
  evalVec3Track(clip.handR, i0, i1, t, result.handR);
  evalVec3Track(clip.handL, i0, i1, t, result.handL);
  evalVec3Track(clip.objectPos, i0, i1, t, result.objectPos);
  evalVec3Track(clip.tipPos, i0, i1, t, result.tipPos);

  result.chestQuat.slerpQuaternions(clip.chestQuats[i0], clip.chestQuats[i1], t);
  result.headQuat.slerpQuaternions(clip.headQuats[i0], clip.headQuats[i1], t);
  result.objectQuat.slerpQuaternions(clip.objectQuats[i0], clip.objectQuats[i1], t);

  result.capeRad = evalScalarTrack(clip.capeRad, i0, i1, t);
  result.gripR = evalScalarTrack(clip.gripR, i0, i1, t);
  result.gripL = evalScalarTrack(clip.gripL, i0, i1, t);
  result.heelRRad = evalScalarTrack(clip.heelRRad, i0, i1, t);

  return result;
}

// ---------------------------------------------------------------------------
// 3. Two-Bone Analytical IK Solver
// ---------------------------------------------------------------------------

export interface TwoBoneIKParams {
  shoulderPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  upperLength: number;
  lowerLength: number;
  poleDir: THREE.Vector3;
  parentWorldQuat: THREE.Quaternion;
  lastValidPlaneNormal?: THREE.Vector3 | null;
  /**
   * Controls twist polarity around the bone axis:
   * +1 for arms (elbow bends toward poleDir, local +Z faces -v),
   * -1 for legs (knee bends toward poleDir, local +Z faces +v).
   * Defaults to +1.
   */
  poleAxisSign?: 1 | -1;
}

export interface TwoBoneIKResult {
  jointPos: THREE.Vector3;
  upperWorldQuat: THREE.Quaternion;
  lowerWorldQuat: THREE.Quaternion;
  upperLocalQuat: THREE.Quaternion;
  lowerLocalQuat: THREE.Quaternion;
  planeNormal: THREE.Vector3;
  clampedDistance: number;
}

export function createTwoBoneIKResult(): TwoBoneIKResult {
  return {
    jointPos: new THREE.Vector3(),
    upperWorldQuat: new THREE.Quaternion(),
    lowerWorldQuat: new THREE.Quaternion(),
    upperLocalQuat: new THREE.Quaternion(),
    lowerLocalQuat: new THREE.Quaternion(),
    planeNormal: new THREE.Vector3(0, 0, -1),
    clampedDistance: 0,
  };
}

// Scratch objects for zero-allocation IK solving
const _ikU = new THREE.Vector3();
const _ikV = new THREE.Vector3();
const _ikBendNormal = new THREE.Vector3();
const _ikDirUpper = new THREE.Vector3();
const _ikDirLower = new THREE.Vector3();
const _ikXAxis = new THREE.Vector3();
const _ikYAxis = new THREE.Vector3();
const _ikZAxis = new THREE.Vector3();
const _ikBasis = new THREE.Matrix4();
const _ikInvParent = new THREE.Quaternion();
const _ikInvUpper = new THREE.Quaternion();
const _ikFallbackAxis = new THREE.Vector3();

function buildSegmentQuat(
  boneDir: THREE.Vector3,
  xAxis: THREE.Vector3,
  outQuat: THREE.Quaternion,
): void {
  // Local -Y points along boneDir => local +Y is -boneDir
  _ikYAxis.copy(boneDir).negate();
  _ikZAxis.crossVectors(xAxis, _ikYAxis).normalize();
  _ikBasis.makeBasis(xAxis, _ikYAxis, _ikZAxis);
  outQuat.setFromRotationMatrix(_ikBasis);
}

/**
 * Analytical two-bone IK solver (Oficina-do-Vau §3).
 * Orients local -Y of upper segment along (C - S) and local -Y of lower segment along (P - C),
 * with twist aligned to the bend plane defined by `poleDir`.
 */
export function solveTwoBoneIK(
  params: TwoBoneIKParams,
  out?: TwoBoneIKResult,
): TwoBoneIKResult {
  const result = out ?? createTwoBoneIKResult();
  const {
    shoulderPos: S,
    targetPos: P,
    upperLength: a,
    lowerLength: b,
    poleDir,
    parentWorldQuat,
    lastValidPlaneNormal,
    poleAxisSign = 1,
  } = params;

  _ikU.subVectors(P, S);
  const rawDist = _ikU.length();
  if (rawDist > 1e-8) {
    _ikU.divideScalar(rawDist);
  } else {
    _ikU.set(0, -1, 0);
  }

  const minDist = Math.abs(a - b) + 1e-4;
  const maxDist = a + b - 1e-4;
  const d = Math.max(minDist, Math.min(maxDist, rawDist));
  result.clampedDistance = d;

  const h = (d * d + a * a - b * b) / (2 * d);
  const k = Math.sqrt(Math.max(0, a * a - h * h));

  // Project poleDir onto plane perpendicular to u
  _ikV.copy(poleDir).addScaledVector(_ikU, -poleDir.dot(_ikU));
  if (_ikV.lengthSq() < 1e-8) {
    if (lastValidPlaneNormal && lastValidPlaneNormal.lengthSq() > 1e-8) {
      _ikV
        .copy(lastValidPlaneNormal)
        .addScaledVector(_ikU, -lastValidPlaneNormal.dot(_ikU));
    }
    if (_ikV.lengthSq() < 1e-8) {
      if (Math.abs(_ikU.y) < 0.9) {
        _ikFallbackAxis.set(0, 1, 0);
      } else {
        _ikFallbackAxis.set(1, 0, 0);
      }
      _ikV.crossVectors(_ikFallbackAxis, _ikU);
    }
  }
  _ikV.normalize();
  result.planeNormal.copy(_ikV);

  // Joint position C = S + h * u + k * v
  result.jointPos.copy(S).addScaledVector(_ikU, h).addScaledVector(_ikV, k);

  // Direction vectors for upper (S -> C) and lower (C -> P_clamped)
  _ikDirUpper.subVectors(result.jointPos, S);
  if (_ikDirUpper.lengthSq() > 1e-10) {
    _ikDirUpper.normalize();
  } else {
    _ikDirUpper.copy(_ikU);
  }

  // Use clamped target along u so lower bone direction is consistent even if rawDist > a + b
  _ikDirLower.copy(S).addScaledVector(_ikU, d).sub(result.jointPos);
  if (_ikDirLower.lengthSq() > 1e-10) {
    _ikDirLower.normalize();
  } else {
    _ikDirLower.copy(_ikU);
  }

  // Bend plane normal perpendicular to both u and v (always unit length)
  _ikBendNormal.crossVectors(_ikU, _ikV).normalize();
  _ikXAxis.copy(_ikBendNormal).multiplyScalar(poleAxisSign);

  buildSegmentQuat(_ikDirUpper, _ikXAxis, result.upperWorldQuat);
  buildSegmentQuat(_ikDirLower, _ikXAxis, result.lowerWorldQuat);

  // Convert to parent local space
  _ikInvParent.copy(parentWorldQuat).invert();
  result.upperLocalQuat.copy(_ikInvParent).multiply(result.upperWorldQuat);

  _ikInvUpper.copy(result.upperWorldQuat).invert();
  result.lowerLocalQuat.copy(_ikInvUpper).multiply(result.lowerWorldQuat);

  return result;
}

export function getPreferredElbowDir(
  clipId: SkillClipId,
  side: 'R' | 'L',
  out?: THREE.Vector3,
): THREE.Vector3 {
  const target = out ?? new THREE.Vector3();
  const s = side === 'R' ? 1 : -1;

  if (clipId === 'talho' && side === 'R') {
    return target.set(1, -2, -1.6);
  }
  if (clipId === 'veio') {
    return side === 'R' ? target.set(1, -1.4, -0.9) : target.set(-1, -2, -0.9);
  }
  if (clipId === 'mosca') {
    return side === 'R' ? target.set(1, -0.25, 0) : target.set(-1, -0.25, 0.3);
  }
  if (
    (clipId === 'arpao_espada' ||
      clipId === 'arpao_tubarao' ||
      clipId === 'arpao_abissal') &&
    side === 'R'
  ) {
    return target.set(1, -3, -0.6);
  }
  return target.set(s, -1, -0.9);
}

export function getPreferredKneeDir(
  side: 'R' | 'L',
  out?: THREE.Vector3,
): THREE.Vector3 {
  const target = out ?? new THREE.Vector3();
  const s = side === 'R' ? 1 : -1;
  return target.set(0.255 * s, 0, 1);
}

// ---------------------------------------------------------------------------
// 4. Object-First Rigid Grip, Foot Planting, Gloves & Secondary Curves
// ---------------------------------------------------------------------------

export function computeRigidGripWorld(
  objectPos: THREE.Vector3,
  objectQuat: THREE.Quaternion,
  gripLocal: THREE.Vector3 | Vec3Tuple,
  out?: THREE.Vector3,
): THREE.Vector3 {
  const target = out ?? new THREE.Vector3();
  if (gripLocal instanceof THREE.Vector3) {
    target.copy(gripLocal);
  } else {
    target.set(gripLocal[0], gripLocal[1], gripLocal[2]);
  }
  return target.applyQuaternion(objectQuat).add(objectPos);
}

export function isRigidTwoHandedClip(clipId: SkillClipId, frameFloat: number): boolean {
  switch (clipId) {
    case 'talho':
    case 'veio':
    case 'cutter_lenha':
    case 'cutter_pedra':
    case 'rede':
    case 'arpao_espada':
    case 'arpao_tubarao':
    case 'arpao_abissal':
      return true;
    case 'covo':
      return frameFloat <= 7 || frameFloat >= 26;
    case 'mosca':
    case 'pederneira':
    case 'chapa':
    case 'braseiro':
    default:
      return false;
  }
}

export interface FootPlantTargets {
  ankleL: THREE.Vector3;
  ankleR: THREE.Vector3;
  bootRotXL: number;
  bootRotXR: number;
  toeRotXL: number;
  toeRotXR: number;
}

export function createFootPlantTargets(): FootPlantTargets {
  return {
    ankleL: new THREE.Vector3(),
    ankleR: new THREE.Vector3(),
    bootRotXL: 0,
    bootRotXR: 0,
    toeRotXL: 0,
    toeRotXR: 0,
  };
}

function solveSingleFootPlant(
  footX: number,
  footZ: number,
  heelAngleRad: number,
  outAnkle: THREE.Vector3,
): void {
  // Pivot of toe hinge is (0, -0.065, 0.083) in boot space.
  // ankle = (X, 0.020, Z + 0.083) - R_x(heelAngle) * (0, -0.065, 0.083)
  const cosA = Math.cos(heelAngleRad);
  const sinA = Math.sin(heelAngleRad);
  const rotY = -0.065 * cosA - 0.083 * sinA;
  const rotZ = -0.065 * sinA + 0.083 * cosA;
  outAnkle.set(footX, 0.02 - rotY, footZ + 0.083 - rotZ);
}

export function computeFootPlantTargets(
  clipId: SkillClipId,
  heelRRad: number,
  out?: FootPlantTargets,
): FootPlantTargets {
  const result = out ?? createFootPlantTargets();
  const isCrouch = clipId === 'pederneira' || clipId === 'braseiro';
  const baseX = isCrouch ? 0.18 : 0.158;
  const baseZ = isCrouch ? -0.187 : -0.084;

  // Left foot (s = -1): flat on ground (heelAngle = 0)
  solveSingleFootPlant(-baseX, baseZ * -1, 0, result.ankleL);
  result.bootRotXL = 0;
  result.toeRotXL = 0;

  // Right foot (s = +1): heel raised by heelRRad
  solveSingleFootPlant(baseX, baseZ, heelRRad, result.ankleR);
  result.bootRotXR = heelRRad;
  result.toeRotXR = -heelRRad;

  return result;
}

export interface GloveFingerAngles {
  thumbY: number;
  fingersY: number;
}

export function computeGloveFingerAngles(
  gripPercent: number,
  side: 'R' | 'L',
): GloveFingerAngles {
  const s = side === 'R' ? 1 : -1;
  const clamped = Math.max(0, Math.min(100, gripPercent));
  const abertura = 1 - clamped / 100;
  return {
    thumbY: -s * 0.89 * abertura,
    fingersY: s * 1.12 * abertura,
  };
}

export function computeContactLockWeight(
  clipId: SkillClipId,
  frameFloat: number,
): number {
  if (clipId === 'talho') {
    if (frameFloat <= 15 || frameFloat >= 24) return 0;
    if (frameFloat < 19) return (frameFloat - 15) / 4;
    if (frameFloat <= 20) return 1;
    return (24 - frameFloat) / 4;
  }
  if (clipId === 'veio') {
    if (frameFloat <= 16 || frameFloat >= 25) return 0;
    if (frameFloat < 20) return (frameFloat - 16) / 4;
    if (frameFloat <= 21) return 1;
    return (25 - frameFloat) / 4;
  }
  return 0;
}

// Fly rod bend curve in degrees for F00..F32 (Oficina-do-Vau §06)
// F05..F15: 4, 7, 11, 6, -5, -11, -12, -6, 4, 6, 2
// F26..F28: 3, 6, 2
const FLY_ROD_BEND_DEG = new Float64Array([
  0,
  0,
  0,
  0,
  0, // F00..F04
  4,
  7,
  11,
  6,
  -5,
  -11,
  -12,
  -6,
  4,
  6,
  2, // F05..F15
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0, // F16..F25
  3,
  6,
  2, // F26..F28
  0,
  0,
  0,
  0, // F29..F32
]);
const FLY_ROD_BEND_TRACK = buildMonotonicTrack(FLY_ROD_BEND_DEG);

export interface FlyRodBendAngles {
  midX: number;
  tipX: number;
}

export function computeFlyRodBendRad(frameFloat: number): FlyRodBendAngles {
  const wrapped = ((frameFloat % LOOP_FRAMES) + LOOP_FRAMES) % LOOP_FRAMES;
  const i0 = Math.min(LOOP_FRAMES - 1, Math.floor(wrapped));
  const i1 = i0 + 1;
  const t = wrapped - i0;
  const totalRad = evalScalarTrack(FLY_ROD_BEND_TRACK, i0, i1, t) * DEG2RAD;
  return {
    midX: totalRad * 0.42,
    tipX: totalRad * 0.58,
  };
}

export function computeNetBagAngleRad(frameFloat: number): number {
  return (176 + 6 * Math.sin((Math.PI * frameFloat) / 16)) * DEG2RAD;
}

// ---------------------------------------------------------------------------
// 5. Per-Actor Action Clock & Marker Crossing Detector
// ---------------------------------------------------------------------------

export interface SkillClockUpdateParams {
  clipId: SkillClipId;
  startedAt: number;
  targetNodeId?: string;
  elapsedSkillMs: number;
  tickDurationMs: number;
  dtSec: number;
  isAfkCatchup?: boolean;
}

export interface SkillClockUpdateResult {
  phase: number;
  frameFloat: number;
  subGesture: number;
  attemptIndex: number;
  entryWeight: number;
  triggeredEvents: string[];
}

export class SkillActionClock {
  clipId: SkillClipId | null = null;
  startedAt = 0;
  targetNodeId: string | undefined = undefined;
  lastElapsedSkillMs = 0;
  lastPhase = 0;
  lastSubGesture = 0;
  attemptIndex = 0;
  firedMarkers: Set<string> = new Set();
  blendElapsedSec = 0;
  isBlendingIn = false;
  exitBlendSec = 0;
  private readonly triggeredEventsBuffer: string[] = [];
  private readonly resultBuffer: SkillClockUpdateResult = {
    phase: 0,
    frameFloat: 0,
    subGesture: 0,
    attemptIndex: 0,
    entryWeight: 0,
    triggeredEvents: this.triggeredEventsBuffer,
  };

  reset(): void {
    this.clipId = null;
    this.startedAt = 0;
    this.targetNodeId = undefined;
    this.lastElapsedSkillMs = 0;
    this.lastPhase = 0;
    this.lastSubGesture = 0;
    this.attemptIndex = 0;
    this.firedMarkers.clear();
    this.blendElapsedSec = 0;
    this.isBlendingIn = false;
    this.exitBlendSec = 0;
    this.triggeredEventsBuffer.length = 0;
  }

  update(params: SkillClockUpdateParams): SkillClockUpdateResult {
    const {
      clipId,
      startedAt,
      targetNodeId,
      elapsedSkillMs,
      tickDurationMs,
      dtSec,
      isAfkCatchup = false,
    } = params;

    const clip = getCompiledClip(clipId);
    const repeat = clip.repeat;
    const safeTickMs = Math.max(1, tickDurationMs);
    const clampedElapsed = Math.max(0, elapsedSkillMs);
    const u = clampedElapsed / safeTickMs;
    const scaled = u * repeat;
    const subGesture = Math.floor(scaled);
    const phase = scaled - subGesture;
    const frameFloat = LOOP_FRAMES * phase;

    const entryDurationSec =
      clipId === 'pederneira' || clipId === 'braseiro' ? 0.22 : 0.15;
    const safeDt = Math.max(0, dtSec);
    const suppressEvents = isAfkCatchup || safeDt > 0.5;

    const isNewAction =
      this.clipId !== clipId ||
      this.startedAt !== startedAt ||
      this.targetNodeId !== targetNodeId;

    const triggeredEvents = this.triggeredEventsBuffer;
    triggeredEvents.length = 0;

    if (isNewAction) {
      this.clipId = clipId;
      this.startedAt = startedAt;
      this.targetNodeId = targetNodeId;
      this.attemptIndex = 0;
      this.firedMarkers.clear();
      this.blendElapsedSec = Math.min(entryDurationSec, safeDt);
      this.isBlendingIn = this.blendElapsedSec < entryDurationSec;
      this.exitBlendSec = 0;

      if (!suppressEvents && phase > 0) {
        this.emitMarkersInRange(
          clip.markers,
          0,
          subGesture,
          0,
          phase,
          true,
          triggeredEvents,
        );
      }

      this.lastElapsedSkillMs = clampedElapsed;
      this.lastPhase = phase;
      this.lastSubGesture = subGesture;

      const s = Math.min(1, Math.max(0, this.blendElapsedSec / entryDurationSec));
      this.resultBuffer.phase = phase;
      this.resultBuffer.frameFloat = frameFloat;
      this.resultBuffer.subGesture = subGesture;
      this.resultBuffer.attemptIndex = this.attemptIndex;
      this.resultBuffer.entryWeight = s * s * (3 - 2 * s);
      return this.resultBuffer;
    }

    // Advance entry blend
    this.blendElapsedSec = Math.min(entryDurationSec, this.blendElapsedSec + safeDt);
    this.isBlendingIn = this.blendElapsedSec < entryDurationSec;

    const prevAttempt = this.attemptIndex;
    const prevSubGesture = this.lastSubGesture;
    const prevPhase = this.lastPhase;

    // Detect attempt wraparound when elapsedSkillMs resets after a completed attempt
    if (clampedElapsed < this.lastElapsedSkillMs) {
      this.attemptIndex += 1;
      this.firedMarkers.clear();
    }

    if (!suppressEvents) {
      const sameGesture =
        this.attemptIndex === prevAttempt && subGesture === prevSubGesture;

      if (sameGesture) {
        if (phase > prevPhase) {
          this.emitMarkersInRange(
            clip.markers,
            this.attemptIndex,
            subGesture,
            prevPhase,
            phase,
            false,
            triggeredEvents,
          );
        }
      } else {
        // Wrapped to a new sub-gesture or new attempt:
        // 1) Process remaining tail of previous sub-gesture: (prevPhase, 1]
        this.emitMarkersInRange(
          clip.markers,
          prevAttempt,
          prevSubGesture,
          prevPhase,
          1,
          false,
          triggeredEvents,
        );
        // 2) Process head of current sub-gesture: [0, phase]
        this.emitMarkersInRange(
          clip.markers,
          this.attemptIndex,
          subGesture,
          0,
          phase,
          true,
          triggeredEvents,
        );
      }
    }

    this.lastElapsedSkillMs = clampedElapsed;
    this.lastPhase = phase;
    this.lastSubGesture = subGesture;

    const s = Math.min(1, Math.max(0, this.blendElapsedSec / entryDurationSec));
    this.resultBuffer.phase = phase;
    this.resultBuffer.frameFloat = frameFloat;
    this.resultBuffer.subGesture = subGesture;
    this.resultBuffer.attemptIndex = this.attemptIndex;
    this.resultBuffer.entryWeight = s * s * (3 - 2 * s);
    return this.resultBuffer;
  }

  private emitMarkersInRange(
    markers: readonly ClipEventMarker[],
    attemptIdx: number,
    subIdx: number,
    fromPhase: number,
    toPhase: number,
    includeStart: boolean,
    outEvents: string[],
  ): void {
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const afterStart = includeStart ? m.phase >= fromPhase : m.phase > fromPhase;
      if (afterStart && m.phase <= toPhase) {
        const key = `${attemptIdx}:${subIdx}:${m.event}`;
        if (!this.firedMarkers.has(key)) {
          this.firedMarkers.add(key);
          outEvents.push(m.event);
        }
      }
    }
  }
}
