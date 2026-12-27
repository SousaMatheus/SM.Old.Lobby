import * as THREE from 'three';
import type {
  EmoteId,
  PlayerState,
  SkillId,
  WorldFire,
  WorldInteractableKind,
  WorldInteractableNode,
} from '../types/contracts';
import {
  AtmosphereController,
  type AtmosphereState,
  type TimeOfDayMode,
} from './atmosphere';
import {
  SkillParticleSystem,
  type ContactParticleKind,
  type SpawnContactOptions,
  type SpawnWaterRippleOptions,
} from './skillParticles';
import { buildCindermawLairAndDragon, type CindermawRig } from './cindermawBuilder';
import {
  buildOakbridgeEnvironment,
  CampfireManager,
  type AnimatedEnvironmentHandles,
} from './environmentBuilders';
import {
  createWorldMaterialPalette,
  disposeMaterialPalette,
  type WorldMaterialPalette,
} from './materials';
import { OSRSCameraController } from './osrsCameraController';
import { OverheadOverlayManager } from './overheadOverlay';
import {
  clampToWalkable,
  getBenchSeatTransform,
  getInteractableNodes,
  getTerrainHeight,
  isWalkable,
  PLAYER_SPAWN_POSITION,
  RIVER_OAK,
  STATIC_WORLD_NODES,
  type BenchSeatTransform,
} from './worldLayout';

export type GraphicsQualityMode = 'auto' | 'high' | 'low';

const GRAPHICS_QUALITY_STORAGE_KEY = 'sm-old-lobby:graphics-quality:v1';
const GRAPHICS_QUALITY_ORDER: readonly GraphicsQualityMode[] = ['auto', 'high', 'low'];

export function resolveGraphicsQualityTier(mode: GraphicsQualityMode): 'high' | 'low' {
  if (mode === 'high' || mode === 'low') {
    return mode;
  }
  if (typeof window === 'undefined') {
    return 'high';
  }
  const smallViewport = window.innerWidth > 0 && window.innerWidth <= 760;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return smallViewport || coarsePointer ? 'low' : 'high';
}

function loadGraphicsQualityMode(): GraphicsQualityMode {
  try {
    if (typeof localStorage === 'undefined') return 'auto';
    const raw = localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    if (raw === 'auto' || raw === 'high' || raw === 'low') return raw;
  } catch {
    // Ignore storage failures
  }
  return 'auto';
}

function saveGraphicsQualityMode(mode: GraphicsQualityMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage failures
  }
}

export interface WorldRaycastHit {
  node: WorldInteractableNode | null;
  groundPoint: { x: number; z: number } | null;
  screenX: number;
  screenY: number;
}

export interface OakbridgeLobbyWorldCallbacks {
  onHoverChange?: (hit: WorldRaycastHit) => void;
  onLeftClick?: (hit: WorldRaycastHit) => void;
  onRightClick?: (hit: WorldRaycastHit) => void;
}

interface ClickMarkerEffect {
  group: THREE.Group;
  age: number;
  maxAge: number;
}

/**
 * Non-pixelated 3D Oakbridge + Lofi Lobby Hybrid World orchestrator.
 * Manages Three.js scene, lighting, Oakbridge Castle, Lofi Plaza, River Oak,
 * Yew Grove, Runite Outcrop, dynamic Firemaking campfires, Cindermaw (sole creature),
 * OSRS orbit camera, raycasting, ground click markers, and overhead nametags/chat.
 */
export class OakbridgeLobbyWorld {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;

  private readonly container: HTMLElement;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly palette: WorldMaterialPalette;
  private readonly atmosphere: AtmosphereController;
  private readonly environment: AnimatedEnvironmentHandles;
  private readonly cindermawRig: CindermawRig;
  private readonly campfires: CampfireManager;
  private readonly cameraController: OSRSCameraController;
  private readonly overheadOverlay: OverheadOverlayManager;
  private readonly skillParticles = new SkillParticleSystem();
  private graphicsQualityMode: GraphicsQualityMode = loadGraphicsQualityMode();

