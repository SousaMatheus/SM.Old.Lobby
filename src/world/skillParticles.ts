import * as THREE from 'three';
import type { SkillId, WorldInteractableKind } from '../types/contracts';

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  maxAge: number;
  startScale: number;
}

interface WarpInBeam {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

const PARTICLE_COLORS: Record<SkillId, number[]> = {
  woodcutting: [0x8b5a2b, 0xa87339, 0x6b4220],
  mining: [0x38bdf8, 0xfacc15, 0x7dd3fc],
  fishing: [0xbae6fd, 0x38bdf8, 0xe0f2fe],
  firemaking: [0xf97316, 0xfacc15, 0xfb923c],
  cooking: [0xf1f5f9, 0xe2e8f0, 0xfef3c7],
};

const TIER_PARTICLE_COLORS: Partial<Record<WorldInteractableKind, number[]>> = {
  normal_tree: [0x8b5a2b, 0x65a30d, 0xa16207],
  oak_tree: [0x7c4a1d, 0x4d7c0f, 0x9a6434],
  willow_tree: [0x6b5b43, 0x84cc16, 0x4d7c0f],
  yew_tree: [0x5c3a1f, 0x3f6212, 0x784f2c],
  magic_tree: [0xc084fc, 0x38bdf8, 0xe879f9],
  redwood_tree: [0xdc2626, 0xf59e0b, 0x991b1b],
  copper_rock: [0xd97706, 0xf59e0b, 0x92400e],
  iron_rock: [0x94a3b8, 0x64748b, 0xcbd5e1],
  coal_rock: [0x334155, 0x475569, 0x1e293b],
  mithril_rock: [0x4f46e5, 0x818cf8, 0x3730a3],
  adamantite_rock: [0x16a34a, 0x4ade80, 0x15803d],
  runite_rock: [0x38bdf8, 0x7dd3fc, 0x0ea5e9],
  rich_mineral_rock: [0xfacc15, 0xfde047, 0x38bdf8],
};

const LEVEL_UP_COLORS = [0xfacc15, 0x38bdf8, 0xfde047, 0x7dd3fc, 0xffffff];

/**
 * Lightweight pooled-geometry 3D skilling impact & feedback particles:
 * - woodcutting: flying wood chips (tier-colored for Magic/Redwood/Oak/etc.)
 * - mining: mineral & ore shards matching rock tier
 * - fishing: water splash droplets
 * - firemaking: orange flint sparks
 * - cooking: rising steam puffs
 * - level-up burst & Protoss warp-in shimmer cylinder
 */
export class SkillParticleSystem {
  public readonly root = new THREE.Group();
  private readonly items: ParticleItem[] = [];
  private readonly warpBeams: WarpInBeam[] = [];
  private readonly chipGeo = new THREE.BoxGeometry(0.11, 0.06, 0.08);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.075, 0);
  private readonly crystalShardGeo = new THREE.ConeGeometry(0.075, 0.22, 5);
  private readonly dropletGeo = new THREE.SphereGeometry(0.065, 5, 4);
  private readonly warpGeo = new THREE.CylinderGeometry(0.65, 0.85, 3.6, 16, 1, true);
  private readonly materials = new Map<number, THREE.MeshBasicMaterial>();

  public constructor() {
    this.root.name = 'skill-particles';
  }

