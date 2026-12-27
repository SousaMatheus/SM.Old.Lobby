import * as THREE from 'three';
import { OSRSCharacterAvatar, disposeObject3D } from '../character/OSRSCharacterAvatar';
import { createAmuletMesh, createSkillcapeMesh } from '../character/equipment';
import { isGlbAssetId, loadGlbAsset } from '../character/glbAssetCache';
import { createToolMesh } from '../character/tools';
import type {
  AmuletId,
  ArmorTrim,
  CharacterLoadout,
  SkillcapeId,
  ToolId,
} from '../types/contracts';
import type { ShopItemSpec } from '../engine/shopCatalog';

export interface ItemPreviewMeta {
  category?: string;
  price?: number;
  currentCoins?: number;
  requirementText?: string;
  estimatedHours?: string;
  description?: string;
}

const PROCEDURAL_PREVIEW_RESOURCES = new Set<string>([
  'maple_logs',
  'tin_ore',
  'gold_ore',
  'blue_mineral_shard',
  'rich_mineral_shard',
  'khaydarin_crystal',
  'vespene_canister',
  'terrazine_canister',
]);

export function hasPreviewSource(id: string, slot?: ShopItemSpec['slot']): boolean {
  if (slot === 'armor' || slot === 'amulet' || slot === 'cape' || slot === 'tool') {
    return true;
  }
  return isGlbAssetId(id) || PROCEDURAL_PREVIEW_RESOURCES.has(id);
}

export class ItemPreview {
  private dialog?: HTMLDialogElement;

