import * as THREE from 'three';
import type {
  CharacterBodyType,
  CharacterLoadout,
  ToolId,
  WorldInteractableKind,
} from '../types/contracts';
import { sanitizeCharacterAppearance } from './appearanceCatalog';
import {
  createAppearanceBeardMesh,
  createAppearanceBootsOverlay,
  createAppearanceBottomOverlay,
  createAppearanceHairMesh,
  createAppearanceTopOverlay,
} from './appearanceMeshes';
import {
  DEFAULT_CHARACTER_LOADOUT,
  resolveToolForAction,
  type CharacterActionType,
} from './catalog';
import {
  createAmuletMesh,
  createForearmArmorMesh,
  createHelmMesh,
  createKiteshieldMesh,
  createPlateskirtMesh,
  createShinArmorMesh,
  createSkillcapeMesh,
  createThighArmorMesh,
  createTorsoArmorMesh,
  createUpperArmArmorMesh,
} from './equipment';
import {
  isGlbAssetId,
  isGlbAssetLoaded,
  isSharedGlbResource,
  onGlbAssetLoaded,
  type GlbAssetId,
} from './glbAssetCache';
import {
  SkillActionClock,
  computeContactLockWeight,
  computeFlyRodBendRad,
  computeFootPlantTargets,
  computeGloveFingerAngles,
  computeNetBagAngleRad,
  computeRigidGripWorld,
  createEvaluatedSkillPose,
  createFootPlantTargets,
  createTwoBoneIKResult,
  evaluateSkillClipPose,
  getPreferredElbowDir,
  getPreferredKneeDir,
  isRigidTwoHandedClip,
  resolveSkillClipId,
  solveTwoBoneIK,
  type EvaluatedSkillPose,
  type FootPlantTargets,
  type TwoBoneIKResult,
} from './skillAnimationSolver';
import { GLB_ASSET_MARKERS, type SkillClipId } from './skillPosesData';
import { createGlbPropOrResourceMesh, createToolMesh } from './tools';

export interface SkillAnimationContext {
  nodeKind?: WorldInteractableKind | null;
  heatSourceKind?: 'cooking_range' | 'campfire' | null;
  startedAt?: number;
  targetNodeId?: string | null;
  targetItem?: string | null;
  elapsedSkillMs?: number;
  tickDurationMs?: number;
  isAfkCatchup?: boolean;
  /** Local-space contact offset delta to align tool tip with real world surface */
  contactOffsetLocal?: THREE.Vector3 | null;
  /** World-space target contact point (for Terran Cutter beam endpoint or fishing float) */
  contactPointWorld?: THREE.Vector3 | null;
  /** Live river water Y in actor-local space (waterY - actorY) */
  waterLocalY?: number | null;
  /** Whether the current cooking cycle just confirmed fish_cooked (swaps raw->cooked) */
  cookedReady?: boolean;
  /** Whether renewing an existing campfire (hides demonstration ground logs) */
  isRenewingFire?: boolean;
}

export interface SkillAnimationFrameResult {
  clipId: SkillClipId | null;
  phase: number;
  frameFloat: number;
  triggeredEvents: readonly string[];
  /** Tool contact point in world space (updated when clip is active) */
  contactWorldPos: THREE.Vector3 | null;
}

const EMPTY_EVENTS: readonly string[] = Object.freeze([]);
const IDENTITY_QUAT = new THREE.Quaternion();
const UP_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const COVO_WRIST_OFFSET_R = new THREE.Quaternion().setFromAxisAngle(
  Z_AXIS,
  Math.PI / 2,
);
const COVO_WRIST_OFFSET_L = new THREE.Quaternion().setFromAxisAngle(
  Z_AXIS,
  -Math.PI / 2,
);
const FLAT_HANDLE_WRIST_OFFSET_R = new THREE.Quaternion().setFromAxisAngle(
  X_AXIS,
  Math.PI / 2,
);
const FLIPPED_FOOD_QUAT = new THREE.Quaternion().setFromAxisAngle(X_AXIS, Math.PI);

const REST_HIPS_Y = 0.75;
const TORSO_LOCAL_Y = 0.28;
const SHOULDER_LOCAL_Y = 0.18;
const UPPER_ARM_LEN = 0.25;
const FOREARM_LEN = 0.265;
const UPPER_LEG_LEN = 0.34;
const SHIN_LEN = 0.325;
const LINE_SEGMENTS = 5;
const LINE_POINTS = LINE_SEGMENTS + 1;
const TERRAN_BEAM_RAMP_SEC = 0.08;
const FALLBACK_SKILL_TICK_MS = 2400;

const VALID_LOG_IDS = new Set<GlbAssetId>([
  'logs',
  'oak_logs',
  'willow_logs',
  'yew_logs',
  'magic_logs',
  'redwood_logs',
]);

const VALID_FISH_IDS = new Set<GlbAssetId>([
  'raw_shrimps',
  'shrimps',
  'raw_trout',
  'trout',
  'raw_lobster',
  'lobster',
  'raw_swordfish',
  'swordfish',
  'raw_shark',
  'shark',
  'raw_anglerfish',
  'anglerfish',
]);

// Module-level scratch objects for zero-allocation per-frame animation
const _objPos = new THREE.Vector3();
const _objQuat = new THREE.Quaternion();
const _handTargetR = new THREE.Vector3();
const _handTargetL = new THREE.Vector3();
const _torsoActorPos = new THREE.Vector3();
const _shoulderPosR = new THREE.Vector3();
const _shoulderPosL = new THREE.Vector3();
const _hipPosR = new THREE.Vector3();
const _hipPosL = new THREE.Vector3();
const _poleDirR = new THREE.Vector3();
const _poleDirL = new THREE.Vector3();
const _kneePoleR = new THREE.Vector3();
const _kneePoleL = new THREE.Vector3();
const _bootQuatL = new THREE.Quaternion();
const _bootQuatR = new THREE.Quaternion();
const _strikeRotation = new THREE.Quaternion();
const _strikeEuler = new THREE.Euler();
const _gripDelta = new THREE.Vector3();
const _wristTargetQuat = new THREE.Quaternion();
const _beamStart = new THREE.Vector3();
const _beamEnd = new THREE.Vector3();
const _beamDir = new THREE.Vector3();
const _beamMid = new THREE.Vector3();
const _lineStart = new THREE.Vector3();
const _lineEnd = new THREE.Vector3();
const _lineMid = new THREE.Vector3();
const _floatTarget = new THREE.Vector3();
const _floatPos = new THREE.Vector3();
const _foodPos = new THREE.Vector3();
const _foodQuat = new THREE.Quaternion();
const _gratePos = new THREE.Vector3();
const _turnerFoodPos = new THREE.Vector3();

export function disposeObject3D(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
      const geo = obj.geometry;
      if (geo && !isSharedGlbResource(geo) && !disposedGeometries.has(geo)) {
        disposedGeometries.add(geo);
        geo.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          if (mat && !isSharedGlbResource(mat) && !disposedMaterials.has(mat)) {
            disposedMaterials.add(mat);
            mat.dispose();
          }
        }
      } else if (
        obj.material &&
        !isSharedGlbResource(obj.material) &&
        !disposedMaterials.has(obj.material)
      ) {
        disposedMaterials.add(obj.material);
        obj.material.dispose();
      }
    }
  });
}

function clearGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject3D(child);
  }
}

function resolveActionAssetId(clipId: SkillClipId, targetTool: ToolId): GlbAssetId {
  switch (clipId) {
    case 'talho':
      return targetTool.endsWith('_axe') && isGlbAssetId(targetTool)
        ? targetTool
        : 'bronze_axe';
    case 'veio':
      return targetTool.endsWith('_pickaxe') && isGlbAssetId(targetTool)
        ? targetTool
        : 'bronze_pickaxe';
    case 'cutter_lenha':
    case 'cutter_pedra':
      return 'terran_cutter';
    case 'rede':
      return 'small_net';
    case 'mosca':
      return 'fly_fishing_rod';
    case 'covo':
      return 'lobster_pot';
    case 'arpao_espada':
    case 'arpao_tubarao':
    case 'arpao_abissal':
      return 'harpoon';
    case 'pederneira':
      return 'striker';
    case 'chapa':
    case 'braseiro':
      return 'turner';
  }
}

function resolveLogAssetId(targetItem?: string | null): GlbAssetId {
  if (targetItem && isGlbAssetId(targetItem) && VALID_LOG_IDS.has(targetItem)) {
    return targetItem;
  }
  return 'logs';
}

function resolveFoodAssetId(
  targetItem?: string | null,
  cookedReady?: boolean,
): GlbAssetId {
  if (targetItem && isGlbAssetId(targetItem) && VALID_FISH_IDS.has(targetItem)) {
    if (cookedReady && targetItem.startsWith('raw_')) {
      const cooked = targetItem.slice(4);
      if (isGlbAssetId(cooked) && VALID_FISH_IDS.has(cooked)) {
        return cooked;
      }
    }
    return targetItem;
  }
  return cookedReady ? 'trout' : 'raw_trout';
}

export class OSRSCharacterAvatar {
  public readonly group: THREE.Group;
  private loadout: CharacterLoadout;

  private readonly hipsPivot: THREE.Group;
  private readonly torsoPivot: THREE.Group;
  private readonly headPivot: THREE.Group;
  private readonly neckAnchor: THREE.Group;
  private readonly capePivot: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly leftForearmPivot: THREE.Group;
  private readonly rightForearmPivot: THREE.Group;
  private readonly leftWristPivot: THREE.Group;
  private readonly rightWristPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;
  private readonly leftShinPivot: THREE.Group;
  private readonly rightShinPivot: THREE.Group;
  private readonly leftAnklePivot: THREE.Group;
  private readonly rightAnklePivot: THREE.Group;