  private getMaterial(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.materials.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.materials.set(colorHex, mat);
    }
    return mat;
  }

  /**
   * Returns a detached group containing one mesh per particle material, used by the
   * world to pre-compile particle shaders (and upload materials) at start-up.
   */
  public createPrewarmGroup(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'skill-particles-prewarm';
    for (const palette of Object.values(PARTICLE_COLORS)) {
      for (const color of palette) {
        group.add(new THREE.Mesh(this.sparkGeo, this.getMaterial(color)));
      }
    }
    for (const palette of Object.values(TIER_PARTICLE_COLORS)) {
      if (!palette) continue;
      for (const color of palette) {
        group.add(new THREE.Mesh(this.chipGeo, this.getMaterial(color)));
      }
    }
    for (const color of LEVEL_UP_COLORS) {
      group.add(new THREE.Mesh(this.crystalShardGeo, this.getMaterial(color)));
    }
    return group;
  }

  public spawn(
    skill: SkillId,
    origin: { x: number; y?: number; z: number },
    nodeKind?: WorldInteractableKind,
  ): void {
    const palette =
      (nodeKind ? TIER_PARTICLE_COLORS[nodeKind] : undefined) ?? PARTICLE_COLORS[skill];
    const count = skill === 'mining' ? 9 : skill === 'cooking' ? 5 : 6;
    const baseY = (origin.y ?? 0) + (skill === 'firemaking' ? 0.35 : 0.95);

    const geo =
      skill === 'woodcutting'
        ? nodeKind === 'magic_tree'
          ? this.sparkGeo
          : this.chipGeo
        : skill === 'mining'
          ? this.crystalShardGeo
          : skill === 'fishing' || skill === 'cooking'
            ? this.dropletGeo
            : this.sparkGeo;

    for (let i = 0; i < count; i++) {
      const color = palette[i % palette.length];
      const mesh = new THREE.Mesh(geo, this.getMaterial(color));
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const horizSpeed =
        skill === 'cooking' ? 0.35 + Math.random() * 0.4 : 1.1 + Math.random() * 1.6;
      const vy =
        skill === 'cooking'
          ? 1.1 + Math.random() * 0.7
          : skill === 'firemaking'
            ? 1.5 + Math.random() * 1.4
            : 2.0 + Math.random() * 1.8;

      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.35,
        baseY,
        origin.z + (Math.random() - 0.5) * 0.35,
      );
      this.root.add(mesh);

      this.items.push({
        mesh,
        vx: Math.cos(angle) * horizSpeed,
        vy,
        vz: Math.sin(angle) * horizSpeed,
        gravity: skill === 'cooking' ? -0.4 : 6.8,
        age: 0,
        maxAge: skill === 'cooking' ? 0.85 : 0.55 + Math.random() * 0.25,
        startScale: skill === 'cooking' ? 0.9 : 1.0,
      });
    }
  }

  /**
   * Celebratory gold + cyan firework burst when leveling up a skill.
   */
  public spawnLevelUpBurst(origin: { x: number; y?: number; z: number }): void {
    const baseY = (origin.y ?? 0) + 1.25;
    const count = 24;
    for (let i = 0; i < count; i++) {
      const color = LEVEL_UP_COLORS[i % LEVEL_UP_COLORS.length];
      const geo = i % 2 === 0 ? this.crystalShardGeo : this.sparkGeo;
      const mesh = new THREE.Mesh(geo, this.getMaterial(color));
      const angle = (i / count) * Math.PI * 2;
      const speed = 1.6 + (i % 3) * 0.9;
      mesh.position.set(origin.x, baseY, origin.z);
      this.root.add(mesh);
      this.items.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 3.4 + (i % 4) * 0.75,
        vz: Math.sin(angle) * speed,
        gravity: 4.8,
        age: 0,
        maxAge: 1.15 + Math.random() * 0.35,
        startScale: 1.25,
      });
    }
  }

  /**
   * Protoss warp-in shimmer cylinder when a remote player joins the lobby.
   */
  public spawnWarpInEffect(origin: { x: number; y?: number; z: number }): void {
    const material = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.warpGeo, material);
    mesh.position.set(origin.x, (origin.y ?? 0) + 1.8, origin.z);
    this.root.add(mesh);
    this.warpBeams.push({ mesh, material, age: 0, maxAge: 0.85 });
  }

  public update(dtSec: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.age += dtSec;
      if (item.age >= item.maxAge) {
        this.root.remove(item.mesh);
        this.items.splice(i, 1);
        continue;
      }

      item.vy -= item.gravity * dtSec;
      item.mesh.position.x += item.vx * dtSec;
      item.mesh.position.y = Math.max(0.05, item.mesh.position.y + item.vy * dtSec);
      item.mesh.position.z += item.vz * dtSec;
      item.mesh.rotation.x += 5.5 * dtSec;
      item.mesh.rotation.y += 4.2 * dtSec;

      const t = item.age / item.maxAge;
      const scale = item.startScale * Math.max(0.05, 1 - t * 0.85);
      item.mesh.scale.setScalar(scale);
    }

    for (let i = this.warpBeams.length - 1; i >= 0; i--) {
      const beam = this.warpBeams[i];
      beam.age += dtSec;
      if (beam.age >= beam.maxAge) {
        this.root.remove(beam.mesh);
        beam.material.dispose();
        this.warpBeams.splice(i, 1);
        continue;
      }
      const t = beam.age / beam.maxAge;
      beam.material.opacity = (1 - t) * 0.55;
      beam.mesh.scale.set(1 + t * 0.45, 1 - t * 0.2, 1 + t * 0.45);
      beam.mesh.rotation.y += 2.6 * dtSec;
    }
  }

  public dispose(): void {
    for (const item of this.items) {
      this.root.remove(item.mesh);
    }
    this.items.length = 0;
    for (const beam of this.warpBeams) {
      this.root.remove(beam.mesh);
      beam.material.dispose();
    }
    this.warpBeams.length = 0;
    this.chipGeo.dispose();
    this.sparkGeo.dispose();
    this.crystalShardGeo.dispose();
    this.dropletGeo.dispose();
    this.warpGeo.dispose();
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.materials.clear();
  }
}