  public button(
    id: string,
    label: string,
    spec?: ShopItemSpec,
    loadout?: CharacterLoadout,
    meta?: ItemPreviewMeta,
  ) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'osrs-btn osrs-btn-small';
    b.dataset.preview = id;
    b.textContent = 'Ver 3D';
    b.setAttribute('aria-label', 'Ver em 3D · ' + label);
    b.addEventListener(
      'click',
      () => void this.open(id, label, spec, loadout, meta, b),
    );
    return b;
  }

  public close() {
    this.dialog?.close();
    this.dialog = undefined;
  }

  private async open(
    id: string,
    label: string,
    spec?: ShopItemSpec,
    loadout?: CharacterLoadout,
    meta?: ItemPreviewMeta,
    originButton?: HTMLButtonElement,
  ) {
    this.close();
    const dialog = document.createElement('dialog');
    this.dialog = dialog;
    dialog.className = 'vau-preview';
    dialog.setAttribute('aria-label', label);
    dialog.innerHTML =
      '<header><strong></strong><button type="button" class="osrs-btn">Voltar</button></header>' +
      '<div class="vau-preview-meta" hidden></div>' +
      '<div class="vau-preview-stage" role="status">Preparando a peça…</div>' +
      '<footer>' +
      '<button type="button" class="osrs-btn" aria-label="Girar à esquerda">↶</button>' +
      '<button type="button" class="osrs-btn" data-role="pause"></button>' +
      '<button type="button" class="osrs-btn" aria-label="Girar à direita">↷</button>' +
      '<button type="button" class="osrs-btn" data-role="flip" aria-label="Alternar frente e costas">Frente/Costas</button>' +
      '<button type="button" class="osrs-btn" data-role="zoom-out" aria-label="Afastar">−</button>' +
      '<button type="button" class="osrs-btn" data-role="zoom-in" aria-label="Aproximar">+</button>' +
      '</footer>';
    const [back, left, pause, right, flip, zoomOut, zoomIn] =
      dialog.querySelectorAll('button');
    const metaEl = dialog.querySelector<HTMLDivElement>('.vau-preview-meta')!;
    const view = dialog.querySelector<HTMLDivElement>('.vau-preview-stage')!;
    dialog.querySelector('strong')!.textContent = label;

    const infoParts: string[] = [];
    if (meta?.category) infoParts.push(meta.category);
    if (typeof meta?.price === 'number') {
      infoParts.push(`${meta.price.toLocaleString('pt-BR')} GP`);
      if (typeof meta.currentCoins === 'number' && meta.price > meta.currentCoins) {
        const missing = meta.price - meta.currentCoins;
        infoParts.push(`Faltam ${missing.toLocaleString('pt-BR')} GP`);
      }
    }
    if (meta?.estimatedHours) infoParts.push(meta.estimatedHours);
    if (meta?.requirementText) infoParts.push(meta.requirementText);
    if (infoParts.length > 0 || meta?.description) {
      metaEl.hidden = false;
      metaEl.textContent = [infoParts.join(' • '), meta?.description]
        .filter(Boolean)
        .join(' — ');
    }

    back.onclick = () => this.close();
    let renderer: THREE.WebGLRenderer | undefined;
    let avatar: OSRSCharacterAvatar | undefined;
    let model: THREE.Object3D | null = null;
    let animate: ((sec: number) => void) | undefined;
    let raf = 0;
    dialog.onclose = () => {
      cancelAnimationFrame(raf);
      if (avatar) avatar.dispose();
      else if (model) disposeObject3D(model);
      renderer?.dispose();
      renderer?.forceContextLoss();
      dialog.remove();
      if (this.dialog === dialog) this.dialog = undefined;
      if (originButton && originButton.isConnected) {
        originButton.focus();
      }
    };
    document.body.append(dialog);
    try {
      dialog.showModal();
      if (spec?.slot === 'armor') {
        avatar = new OSRSCharacterAvatar({
          ...loadout,
          armorTrim: id as ArmorTrim,
          heldTool: 'none',
          amulet: 'none',
          cape: 'none',
        });
        avatar.updateAnimation('idle', 0);
        model = avatar.group;
        animate = (t) => avatar?.updateAnimation('idle', t);
      } else if (spec?.slot === 'amulet') {
        model = createAmuletMesh(id as AmuletId);
      } else if (spec?.slot === 'cape') {
        const cape = createSkillcapeMesh(id as SkillcapeId);
        model = cape.group;
        animate = cape.updateLava;
      } else if (isGlbAssetId(id)) {
        const asset = await loadGlbAsset(id);
        if (!dialog.open) {
          if (asset) disposeObject3D(asset);
          return;
        }
        model = asset;
      } else if (spec?.slot === 'tool') {
        model = createToolMesh(id as ToolId);
      } else {
        model = createProceduralResourcePreviewMesh(id);
      }
      if (!model) throw new Error('Modelo indisponível');
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      const scene = new THREE.Scene();
      const key = new THREE.DirectionalLight(0xffdfac, 2.4);
      key.position.set(3, 4, 4);
      const rim = new THREE.DirectionalLight(0x91e5ff, 2);
      rim.position.set(-3, 2, -3);
      const pivot = new THREE.Group();
      const bounds = new THREE.Box3().setFromObject(model, true);
      const radius = Math.max(
        0.01,
        bounds.getBoundingSphere(new THREE.Sphere()).radius,
      );
      model.position.sub(bounds.getCenter(new THREE.Vector3()));
      pivot.add(model);
      pivot.scale.setScalar(1 / radius);
      scene.add(pivot, key, rim, new THREE.HemisphereLight(0xfff6ed, 0xcac6dc, 1.64));
      const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
      const canvas = renderer.domElement;
      canvas.setAttribute('aria-label', label);
      view.replaceChildren(canvas);
      let spin = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let angle = spec?.slot === 'cape' ? Math.PI + 0.35 : 0.37;
      let zoomFactor = 1;
      let lastX = 0,
        lastTime = performance.now(),
        time = 0,
        w = 0,
        h = 0;
      const sync = () => {
        pause.textContent = spin ? 'Pausar' : 'Girar';
      };
      const applyCamera = () => {
        cam.position.set(0, 0.36, (3.95 * zoomFactor) / Math.min(1, cam.aspect));
        cam.lookAt(0, 0, 0);
        cam.updateProjectionMatrix();
      };
      sync();
      pause.onclick = () => {
        spin = !spin;
        sync();
      };
      left.onclick = () => {
        angle -= Math.PI / 6;
        spin = false;
        sync();
      };
      right.onclick = () => {
        angle += Math.PI / 6;
        spin = false;
        sync();
      };
      flip.onclick = () => {
        angle += Math.PI;
        spin = false;
        sync();
      };
      zoomIn.onclick = () => {
        zoomFactor = Math.max(0.6, zoomFactor - 0.15);
        applyCamera();
      };
      zoomOut.onclick = () => {
        zoomFactor = Math.min(1.65, zoomFactor + 0.15);
        applyCamera();
      };
      canvas.onwheel = (e) => {
        e.preventDefault();
        zoomFactor = Math.min(1.65, Math.max(0.6, zoomFactor + e.deltaY * 0.001));
        applyCamera();
      };
      canvas.onpointerdown = (e) => {
        canvas.setPointerCapture(e.pointerId);
        lastX = e.clientX;
        spin = false;
        sync();
      };
      canvas.onpointermove = (e) => {
        if (canvas.hasPointerCapture(e.pointerId)) {
          angle += (e.clientX - lastX) * 0.014;
          lastX = e.clientX;
        }
      };
      let lastZoom = zoomFactor;
      const draw = (now: number) => {
        if (!renderer || !dialog.open) return;
        const resized = view.clientWidth !== w || view.clientHeight !== h;
        if (resized) {
          w = Math.max(1, view.clientWidth);
          h = Math.max(1, view.clientHeight);
          renderer.setSize(w, h, false);
          cam.aspect = w / h;
          applyCamera();
        }
        const dt = Math.min(0.06, (now - lastTime) / 1000);
        lastTime = now;
        if (spin && !document.hidden) {
          time += dt;
          angle += dt * 0.46;
          animate?.(time);
        }
        if (
          !document.hidden &&
          (resized || spin || pivot.rotation.y !== angle || lastZoom !== zoomFactor)
        ) {
          lastZoom = zoomFactor;
          pivot.rotation.y = angle;
          renderer.render(scene, cam);
        }
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    } catch {
      view.textContent = 'Prévia indisponível para esta peça. Você pode voltar à loja.';
      dialog.querySelector('footer')!.hidden = true;
    }
  }
}