  private readonly torsoMeshSlot: THREE.Group;
  private readonly plateskirtMeshSlot: THREE.Group;
  private readonly headMeshSlot: THREE.Group;
  private readonly leftUpperArmMeshSlot: THREE.Group;
  private readonly rightUpperArmMeshSlot: THREE.Group;
  private readonly leftForearmMeshSlot: THREE.Group;
  private readonly rightForearmMeshSlot: THREE.Group;
  private readonly leftThighMeshSlot: THREE.Group;
  private readonly rightThighMeshSlot: THREE.Group;
  private readonly leftShinMeshSlot: THREE.Group;
  private readonly rightShinMeshSlot: THREE.Group;
  private readonly shieldAnchor: THREE.Group;
  private readonly toolAnchor: THREE.Group;

  // Actor-local object-first root & slots for skill animations
  private readonly actionObjectRoot: THREE.Group;
  private readonly actionToolSlot: THREE.Group;
  private readonly secondaryPropSlot: THREE.Group;
  private readonly groundPropSlot: THREE.Group;
  private readonly foodSlot: THREE.Group;
  private readonly floatSlot: THREE.Group;
  private readonly dynamicLineMesh: THREE.Line;
  private readonly dynamicLinePositions: Float32Array;
  private readonly dynamicLineMaterial: THREE.LineBasicMaterial;
  private readonly laserBeamMesh: THREE.Mesh;
  private readonly laserBeamMaterial: THREE.MeshBasicMaterial;

  // Cached animated sub-nodes (refreshed on mount/hot-swap, zero per-frame lookups)
  private leftGloveFingers: THREE.Object3D | null = null;
  private leftGloveThumb: THREE.Object3D | null = null;
  private rightGloveFingers: THREE.Object3D | null = null;
  private rightGloveThumb: THREE.Object3D | null = null;
  private leftBootToe: THREE.Object3D | null = null;
  private rightBootToe: THREE.Object3D | null = null;
  private flyRodMid: THREE.Object3D | null = null;
  private flyRodTip: THREE.Object3D | null = null;
  private netBagNode: THREE.Object3D | null = null;
  private terranAnimatedMaterials: THREE.MeshStandardMaterial[] = [];

  // Tracked mounted asset IDs for slots
  private displayedTool: ToolId = 'none';
  private mountedActionAssetId: GlbAssetId | null = null;
  private mountedSecondaryAssetId: GlbAssetId | null = null;
  private mountedGroundAssetId: GlbAssetId | null = null;
  private mountedFoodAssetId: GlbAssetId | null = null;
  private mountedFloatLoaded = false;

  // GLB async hot-swap subscription handles
  private readonly coreGlbUnsubscribes: (() => void)[] = [];
  private readonly slotGlbUnsubscribes = new Map<string, () => void>();

  // Per-avatar skill animation state & pre-allocated solver buffers
  private readonly skillClock = new SkillActionClock();
  private readonly poseBuffer: EvaluatedSkillPose = createEvaluatedSkillPose();
  private readonly footTargetsBuffer: FootPlantTargets = createFootPlantTargets();
  private readonly ikArmR: TwoBoneIKResult = createTwoBoneIKResult();
  private readonly ikArmL: TwoBoneIKResult = createTwoBoneIKResult();
  private readonly ikLegR: TwoBoneIKResult = createTwoBoneIKResult();
  private readonly ikLegL: TwoBoneIKResult = createTwoBoneIKResult();
  private readonly lastElbowNormalR = new THREE.Vector3(0, 0, -1);
  private readonly lastElbowNormalL = new THREE.Vector3(0, 0, -1);
  private readonly lastKneeNormalR = new THREE.Vector3(0, 0, 1);
  private readonly lastKneeNormalL = new THREE.Vector3(0, 0, 1);
  private readonly contactWorldPosBuffer = new THREE.Vector3();

  private readonly entryLeft = new THREE.Vector3();
  private readonly entryHandle = new THREE.Vector3();
  private readonly entryRotation = new THREE.Quaternion();
  private readonly entryHipsPos = new THREE.Vector3(0, REST_HIPS_Y, 0);
  private readonly entryTorsoQuat = new THREE.Quaternion();
  private readonly entryHeadQuat = new THREE.Quaternion();
  private entryCapeRx = 0;

  private activeSkillClipId: SkillClipId | null = null;
  private fallbackSkillElapsedMs = 0;
  private fallbackStartedAt = 0;
  private terranBeamIntensity = 0;
  private lastElapsedSec: number | null = null;
  private updateLavaCape?: (elapsedSec: number) => void;

  public constructor(initialLoadout?: Partial<CharacterLoadout>) {
    this.loadout = {
      ...DEFAULT_CHARACTER_LOADOUT,
      ...initialLoadout,
    };

    this.group = new THREE.Group();
    // Frente +Z. As poses foram desenhadas com a direita em +X.
    this.group.scale.x = -1;
    this.group.name = `osrs_avatar_${this.loadout.username}`;

    // Articulated OSRS Rig Hierarchy (total height ~1.72 units)
    this.hipsPivot = new THREE.Group();
    this.hipsPivot.name = 'hips_pivot';
    this.hipsPivot.position.set(0, REST_HIPS_Y, 0);
    this.group.add(this.hipsPivot);

    // Optional Plateskirt slot (populated for female characters)
    this.plateskirtMeshSlot = new THREE.Group();
    this.plateskirtMeshSlot.name = 'plateskirt_slot';
    this.plateskirtMeshSlot.position.set(0, -0.01, 0);
    this.hipsPivot.add(this.plateskirtMeshSlot);

    // Legs (articulated hip + knee + ankle joints)
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.name = 'left_leg_pivot';
    this.leftLegPivot.position.set(-0.125, 0, 0);
    this.hipsPivot.add(this.leftLegPivot);
    this.leftThighMeshSlot = new THREE.Group();
    this.leftLegPivot.add(this.leftThighMeshSlot);

    this.leftShinPivot = new THREE.Group();
    this.leftShinPivot.name = 'left_shin_pivot';
    this.leftShinPivot.position.set(0, -UPPER_LEG_LEN, 0);
    this.leftLegPivot.add(this.leftShinPivot);
    this.leftShinMeshSlot = new THREE.Group();
    this.leftShinPivot.add(this.leftShinMeshSlot);

    this.leftAnklePivot = new THREE.Group();
    this.leftAnklePivot.name = 'left_ankle_pivot';
    this.leftAnklePivot.position.set(0, -SHIN_LEN, 0);
    this.leftShinPivot.add(this.leftAnklePivot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.name = 'right_leg_pivot';
    this.rightLegPivot.position.set(0.125, 0, 0);
    this.hipsPivot.add(this.rightLegPivot);
    this.rightThighMeshSlot = new THREE.Group();
    this.rightLegPivot.add(this.rightThighMeshSlot);

    this.rightShinPivot = new THREE.Group();
    this.rightShinPivot.name = 'right_shin_pivot';
    this.rightShinPivot.position.set(0, -UPPER_LEG_LEN, 0);
    this.rightLegPivot.add(this.rightShinPivot);
    this.rightShinMeshSlot = new THREE.Group();
    this.rightShinPivot.add(this.rightShinMeshSlot);

    this.rightAnklePivot = new THREE.Group();
    this.rightAnklePivot.name = 'right_ankle_pivot';
    this.rightAnklePivot.position.set(0, -SHIN_LEN, 0);
    this.rightShinPivot.add(this.rightAnklePivot);

    // Torso
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.name = 'torso_pivot';
    this.torsoPivot.position.set(0, TORSO_LOCAL_Y, 0);
    this.hipsPivot.add(this.torsoPivot);
    this.torsoMeshSlot = new THREE.Group();
    this.torsoPivot.add(this.torsoMeshSlot);

    // Head
    this.headPivot = new THREE.Group();
    this.headPivot.name = 'head_pivot';
    this.headPivot.position.set(0, 0.42, 0);
    this.torsoPivot.add(this.headPivot);
    this.headMeshSlot = new THREE.Group();
    this.headPivot.add(this.headMeshSlot);

    // Neck / Amulet
    this.neckAnchor = new THREE.Group();
    this.neckAnchor.name = 'neck_anchor';
    this.neckAnchor.position.set(0, 0.26, 0);
    this.torsoPivot.add(this.neckAnchor);

    // Skillcape
    this.capePivot = new THREE.Group();
    this.capePivot.name = 'cape_pivot';
    this.capePivot.position.set(0, 0.26, -0.1);
    this.torsoPivot.add(this.capePivot);

    // Left Arm (shoulder + elbow + wrist) + Kiteshield
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.name = 'left_arm_pivot';
    this.leftArmPivot.position.set(-0.29, SHOULDER_LOCAL_Y, 0);
    this.torsoPivot.add(this.leftArmPivot);
    this.leftUpperArmMeshSlot = new THREE.Group();
    this.leftArmPivot.add(this.leftUpperArmMeshSlot);

    this.leftForearmPivot = new THREE.Group();
    this.leftForearmPivot.name = 'left_forearm_pivot';
    this.leftForearmPivot.position.set(0, -UPPER_ARM_LEN, 0);
    this.leftArmPivot.add(this.leftForearmPivot);
    this.leftForearmMeshSlot = new THREE.Group();
    this.leftForearmPivot.add(this.leftForearmMeshSlot);

    this.leftWristPivot = new THREE.Group();
    this.leftWristPivot.name = 'left_wrist_pivot';
    this.leftWristPivot.position.set(0, -FOREARM_LEN, 0);
    this.leftForearmPivot.add(this.leftWristPivot);

    this.shieldAnchor = new THREE.Group();
    this.shieldAnchor.name = 'shield_anchor';
    this.shieldAnchor.position.set(-0.08, -0.14, 0.06);
    this.shieldAnchor.rotation.y = -Math.PI / 2 + 0.22;
    this.leftForearmPivot.add(this.shieldAnchor);

    // Right Arm (shoulder + elbow + wrist) + Idle/Walk/Sit Tool Anchor
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.name = 'right_arm_pivot';
    this.rightArmPivot.position.set(0.29, SHOULDER_LOCAL_Y, 0);
    this.torsoPivot.add(this.rightArmPivot);
    this.rightUpperArmMeshSlot = new THREE.Group();
    this.rightArmPivot.add(this.rightUpperArmMeshSlot);

    this.rightForearmPivot = new THREE.Group();
    this.rightForearmPivot.name = 'right_forearm_pivot';
    this.rightForearmPivot.position.set(0, -UPPER_ARM_LEN, 0);
    this.rightArmPivot.add(this.rightForearmPivot);
    this.rightForearmMeshSlot = new THREE.Group();
    this.rightForearmPivot.add(this.rightForearmMeshSlot);

    this.rightWristPivot = new THREE.Group();
    this.rightWristPivot.name = 'right_wrist_pivot';
    this.rightWristPivot.position.set(0, -FOREARM_LEN, 0);
    this.rightForearmPivot.add(this.rightWristPivot);

    this.toolAnchor = new THREE.Group();
    this.toolAnchor.name = 'tool_anchor';
    this.toolAnchor.position.set(0, -0.26, 0.04);
    this.toolAnchor.rotation.x = 0.35;
    this.rightForearmPivot.add(this.toolAnchor);

    // Actor-local Object-First Root for active skill animations
    this.actionObjectRoot = new THREE.Group();
    this.actionObjectRoot.name = 'action_object_root';
    this.actionObjectRoot.visible = false;
    this.group.add(this.actionObjectRoot);

    this.actionToolSlot = new THREE.Group();
    this.actionToolSlot.name = 'action_tool_slot';
    this.actionObjectRoot.add(this.actionToolSlot);

    this.secondaryPropSlot = new THREE.Group();
    this.secondaryPropSlot.name = 'secondary_prop_slot';
    this.secondaryPropSlot.visible = false;
    this.actionObjectRoot.add(this.secondaryPropSlot);

    this.groundPropSlot = new THREE.Group();
    this.groundPropSlot.name = 'ground_prop_slot';
    this.groundPropSlot.visible = false;
    this.actionObjectRoot.add(this.groundPropSlot);

    this.foodSlot = new THREE.Group();
    this.foodSlot.name = 'food_slot';
    this.foodSlot.visible = false;
    this.actionObjectRoot.add(this.foodSlot);

    this.floatSlot = new THREE.Group();
    this.floatSlot.name = 'float_slot';
    this.floatSlot.visible = false;
    this.actionObjectRoot.add(this.floatSlot);

    // Dynamic 5-segment line (fishing line for mosca, rope for covo)
    this.dynamicLinePositions = new Float32Array(LINE_POINTS * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.dynamicLinePositions, 3),
    );
    this.dynamicLineMaterial = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
    this.dynamicLineMesh = new THREE.Line(lineGeo, this.dynamicLineMaterial);
    this.dynamicLineMesh.name = 'skill_dynamic_line';
    this.dynamicLineMesh.visible = false;
    this.dynamicLineMesh.frustumCulled = false;
    this.actionObjectRoot.add(this.dynamicLineMesh);

    // Dynamic laser beam for Terran Cutter (cutter_lenha / cutter_pedra)
    const beamGeo = new THREE.CylinderGeometry(0.012, 0.016, 1, 6, 1, true);
    this.laserBeamMaterial = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.laserBeamMesh = new THREE.Mesh(beamGeo, this.laserBeamMaterial);
    this.laserBeamMesh.name = 'terran_laser_beam';
    this.laserBeamMesh.visible = false;
    this.actionObjectRoot.add(this.laserBeamMesh);

    // Mount GLB/fallback gloves & boots and subscribe for async hot-swap
    this.mountGlove('L');
    this.mountGlove('R');
    this.mountBoot('L');
    this.mountBoot('R');
    this.coreGlbUnsubscribes.push(
      onGlbAssetLoaded('glove_L', () => this.mountGlove('L')),
      onGlbAssetLoaded('glove_R', () => this.mountGlove('R')),
      onGlbAssetLoaded('boot_L', () => this.mountBoot('L')),
      onGlbAssetLoaded('boot_R', () => this.mountBoot('R')),
    );

    this.rebuildVisuals();
  }

