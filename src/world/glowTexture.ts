import * as THREE from 'three';

let cachedGlowTexture: THREE.CanvasTexture | null | undefined;

/**
 * Lazily generates a shared 64x64 soft radial gradient CanvasTexture for
 * lightweight additive glow halos (no expensive bloom post-processing).
 * Returns null safely in headless/jsdom environments without a 2D canvas.
 */
export function getSoftGlowTexture(): THREE.CanvasTexture | null {
  if (cachedGlowTexture !== undefined) {
    return cachedGlowTexture;
  }
  if (typeof document === 'undefined') {
    cachedGlowTexture = null;
    return null;
  }
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedGlowTexture = null;
    return null;
  }
  const half = size * 0.5;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  gradient.addColorStop(0.28, 'rgba(255, 255, 255, 0.55)');
  gradient.addColorStop(0.62, 'rgba(255, 255, 255, 0.16)');
  gradient.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  cachedGlowTexture = texture;
  return texture;
}

/**
 * Creates a lightweight additive glow halo sprite using the shared radial texture.
 */
export function createGlowSprite(
  color: number | string,
  scale: number,
  opacity: number,
): THREE.Sprite {
  const map = getSoftGlowTexture();
  const params: THREE.SpriteMaterialParameters = {
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: true,
  };
  if (map) {
    params.map = map;
  }
  const material = new THREE.SpriteMaterial(params);
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale, scale, 1);
  sprite.renderOrder = 2;
  sprite.userData.isGlowHalo = true;
  return sprite;
}
