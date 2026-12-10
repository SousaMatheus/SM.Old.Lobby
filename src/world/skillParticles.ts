import * as THREE from 'three';
import type { SkillId } from '../types/contracts';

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

const PARTICLE_COLORS: Record<SkillId, number[]> = {
  woodcutting: [0x8b5a2b, 0xa87339, 0x6b4220],
  mining: [0x22d3ee, 0xfacc15, 0x67e8f9],
  fishing: [0xbae6fd, 0x38bdf8, 0xe0f2fe],
  firemaking: [0xf97316, 0xfacc15, 0xfb923c],
  cooking: [0xf1f5f9, 0xe2e8f0, 0xfef3c7],
};

/**
 * Lightweight pooled-geometry 3D skilling impact & feedback particles:
 * - woodcutting: flying wood chips
 * - mining: cyan & gold ore sparks
 * - fishing: water splash droplets
 * - firemaking: orange flint sparks
 * - cooking: rising steam puffs
 */
export class SkillParticleSystem {
  public readonly root = new THREE.Group();
  private readonly items: ParticleItem[] = [];
  private readonly chipGeo = new THREE.BoxGeometry(0.11, 0.06, 0.08);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.075, 0);
  private readonly dropletGeo = new THREE.SphereGeometry(0.065, 5, 4);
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
    return group;
  }

  public spawn(skill: SkillId, origin: { x: number; y?: number; z: number }): void {
    const palette = PARTICLE_COLORS[skill];
    const count = skill === 'mining' ? 8 : skill === 'cooking' ? 5 : 6;
    const baseY = (origin.y ?? 0) + (skill === 'firemaking' ? 0.35 : 0.95);

    const geo =
      skill === 'woodcutting'
        ? this.chipGeo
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
  }

  public dispose(): void {
    for (const item of this.items) {
      this.root.remove(item.mesh);
    }
    this.items.length = 0;
    this.chipGeo.dispose();
    this.sparkGeo.dispose();
    this.dropletGeo.dispose();
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.materials.clear();
  }
}
