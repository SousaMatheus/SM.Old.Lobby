import * as THREE from 'three';
import type { CharacterLoadout, ToolId } from '../types/contracts';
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
    const { armorTrim, amulet, cape, heldTool } = this.loadout;

    // Clear previous meshes cleanly
    clearGroup(this.headMeshSlot);
    clearGroup(this.torsoMeshSlot);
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

    // Inner head block (neck & jaw visible slightly beneath full helm)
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
    this.headMeshSlot.add(createHelmMesh(armorTrim));
    this.torsoMeshSlot.add(createTorsoArmorMesh(armorTrim));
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

    // Reset baseline transforms before applying pose
    this.hipsPivot.position.set(0, 0.74, 0);
    this.hipsPivot.rotation.set(0, 0, 0);
    this.torsoPivot.rotation.set(0, 0, 0);
    this.headPivot.rotation.set(0, 0, 0);
    this.leftArmPivot.rotation.set(0, 0, 0);
    this.rightArmPivot.rotation.set(0, 0, 0);
    this.leftForearmPivot.rotation.set(0, 0, 0);
    this.rightForearmPivot.rotation.set(0, 0, 0);
    this.leftLegPivot.rotation.set(0, 0, 0);
    this.rightLegPivot.rotation.set(0, 0, 0);
    this.leftShinPivot.rotation.set(0, 0, 0);
    this.rightShinPivot.rotation.set(0, 0, 0);
    this.capePivot.rotation.set(0, 0, 0);
    this.toolAnchor.rotation.set(0.35, 0, 0);

    switch (actionType) {
      case 'idle': {
        const breath = Math.sin(elapsedSec * 2.1);
        this.hipsPivot.position.y = 0.74 + breath * 0.015;
        this.leftArmPivot.rotation.z = 0.08 + breath * 0.025;
        this.rightArmPivot.rotation.z = -0.08 - breath * 0.025;
        this.leftForearmPivot.rotation.x = -0.18;
        this.rightForearmPivot.rotation.x = -0.22;
        this.headPivot.rotation.y = Math.sin(elapsedSec * 0.7) * 0.08;
        this.capePivot.rotation.x = 0.07 + Math.sin(elapsedSec * 1.8) * 0.03;
        break;
      }

      case 'walking': {
        const stride = elapsedSec * 8.5;
        const swing = Math.sin(stride);
        this.hipsPivot.position.y = 0.74 + Math.abs(Math.cos(stride)) * 0.045;
        this.leftLegPivot.rotation.x = swing * 0.65;
        this.rightLegPivot.rotation.x = -swing * 0.65;
        this.leftShinPivot.rotation.x = Math.max(0, -swing) * 0.52;
        this.rightShinPivot.rotation.x = Math.max(0, swing) * 0.52;
        this.leftArmPivot.rotation.x = -swing * 0.48;
        this.rightArmPivot.rotation.x = swing * 0.52;
        this.leftForearmPivot.rotation.x = -0.28;
        this.rightForearmPivot.rotation.x = -0.25;
        this.torsoPivot.rotation.y = swing * 0.09;
        this.capePivot.rotation.x = 0.24 + Math.abs(swing) * 0.14;
        break;
      }

      case 'sitting': {
        this.hipsPivot.position.y = 0.48;
        this.leftLegPivot.rotation.x = -Math.PI / 2 + 0.12;
        this.rightLegPivot.rotation.x = -Math.PI / 2 + 0.12;
        this.leftShinPivot.rotation.x = Math.PI / 2 - 0.18;
        this.rightShinPivot.rotation.x = Math.PI / 2 - 0.18;
        this.torsoPivot.rotation.x = -0.06;
        this.leftArmPivot.rotation.x = -0.35;
        this.rightArmPivot.rotation.x = -0.35;
        this.leftForearmPivot.rotation.x = -0.45;
        this.rightForearmPivot.rotation.x = -0.45;
        this.headPivot.rotation.y = Math.sin(elapsedSec * 0.85) * 0.16;
        this.capePivot.rotation.x = 0.22 + Math.sin(elapsedSec * 1.4) * 0.025;
        break;
      }

      case 'woodcutting': {
        // Athletic side-stance: torso twists back, axe whips across horizontally/diagonally into Yew tree
        const phase = (elapsedSec * 1.45) % 1;
        const strike =
          phase < 0.45
            ? Math.sin((phase / 0.45) * (Math.PI / 2)) // wind-up
            : phase < 0.72
              ? 1 - ((phase - 0.45) / 0.27) * 1.35 // fast chop
              : -0.35 + ((phase - 0.72) / 0.28) * 0.35; // impact recoil
        this.hipsPivot.position.y = 0.71;
        this.leftLegPivot.rotation.x = -0.18;
        this.rightLegPivot.rotation.x = 0.22;
        this.leftShinPivot.rotation.x = 0.24;
        this.rightShinPivot.rotation.x = 0.15;
        this.torsoPivot.rotation.y = -0.45 * strike + 0.22;
        this.torsoPivot.rotation.x = 0.16 + (1 - strike) * 0.14;
        this.rightArmPivot.rotation.x = -0.95 - strike * 0.75;
        this.rightArmPivot.rotation.z = -0.65 * strike - 0.15;
        this.rightForearmPivot.rotation.x = -0.55 - strike * 0.35;
        this.leftArmPivot.rotation.x = -0.65;
        this.leftArmPivot.rotation.z = 0.28;
        this.leftForearmPivot.rotation.x = -0.5;
        this.toolAnchor.rotation.set(0.85, 0, -0.35);
        this.capePivot.rotation.x = 0.22 + Math.abs(strike) * 0.16;
        break;
      }

      case 'mining': {
        // Two-handed overhead pickaxe strike with torso lean-back, knee bend & crisp rock impact
        const phase = (elapsedSec * 1.5) % 1;
        const lift =
          phase < 0.48
            ? Math.sin((phase / 0.48) * (Math.PI / 2)) // raise high overhead
            : phase < 0.7
              ? 1 - Math.pow((phase - 0.48) / 0.22, 2) * 1.25 // snap downward
              : -0.25 + ((phase - 0.7) / 0.3) * 0.25; // crisp impact pause & reset
        const bend = Math.max(0, -lift) * 1.2;
        this.hipsPivot.position.y = 0.74 - bend * 0.14;
        this.leftLegPivot.rotation.x = -0.25 - bend * 0.35;
        this.rightLegPivot.rotation.x = 0.18 - bend * 0.2;
        this.leftShinPivot.rotation.x = 0.32 + bend * 0.45;
        this.rightShinPivot.rotation.x = 0.16 + bend * 0.3;
        this.torsoPivot.rotation.x = -0.18 * lift + 0.22 + bend * 0.55;
        this.rightArmPivot.rotation.x = -1.45 - lift * 1.25;
        this.rightForearmPivot.rotation.x = -0.45 - lift * 0.3;
        this.leftArmPivot.rotation.x = -1.1 - lift * 0.85;
        this.leftForearmPivot.rotation.x = -0.55;
        this.toolAnchor.rotation.set(0.55, 0, 0);
        this.capePivot.rotation.x = 0.18 + Math.max(0, lift) * 0.18 + bend * 0.2;
        break;
      }

      case 'fishing': {
        if (targetTool === 'harpoon') {
          // Vigorous overhead harpoon lunge into River Oak
          const thrust = Math.sin(elapsedSec * 4.4);
          const lunge = Math.max(0, thrust);
          this.hipsPivot.position.y = 0.72 - lunge * 0.08;
          this.leftLegPivot.rotation.x = -0.22 - lunge * 0.2;
          this.rightLegPivot.rotation.x = 0.24;
          this.leftShinPivot.rotation.x = 0.28 + lunge * 0.2;
          this.torsoPivot.rotation.x = 0.18 + lunge * 0.28;
          this.rightArmPivot.rotation.x = -1.55 + thrust * 0.95;
          this.rightForearmPivot.rotation.x = -0.4 + lunge * 0.35;
          this.leftArmPivot.rotation.x = -0.55;
          this.leftForearmPivot.rotation.x = -0.45;
          this.toolAnchor.rotation.set(0.8, 0, 0);
          this.capePivot.rotation.x = 0.18 + lunge * 0.14;
        } else {
          // Lobster pot crouch & rhythmic water dip
          const dip = Math.sin(elapsedSec * 3.1);
          this.hipsPivot.position.y = 0.64 - Math.max(0, dip) * 0.12;
          this.leftLegPivot.rotation.x = -0.38 - Math.max(0, dip) * 0.2;
          this.rightLegPivot.rotation.x = -0.32 - Math.max(0, dip) * 0.2;
          this.leftShinPivot.rotation.x = 0.55 + Math.max(0, dip) * 0.25;
          this.rightShinPivot.rotation.x = 0.5 + Math.max(0, dip) * 0.25;
          this.torsoPivot.rotation.x = 0.38 + dip * 0.18;
          this.rightArmPivot.rotation.x = -0.85 - dip * 0.45;
          this.rightForearmPivot.rotation.x = -0.45;
          this.leftArmPivot.rotation.x = -0.55 - dip * 0.25;
          this.leftForearmPivot.rotation.x = -0.45;
          this.capePivot.rotation.x = 0.26;
        }
        break;
      }

      case 'firemaking': {
        // Kneeling on one knee & rapidly striking tinderbox back and forth
        const spark = Math.sin(elapsedSec * 12.0);
        this.hipsPivot.position.y = 0.42;
        this.leftLegPivot.rotation.x = -1.15;
        this.leftShinPivot.rotation.x = 1.35;
        this.rightLegPivot.rotation.x = 0.45;
        this.rightShinPivot.rotation.x = 1.1;
        this.torsoPivot.rotation.x = 0.56;
        this.rightArmPivot.rotation.x = -0.85 + spark * 0.22;
        this.rightArmPivot.rotation.z = -0.18 + spark * 0.16;
        this.rightForearmPivot.rotation.x = -0.65 + spark * 0.35;
        this.leftArmPivot.rotation.x = -0.78 - spark * 0.12;
        this.leftForearmPivot.rotation.x = -0.58;
        this.capePivot.rotation.x = 0.38;
        break;
      }

      case 'cooking': {
        // Leaning over fire/range with rhythmic two-handed tending/flipping motion
        const flip = Math.sin(elapsedSec * 3.8);
        this.hipsPivot.position.y = 0.71;
        this.leftLegPivot.rotation.x = -0.14;
        this.rightLegPivot.rotation.x = 0.16;
        this.leftShinPivot.rotation.x = 0.18;
        this.torsoPivot.rotation.x = 0.32 + flip * 0.08;
        this.rightArmPivot.rotation.x = -0.88 + flip * 0.36;
        this.rightArmPivot.rotation.y = flip * 0.28;
        this.rightForearmPivot.rotation.x = -0.55 + flip * 0.22;
        this.leftArmPivot.rotation.x = -0.75 - flip * 0.18;
        this.leftForearmPivot.rotation.x = -0.52;
        this.headPivot.rotation.x = 0.2;
        this.capePivot.rotation.x = 0.22;
        break;
      }
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