  private mountGlove(side: 'L' | 'R'): void {
    const assetId: GlbAssetId = side === 'L' ? 'glove_L' : 'glove_R';
    const pivot = side === 'L' ? this.leftWristPivot : this.rightWristPivot;
    clearGroup(pivot);
    const mesh = createGlbPropOrResourceMesh(assetId);
    if (mesh) {
      if (mesh.userData.isGlbAsset) {
        // GLB gloves are authored with cuff along -Z and fingers along +Z;
        // rotate +90° around X so cuff (+Y) joins seamlessly into the forearm (-Y)
        // and fingers hang naturally downward (-Y) with thumb forward (+Z).
        mesh.rotation.x = Math.PI / 2;
        mesh.position.y = -0.024;
      }
      pivot.add(mesh);
      const fingers = mesh.getObjectByName('fingers') ?? null;
      const thumb = mesh.getObjectByName('thumb') ?? null;
      if (side === 'L') {
        this.leftGloveFingers = fingers;
        this.leftGloveThumb = thumb;
      } else {
        this.rightGloveFingers = fingers;
        this.rightGloveThumb = thumb;
      }
    } else if (side === 'L') {
      this.leftGloveFingers = null;
      this.leftGloveThumb = null;
    } else {
      this.rightGloveFingers = null;
      this.rightGloveThumb = null;
    }
  }

  private mountBoot(side: 'L' | 'R'): void {
    const assetId: GlbAssetId = side === 'L' ? 'boot_L' : 'boot_R';
    const pivot = side === 'L' ? this.leftAnklePivot : this.rightAnklePivot;
    clearGroup(pivot);
    const mesh = createGlbPropOrResourceMesh(assetId);
    if (mesh) {
      pivot.add(mesh);
      const toe = mesh.getObjectByName('toe') ?? null;
      if (side === 'L') {
        this.leftBootToe = toe;
      } else {
        this.rightBootToe = toe;
      }
    } else if (side === 'L') {
      this.leftBootToe = null;
    } else {
      this.rightBootToe = null;
    }
  }

  private subscribeSlotHotSwap(
    slotKey: string,
    assetId: GlbAssetId,
    onLoaded: () => void,
  ): void {
    const prev = this.slotGlbUnsubscribes.get(slotKey);
    if (prev) {
      prev();
      this.slotGlbUnsubscribes.delete(slotKey);
    }
    if (!isGlbAssetLoaded(assetId)) {
      const unsub = onGlbAssetLoaded(assetId, () => {
        onLoaded();
      });
      this.slotGlbUnsubscribes.set(slotKey, unsub);
    }
  }

  private clearSlotHotSwap(slotKey: string): void {
    const prev = this.slotGlbUnsubscribes.get(slotKey);
    if (prev) {
      prev();
      this.slotGlbUnsubscribes.delete(slotKey);
    }
  }

  public getLoadout(): CharacterLoadout {
    return { ...this.loadout };
  }

  public setLoadout(nextLoadout: CharacterLoadout): void {
    this.loadout = {
      ...this.loadout,
      ...nextLoadout,
    };
    this.group.name = `osrs_avatar_${this.loadout.username}`;
    this.rebuildVisuals();
  }

  public getEffectiveTool(
    actionType: CharacterActionType = 'idle',
    explicitToolOverride?: ToolId,
  ): ToolId {
    return resolveToolForAction(
      actionType,
      this.loadout.heldTool,
      explicitToolOverride,
    );
  }

  public getDisplayedTool(): ToolId {
    return this.displayedTool;
  }

  private setDisplayedTool(toolId: ToolId, forceRebuild = false): void {
    if (
      !forceRebuild &&
      this.displayedTool === toolId &&
      (toolId === 'none' || this.toolAnchor.children.length > 0)
    ) {
      return;
    }
    this.displayedTool = toolId;
    clearGroup(this.toolAnchor);
    if (toolId !== 'none') {
      this.toolAnchor.add(createToolMesh(toolId));
      if (isGlbAssetId(toolId)) {
        this.subscribeSlotHotSwap('toolAnchor', toolId, () => {
          if (this.displayedTool === toolId) {
            this.setDisplayedTool(toolId, true);
          }
        });
      } else {
        this.clearSlotHotSwap('toolAnchor');
      }
    } else {
      this.clearSlotHotSwap('toolAnchor');
    }
  }

  private mountActionTool(assetId: GlbAssetId, forceRebuild = false): void {
    if (
      !forceRebuild &&
      this.mountedActionAssetId === assetId &&
      this.actionToolSlot.children.length > 0
    ) {
      return;
    }
    this.mountedActionAssetId = assetId;
    clearGroup(this.actionToolSlot);
    this.flyRodMid = null;
    this.flyRodTip = null;
    this.netBagNode = null;
    this.terranAnimatedMaterials = [];

    const mesh =
      assetId === 'striker' || assetId === 'turner'
        ? createGlbPropOrResourceMesh(assetId)
        : createToolMesh(assetId as ToolId);

    if (mesh) {
      this.actionToolSlot.add(mesh);
      if (assetId === 'fly_fishing_rod') {
        this.flyRodMid = mesh.getObjectByName('mid') ?? null;
        this.flyRodTip = mesh.getObjectByName('tip') ?? null;
      } else if (assetId === 'small_net') {
        this.netBagNode = mesh.getObjectByName('bag') ?? null;
      } else if (assetId === 'terran_cutter') {
        this.collectTerranAnimatedMaterials(mesh);
      }
    }

    this.subscribeSlotHotSwap('actionTool', assetId, () => {
      if (this.mountedActionAssetId === assetId) {
        this.mountActionTool(assetId, true);
      }
    });
  }