function createProceduralResourcePreviewMesh(id: string): THREE.Group {
  const group = new THREE.Group();
  const palette: Record<
    string,
    { color: number; emissive?: number; shape: 'log' | 'crystal' | 'canister' | 'ore' }
  > = {
    maple_logs: { color: 0xa64b2a, shape: 'log' },
    tin_ore: { color: 0x9aa4ad, shape: 'ore' },
    gold_ore: { color: 0xe6b422, emissive: 0x3b2a00, shape: 'ore' },
    blue_mineral_shard: { color: 0x38bdf8, emissive: 0x0ea5e9, shape: 'crystal' },
    rich_mineral_shard: { color: 0xf59e0b, emissive: 0xb45309, shape: 'crystal' },
    khaydarin_crystal: { color: 0x22d3ee, emissive: 0x06b6d4, shape: 'crystal' },
    vespene_canister: { color: 0x10b981, emissive: 0x047857, shape: 'canister' },
    terrazine_canister: { color: 0xa855f7, emissive: 0x6b21a8, shape: 'canister' },
  };
  const cfg = palette[id] ?? { color: 0x9ca3af, shape: 'ore' };
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    emissive: cfg.emissive ?? 0x000000,
    emissiveIntensity: cfg.emissive ? 0.35 : 0,
    flatShading: true,
    roughness: cfg.shape === 'crystal' ? 0.25 : 0.72,
    metalness: cfg.shape === 'canister' ? 0.45 : 0.15,
  });
  if (cfg.shape === 'log') {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.9, 7), mat);
    log.rotation.z = Math.PI / 2;
    group.add(log);
  } else if (cfg.shape === 'crystal') {
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
    main.scale.set(0.7, 1.45, 0.7);
    const side = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mat);
    side.position.set(0.24, -0.1, 0.1);
    side.rotation.z = -0.35;
    group.add(main, side);
  } else if (cfg.shape === 'canister') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 8), mat);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x374151,
      flatShading: true,
      roughness: 0.4,
      metalness: 0.6,
    });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 8), capMat);
    top.position.y = 0.38;
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 8), capMat);
    bot.position.y = -0.38;
    group.add(body, top, bot);
  } else {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mat);
    group.add(rock);
  }
  return group;
}
