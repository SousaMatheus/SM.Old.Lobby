import * as THREE from 'three';

export interface CameraControllerOptions {
  initialYaw?: number;
  initialPitch?: number;
  initialDistance?: number;
  minDistance?: number;
  maxDistance?: number;
  minPitch?: number;
  maxPitch?: number;
}

/**
 * Classic / classic skilling HUD style Orbit Camera Controller:
 * - Middle-mouse drag (or Alt + left-drag) to orbit yaw & pitch
 * - Q / E or ArrowLeft / ArrowRight to yaw
 * - ArrowUp / ArrowDown to pitch
 * - Mouse wheel to zoom
 * - Tracks WASD movement keys aligned with camera yaw (ignores typing in inputs)
 */
export class OSRSCameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;

  private yaw: number;
  private pitch: number;
  private distance: number;
  private targetDistance: number;

  private readonly minDistance: number;
  private readonly maxDistance: number;
  private readonly minPitch: number;
  private readonly maxPitch: number;

  private readonly target = new THREE.Vector3(0, 1.2, 0);
  private readonly currentTarget = new THREE.Vector3(0, 1.2, 0);

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private activeTouchMode: 'none' | 'orbit' | 'pinch' = 'none';
  private touchStartX = 0;
  private touchStartY = 0;
  private touchDidDrag = false;
  private lastPinchDistance = 0;
  private lastTouchDragEndedAt = 0;

  private readonly keysDown = new Set<string>();

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    options: CameraControllerOptions = {},
  ) {
    this.camera = camera;
    this.domElement = domElement;

    this.yaw = options.initialYaw ?? -Math.PI * 0.25;
    this.pitch = options.initialPitch ?? 0.56;
    this.distance = options.initialDistance ?? 17;
    this.targetDistance = this.distance;
    this.minDistance = options.minDistance ?? 7;
    this.maxDistance = options.maxDistance ?? 34;
    this.minPitch = options.minPitch ?? 0.26;
    this.maxPitch = options.maxPitch ?? 1.32;

    this.bindEvents();
    this.updateCameraTransform(1);
  }

  setTarget(x: number, y: number, z: number): void {
    this.target.set(x, y + 1.15, z);
  }

  snapToTarget(x: number, y: number, z: number): void {
    this.target.set(x, y + 1.15, z);
    this.currentTarget.copy(this.target);
    this.updateCameraTransform(1);
  }

  getYaw(): number {
    return this.yaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  getTargetDistance(): number {
    return this.targetDistance;
  }

  wasRecentlyDragging(withinMs = 280): boolean {
    return (
      this.isDragging ||
      this.touchDidDrag ||
      (this.lastTouchDragEndedAt > 0 &&
        Date.now() - this.lastTouchDragEndedAt <= withinMs)
    );
  }

  snapNorth(): void {
    this.yaw = 0;
    this.pitch = 0.56;
    this.updateCameraTransform(1);
  }

  /**
   * Returns normalized camera-relative movement vector from WASD keys.
   */
  getMovementInput(): { dx: number; dz: number } {
    let forward = 0;
    let right = 0;

    if (this.keysDown.has('KeyW')) forward += 1;
    if (this.keysDown.has('KeyS')) forward -= 1;
    if (this.keysDown.has('KeyD')) right += 1;
    if (this.keysDown.has('KeyA')) right -= 1;

    if (forward === 0 && right === 0) {
      return { dx: 0, dz: 0 };
    }

    // Camera forward projected onto XZ plane
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let dx = fwdX * forward + rightX * right;
    let dz = fwdZ * forward + rightZ * right;
    const len = Math.hypot(dx, dz);
    if (len > 0.0001) {
      dx /= len;
      dz /= len;
    }
    return { dx, dz };
  }

  update(deltaSec: number): void {
    const rotSpeed = 1.85;
    const pitchSpeed = 1.2;

    if (this.keysDown.has('KeyQ') || this.keysDown.has('ArrowLeft')) {
      this.yaw += rotSpeed * deltaSec;
    }
    if (this.keysDown.has('KeyE') || this.keysDown.has('ArrowRight')) {
      this.yaw -= rotSpeed * deltaSec;
    }
    if (this.keysDown.has('ArrowUp')) {
      this.pitch = Math.min(this.maxPitch, this.pitch + pitchSpeed * deltaSec);
    }
    if (this.keysDown.has('ArrowDown')) {
      this.pitch = Math.max(this.minPitch, this.pitch - pitchSpeed * deltaSec);
    }

    this.updateCameraTransform(deltaSec);
  }

  private updateCameraTransform(deltaSec: number): void {
    const smooth = Math.min(1, deltaSec * 10);
    this.currentTarget.lerp(this.target, smooth);
    this.distance += (this.targetDistance - this.distance) * smooth;

    const horizDist = this.distance * Math.cos(this.pitch);
    const offsetX = Math.sin(this.yaw) * horizDist;
    const offsetZ = Math.cos(this.yaw) * horizDist;
    const offsetY = Math.sin(this.pitch) * this.distance;

    this.camera.position.set(
      this.currentTarget.x + offsetX,
      this.currentTarget.y + offsetY,
      this.currentTarget.z + offsetZ,
    );
    this.camera.lookAt(this.currentTarget);
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable
    );
  }

  private readonly onMouseDown = (event: MouseEvent): void => {
    // Middle mouse button (1) or Alt + Left click (0)
    if (event.button === 1 || (event.button === 0 && event.altKey)) {
      event.preventDefault();
      this.isDragging = true;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
    }
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.isDragging) return;
    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;

    this.yaw -= dx * 0.0065;
    this.pitch = Math.max(
      this.minPitch,
      Math.min(this.maxPitch, this.pitch + dy * 0.0055),
    );
  };

  private readonly onMouseUp = (): void => {
    this.isDragging = false;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const zoomStep = Math.sign(event.deltaY) * 1.45;
    this.targetDistance = Math.max(
      this.minDistance,
      Math.min(this.maxDistance, this.targetDistance + zoomStep),
    );
  };

  private readonly onTouchStart = (event: TouchEvent): void => {
    if (event.touches.length === 1) {
      const t = event.touches[0]!;
      this.activeTouchMode = 'orbit';
      this.touchDidDrag = false;
      this.touchStartX = t.clientX;
      this.touchStartY = t.clientY;
      this.lastPointerX = t.clientX;
      this.lastPointerY = t.clientY;
    } else if (event.touches.length >= 2) {
      const t0 = event.touches[0]!;
      const t1 = event.touches[1]!;
      this.activeTouchMode = 'pinch';
      this.touchDidDrag = true;
      this.lastPinchDistance = Math.hypot(
        t1.clientX - t0.clientX,
        t1.clientY - t0.clientY,
      );
    }
  };

  private readonly onTouchMove = (event: TouchEvent): void => {
    if (this.activeTouchMode === 'orbit' && event.touches.length === 1) {
      const t = event.touches[0]!;
      const movedFromStart = Math.hypot(
        t.clientX - this.touchStartX,
        t.clientY - this.touchStartY,
      );
      if (movedFromStart > 10) {
        this.touchDidDrag = true;
      }
      if (this.touchDidDrag) {
        event.preventDefault();
        const dx = t.clientX - this.lastPointerX;
        const dy = t.clientY - this.lastPointerY;
        const horizontal = this.domElement.clientWidth > this.domElement.clientHeight;
        const sensitivity = horizontal ? 0.74 : 1;
        this.yaw -= dx * 0.0075 * sensitivity;
        this.pitch = Math.max(
          this.minPitch,
          Math.min(this.maxPitch, this.pitch + dy * 0.006 * sensitivity),
        );
      }
      this.lastPointerX = t.clientX;
      this.lastPointerY = t.clientY;
    } else if (event.touches.length >= 2) {
      const t0 = event.touches[0]!;
      const t1 = event.touches[1]!;
      this.activeTouchMode = 'pinch';
      this.touchDidDrag = true;
      event.preventDefault();
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (this.lastPinchDistance > 0) {
        const delta = dist - this.lastPinchDistance;
        this.targetDistance = Math.max(
          this.minDistance,
          Math.min(this.maxDistance, this.targetDistance - delta * 0.045),
        );
      }
      this.lastPinchDistance = dist;
    }
  };

  private readonly onTouchEnd = (event: TouchEvent): void => {
    if (this.touchDidDrag) {
      this.lastTouchDragEndedAt = Date.now();
    }
    if (event.touches.length === 0) {
      this.activeTouchMode = 'none';
      this.touchDidDrag = false;
      this.lastPinchDistance = 0;
    } else if (event.touches.length === 1) {
      const t = event.touches[0]!;
      this.activeTouchMode = 'orbit';
      this.lastPointerX = t.clientX;
      this.lastPointerY = t.clientY;
      this.touchDidDrag = true;
    }
  };

  private readonly onTouchCancel = (): void => {
    if (this.touchDidDrag) {
      this.lastTouchDragEndedAt = Date.now();
    }
    this.activeTouchMode = 'none';
    this.touchDidDrag = false;
    this.lastPinchDistance = 0;
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.isTypingInInput(event.target)) return;
    this.keysDown.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keysDown.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.keysDown.clear();
    this.isDragging = false;
    this.activeTouchMode = 'none';
    this.touchDidDrag = false;
    this.lastPinchDistance = 0;
  };

  private bindEvents(): void {
    this.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('touchstart', this.onTouchStart, {
      passive: false,
    });
    this.domElement.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.domElement.addEventListener('touchend', this.onTouchEnd);
    this.domElement.addEventListener('touchcancel', this.onTouchCancel);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose(): void {
    this.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('touchstart', this.onTouchStart);
    this.domElement.removeEventListener('touchmove', this.onTouchMove);
    this.domElement.removeEventListener('touchend', this.onTouchEnd);
    this.domElement.removeEventListener('touchcancel', this.onTouchCancel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.keysDown.clear();
  }
}