  private collectTerranAnimatedMaterials(root: THREE.Object3D): void {
    const mats: THREE.MeshStandardMaterial[] = [];
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const meshName = obj.name.toLowerCase();
      const meshMatches = meshName === 'lens' || meshName === 'plasma';
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of list) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        const matName = mat.name.toLowerCase();
        if (
          meshMatches ||
          matName === 'lens' ||
          matName === 'plasma' ||
          mat.emissiveIntensity > 0.5
        ) {
          if (!mats.includes(mat)) {
            mats.push(mat);
          }
        }
      }
    });
    this.terranAnimatedMaterials = mats;
  }

  private mountSecondaryProp(assetId: GlbAssetId | null, forceRebuild = false): void {
    if (assetId === null) {
      this.secondaryPropSlot.visible = false;
      return;
    }
    this.secondaryPropSlot.visible = true;
    if (
      !forceRebuild &&
      this.mountedSecondaryAssetId === assetId &&
      this.secondaryPropSlot.children.length > 0
    ) {
      return;
    }
    this.mountedSecondaryAssetId = assetId;
    clearGroup(this.secondaryPropSlot);
    const mesh = createGlbPropOrResourceMesh(assetId);
    if (mesh) {
      this.secondaryPropSlot.add(mesh);
    }
    this.subscribeSlotHotSwap('secondaryProp', assetId, () => {
      if (this.mountedSecondaryAssetId === assetId) {
        this.mountSecondaryProp(assetId, true);
      }
    });
  }

  private mountGroundProp(assetId: GlbAssetId | null, forceRebuild = false): void {
    if (assetId === null) {
      this.groundPropSlot.visible = false;
      return;
    }
    this.groundPropSlot.visible = true;
    if (
      !forceRebuild &&
      this.mountedGroundAssetId === assetId &&
      this.groundPropSlot.children.length > 0
    ) {
      return;
    }
    this.mountedGroundAssetId = assetId;
    clearGroup(this.groundPropSlot);
    const mesh = createGlbPropOrResourceMesh(assetId);
    if (mesh) {
      this.groundPropSlot.add(mesh);
    }
    this.subscribeSlotHotSwap('groundProp', assetId, () => {
      if (this.mountedGroundAssetId === assetId) {
        this.mountGroundProp(assetId, true);
      }
    });
  }

  private mountFoodProp(assetId: GlbAssetId | null, forceRebuild = false): void {
    if (assetId === null) {
      this.foodSlot.visible = false;
      return;
    }
    this.foodSlot.visible = true;
    if (
      !forceRebuild &&
      this.mountedFoodAssetId === assetId &&
      this.foodSlot.children.length > 0
    ) {
      return;
    }
    this.mountedFoodAssetId = assetId;
    clearGroup(this.foodSlot);
    const mesh = createGlbPropOrResourceMesh(assetId);
    if (mesh) {
      this.foodSlot.add(mesh);
    }
    this.subscribeSlotHotSwap('food', assetId, () => {
      if (this.mountedFoodAssetId === assetId) {
        this.mountFoodProp(assetId, true);
      }
    });
  }

  private ensureFloatMounted(forceRebuild = false): void {
    if (
      !forceRebuild &&
      this.mountedFloatLoaded &&
      this.floatSlot.children.length > 0
    ) {
      return;
    }
    this.mountedFloatLoaded = true;
    clearGroup(this.floatSlot);
    const mesh = createGlbPropOrResourceMesh('float');
    if (mesh) {
      this.floatSlot.add(mesh);
    }
    this.subscribeSlotHotSwap('float', 'float', () => {
      this.ensureFloatMounted(true);
    });
  }

  private applyGloveGrip(side: 'L' | 'R', gripPercent: number): void {
    const angles = computeGloveFingerAngles(gripPercent, side);
    const fingers = side === 'L' ? this.leftGloveFingers : this.rightGloveFingers;
    const thumb = side === 'L' ? this.leftGloveThumb : this.rightGloveThumb;
    if (fingers) {
      fingers.rotation.y = angles.fingersY;
    }
    if (thumb) {
      thumb.rotation.y = angles.thumbY;
    }
  }

  private updateDynamicLine(
    start: THREE.Vector3,
    end: THREE.Vector3,
    sag: number,
    midPoint?: THREE.Vector3,
  ): void {
    const pos = this.dynamicLinePositions;
    if (midPoint) {
      // 3-point polyline (e.g., handL -> handR -> pot rope) distributed across 5 segments
      for (let i = 0; i < LINE_POINTS; i++) {
        const u = i / LINE_SEGMENTS;
        let x: number;
        let y: number;
        let z: number;
        if (u <= 0.25) {
          const t = u / 0.25;
          x = start.x + (midPoint.x - start.x) * t;
          y = start.y + (midPoint.y - start.y) * t;
          z = start.z + (midPoint.z - start.z) * t;
        } else {
          const t = (u - 0.25) / 0.75;
          x = midPoint.x + (end.x - midPoint.x) * t;
          y = midPoint.y + (end.y - midPoint.y) * t - sag * 4 * t * (1 - t);
          z = midPoint.z + (end.z - midPoint.z) * t;
        }
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
      }
    } else {
      for (let i = 0; i < LINE_POINTS; i++) {
        const u = i / LINE_SEGMENTS;
        pos[i * 3] = start.x + (end.x - start.x) * u;
        pos[i * 3 + 1] = start.y + (end.y - start.y) * u - sag * 4 * u * (1 - u);
        pos[i * 3 + 2] = start.z + (end.z - start.z) * u;
      }
    }
    const attr = this.dynamicLineMesh.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  private rebuildVisuals(): void {
    const skinColor =
      this.loadout.skinColor ?? DEFAULT_CHARACTER_LOADOUT.skinColor ?? '#e5b887';
    const bodyType: CharacterBodyType = this.loadout.bodyType ?? 'male';
    const hairColor = this.loadout.hairColor ?? '#5c3317';
    const isFemale = bodyType === 'female';
    const { armorTrim, amulet, cape, heldTool } = this.loadout;

    // Clear previous meshes cleanly
    clearGroup(this.headMeshSlot);
    clearGroup(this.torsoMeshSlot);
    clearGroup(this.plateskirtMeshSlot);
    clearGroup(this.leftUpperArmMeshSlot);
    clearGroup(this.rightUpperArmMeshSlot);
    clearGroup(this.leftForearmMeshSlot);
    clearGroup(this.rightForearmMeshSlot);
    clearGroup(this.leftThighMeshSlot);
    clearGroup(this.rightThighMeshSlot);
    clearGroup(this.leftShinMeshSlot);
    clearGroup(this.rightShinMeshSlot);
    clearGroup(this.shieldAnchor);
    clearGroup(this.neckAnchor);
    clearGroup(this.capePivot);

    // Adapt shoulder/hip pivot widths and limb proportions
    this.leftArmPivot.position.x = isFemale ? -0.245 : -0.29;
    this.rightArmPivot.position.x = isFemale ? 0.245 : 0.29;
    this.leftLegPivot.position.x = isFemale ? -0.11 : -0.125;
    this.rightLegPivot.position.x = isFemale ? 0.11 : 0.125;

    const limbScaleX = isFemale ? 0.88 : 1;
    const limbScaleY = isFemale ? 0.98 : 1;
    const limbScaleZ = isFemale ? 0.88 : 1;
    this.leftUpperArmMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.rightUpperArmMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.leftForearmMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.rightForearmMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.leftThighMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.rightThighMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.leftShinMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);
    this.rightShinMeshSlot.scale.set(limbScaleX, limbScaleY, limbScaleZ);

    // Neck cylinder connecting head & torso (skip overlapping box head when sculpted head+face is used)
    const skinMat = new THREE.MeshStandardMaterial({
      color: skinColor,
      flatShading: true,
      roughness: 0.82,
      metalness: 0.04,
    });
    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.09, 0.14, 6),
      skinMat,
    );
    neckMesh.position.y = -0.1;
    this.headMeshSlot.add(neckMesh);

    const hasSculptedHead = isFemale || armorTrim === 'none';
    if (!hasSculptedHead) {
      const innerHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.22, 0.24),
        skinMat,
      );
      innerHead.position.y = 0.02;
      this.headMeshSlot.add(innerHead);
    }

    // Armor pieces
    this.headMeshSlot.add(createHelmMesh(armorTrim, bodyType, hairColor, skinColor));
    this.torsoMeshSlot.add(createTorsoArmorMesh(armorTrim, bodyType, skinColor));
    if (isFemale) {
      this.plateskirtMeshSlot.add(createPlateskirtMesh(armorTrim));
    }
    this.leftUpperArmMeshSlot.add(createUpperArmArmorMesh(armorTrim));
    this.rightUpperArmMeshSlot.add(createUpperArmArmorMesh(armorTrim));
    this.leftForearmMeshSlot.add(createForearmArmorMesh(armorTrim, skinColor));
    this.rightForearmMeshSlot.add(createForearmArmorMesh(armorTrim, skinColor));
    this.leftThighMeshSlot.add(createThighArmorMesh(armorTrim));
    this.rightThighMeshSlot.add(createThighArmorMesh(armorTrim));
    this.leftShinMeshSlot.add(createShinArmorMesh(armorTrim));
    this.rightShinMeshSlot.add(createShinArmorMesh(armorTrim));
    this.shieldAnchor.add(createKiteshieldMesh(armorTrim));
    this.shieldAnchor.visible = armorTrim !== 'none';

    // Free character appearance customization (hidden under closed helms/plate armor; restored when unequipped)
    if (this.loadout.appearance && armorTrim === 'none') {
      const app = sanitizeCharacterAppearance(this.loadout.appearance, bodyType);
      this.headMeshSlot.add(
        createAppearanceHairMesh(app.hairStyle, hairColor, bodyType),
      );
      if (bodyType === 'male' && app.beardStyle !== 'none') {
        this.headMeshSlot.add(createAppearanceBeardMesh(app.beardStyle, hairColor));
      }
      this.torsoMeshSlot.add(
        createAppearanceTopOverlay(app.topStyle, app.topColor, bodyType),
      );
      if (app.bottomStyle === 'skirt' || app.bottomStyle === 'long_skirt') {
        this.plateskirtMeshSlot.add(
          createAppearanceBottomOverlay(app.bottomStyle, app.bottomColor, 'pelvis'),
        );
      } else {
        this.leftThighMeshSlot.add(
          createAppearanceBottomOverlay(app.bottomStyle, app.bottomColor, 'thigh'),
        );
        this.rightThighMeshSlot.add(
          createAppearanceBottomOverlay(app.bottomStyle, app.bottomColor, 'thigh'),
        );
      }
      this.leftShinMeshSlot.add(
        createAppearanceBootsOverlay(app.bootsStyle, app.bootsColor),
      );
      this.rightShinMeshSlot.add(
        createAppearanceBootsOverlay(app.bootsStyle, app.bootsColor),
      );
    }

    // Amulet
    this.neckAnchor.add(createAmuletMesh(amulet));

    // Skillcape
    const capeResult = createSkillcapeMesh(cape);
    this.capePivot.add(capeResult.group);
    this.updateLavaCape = capeResult.updateLava;

    // Reset tool slot to preferred heldTool
    this.displayedTool = 'none';
    this.setDisplayedTool(heldTool, true);
  }

  private exitSkillClip(): void {
    if (this.activeSkillClipId === 'talho' || this.activeSkillClipId === 'veio') {
      this.rightForearmPivot.updateWorldMatrix(true, false);
      this.actionToolSlot.updateWorldMatrix(true, false);
      const local = this.rightForearmPivot.matrixWorld
        .clone()
        .invert()
        .multiply(this.actionToolSlot.matrixWorld);
      this.toolAnchor.quaternion.setFromRotationMatrix(local);
    }
    this.activeSkillClipId = null;
    this.skillClock.reset();
    this.fallbackSkillElapsedMs = 0;
    this.terranBeamIntensity = 0;
    this.actionObjectRoot.visible = false;
    this.secondaryPropSlot.visible = false;
    this.groundPropSlot.visible = false;
    this.foodSlot.visible = false;
    this.floatSlot.visible = false;
    this.dynamicLineMesh.visible = false;
    this.laserBeamMesh.visible = false;
    this.toolAnchor.visible = true;
    this.shieldAnchor.visible = this.loadout.armorTrim !== 'none';
  }

  public updateAnimation(
    actionType: CharacterActionType,
    elapsedSec: number,
    activeToolOverride?: ToolId,
    skillContext?: SkillAnimationContext,
  ): SkillAnimationFrameResult {
    // Automatically attach the matching skilling tool during skilling
    const targetTool = this.getEffectiveTool(actionType, activeToolOverride);
    this.setDisplayedTool(targetTool);

    // Animate Fire Cape lava if equipped
    if (this.updateLavaCape) {
      this.updateLavaCape(elapsedSec);
    }

    // Compute delta time for framerate-independent damping
    const dt =
      this.lastElapsedSec === null
        ? 0
        : Math.max(0.001, Math.min(0.1, elapsedSec - this.lastElapsedSec));
    const isFirstFrame = this.lastElapsedSec === null;
    this.lastElapsedSec = elapsedSec;

    const clipId = resolveSkillClipId(
      actionType,
      targetTool,
      skillContext?.nodeKind,
      skillContext?.heatSourceKind,
    );

    if (clipId !== null) {
      return this.updateSkillAnimation(
        clipId,
        targetTool,
        elapsedSec,
        dt,
        isFirstFrame,
        skillContext,
      );
    }

    // Exiting a skill clip back to idle / walking / sitting
    if (this.activeSkillClipId !== null) {
      this.exitSkillClip();
    }

    const blendAlpha = isFirstFrame ? 1 : 1 - Math.exp(-14 * dt);

    // Target pose defaults (baseline)
    let hipsY = REST_HIPS_Y;
    const hipsRx = 0;
    const hipsRy = 0;
    let hipsRz = 0;
    let torsoRx = 0;
    let torsoRy = 0;
    const torsoRz = 0;
    let headRx = 0;
    let headRy = 0;
    const headRz = 0;
    let leftArmRx = 0;
    const leftArmRy = 0;
    let leftArmRz = 0;
    let rightArmRx = 0;
    const rightArmRy = 0;
    let rightArmRz = 0;
    let leftForearmRx = 0;
    let rightForearmRx = 0;
    let leftLegRx = 0;
    let rightLegRx = 0;
    let leftShinRx = 0;
    let rightShinRx = 0;
    let capeRx = 0;
    const longHandle =
      targetTool.endsWith('_axe') ||
      targetTool.endsWith('_pickaxe') ||
      targetTool === 'harpoon' ||
      targetTool === 'fly_fishing_rod' ||
      targetTool === 'terran_cutter';
    const toolRx = longHandle ? 0.98 : 0.55;
    const toolRy = 0;
    const toolRz = longHandle ? -0.29 : -0.12;

    switch (actionType) {
      case 'idle': {
        const breath = Math.sin(elapsedSec * 2.1);
        hipsY = REST_HIPS_Y + breath * 0.015;
        torsoRx = breath * 0.02;
        leftArmRz = 0.08 + breath * 0.025;
        rightArmRz = -0.08 - breath * 0.025;
        leftForearmRx = -0.18 - breath * 0.03;
        rightForearmRx = -0.22 - breath * 0.03;
        headRy = Math.sin(elapsedSec * 0.7) * 0.09;
        headRx = Math.sin(elapsedSec * 1.05) * 0.03;
        capeRx = 0.07 + Math.sin(elapsedSec * 1.8) * 0.03;
        break;
      }

      case 'walking': {
        const stride = elapsedSec * 8.5;
        const swing = Math.sin(stride);
        const bounce = Math.abs(Math.cos(stride));
        hipsY = REST_HIPS_Y + bounce * 0.045;
        hipsRz = swing * 0.035;
        leftLegRx = swing * 0.65;
        rightLegRx = -swing * 0.65;
        leftShinRx = Math.max(0, -swing) * 0.54;
        rightShinRx = Math.max(0, swing) * 0.54;
        leftArmRx = -swing * 0.48;
        rightArmRx = swing * 0.52;
        leftForearmRx = -0.24 - Math.max(0, -swing) * 0.22;
        rightForearmRx = -0.22 - Math.max(0, swing) * 0.22;
        torsoRx = 0.06 + bounce * 0.03;
        torsoRy = swing * 0.1;
        headRx = -0.04;
        headRy = -swing * 0.04;
        capeRx = 0.24 + Math.abs(swing) * 0.14;
        break;
      }

      case 'sitting': {
        hipsY = 0.48;
        leftLegRx = -Math.PI / 2 + 0.12;
        rightLegRx = -Math.PI / 2 + 0.12;
        leftShinRx = Math.PI / 2 - 0.18;
        rightShinRx = Math.PI / 2 - 0.18;
        torsoRx = -0.06;
        leftArmRx = -0.35;
        rightArmRx = -0.35;
        leftForearmRx = -0.45;
        rightForearmRx = -0.45;
        headRy = Math.sin(elapsedSec * 0.85) * 0.16;
        capeRx = 0.22 + Math.sin(elapsedSec * 1.4) * 0.025;
        break;
      }

      default:
        break;
    }

    // Apply smooth exponential damping toward target pose
    const damp = (current: number, target: number): number =>
      current + (target - current) * blendAlpha;

    this.hipsPivot.position.set(
      damp(this.hipsPivot.position.x, 0),
      damp(this.hipsPivot.position.y, hipsY),
      damp(this.hipsPivot.position.z, 0),
    );
    this.hipsPivot.rotation.set(
      damp(this.hipsPivot.rotation.x, hipsRx),
      damp(this.hipsPivot.rotation.y, hipsRy),
      damp(this.hipsPivot.rotation.z, hipsRz),
    );
    this.torsoPivot.rotation.set(
      damp(this.torsoPivot.rotation.x, torsoRx),
      damp(this.torsoPivot.rotation.y, torsoRy),
      damp(this.torsoPivot.rotation.z, torsoRz),
    );
    this.headPivot.rotation.set(
      damp(this.headPivot.rotation.x, headRx),
      damp(this.headPivot.rotation.y, headRy),
      damp(this.headPivot.rotation.z, headRz),
    );
    this.leftArmPivot.rotation.set(
      damp(this.leftArmPivot.rotation.x, leftArmRx),
      damp(this.leftArmPivot.rotation.y, leftArmRy),
      damp(this.leftArmPivot.rotation.z, leftArmRz),
    );
    this.rightArmPivot.rotation.set(
      damp(this.rightArmPivot.rotation.x, rightArmRx),
      damp(this.rightArmPivot.rotation.y, rightArmRy),
      damp(this.rightArmPivot.rotation.z, rightArmRz),
    );
    this.leftForearmPivot.rotation.set(
      damp(this.leftForearmPivot.rotation.x, leftForearmRx),
      damp(this.leftForearmPivot.rotation.y, 0),
      damp(this.leftForearmPivot.rotation.z, 0),
    );
    this.rightForearmPivot.rotation.set(
      damp(this.rightForearmPivot.rotation.x, rightForearmRx),
      damp(this.rightForearmPivot.rotation.y, 0),
      damp(this.rightForearmPivot.rotation.z, 0),
    );
    this.leftLegPivot.rotation.set(
      damp(this.leftLegPivot.rotation.x, leftLegRx),
      damp(this.leftLegPivot.rotation.y, 0),
      damp(this.leftLegPivot.rotation.z, 0),
    );
    this.rightLegPivot.rotation.set(
      damp(this.rightLegPivot.rotation.x, rightLegRx),
      damp(this.rightLegPivot.rotation.y, 0),
      damp(this.rightLegPivot.rotation.z, 0),
    );
    this.leftShinPivot.rotation.set(
      damp(this.leftShinPivot.rotation.x, leftShinRx),
      damp(this.leftShinPivot.rotation.y, 0),
      damp(this.leftShinPivot.rotation.z, 0),
    );
    this.rightShinPivot.rotation.set(
      damp(this.rightShinPivot.rotation.x, rightShinRx),
      damp(this.rightShinPivot.rotation.y, 0),
      damp(this.rightShinPivot.rotation.z, 0),
    );

    // Smoothly return wrists, ankles, toes, and gloves to relaxed idle pose
    this.leftWristPivot.quaternion.slerp(IDENTITY_QUAT, blendAlpha);
    this.rightWristPivot.quaternion.slerp(IDENTITY_QUAT, blendAlpha);
    this.leftAnklePivot.quaternion.slerp(IDENTITY_QUAT, blendAlpha);
    this.rightAnklePivot.quaternion.slerp(IDENTITY_QUAT, blendAlpha);
    if (this.leftBootToe) {
      this.leftBootToe.rotation.x = damp(this.leftBootToe.rotation.x, 0);
    }
    if (this.rightBootToe) {
      this.rightBootToe.rotation.x = damp(this.rightBootToe.rotation.x, 0);
    }
    this.applyGloveGrip('L', 35);
    this.applyGloveGrip('R', targetTool !== 'none' ? 85 : 35);

    const skirtTargetRx = actionType === 'sitting' ? -0.24 : 0;
    this.plateskirtMeshSlot.rotation.x = damp(
      this.plateskirtMeshSlot.rotation.x,
      skirtTargetRx,
    );
    this.capePivot.rotation.set(damp(this.capePivot.rotation.x, capeRx), 0, 0);
    this.toolAnchor.quaternion.slerp(
      _strikeRotation.setFromEuler(_strikeEuler.set(toolRx, toolRy, toolRz)),
      blendAlpha,
    );

    return {
      clipId: null,
      phase: 0,
      frameFloat: 0,
      triggeredEvents: EMPTY_EVENTS,
      contactWorldPos: null,
    };
  }

  private updateSkillAnimation(
    clipId: SkillClipId,
    targetTool: ToolId,
    elapsedSec: number,
    dt: number,
    isFirstFrame: boolean,
    skillContext?: SkillAnimationContext,
  ): SkillAnimationFrameResult {
    // Capture entry pose when switching into a new skill clip
    if (
      this.activeSkillClipId !== clipId ||
      (skillContext?.startedAt != null &&
        this.skillClock.startedAt !== skillContext.startedAt) ||
      this.skillClock.targetNodeId !== (skillContext?.targetNodeId ?? undefined)
    ) {
      const start = this.activeSkillClipId ? this.actionToolSlot : this.toolAnchor;
      start.updateWorldMatrix(true, false);
      const local = this.group.matrixWorld.clone().invert().multiply(start.matrixWorld);
      local.decompose(this.entryHandle, this.entryRotation, new THREE.Vector3());
      this.leftWristPivot.getWorldPosition(this.entryLeft);
      this.group.worldToLocal(this.entryLeft);
      this.entryHipsPos.copy(this.hipsPivot.position);
      this.entryTorsoQuat.copy(this.torsoPivot.quaternion);
      this.entryHeadQuat.copy(this.headPivot.quaternion);
      this.entryCapeRx = this.capePivot.rotation.x;
      this.fallbackSkillElapsedMs = 0;
      this.fallbackStartedAt = elapsedSec;
      this.terranBeamIntensity = 0;
      this.activeSkillClipId = clipId;
    }

    // Advance per-avatar skill clock
    let elapsedSkillMs: number;
    let tickDurationMs: number;
    let startedAt: number;
    if (skillContext?.elapsedSkillMs != null && skillContext?.tickDurationMs != null) {
      elapsedSkillMs = skillContext.elapsedSkillMs;
      tickDurationMs = skillContext.tickDurationMs;
      startedAt = skillContext.startedAt ?? 0;
    } else {
      if (!isFirstFrame) {
        this.fallbackSkillElapsedMs += dt * 1000;
      }
      elapsedSkillMs = this.fallbackSkillElapsedMs;
      tickDurationMs = FALLBACK_SKILL_TICK_MS;
      startedAt = this.fallbackStartedAt;
    }

    const clockResult = this.skillClock.update({
      clipId,
      startedAt,
      targetNodeId: skillContext?.targetNodeId ?? undefined,
      elapsedSkillMs,
      tickDurationMs,
      dtSec: dt,
      isAfkCatchup: skillContext?.isAfkCatchup,
    });

    const strike = clipId === 'talho' ? 19 : clipId === 'veio' ? 20 : 0;
    const f = clockResult.phase * 32;
    // Prepara mais cedo, acelera no último terço e preserva os marcadores.
    const u = Math.max(0, Math.min(1, (f - strike + 9) / 9));
    const phase = strike
      ? (f - 1.48 * Math.sin(Math.PI * u) ** 2) / 32
      : clockResult.phase;
    const pose = evaluateSkillClipPose(clipId, phase, this.poseBuffer);
    if (strike) {
      const wind = Math.max(0, 1 - Math.abs(f - strike + 6) / 6);
      const load = Math.max(0, 1 - Math.abs(f - strike) / 5);
      pose.hip.y -= 0.042 * load ** 2;
      pose.hip.z += 0.046 * load - 0.028 * wind;
      pose.chestQuat.multiply(
        _strikeRotation.setFromEuler(
          _strikeEuler.set(
            0.105 * load - 0.075 * wind,
            (clipId === 'talho' ? 0.17 : 0.07) * wind,
            0,
          ),
        ),
      );
    }
    const frameFloat = pose.frameFloat;
    const entryW = clockResult.entryWeight;

    // Hide shield & idle toolAnchor; show actor-local actionObjectRoot
    this.shieldAnchor.visible = false;
    this.toolAnchor.visible = false;
    this.actionObjectRoot.visible = true;

    // Body hierarchy with smooth entry blend
    this.hipsPivot.position.lerpVectors(this.entryHipsPos, pose.hip, entryW);
    this.hipsPivot.rotation.set(0, 0, 0);
    this.torsoPivot.quaternion.slerpQuaternions(
      this.entryTorsoQuat,
      pose.chestQuat,
      entryW,
    );
    this.headPivot.quaternion.slerpQuaternions(
      this.entryHeadQuat,
      pose.headQuat,
      entryW,
    );
    const targetCapeRx = pose.capeRad + Math.sin(elapsedSec * 3.0) * 0.03;
    this.capePivot.rotation.set(
      this.entryCapeRx + (targetCapeRx - this.entryCapeRx) * entryW,
      0,
      0,
    );
    this.plateskirtMeshSlot.rotation.x =
      clipId === 'pederneira' || clipId === 'braseiro' ? -0.18 : 0;

    // Mount primary action tool
    const actionAssetId = resolveActionAssetId(clipId, targetTool);
    this.mountActionTool(actionAssetId);
    const assetMarkers = GLB_ASSET_MARKERS[actionAssetId];

    // Object-first placement with contact lock delta
    const lockWeight = computeContactLockWeight(clipId, frameFloat);
    _objPos.copy(pose.objectPos);
    if (skillContext?.contactOffsetLocal && lockWeight > 0) {
      _objPos.addScaledVector(skillContext.contactOffsetLocal, lockWeight);
    }

    const isCovoRopePhase = clipId === 'covo' && frameFloat > 7 && frameFloat < 26;
    if (isCovoRopePhase) {
      _objQuat.identity();
      if (skillContext?.waterLocalY != null) {
        // Nominal covo water level is -0.45 (pot bottom rim dips to -0.767 at F17)
        const dipFactor = Math.max(0, Math.min(1, (0.82 - _objPos.y) / 1.16));
        _objPos.y += (skillContext.waterLocalY + 0.45) * dipFactor;
      }
    } else {
      _objQuat.copy(pose.objectQuat);
    }

    if (strike && entryW < 1) {
      _objPos.lerp(this.entryHandle, 1 - entryW);
      _objQuat.slerp(this.entryRotation, 1 - entryW);
    }
    this.actionToolSlot.position.copy(_objPos);
    this.actionToolSlot.quaternion.copy(_objQuat);

    // Compute hand IK targets (object-first rigid grip or direct pose track)
    const isRigidTwoHand = isRigidTwoHandedClip(clipId, frameFloat);
    const gripRMarker = assetMarkers?.grip_R ?? ([0, 0, 0] as const);
    const gripLMarker = assetMarkers?.grip_L ?? ([0, 0.156, 0] as const);

    if (isRigidTwoHand) {
      computeRigidGripWorld(_objPos, _objQuat, gripRMarker, _handTargetR);
      computeRigidGripWorld(_objPos, _objQuat, gripLMarker, _handTargetL);
    } else if (isCovoRopePhase) {
      _handTargetR.copy(pose.handR);
      _handTargetL.copy(pose.handL);
    } else {
      computeRigidGripWorld(_objPos, _objQuat, gripRMarker, _handTargetR);
      _handTargetL.copy(pose.handL);
    }

    // Update world matrix of root group once if needed for world<->local conversions
    this.group.updateWorldMatrix(true, false);

    // Secondary props, animated tool sub-parts, lines, beams, and food
    this.updateSkillSecondaryProps(
      clipId,
      frameFloat,
      elapsedSec,
      dt,
      isCovoRopePhase,
      skillContext,
    );

    // Analytical 2-Bone IK in actor-local space
    const isFemale = (this.loadout.bodyType ?? 'male') === 'female';
    const shoulderX = isFemale ? 0.245 : 0.29;
    const hipX = isFemale ? 0.11 : 0.125;

    _torsoActorPos.copy(this.hipsPivot.position);
    _torsoActorPos.y += TORSO_LOCAL_Y;
    const torsoActorQuat = this.torsoPivot.quaternion;

    // Right arm IK
    _shoulderPosR
      .set(shoulderX, SHOULDER_LOCAL_Y, 0)
      .applyQuaternion(torsoActorQuat)
      .add(_torsoActorPos);
    _shoulderPosL
      .set(-shoulderX, SHOULDER_LOCAL_Y, 0)
      .applyQuaternion(torsoActorQuat)
      .add(_torsoActorPos);
    if (strike) {
      // A mão de apoio se aproxima enquanto a dominante mantém a pega.
      const joining = entryW < 1;
      if (joining) _handTargetL.lerp(this.entryLeft, 1 - entryW);
      const reach = UPPER_ARM_LEN + FOREARM_LEN - 0.002;
      for (let i = 0; i < 12; i++) {
        const right = i % 2 === 1;
        if (joining && !right) continue;
        _gripDelta.subVectors(
          right ? _shoulderPosR : _shoulderPosL,
          right ? _handTargetR : _handTargetL,
        );
        const d = _gripDelta.length();
        if (d <= reach) continue;
        _gripDelta.multiplyScalar((d - reach) / d);
        _objPos.add(_gripDelta);
        _handTargetR.add(_gripDelta);
        _handTargetL.addScaledVector(_gripDelta, entryW);
      }
      this.actionToolSlot.position.copy(_objPos);
    }
    getPreferredElbowDir(clipId, 'R', _poleDirR);
    solveTwoBoneIK(
      {
        shoulderPos: _shoulderPosR,
        targetPos: _handTargetR,
        upperLength: UPPER_ARM_LEN,
        lowerLength: FOREARM_LEN,
        poleDir: _poleDirR,
        parentWorldQuat: torsoActorQuat,
        lastValidPlaneNormal: this.lastElbowNormalR,
        poleAxisSign: 1,
      },
      this.ikArmR,
    );
    this.lastElbowNormalR.copy(this.ikArmR.planeNormal);
    this.rightArmPivot.quaternion.copy(this.ikArmR.upperLocalQuat);
    this.rightForearmPivot.quaternion.copy(this.ikArmR.lowerLocalQuat);

    // Left arm IK
    getPreferredElbowDir(clipId, 'L', _poleDirL);
    solveTwoBoneIK(
      {
        shoulderPos: _shoulderPosL,
        targetPos: _handTargetL,
        upperLength: UPPER_ARM_LEN,
        lowerLength: FOREARM_LEN,
        poleDir: _poleDirL,
        parentWorldQuat: torsoActorQuat,
        lastValidPlaneNormal: this.lastElbowNormalL,
        poleAxisSign: 1,
      },
      this.ikArmL,
    );
    this.lastElbowNormalL.copy(this.ikArmL.planeNormal);
    this.leftArmPivot.quaternion.copy(this.ikArmL.upperLocalQuat);
    this.leftForearmPivot.quaternion.copy(this.ikArmL.lowerLocalQuat);

    // Wrist orientation: keep the glove cuff aligned along the forearm (+Y) while
    // rolling smoothly around Y so the thumb/palm wraps naturally around the tool handle.
    const alignWristToHandle = (
      wristPivot: THREE.Group,
      lowerWorldQuat: THREE.Quaternion,
      targetQuat: THREE.Quaternion,
    ): void => {
      _gripDelta.set(0, 1, 0).applyQuaternion(targetQuat);
      wristPivot.quaternion.copy(lowerWorldQuat).invert();
      _gripDelta.applyQuaternion(wristPivot.quaternion);
      const horizLen = Math.hypot(_gripDelta.x, _gripDelta.z);
      const rollY = horizLen > 0.05 ? Math.atan2(_gripDelta.x, _gripDelta.z) : 0;
      const flexX = Math.max(-0.28, Math.min(0.28, -_gripDelta.y * 0.3));
      _strikeEuler.set(flexX, rollY, 0, 'YXZ');
      wristPivot.quaternion.setFromEuler(_strikeEuler);
    };

    if (isCovoRopePhase) {
      this.rightWristPivot.quaternion.identity();
      this.leftWristPivot.quaternion.identity();
    } else {
      _wristTargetQuat.copy(_objQuat);
      if (clipId === 'covo') {
        _wristTargetQuat.multiply(COVO_WRIST_OFFSET_R);
      } else if (
        clipId === 'pederneira' ||
        clipId === 'chapa' ||
        clipId === 'braseiro'
      ) {
        _wristTargetQuat.multiply(FLAT_HANDLE_WRIST_OFFSET_R);
      }
      alignWristToHandle(
        this.rightWristPivot,
        this.ikArmR.lowerWorldQuat,
        _wristTargetQuat,
      );

      if (isRigidTwoHand) {
        _wristTargetQuat.copy(_objQuat);
        if (clipId === 'covo') {
          _wristTargetQuat.multiply(COVO_WRIST_OFFSET_L);
        }
        alignWristToHandle(
          this.leftWristPivot,
          this.ikArmL.lowerWorldQuat,
          _wristTargetQuat,
        );
      } else {
        this.leftWristPivot.quaternion.identity();
      }
    }

    // Glove finger & thumb curl
    this.applyGloveGrip('R', pose.gripR);
    this.applyGloveGrip('L', pose.gripL);

    // Legs IK & foot planting
    const footTargets = computeFootPlantTargets(
      clipId,
      pose.heelRRad,
      this.footTargetsBuffer,
    );

    _hipPosR.set(
      this.hipsPivot.position.x + hipX,
      this.hipsPivot.position.y,
      this.hipsPivot.position.z,
    );
    getPreferredKneeDir('R', _kneePoleR);
    solveTwoBoneIK(
      {
        shoulderPos: _hipPosR,
        targetPos: footTargets.ankleR,
        upperLength: UPPER_LEG_LEN,
        lowerLength: SHIN_LEN,
        poleDir: _kneePoleR,
        parentWorldQuat: IDENTITY_QUAT,
        lastValidPlaneNormal: this.lastKneeNormalR,
        poleAxisSign: -1,
      },
      this.ikLegR,
    );
    this.lastKneeNormalR.copy(this.ikLegR.planeNormal);
    this.rightLegPivot.quaternion.copy(this.ikLegR.upperLocalQuat);
    this.rightShinPivot.quaternion.copy(this.ikLegR.lowerLocalQuat);

    _hipPosL.set(
      this.hipsPivot.position.x - hipX,
      this.hipsPivot.position.y,
      this.hipsPivot.position.z,
    );
    getPreferredKneeDir('L', _kneePoleL);
    solveTwoBoneIK(
      {
        shoulderPos: _hipPosL,
        targetPos: footTargets.ankleL,
        upperLength: UPPER_LEG_LEN,
        lowerLength: SHIN_LEN,
        poleDir: _kneePoleL,
        parentWorldQuat: IDENTITY_QUAT,
        lastValidPlaneNormal: this.lastKneeNormalL,
        poleAxisSign: -1,
      },
      this.ikLegL,
    );
    this.lastKneeNormalL.copy(this.ikLegL.planeNormal);
    this.leftLegPivot.quaternion.copy(this.ikLegL.upperLocalQuat);
    this.leftShinPivot.quaternion.copy(this.ikLegL.lowerLocalQuat);

    // Ankle & boot toe orientation (converted to shin-local so soles stay planted)
    _bootQuatL.setFromAxisAngle(X_AXIS, footTargets.bootRotXL);
    this.leftAnklePivot.quaternion
      .copy(this.ikLegL.lowerWorldQuat)
      .invert()
      .multiply(_bootQuatL);
    if (this.leftBootToe) {
      this.leftBootToe.rotation.x = footTargets.toeRotXL;
    }

    _bootQuatR.setFromAxisAngle(X_AXIS, footTargets.bootRotXR);
    this.rightAnklePivot.quaternion
      .copy(this.ikLegR.lowerWorldQuat)
      .invert()
      .multiply(_bootQuatR);
    if (this.rightBootToe) {
      this.rightBootToe.rotation.x = footTargets.toeRotXR;
    }

    // Compute world-space tool contact point (for mosca, use the bobber/float on the water!)
    if (clipId === 'mosca' && this.floatSlot.visible) {
      this.contactWorldPosBuffer.copy(this.floatSlot.position);
    } else {
      const contactMarker = assetMarkers?.contact;
      if (contactMarker) {
        computeRigidGripWorld(
          _objPos,
          _objQuat,
          contactMarker,
          this.contactWorldPosBuffer,
        );
      } else {
        this.contactWorldPosBuffer.copy(pose.tipPos);
      }
    }
    this.group.localToWorld(this.contactWorldPosBuffer);

    return {
      clipId,
      phase: clockResult.phase,
      frameFloat: clockResult.frameFloat,
      triggeredEvents: clockResult.triggeredEvents,
      contactWorldPos: this.contactWorldPosBuffer,
    };
  }

  private updateSkillSecondaryProps(
    clipId: SkillClipId,
    frameFloat: number,
    elapsedSec: number,
    dt: number,
    isCovoRopePhase: boolean,
    skillContext?: SkillAnimationContext,
  ): void {
    // Default hide optional dynamic visuals; enable per clip below
    let showSecondary: GlbAssetId | null = null;
    let showGround: GlbAssetId | null = null;
    let showFood: GlbAssetId | null = null;
    this.floatSlot.visible = false;
    this.dynamicLineMesh.visible = false;
    this.laserBeamMesh.visible = false;

    switch (clipId) {
      case 'rede': {
        if (this.netBagNode) {
          this.netBagNode.rotation.x = computeNetBagAngleRad(frameFloat);
        }
        break;
      }

      case 'mosca': {
        const bend = computeFlyRodBendRad(frameFloat);
        if (this.flyRodMid) {
          this.flyRodMid.rotation.x = bend.midX;
        }
        if (this.flyRodTip) {
          this.flyRodTip.rotation.x = bend.tipX;
        }

        // Rod tip in actor-local space
        const rodContact = GLB_ASSET_MARKERS.fly_fishing_rod?.contact ?? [
          0, 1.622, 0.026,
        ];
        computeRigidGripWorld(_objPos, _objQuat, rodContact, _lineStart);

        // Float water target in actor-local space
        if (skillContext?.contactPointWorld) {
          _floatTarget.copy(skillContext.contactPointWorld);
          this.group.worldToLocal(_floatTarget);
        } else {
          _floatTarget.set(0.15, skillContext?.waterLocalY ?? -0.15, 2.65);
        }

        this.ensureFloatMounted();
        this.floatSlot.visible = true;

        let lineSag = 0.06;
        if (frameFloat < 11) {
          // Hang just below rod tip during backcast
          _floatPos.copy(_lineStart);
          _floatPos.y -= 0.35;
          lineSag = 0.02;
        } else if (frameFloat < 17) {
          // Cast arc F11..F17
          const t = (frameFloat - 11) / 6;
          _floatPos.lerpVectors(_lineStart, _floatTarget, t);
          _floatPos.y += 0.45 * 4 * t * (1 - t);
          lineSag = 0.03;
        } else if (frameFloat < 27) {
          // Float resting on water F17..F27 with gentle bob
          _floatPos.copy(_floatTarget);
          _floatPos.y += Math.sin(elapsedSec * 4.5) * 0.018;
          lineSag = 0.09;
        } else {
          // Retrieve F27..F32
          const t = (frameFloat - 27) / 5;
          _floatPos.lerpVectors(_floatTarget, _lineStart, t);
          _floatPos.y -= 0.15 * (1 - t);
          lineSag = 0.02;
        }

        this.floatSlot.position.copy(_floatPos);
        this.floatSlot.rotation.set(0, 0, 0);

        const floatLineMarker = GLB_ASSET_MARKERS.float?.line ?? [0, 0.109, 0];
        _lineEnd.set(
          _floatPos.x + floatLineMarker[0],
          _floatPos.y + floatLineMarker[1],
          _floatPos.z + floatLineMarker[2],
        );

        this.dynamicLineMaterial.color.setHex(0xe2e8f0);
        this.updateDynamicLine(_lineStart, _lineEnd, lineSag);
        this.dynamicLineMesh.visible = true;
        break;
      }

      case 'covo': {
        if (isCovoRopePhase) {
          const ropeMarker = GLB_ASSET_MARKERS.lobster_pot?.rope ?? [0, 0, 0];
          computeRigidGripWorld(_objPos, _objQuat, ropeMarker, _lineEnd);
          _lineStart.copy(_handTargetL);
          _lineMid.copy(_handTargetR);
          this.dynamicLineMaterial.color.setHex(0xc29b61);
          this.updateDynamicLine(_lineStart, _lineEnd, 0.04, _lineMid);
          this.dynamicLineMesh.visible = true;
        }
        break;
      }

      case 'cutter_lenha':
      case 'cutter_pedra': {
        const isBeamActive = frameFloat >= 8 && frameFloat < 25;
        const rampStep = dt > 0 ? dt / TERRAN_BEAM_RAMP_SEC : 1;
        this.terranBeamIntensity = isBeamActive
          ? Math.min(1, this.terranBeamIntensity + rampStep)
          : Math.max(0, this.terranBeamIntensity - rampStep);

        const emissiveVal = 0.25 + this.terranBeamIntensity * 2.2;
        for (let i = 0; i < this.terranAnimatedMaterials.length; i++) {
          this.terranAnimatedMaterials[i].emissiveIntensity = emissiveVal;
        }

        if (this.terranBeamIntensity > 0.02) {
          const emitterMarker = GLB_ASSET_MARKERS.terran_cutter?.contact ?? [
            0, 0.105, 0.54,
          ];
          computeRigidGripWorld(_objPos, _objQuat, emitterMarker, _beamStart);

          if (skillContext?.contactPointWorld) {
            _beamEnd.copy(skillContext.contactPointWorld);
            this.group.worldToLocal(_beamEnd);
          } else {
            _beamDir.set(0, 0, 1).applyQuaternion(_objQuat).normalize();
            _beamEnd.copy(_beamStart).addScaledVector(_beamDir, 0.85);
          }

          _beamDir.subVectors(_beamEnd, _beamStart);
          const length = _beamDir.length();
          if (length > 0.02) {
            _beamDir.divideScalar(length);
            _beamMid.addVectors(_beamStart, _beamEnd).multiplyScalar(0.5);
            this.laserBeamMesh.position.copy(_beamMid);
            this.laserBeamMesh.quaternion.setFromUnitVectors(UP_AXIS, _beamDir);
            const thickness = 0.65 + this.terranBeamIntensity * 0.5;
            this.laserBeamMesh.scale.set(thickness, length, thickness);
            this.laserBeamMaterial.color.setHex(
              clipId === 'cutter_lenha' ? 0x38bdf8 : 0xf59e0b,
            );
            this.laserBeamMaterial.opacity = 0.85 * this.terranBeamIntensity;
            this.laserBeamMesh.visible = true;
          }
        }
        break;
      }

      case 'pederneira': {
        showSecondary = 'tinderbox';
        const tbGripL = GLB_ASSET_MARKERS.tinderbox?.grip_L ?? [0, -0.022, 0];
        this.secondaryPropSlot.position.set(
          _handTargetL.x - tbGripL[0],
          _handTargetL.y - tbGripL[1],
          _handTargetL.z - tbGripL[2],
        );
        this.secondaryPropSlot.quaternion.identity();

        if (!skillContext?.isRenewingFire) {
          showGround = resolveLogAssetId(skillContext?.targetItem);
          this.groundPropSlot.position.set(0, 0.008, 0.48);
          this.groundPropSlot.quaternion.identity();
        }
        break;
      }

      case 'chapa':
      case 'braseiro': {
        showSecondary = 'board';
        const boardGripL = GLB_ASSET_MARKERS.board?.grip_L ?? [-0.281, 0, 0];
        this.secondaryPropSlot.position.set(
          _handTargetL.x - boardGripL[0],
          _handTargetL.y - boardGripL[1],
          _handTargetL.z - boardGripL[2],
        );
        this.secondaryPropSlot.quaternion.identity();

        if (clipId === 'braseiro') {
          showGround = 'fire_grid';
          this.groundPropSlot.position.set(0, 0, 0.875);
          this.groundPropSlot.quaternion.identity();
        }

        showFood = resolveFoodAssetId(
          skillContext?.targetItem,
          skillContext?.cookedReady,
        );

        const turnerFoodMarker = GLB_ASSET_MARKERS.turner?.food ?? [0, -0.031, 0.43];
        computeRigidGripWorld(_objPos, _objQuat, turnerFoodMarker, _turnerFoodPos);

        const grateY = clipId === 'braseiro' ? 0.494 : 1.334;
        _gratePos.set(0.09, grateY, 0.79);

        if (frameFloat < 7) {
          // Carried on turner until F07
          _foodPos.copy(_turnerFoodPos);
          _foodQuat.copy(_objQuat);
        } else if (frameFloat < 15) {
          // Resting on grate F07..F14
          _foodPos.copy(_gratePos);
          _foodQuat.identity();
        } else if (frameFloat < 21) {
          // Rolling 180 deg around X F15..F21
          const t = (frameFloat - 15) / 6;
          _foodPos.copy(_gratePos);
          _foodPos.y += Math.sin(t * Math.PI) * 0.1;
          _foodQuat.setFromAxisAngle(X_AXIS, t * Math.PI);
        } else if (frameFloat < 26) {
          // Settled flipped on grate F22..F26
          _foodPos.copy(_gratePos);
          _foodQuat.copy(FLIPPED_FOOD_QUAT);
        } else if (frameFloat < 29) {
          // Scooped back onto turner F26..F29
          const t = (frameFloat - 26) / 3;
          _foodPos.lerpVectors(_gratePos, _turnerFoodPos, t);
          _foodQuat.slerpQuaternions(FLIPPED_FOOD_QUAT, _objQuat, t);
        } else {
          // Carried on turner F29..F32
          _foodPos.copy(_turnerFoodPos);
          _foodQuat.copy(_objQuat);
        }

        this.foodSlot.position.copy(_foodPos);
        this.foodSlot.quaternion.copy(_foodQuat);
        break;
      }

      default:
        break;
    }

    this.mountSecondaryProp(showSecondary);
    this.mountGroundProp(showGround);
    this.mountFoodProp(showFood);
  }

  public dispose(): void {
    for (const unsub of this.coreGlbUnsubscribes) {
      unsub();
    }
    this.coreGlbUnsubscribes.length = 0;

    for (const unsub of this.slotGlbUnsubscribes.values()) {
      unsub();
    }
    this.slotGlbUnsubscribes.clear();

    disposeObject3D(this.group);
  }
}