  private readonly playersGroup = new THREE.Group();
  private readonly markersGroup = new THREE.Group();
  private readonly remotePlayerObjects = new Map<string, THREE.Object3D>();
  private localPlayerObject: THREE.Object3D | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly contactRaycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly clickMarkers: ClickMarkerEffect[] = [];

  private callbacks: OakbridgeLobbyWorldCallbacks;
  private elapsedSec = 0;
  private lastHoverNodeId: string | null = null;
  private touchTapStart: { x: number; y: number } | null = null;
  private touchMoved = false;
  private longPressFired = false;
  private longPressTimer: ReturnType<typeof setTimeout> | null = null;
  private lastTouchTapAt = 0;

  constructor(container: HTMLElement, callbacks: OakbridgeLobbyWorldCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }

    const width = Math.max(container.clientWidth || window.innerWidth, 1);
    const height = Math.max(container.clientHeight || window.innerHeight, 1);

    // 1. Scene & warm golden-hour atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd89d7a);
    this.scene.fog = new THREE.Fog(0xd89d7a, 40, 100);

    // 2. Perspective Camera & Non-Pixelated Antialiased WebGLRenderer
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 220);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 3. Dynamic Atmosphere + Hemisphere Sky/Grass Bounce Lighting
    const hemiLight = new THREE.HemisphereLight(0xffd2a8, 0x5c5b37, 0.96);
    hemiLight.position.set(0, 35, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffbe7d, 1.62);
    sunLight.position.set(-26, 18, 24);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 110;
    const shadowBound = 38;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    this.sunLight = sunLight;
    this.scene.add(sunLight);

    this.atmosphere = new AtmosphereController(
      this.scene,
      hemiLight,
      sunLight,
      this.renderer,
    );

    // 4. Build World Geometry
    this.palette = createWorldMaterialPalette();
    this.environment = buildOakbridgeEnvironment(this.palette);
    this.scene.add(this.environment.root);
    this.applyGraphicsQuality();

    // Build Cindermaw (the SOLE animal/creature in the entire world)
    const cindermawNode = STATIC_WORLD_NODES.find((n) => n.kind === 'verdant_dragon');
    const cindermawPos = cindermawNode
      ? cindermawNode.position
      : { x: -19, y: 2.6, z: -22 };
    this.cindermawRig = buildCindermawLairAndDragon(
      this.palette,
      cindermawNode?.id ?? 'cindermaw-dragon',
      cindermawPos,
    );
    this.scene.add(this.cindermawRig.root);

    // Dynamic Firemaking Campfires
    this.campfires = new CampfireManager(this.palette);
    this.scene.add(this.campfires.root);

    // Player avatars & click markers groups
    this.playersGroup.name = 'world-players';
    this.markersGroup.name = 'click-markers';
    this.scene.add(this.playersGroup, this.markersGroup, this.skillParticles.root);

    // 5. Camera Controller & Overhead Nametags/Chat Overlay
    this.cameraController = new OSRSCameraController(
      this.camera,
      this.renderer.domElement,
      {
        initialYaw: -Math.PI * 0.22,
        initialPitch: 0.56,
        initialDistance: 17.5,
      },
    );
    this.cameraController.snapToTarget(
      PLAYER_SPAWN_POSITION.x,
      PLAYER_SPAWN_POSITION.y,
      PLAYER_SPAWN_POSITION.z,
    );

    this.overheadOverlay = new OverheadOverlayManager(this.container);

    this.prewarmShaders();

    this.bindInputEvents();
  }

  /**
   * Compiles every shader program the scene can need (including campfire flames and
   * skill particles, which are not on screen at start-up) so the first Firemaking
   * ignition never stalls the main thread on shader compilation.
   */
  private prewarmShaders(): void {
    const prewarm = new THREE.Group();
    prewarm.name = 'shader-prewarm';
    prewarm.add(
      this.campfires.createPrewarmVisual(),
      this.skillParticles.createPrewarmGroup(),
    );
    this.scene.add(prewarm);
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch (error) {
      // Pre-warming is a startup optimization; never abort world construction if compilation fails.
      console.warn('[OakbridgeLobbyWorld] Shader pre-warm skipped:', error);
    } finally {
      this.scene.remove(prewarm);
    }
  }

  setCallbacks(callbacks: OakbridgeLobbyWorldCallbacks): void {
    this.callbacks = callbacks;
  }

  setLocalPlayerObject(object: THREE.Object3D): void {
    if (this.localPlayerObject) {
      this.playersGroup.remove(this.localPlayerObject);
    }
    this.localPlayerObject = object;
    this.playersGroup.add(object);
  }

  setRemotePlayerObject(playerId: string, object: THREE.Object3D): void {
    const existing = this.remotePlayerObjects.get(playerId);
    if (existing) {
      this.playersGroup.remove(existing);
    }
    this.remotePlayerObjects.set(playerId, object);
    this.playersGroup.add(object);
  }

  removeRemotePlayerObject(playerId: string): void {
    const existing = this.remotePlayerObjects.get(playerId);
    if (existing) {
      this.playersGroup.remove(existing);
      this.remotePlayerObjects.delete(playerId);
    }
    this.overheadOverlay.removePlayer(playerId);
  }

  syncPlayerOverhead(
    player: Pick<
      PlayerState,
      'id' | 'combatLevel' | 'loadout' | 'position' | 'activeAction'
    >,
    statusText?: string,
  ): void {
    this.overheadOverlay.upsertPlayer({
      id: player.id,
      username: player.loadout.username,
      combatLevel: player.combatLevel,
      position: player.position,
      activeActionType: player.activeAction.type,
      statusText,
    });
  }

  showOverheadChat(playerId: string, message: string, durationMs = 5500): void {
    this.overheadOverlay.showChatMessage(playerId, message, durationMs);
  }

  showOverheadEmote(playerId: string, emoteId: EmoteId, durationMs = 2400): void {
    this.overheadOverlay.showEmote(playerId, emoteId, durationMs);
  }

  removePlayerOverhead(playerId: string): void {
    this.overheadOverlay.removePlayer(playerId);
  }

  setCameraTarget(x: number, y: number, z: number, snap = false): void {
    if (snap) {
      this.cameraController.snapToTarget(x, y, z);
    } else {
      this.cameraController.setTarget(x, y, z);
    }
  }

  getMovementInput(): { dx: number; dz: number } {
    return this.cameraController.getMovementInput();
  }

  syncFires(fires: readonly WorldFire[]): void {
    this.campfires.syncFires(fires);
  }

  getInteractableNodes(): WorldInteractableNode[] {
    return getInteractableNodes(this.campfires.getActiveFires());
  }

  getNodeById(nodeId: string): WorldInteractableNode | null {
    return this.getInteractableNodes().find((n) => n.id === nodeId) ?? null;
  }

  isWalkable(x: number, z: number): boolean {
    return isWalkable(x, z);
  }

  clampToWalkable(x: number, z: number): { x: number; z: number } {
    return clampToWalkable(x, z);
  }

  getTerrainHeight(x: number, z: number): number {
    return getTerrainHeight(x, z);
  }

  getWaterSurfaceY(): number {
    return this.environment.riverSurface?.position.y ?? RIVER_OAK.waterY;
  }

  /**
   * Resolves the exact 3D surface contact point and outward world-space normal on an
   * interactable node (tree trunk, mining rock/vein, cooking range grate) from `actorPos`.
   */
  resolveSkillContactPoint(
    nodeId: string,
    actorPos: THREE.Vector3,
    preferredHeightY?: number,
  ): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
    const nodeGroup = this.findNodeGroup(nodeId);

    // Cooking range: use the left-front grate working spot (avoiding the simmering pot at +0.35, 1.52, -0.05)
    if (nodeId === 'oakbridge-cooking-range') {
      const localSpot = new THREE.Vector3(-0.4, 1.33, -0.49);
      if (nodeGroup) {
        nodeGroup.updateWorldMatrix(true, false);
        localSpot.applyMatrix4(nodeGroup.matrixWorld);
      } else {
        const rangeNode = STATIC_WORLD_NODES.find((n) => n.id === nodeId);
        if (!rangeNode) return null;
        localSpot.set(
          rangeNode.position.x - 0.4,
          rangeNode.position.y + 1.33,
          rangeNode.position.z - 0.49,
        );
      }
      return {
        point: localSpot,
        normal: new THREE.Vector3(0, 1, 0),
      };
    }

    if (!nodeGroup) {
      return null;
    }

    nodeGroup.updateWorldMatrix(true, true);

    const surfaceMeshes: THREE.Mesh[] = [];
    nodeGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const surf = child.userData.interactSurface;
        if (
          surf === 'trunk' ||
          surf === 'vein' ||
          surf === 'rock' ||
          surf === 'grate'
        ) {
          surfaceMeshes.push(child);
        }
      }
    });

    if (surfaceMeshes.length === 0) {
      return null;
    }

    const bounds = new THREE.Box3();
    for (const mesh of surfaceMeshes) {
      bounds.expandByObject(mesh);
    }
    const targetCenter = bounds.getCenter(new THREE.Vector3());
    const center = nodeGroup.getWorldPosition(new THREE.Vector3());
    targetCenter.x = center.x;
    targetCenter.z = center.z;

    const originY = preferredHeightY ?? actorPos.y + 1.0;
    const origin = new THREE.Vector3(actorPos.x, originY, actorPos.z);

    // Primary horizontal ray at strike height, followed by center/oblique fallback rays
    const targets: THREE.Vector3[] = [
      new THREE.Vector3(targetCenter.x, originY, targetCenter.z),
      targetCenter.clone(),
      new THREE.Vector3(targetCenter.x, targetCenter.y + 0.25, targetCenter.z),
      new THREE.Vector3(
        targetCenter.x,
        Math.max(bounds.min.y + 0.15, targetCenter.y - 0.25),
        targetCenter.z,
      ),
    ];

    const rayDir = new THREE.Vector3();
    for (const target of targets) {
      rayDir.subVectors(target, origin);
      if (rayDir.lengthSq() < 1e-6) continue;
      rayDir.normalize();

      this.contactRaycaster.set(origin, rayDir);
      const hits = this.contactRaycaster.intersectObjects(surfaceMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0]!;
        const point = hit.point.clone();
        const normal = new THREE.Vector3();
        if (hit.face) {
          const normalMatrix = new THREE.Matrix3().getNormalMatrix(
            hit.object.matrixWorld,
          );
          normal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
          if (normal.dot(rayDir) > 0) {
            normal.negate();
          }
        } else {
          normal.copy(rayDir).negate();
        }
        return { point, normal };
      }
    }

    return null;
  }

  getBenchSeatTransform(nodeId: string): BenchSeatTransform | null {
    return getBenchSeatTransform(nodeId);
  }

  getCindermawPosition(): { x: number; y: number; z: number } {
    const cindermaw = STATIC_WORLD_NODES.find((n) => n.kind === 'verdant_dragon');
    return cindermaw ? { ...cindermaw.position } : { x: -19, y: 2.6, z: -22 };
  }

  triggerCindermawBreath(): void {
    this.cindermawRig.triggerBreathBurst();
  }

  /**
   * Renders a classic OSRS ground click indicator:
   * - Yellow X/ring when clicking ground to walk
   * - Red X/ring when clicking an interactable node
   */
  spawnClickMarker(x: number, z: number, kind: 'walk' | 'interact'): void {
    const color = kind === 'interact' ? 0xff3b30 : 0xffe600;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });

    const group = new THREE.Group();
    const y = getTerrainHeight(x, z) + 0.08;
    group.position.set(x, y, z);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 16), mat);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const bar1 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.1), mat);
    bar1.rotation.x = -Math.PI / 2;
    bar1.rotation.z = Math.PI / 4;
    group.add(bar1);

    const bar2 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.1), mat);
    bar2.rotation.x = -Math.PI / 2;
    bar2.rotation.z = -Math.PI / 4;
    group.add(bar2);

    this.markersGroup.add(group);
    this.clickMarkers.push({ group, age: 0, maxAge: 0.45 });
  }

  /**
   * Raycasts from client screen coordinates against interactable 3D nodes and ground.
   */
  raycastAtClientPoint(clientX: number, clientY: number): WorldRaycastHit {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;

    this.pointerNdc.x = (screenX / Math.max(rect.width, 1)) * 2 - 1;
    this.pointerNdc.y = -(screenY / Math.max(rect.height, 1)) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 1. Check interactable nodes (environment landmarks, campfires, Cindermaw)
    const interactTargets: THREE.Object3D[] = [
      this.environment.root,
      this.cindermawRig.root,
      this.campfires.root,
    ];
    const hits = this.raycaster.intersectObjects(interactTargets, true);

    let matchedNode: WorldInteractableNode | null = null;
    for (const hit of hits) {
      const nodeId = this.findNodeIdUpwards(hit.object);
      if (nodeId) {
        matchedNode = this.getNodeById(nodeId);
        if (matchedNode) break;
      }
    }

    // 2. Intersect ground plane for walk destination
    let groundPoint: { x: number; z: number } | null = null;
    const planeHit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, planeHit)) {
      groundPoint = { x: planeHit.x, z: planeHit.z };
    }

    return {
      node: matchedNode,
      groundPoint,
      screenX,
      screenY,
    };
  }

  update(deltaSec: number): void {
    const dt = Math.min(deltaSec, 0.1);
    this.elapsedSec += dt;

    this.atmosphere.update(this.elapsedSec, dt);
    this.environment.update(
      this.elapsedSec,
      dt,
      this.atmosphere.getState().daylight,
      this.atmosphere.getSunPosition(),
    );
    this.cindermawRig.update(this.elapsedSec, dt);
    this.campfires.update(this.elapsedSec);
    this.skillParticles.update(dt);
    this.cameraController.update(dt);

    // Animate & clean up click markers
    for (let i = this.clickMarkers.length - 1; i >= 0; i--) {
      const marker = this.clickMarkers[i];
      marker.age += dt;
      if (marker.age >= marker.maxAge) {
        this.markersGroup.remove(marker.group);
        marker.group.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            if (child.material instanceof THREE.Material) {
              child.material.dispose();
            }
          }
        });
        this.clickMarkers.splice(i, 1);
        continue;
      }
      const progress = marker.age / marker.maxAge;
      marker.group.scale.setScalar(0.65 + progress * 0.95);
      marker.group.traverse((child) => {
        if (
          child instanceof THREE.Mesh &&
          child.material instanceof THREE.MeshBasicMaterial
        ) {
          child.material.opacity = 1 - progress;
        }
      });
    }

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.overheadOverlay.update(this.camera, width, height);
  }

  setTimeMode(mode: TimeOfDayMode): void {
    this.atmosphere.setTimeMode(mode);
  }

  cycleTimeMode(): TimeOfDayMode {
    return this.atmosphere.cycleTimeMode();
  }

  setRaining(raining: boolean): void {
    this.atmosphere.setRaining(raining);
  }

  getAtmosphereState(): AtmosphereState {
    return this.atmosphere.getState();
  }

  getGraphicsQualityMode(): GraphicsQualityMode {
    return this.graphicsQualityMode;
  }

  setGraphicsQualityMode(mode: GraphicsQualityMode): 'high' | 'low' {
    this.graphicsQualityMode = mode;
    saveGraphicsQualityMode(mode);
    return this.applyGraphicsQuality();
  }

  cycleGraphicsQualityMode(): GraphicsQualityMode {
    const idx = GRAPHICS_QUALITY_ORDER.indexOf(this.graphicsQualityMode);
    const next = GRAPHICS_QUALITY_ORDER[(idx + 1) % GRAPHICS_QUALITY_ORDER.length];
    this.setGraphicsQualityMode(next);
    return next;
  }

  private applyGraphicsQuality(): 'high' | 'low' {
    const tier = resolveGraphicsQualityTier(this.graphicsQualityMode);
    const maxDpr = tier === 'low' ? 1.25 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

    const targetShadowSize = tier === 'low' ? 1024 : 2048;
    if (this.sunLight.shadow.mapSize.width !== targetShadowSize) {
      this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.needsUpdate = true;
    }

    this.environment.setGraphicsQuality(tier);
    this.atmosphere.setLowDetail(tier === 'low');
    return tier;
  }

  getCameraYaw(): number {
    return this.cameraController.getYaw();
  }

  snapCameraNorth(): void {
    this.cameraController.snapNorth();
  }

  spawnSkillEffect(
    skill: SkillId,
    position: { x: number; y?: number; z: number },
    nodeKind?: WorldInteractableKind,
  ): void {
    this.skillParticles.spawn(skill, position, nodeKind);
  }

  spawnContactEffect(
    kind: ContactParticleKind,
    worldPos: THREE.Vector3,
    options?: SpawnContactOptions,
  ): void {
    this.skillParticles.spawnAtContact(kind, worldPos, options);
  }

  spawnWaterRipple(worldPos: THREE.Vector3, options?: SpawnWaterRippleOptions): void {
    this.skillParticles.spawnWaterRipple(worldPos, options);
  }

  spawnLevelUpBurst(position: { x: number; y?: number; z: number }): void {
    this.skillParticles.spawnLevelUpBurst(position);
  }

  spawnWarpInEffect(position: { x: number; y?: number; z: number }): void {
    this.skillParticles.spawnWarpInEffect(position);
  }

  spawnFloatingPopup(
    worldPos: { x: number; y: number; z: number },
    text: string,
    tone: 'xp' | 'item' | 'gp',
  ): void {
    this.overheadOverlay.spawnFloatingPopup(worldPos, text, tone);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const width = Math.max(this.container.clientWidth || window.innerWidth, 1);
    const height = Math.max(this.container.clientHeight || window.innerHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.graphicsQualityMode === 'auto') {
      this.applyGraphicsQuality();
    }
  }

  dispose(): void {
    this.unbindInputEvents();
    this.cameraController.dispose();
    this.overheadOverlay.dispose();
    this.skillParticles.dispose();
    this.campfires.dispose();
    this.environment.dispose();
    this.atmosphere.dispose();
    disposeMaterialPalette(this.palette);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private findNodeGroup(nodeId: string): THREE.Object3D | null {
    const queue: THREE.Object3D[] = [this.environment.root, this.campfires.firesGroup];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr.userData.nodeId === nodeId) {
        return curr;
      }
      for (const child of curr.children) {
        queue.push(child);
      }
    }
    return null;
  }

  private findNodeIdUpwards(object: THREE.Object3D | null): string | null {
    let curr: THREE.Object3D | null = object;
    while (curr) {
      if (typeof curr.userData.nodeId === 'string') {
        return curr.userData.nodeId;
      }
      curr = curr.parent;
    }
    return null;
  }

  private readonly onPointerMove = (event: MouseEvent): void => {
    const hit = this.raycastAtClientPoint(event.clientX, event.clientY);
    const currentId = hit.node?.id ?? null;
    this.renderer.domElement.style.cursor = hit.node ? 'pointer' : 'default';
    if (currentId !== this.lastHoverNodeId || hit.node !== null) {
      this.lastHoverNodeId = currentId;
      this.callbacks.onHoverChange?.(hit);
    }
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (event.button !== 0 || event.altKey) return;
    if (
      Date.now() - this.lastTouchTapAt < 500 ||
      this.cameraController.wasRecentlyDragging()
    ) {
      return;
    }
    const hit = this.raycastAtClientPoint(event.clientX, event.clientY);
    if (hit.node) {
      this.spawnClickMarker(hit.node.position.x, hit.node.position.z, 'interact');
    } else if (hit.groundPoint) {
      this.spawnClickMarker(hit.groundPoint.x, hit.groundPoint.z, 'walk');
    }
    this.callbacks.onLeftClick?.(hit);
  };

  private clearLongPressTimer(): void {
    if (this.longPressTimer !== null) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private readonly onTouchStart = (event: TouchEvent): void => {
    this.clearLongPressTimer();
    if (event.touches.length === 1) {
      const t = event.touches[0]!;
      this.touchTapStart = { x: t.clientX, y: t.clientY };
      this.touchMoved = false;
      this.longPressFired = false;
      this.longPressTimer = setTimeout(() => {
        this.longPressTimer = null;
        if (!this.touchMoved && this.touchTapStart) {
          this.longPressFired = true;
          const hit = this.raycastAtClientPoint(
            this.touchTapStart.x,
            this.touchTapStart.y,
          );
          this.callbacks.onRightClick?.(hit);
        }
      }, 450);
    } else {
      this.touchMoved = true;
    }
  };

  private readonly onTouchMove = (event: TouchEvent): void => {
    if (!this.touchTapStart || event.touches.length !== 1) {
      this.touchMoved = true;
      this.clearLongPressTimer();
      return;
    }
    const t = event.touches[0]!;
    if (
      Math.hypot(t.clientX - this.touchTapStart.x, t.clientY - this.touchTapStart.y) >
      10
    ) {
      this.touchMoved = true;
      this.clearLongPressTimer();
    }
  };

  private readonly onTouchEnd = (event: TouchEvent): void => {
    this.clearLongPressTimer();
    if (
      event.touches.length === 0 &&
      this.touchTapStart &&
      !this.touchMoved &&
      !this.longPressFired &&
      !this.cameraController.wasRecentlyDragging(100)
    ) {
      const t = event.changedTouches[0];
      if (t) {
        this.lastTouchTapAt = Date.now();
        const hit = this.raycastAtClientPoint(t.clientX, t.clientY);
        if (hit.node) {
          this.spawnClickMarker(hit.node.position.x, hit.node.position.z, 'interact');
        } else if (hit.groundPoint) {
          this.spawnClickMarker(hit.groundPoint.x, hit.groundPoint.z, 'walk');
        }
        this.callbacks.onLeftClick?.(hit);
      }
    }
    if (event.touches.length === 0) {
      this.touchTapStart = null;
      this.touchMoved = false;
      this.longPressFired = false;
    }
  };

  private readonly onTouchCancel = (): void => {
    this.clearLongPressTimer();
    this.touchTapStart = null;
    this.touchMoved = false;
    this.longPressFired = false;
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    const hit = this.raycastAtClientPoint(event.clientX, event.clientY);
    this.callbacks.onRightClick?.(hit);
  };

  private readonly onWindowResize = (): void => {
    this.resize();
  };

  private bindInputEvents(): void {
    this.renderer.domElement.addEventListener('mousemove', this.onPointerMove);
    this.renderer.domElement.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('touchstart', this.onTouchStart);
    this.renderer.domElement.addEventListener('touchmove', this.onTouchMove);
    this.renderer.domElement.addEventListener('touchend', this.onTouchEnd);
    this.renderer.domElement.addEventListener('touchcancel', this.onTouchCancel);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('resize', this.onWindowResize);
  }

  private unbindInputEvents(): void {
    this.clearLongPressTimer();
    this.renderer.domElement.removeEventListener('mousemove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('touchstart', this.onTouchStart);
    this.renderer.domElement.removeEventListener('touchmove', this.onTouchMove);
    this.renderer.domElement.removeEventListener('touchend', this.onTouchEnd);
    this.renderer.domElement.removeEventListener('touchcancel', this.onTouchCancel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onWindowResize);
  }
}
