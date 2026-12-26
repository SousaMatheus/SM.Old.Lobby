import * as THREE from 'three';
import type { CharacterBodyType, CharacterLoadout, ToolId } from '../types/contracts';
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
import { createToolMesh } from './tools';

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          mat.dispose();
        }
      } else {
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
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;
  private readonly leftShinPivot: THREE.Group;
  private readonly rightShinPivot: THREE.Group;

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

  private displayedTool: ToolId = 'none';
  private lastElapsedSec: number | null = null;
  private updateLavaCape?: (elapsedSec: number) => void;

  public constructor(initialLoadout?: Partial<CharacterLoadout>) {
    this.loadout = {
      ...DEFAULT_CHARACTER_LOADOUT,
      ...initialLoadout,
    };

    this.group = new THREE.Group();
    this.group.name = `osrs_avatar_${this.loadout.username}`;

    // Articulated OSRS Rig Hierarchy (total height ~1.72 units)
    this.hipsPivot = new THREE.Group();
    this.hipsPivot.name = 'hips_pivot';
    this.hipsPivot.position.set(0, 0.74, 0);
    this.group.add(this.hipsPivot);

    // Optional Plateskirt slot (populated for female characters)
    this.plateskirtMeshSlot = new THREE.Group();
    this.plateskirtMeshSlot.name = 'plateskirt_slot';
    this.plateskirtMeshSlot.position.set(0, -0.01, 0);
    this.hipsPivot.add(this.plateskirtMeshSlot);

    // Legs (articulated hip + knee joints)
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.name = 'left_leg_pivot';
    this.leftLegPivot.position.set(-0.125, 0, 0);
    this.hipsPivot.add(this.leftLegPivot);
    this.leftThighMeshSlot = new THREE.Group();
    this.leftLegPivot.add(this.leftThighMeshSlot);

    this.leftShinPivot = new THREE.Group();
    this.leftShinPivot.name = 'left_shin_pivot';
    this.leftShinPivot.position.set(0, -0.34, 0);
    this.leftLegPivot.add(this.leftShinPivot);
    this.leftShinMeshSlot = new THREE.Group();
    this.leftShinPivot.add(this.leftShinMeshSlot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.name = 'right_leg_pivot';
    this.rightLegPivot.position.set(0.125, 0, 0);
    this.hipsPivot.add(this.rightLegPivot);
    this.rightThighMeshSlot = new THREE.Group();
    this.rightLegPivot.add(this.rightThighMeshSlot);

    this.rightShinPivot = new THREE.Group();
    this.rightShinPivot.name = 'right_shin_pivot';
    this.rightShinPivot.position.set(0, -0.34, 0);
    this.rightLegPivot.add(this.rightShinPivot);
    this.rightShinMeshSlot = new THREE.Group();
    this.rightShinPivot.add(this.rightShinMeshSlot);

    // Torso
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.name = 'torso_pivot';
    this.torsoPivot.position.set(0, 0.28, 0);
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
    this.capePivot.position.set(0, 0.26, -0.04);
    this.torsoPivot.add(this.capePivot);

    // Left Arm (shoulder + elbow) + Kiteshield
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.name = 'left_arm_pivot';
    this.leftArmPivot.position.set(-0.29, 0.18, 0);
    this.torsoPivot.add(this.leftArmPivot);
    this.leftUpperArmMeshSlot = new THREE.Group();
    this.leftArmPivot.add(this.leftUpperArmMeshSlot);

    this.leftForearmPivot = new THREE.Group();
    this.leftForearmPivot.name = 'left_forearm_pivot';
    this.leftForearmPivot.position.set(0, -0.25, 0);
    this.leftArmPivot.add(this.leftForearmPivot);
    this.leftForearmMeshSlot = new THREE.Group();
    this.leftForearmPivot.add(this.leftForearmMeshSlot);

    this.shieldAnchor = new THREE.Group();
    this.shieldAnchor.name = 'shield_anchor';
    this.shieldAnchor.position.set(-0.08, -0.14, 0.06);
    this.shieldAnchor.rotation.y = -Math.PI / 2 + 0.22;
    this.leftForearmPivot.add(this.shieldAnchor);

    // Right Arm (shoulder + elbow) + Upright Skilling Tool
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.name = 'right_arm_pivot';
    this.rightArmPivot.position.set(0.29, 0.18, 0);
    this.torsoPivot.add(this.rightArmPivot);
    this.rightUpperArmMeshSlot = new THREE.Group();
    this.rightArmPivot.add(this.rightUpperArmMeshSlot);

    this.rightForearmPivot = new THREE.Group();
    this.rightForearmPivot.name = 'right_forearm_pivot';
    this.rightForearmPivot.position.set(0, -0.25, 0);
    this.rightArmPivot.add(this.rightForearmPivot);
    this.rightForearmMeshSlot = new THREE.Group();
    this.rightForearmPivot.add(this.rightForearmMeshSlot);

    this.toolAnchor = new THREE.Group();
    this.toolAnchor.name = 'tool_anchor';
    this.toolAnchor.position.set(0, -0.26, 0.04);
    this.toolAnchor.rotation.x = 0.35;
    this.rightForearmPivot.add(this.toolAnchor);

    this.rebuildVisuals();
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

  private setDisplayedTool(toolId: ToolId): void {
    if (this.displayedTool === toolId && this.toolAnchor.children.length > 0) {
      return;
    }
    this.displayedTool = toolId;
    clearGroup(this.toolAnchor);
    if (toolId !== 'none') {
      this.toolAnchor.add(createToolMesh(toolId));
    }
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

    // Inner head block (neck & jaw visible beneath helm/circlet)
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

    const innerHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), skinMat);
    innerHead.position.y = 0.02;
    this.headMeshSlot.add(innerHead);

    // Armor pieces
    this.headMeshSlot.add(createHelmMesh(armorTrim, bodyType, hairColor));
    this.torsoMeshSlot.add(createTorsoArmorMesh(armorTrim, bodyType));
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

    // Amulet
    this.neckAnchor.add(createAmuletMesh(amulet));

    // Skillcape
    const capeResult = createSkillcapeMesh(cape);
    this.capePivot.add(capeResult.group);
    this.updateLavaCape = capeResult.updateLava;

    // Reset tool slot to preferred heldTool
    this.displayedTool = 'none';
    this.setDisplayedTool(heldTool);
  }

  public updateAnimation(
    actionType: CharacterActionType,
    elapsedSec: number,
    activeToolOverride?: ToolId,
  ): void {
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
    const blendAlpha = isFirstFrame ? 1 : 1 - Math.exp(-14 * dt);

    // Target pose defaults (baseline)
    let hipsY = 0.74;
    const hipsRx = 0;
    const hipsRy = 0;
    let hipsRz = 0;
    let torsoRx = 0;
    let torsoRy = 0;
    let torsoRz = 0;
    let headRx = 0;
    let headRy = 0;
    const headRz = 0;
    let leftArmRx = 0;
    const leftArmRy = 0;
    let leftArmRz = 0;
    let rightArmRx = 0;
    let rightArmRy = 0;
    let rightArmRz = 0;
    let leftForearmRx = 0;
    let rightForearmRx = 0;
    let leftLegRx = 0;
    let rightLegRx = 0;
    let leftShinRx = 0;
    let rightShinRx = 0;
    let capeRx = 0;
    let toolRx = 0.35;
    const toolRy = 0;
    let toolRz = 0;

    switch (actionType) {
      case 'idle': {
        const breath = Math.sin(elapsedSec * 2.1);
        hipsY = 0.74 + breath * 0.015;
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
        hipsY = 0.74 + bounce * 0.045;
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

      case 'woodcutting': {
        // Athletic side-stance: slow wind-up, fast diagonal chop, crisp impact recoil
        const phase = (elapsedSec * 1.45) % 1;
        let strike = 0;
        if (phase < 0.48) {
          const t = phase / 0.48;
          strike = 1 - Math.pow(1 - t, 3); // easeOutCubic wind-up
        } else if (phase < 0.68) {
          const t = (phase - 0.48) / 0.2;
          strike = 1 - t * t * 1.38; // easeInQuad fast chop
        } else {
          const t = (phase - 0.68) / 0.32;
          strike = -0.38 * (1 - Math.sin(t * (Math.PI / 2))); // impact hold & smooth return
        }
        hipsY = 0.71 - Math.max(0, -strike) * 0.04;
        leftLegRx = -0.18;
        rightLegRx = 0.22;
        leftShinRx = 0.24;
        rightShinRx = 0.15;
        torsoRy = -0.45 * strike + 0.22;
        torsoRx = 0.16 + (1 - strike) * 0.14;
        torsoRz = -0.08 * strike;
        headRx = 0.12 + Math.max(0, -strike) * 0.12;
        headRy = -torsoRy * 0.45;
        rightArmRx = -0.95 - strike * 0.78;
        rightArmRz = -0.65 * strike - 0.15;
        rightForearmRx = -0.55 - strike * 0.35;
        leftArmRx = -0.65;
        leftArmRz = 0.28;
        leftForearmRx = -0.5;
        toolRx = 0.85;
        toolRz = -0.35;
        capeRx = 0.22 + Math.abs(strike) * 0.16;
        break;
      }

      case 'mining': {
        // Two-handed overhead pickaxe strike: slow raise, explosive snap down, impact recoil
        const phase = (elapsedSec * 1.5) % 1;
        let lift = 0;
        if (phase < 0.5) {
          const t = phase / 0.5;
          lift = 1 - Math.pow(1 - t, 3); // easeOutCubic overhead raise
        } else if (phase < 0.68) {
          const t = (phase - 0.5) / 0.18;
          lift = 1 - t * t * 1.28; // easeInQuad snap downward
        } else {
          const t = (phase - 0.68) / 0.32;
          lift = -0.28 * (1 - Math.sin(t * (Math.PI / 2))); // crisp impact pause & reset
        }
        const bend = Math.max(0, -lift) * 1.25;
        hipsY = 0.74 - bend * 0.14;
        leftLegRx = -0.25 - bend * 0.35;
        rightLegRx = 0.18 - bend * 0.2;
        leftShinRx = 0.32 + bend * 0.45;
        rightShinRx = 0.16 + bend * 0.3;
        torsoRx = -0.18 * lift + 0.22 + bend * 0.55;
        headRx = 0.18 + bend * 0.22;
        rightArmRx = -1.45 - lift * 1.25;
        rightForearmRx = -0.45 - lift * 0.3;
        leftArmRx = -1.1 - lift * 0.85;
        leftForearmRx = -0.55;
        toolRx = 0.55;
        capeRx = 0.18 + Math.max(0, lift) * 0.18 + bend * 0.2;
        break;
      }

      case 'fishing': {
        if (targetTool === 'harpoon') {
          // Vigorous overhead harpoon lunge with anticipation & snap
          const phase = (elapsedSec * 1.35) % 1;
          let lunge = 0;
          if (phase < 0.45) {
            const t = phase / 0.45;
            lunge = -0.35 * Math.sin(t * (Math.PI / 2)); // pull back
          } else if (phase < 0.68) {
            const t = (phase - 0.45) / 0.23;
            lunge = -0.35 + t * t * 1.35; // fast thrust
          } else {
            const t = (phase - 0.68) / 0.32;
            lunge = 1 - Math.sin(t * (Math.PI / 2)); // recover
          }
          const forward = Math.max(0, lunge);
          hipsY = 0.72 - forward * 0.08;
          leftLegRx = -0.22 - forward * 0.2;
          rightLegRx = 0.24;
          leftShinRx = 0.28 + forward * 0.2;
          torsoRx = 0.18 + lunge * 0.28;
          headRx = 0.15 + forward * 0.1;
          rightArmRx = -1.55 + lunge * 0.95;
          rightForearmRx = -0.4 + forward * 0.35;
          leftArmRx = -0.55;
          leftForearmRx = -0.45;
          toolRx = 0.8;
          capeRx = 0.18 + forward * 0.14;
        } else {
          // Lobster pot crouch & rhythmic water dip
          const dip = Math.sin(elapsedSec * 3.1);
          const crouch = Math.max(0, dip);
          hipsY = 0.64 - crouch * 0.12;
          leftLegRx = -0.38 - crouch * 0.2;
          rightLegRx = -0.32 - crouch * 0.2;
          leftShinRx = 0.55 + crouch * 0.25;
          rightShinRx = 0.5 + crouch * 0.25;
          torsoRx = 0.38 + dip * 0.18;
          headRx = 0.22 + crouch * 0.1;
          rightArmRx = -0.85 - dip * 0.45;
          rightForearmRx = -0.45;
          leftArmRx = -0.55 - dip * 0.25;
          leftForearmRx = -0.45;
          capeRx = 0.26;
        }
        break;
      }

      case 'firemaking': {
        // Kneeling on one knee & rapidly striking tinderbox back and forth
        const spark = Math.sin(elapsedSec * 12.0);
        hipsY = 0.42;
        leftLegRx = -1.15;
        leftShinRx = 1.35;
        rightLegRx = 0.45;
        rightShinRx = 1.1;
        torsoRx = 0.56 + spark * 0.03;
        headRx = 0.28;
        rightArmRx = -0.85 + spark * 0.22;
        rightArmRz = -0.18 + spark * 0.16;
        rightForearmRx = -0.65 + spark * 0.35;
        leftArmRx = -0.78 - spark * 0.12;
        leftForearmRx = -0.58;
        capeRx = 0.38;
        break;
      }

      case 'cooking': {
        // Leaning over fire/range with rhythmic two-handed tending/flipping motion
        const flip = Math.sin(elapsedSec * 3.8);
        hipsY = 0.71;
        leftLegRx = -0.14;
        rightLegRx = 0.16;
        leftShinRx = 0.18;
        torsoRx = 0.32 + flip * 0.08;
        rightArmRx = -0.88 + flip * 0.36;
        rightArmRy = flip * 0.28;
        rightForearmRx = -0.55 + flip * 0.22;
        leftArmRx = -0.75 - flip * 0.18;
        leftForearmRx = -0.52;
        headRx = 0.2;
        capeRx = 0.22;
        break;
      }
    }

    // Apply smooth exponential damping toward target pose
    const damp = (current: number, target: number): number =>
      current + (target - current) * blendAlpha;

    this.hipsPivot.position.set(0, damp(this.hipsPivot.position.y, hipsY), 0);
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
      0,
      0,
    );
    this.rightForearmPivot.rotation.set(
      damp(this.rightForearmPivot.rotation.x, rightForearmRx),
      0,
      0,
    );
    this.leftLegPivot.rotation.set(damp(this.leftLegPivot.rotation.x, leftLegRx), 0, 0);
    this.rightLegPivot.rotation.set(
      damp(this.rightLegPivot.rotation.x, rightLegRx),
      0,
      0,
    );
    this.leftShinPivot.rotation.set(
      damp(this.leftShinPivot.rotation.x, leftShinRx),
      0,
      0,
    );
    this.rightShinPivot.rotation.set(
      damp(this.rightShinPivot.rotation.x, rightShinRx),
      0,
      0,
    );
    const skirtTargetRx =
      actionType === 'sitting' ? -0.24 : actionType === 'firemaking' ? -0.14 : 0;
    this.plateskirtMeshSlot.rotation.x = damp(
      this.plateskirtMeshSlot.rotation.x,
      skirtTargetRx,
    );
    this.capePivot.rotation.set(damp(this.capePivot.rotation.x, capeRx), 0, 0);
    this.toolAnchor.rotation.set(
      damp(this.toolAnchor.rotation.x, toolRx),
      damp(this.toolAnchor.rotation.y, toolRy),
      damp(this.toolAnchor.rotation.z, toolRz),
    );
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
