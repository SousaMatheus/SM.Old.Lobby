import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const GLB_ASSET_IDS = [
  // Axes (7)
  'bronze_axe',
  'iron_axe',
  'steel_axe',
  'mithril_axe',
  'adamant_axe',
  'rune_axe',
  'dragon_axe',
  // Pickaxes (7)
  'bronze_pickaxe',
  'iron_pickaxe',
  'steel_pickaxe',
  'mithril_pickaxe',
  'adamant_pickaxe',
  'rune_pickaxe',
  'dragon_pickaxe',
  // Special / Fishing / Fire / Cooking tools & props (11)
  'terran_cutter',
  'small_net',
  'fly_fishing_rod',
  'lobster_pot',
  'harpoon',
  'tinderbox',
  'striker',
  'turner',
  'fire_grid',
  'board',
  'float',
  // Character limbs (4)
  'glove_L',
  'glove_R',
  'boot_L',
  'boot_R',
  // Logs (6)
  'logs',
  'oak_logs',
  'willow_logs',
  'yew_logs',
  'magic_logs',
  'redwood_logs',
  // Ores (7)
  'copper_ore',
  'iron_ore',
  'coal_ore',
  'mithril_ore',
  'adamantite_ore',
  'runite_ore',
  'rich_mineral_ore',
  // Fish — raw & cooked (12)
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
] as const;

export type GlbAssetId = (typeof GLB_ASSET_IDS)[number];

export const CORE_GLB_ASSET_IDS: readonly GlbAssetId[] = [
  'glove_L',
  'glove_R',
  'boot_L',
  'boot_R',
] as const;

const GLB_ASSET_ID_SET = new Set<string>(GLB_ASSET_IDS);

type GlbAssetLoadedListener = (id: GlbAssetId) => void;

const loadedAssets = new Map<GlbAssetId, THREE.Group>();
const inflightLoads = new Map<GlbAssetId, Promise<boolean>>();
const failedAssets = new Set<GlbAssetId>();
const loadListeners = new Map<GlbAssetId, Set<GlbAssetLoadedListener>>();

let gltfLoader: GLTFLoader | null = null;
let cacheEpoch = 0;

function getLoader(): GLTFLoader {
  if (!gltfLoader) {
    gltfLoader = new GLTFLoader();
  }
  return gltfLoader;
}

export function isGlbAssetId(id: string): id is GlbAssetId {
  return GLB_ASSET_ID_SET.has(id);
}

export function isSharedGlbResource(
  obj: { userData?: Record<string, unknown> } | null | undefined,
): boolean {
  return obj?.userData?.sharedGlbAsset === true;
}

function resolveGlbAssetUrl(id: GlbAssetId): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: unknown } };
  const rawBase = typeof meta.env?.BASE_URL === 'string' ? meta.env.BASE_URL : '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}assets/glb/${id}.glb`;
}

function markSharedGlbAsset(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData = { ...obj.userData, sharedGlbAsset: true };

      if (obj.geometry) {
        obj.geometry.userData = { ...obj.geometry.userData, sharedGlbAsset: true };
      }

      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          if (mat) {
            mat.userData = { ...mat.userData, sharedGlbAsset: true };
          }
        }
      } else if (obj.material) {
        obj.material.userData = { ...obj.material.userData, sharedGlbAsset: true };
      }
    }
  });
}

function disposeGlbPrototype(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
        disposedGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          if (mat && !disposedMaterials.has(mat)) {
            disposedMaterials.add(mat);
            mat.dispose();
          }
        }
      } else if (obj.material && !disposedMaterials.has(obj.material)) {
        disposedMaterials.add(obj.material);
        obj.material.dispose();
      }
    }
  });
}

function isTerranAnimatedPartName(name: string | undefined): boolean {
  if (!name) {
    return false;
  }
  const normalized = name.toLowerCase();
  return normalized === 'lens' || normalized === 'plasma';
}

function clonePerInstanceMaterial(material: THREE.Material): THREE.Material {
  const cloned = material.clone();
  cloned.userData = { ...cloned.userData, sharedGlbAsset: false };
  return cloned;
}

function cloneTerranCutterAnimatedMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) {
      return;
    }

    const meshMatches = isTerranAnimatedPartName(obj.name);
    if (Array.isArray(obj.material)) {
      let didClone = false;
      const nextMaterials = obj.material.map((mat) => {
        if (mat && (meshMatches || isTerranAnimatedPartName(mat.name))) {
          didClone = true;
          return clonePerInstanceMaterial(mat);
        }
        return mat;
      });
      if (didClone) {
        obj.material = nextMaterials;
      }
    } else if (
      obj.material &&
      (meshMatches || isTerranAnimatedPartName(obj.material.name))
    ) {
      obj.material = clonePerInstanceMaterial(obj.material);
    }
  });
}

function notifyAssetLoaded(id: GlbAssetId): void {
  const listeners = loadListeners.get(id);
  if (!listeners || listeners.size === 0) {
    return;
  }
  for (const cb of [...listeners]) {
    try {
      cb(id);
    } catch {
      // Never let a subscriber error break asset loading notifications.
    }
  }
}

export function isGlbAssetLoaded(id: GlbAssetId): boolean {
  return loadedAssets.has(id);
}

export function getGlbAssetClone(id: GlbAssetId): THREE.Group | null {
  const cached = loadedAssets.get(id);
  if (!cached) {
    return null;
  }

  const clone = cached.clone(true);
  if (id === 'terran_cutter') {
    cloneTerranCutterAnimatedMaterials(clone);
  }
  return clone;
}

export async function loadGlbAsset(id: GlbAssetId): Promise<THREE.Group | null> {
  if (loadedAssets.has(id)) {
    return getGlbAssetClone(id);
  }

  if (failedAssets.has(id)) {
    return null;
  }

  const existing = inflightLoads.get(id);
  if (existing) {
    const ok = await existing;
    return ok ? getGlbAssetClone(id) : null;
  }

  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return null;
  }

  const epoch = cacheEpoch;
  const loadPromise = (async (): Promise<boolean> => {
    try {
      const response = await fetch(resolveGlbAssetUrl(id));
      if (!response.ok) {
        if (epoch === cacheEpoch) {
          failedAssets.add(id);
        }
        return false;
      }

      const buffer = await response.arrayBuffer();
      const gltf = await getLoader().parseAsync(buffer, '');
      const scene = gltf.scene;
      scene.name = `glb_${id}`;
      markSharedGlbAsset(scene);

      if (epoch !== cacheEpoch) {
        disposeGlbPrototype(scene);
        return false;
      }

      loadedAssets.set(id, scene);
      notifyAssetLoaded(id);
      return true;
    } catch {
      if (epoch === cacheEpoch) {
        failedAssets.add(id);
      }
      return false;
    } finally {
      if (epoch === cacheEpoch) {
        inflightLoads.delete(id);
      }
    }
  })();

  inflightLoads.set(id, loadPromise);
  const ok = await loadPromise;
  return ok ? getGlbAssetClone(id) : null;
}

export function onGlbAssetLoaded(
  id: GlbAssetId,
  cb: GlbAssetLoadedListener,
): () => void {
  let listeners = loadListeners.get(id);
  if (!listeners) {
    listeners = new Set<GlbAssetLoadedListener>();
    loadListeners.set(id, listeners);
  }
  listeners.add(cb);

  return () => {
    const current = loadListeners.get(id);
    if (!current) {
      return;
    }
    current.delete(cb);
    if (current.size === 0) {
      loadListeners.delete(id);
    }
  };
}

export async function preloadCoreGlbAssets(
  extraIds: readonly string[] = [],
): Promise<void> {
  const uniqueIds = new Set<GlbAssetId>(CORE_GLB_ASSET_IDS);
  for (const extra of extraIds) {
    if (isGlbAssetId(extra)) {
      uniqueIds.add(extra);
    }
  }

  await Promise.all(Array.from(uniqueIds, (id) => loadGlbAsset(id)));
}

export function registerGlbAssetForTest(id: GlbAssetId, group: THREE.Group): void {
  markSharedGlbAsset(group);
  failedAssets.delete(id);
  inflightLoads.delete(id);
  loadedAssets.set(id, group);
  notifyAssetLoaded(id);
}

export function clearGlbAssetCache(): void {
  cacheEpoch += 1;
  for (const prototype of loadedAssets.values()) {
    disposeGlbPrototype(prototype);
  }
  loadedAssets.clear();
  inflightLoads.clear();
  failedAssets.clear();
  loadListeners.clear();
}
