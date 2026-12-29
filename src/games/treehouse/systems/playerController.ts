import * as THREE from 'three';
import { playDigSound, playPlaceSound } from '../audio';
import { BLOCK_DEFS, HOTBAR_SLOTS, WORLD_RADIUS } from '../catalog';
import { AvatarRig } from '../models/avatarRig';
import { TreehouseState } from '../state/treehouseState';
import { BlockType } from '../types';
import { VoxelWorld } from '../world/voxelWorld';

export interface TargetHit {
  block: [number, number, number];
  place: [number, number, number];
  type: BlockType;
}

export class PlayerController {
  public readonly pos = new THREE.Vector3(-1, 1.5, 4);
  public readonly vel = new THREE.Vector3();
  public yaw = 0;
  public pitch = -0.05;
  public onGround = false;
  public onLadder = false;
  public thirdPerson = false;

  public joyX = 0;
  public joyY = 0;
  public mobileJump = false;
  public mobileDown = false;

  private readonly keys = new Set<string>();
  private readonly raycaster = new THREE.Raycaster();
  private walkAnim = 0;
  private lookTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;

  public currentTarget: TargetHit | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly state: TreehouseState,
    private readonly world: VoxelWorld,
    private readonly avatar: AvatarRig,
    private readonly onStatsChange: () => void,
    private readonly onSelectSlot: (idx: number) => void
  ) {
    this.raycaster.far = 6.2;
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code >= 'Digit1' && e.code <= 'Digit9') {
        this.onSelectSlot(Number(e.code.replace('Digit', '')) - 1);
      } else if (e.code === 'Digit0') {
        this.onSelectSlot(9);
      } else if (e.code === 'KeyE') {
        this.performPlace();
      } else if (e.code === 'KeyF') {
        this.performDig();
      } else if (e.code === 'KeyV') {
        this.toggleCameraMode();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.dom.addEventListener('click', () => {
      if (!('ontouchstart' in window) && document.pointerLockElement !== this.dom) {
        this.dom.requestPointerLock?.();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.dom) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.45, 1.45);
      }
    });

    this.dom.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== this.dom) return;
      if (e.button === 0) {
        const slot = HOTBAR_SLOTS[this.state.selectedSlot];
        if (slot?.id === 'dig') this.performDig();
        else this.performPlace();
      } else if (e.button === 2) {
        this.performPlace();
      }
    });

    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());

    // Mobile touch-drag look on canvas
    this.dom.addEventListener('touchstart', (e) => {
      if (this.lookTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.lookTouchId = t.identifier;
      this.lastTouchX = t.clientX;
      this.lastTouchY = t.clientY;
    }, { passive: true });

    this.dom.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lastTouchX;
          const dy = t.clientY - this.lastTouchY;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
          this.yaw -= dx * 0.0045;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0045, -1.4, 1.4);
        }
      }
    }, { passive: true });

    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) this.lookTouchId = null;
      }
    };
    this.dom.addEventListener('touchend', endTouch, { passive: true });
    this.dom.addEventListener('touchcancel', endTouch, { passive: true });
  }

  public toggleCameraMode(): boolean {
    this.thirdPerson = !this.thirdPerson;
    this.avatar.group.visible = this.thirdPerson;
    return this.thirdPerson;
  }

  public performDig(): void {
    this.updateRaycast();
    if (!this.currentTarget) return;
    const [bx, by, bz] = this.currentTarget.block;
    const dug = this.state.digBlock(bx, by, bz);
    if (dug) {
      const isOre = dug === 'iron_ore' || dug === 'gold_ore' || dug === 'crystal';
      playDigSound(isOre);
      this.world.syncArea(bx, by, bz);
      this.state.save();
      this.onStatsChange();
    }
  }

  public performPlace(): void {
    this.updateRaycast();
    if (!this.currentTarget) return;
    const slot = HOTBAR_SLOTS[this.state.selectedSlot];
    const blockType = slot?.blockType || 'wood_plank';
    const [px, py, pz] = this.currentTarget.place;

    // Prevent placing solid block inside player's body
    if (!BLOCK_DEFS[blockType].climbable && blockType !== 'torch') {
      const dx = Math.abs(this.pos.x - px);
      const dz = Math.abs(this.pos.z - pz);
      const overlapsY = py >= Math.floor(this.pos.y) && py <= Math.floor(this.pos.y + 1.5);
      if (dx < 0.72 && dz < 0.72 && overlapsY) return;
    }

    if (this.state.placeBlock(px, py, pz, blockType)) {
      playPlaceSound();
      this.world.syncArea(px, py, pz);
      this.state.save();
      this.onStatsChange();
    }
  }

  private collidesAt(x: number, y: number, z: number): boolean {
    const r = 0.28;
    const minX = Math.round(x - r);
    const maxX = Math.round(x + r);
    const minZ = Math.round(z - r);
    const maxZ = Math.round(z + r);
    const minY = Math.round(y + 0.05);
    const maxY = Math.round(y + 1.55);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (this.state.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  private checkOnLadder(): boolean {
    const bx = Math.round(this.pos.x);
    const bz = Math.round(this.pos.z);
    const by0 = Math.round(this.pos.y);
    const by1 = Math.round(this.pos.y + 1.0);
    return this.state.isClimbable(bx, by0, bz) || this.state.isClimbable(bx, by1, bz);
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);
    this.onLadder = this.checkOnLadder();

    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    fwd += -this.joyY;
    strafe += this.joyX;

    const len = Math.hypot(fwd, strafe);
    if (len > 1) {
      fwd /= len;
      strafe /= len;
    }

    const speed = 5.4;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const moveX = (-sinY * fwd + cosY * strafe) * speed;
    const moveZ = (-cosY * fwd - sinY * strafe) * speed;

    // Horizontal movement with axis separation
    const nextX = THREE.MathUtils.clamp(this.pos.x + moveX * clampedDt, -WORLD_RADIUS + 0.5, WORLD_RADIUS - 0.5);
    if (!this.collidesAt(nextX, this.pos.y, this.pos.z)) {
      this.pos.x = nextX;
    }
    const nextZ = THREE.MathUtils.clamp(this.pos.z + moveZ * clampedDt, -WORLD_RADIUS + 0.5, WORLD_RADIUS - 0.5);
    if (!this.collidesAt(this.pos.x, this.pos.y, nextZ)) {
      this.pos.z = nextZ;
    }

    // Vertical movement (ladder vs gravity + jump)
    const jumpPressed = this.keys.has('Space') || this.mobileJump;
    const downPressed = this.keys.has('ShiftLeft') || this.keys.has('KeyC') || this.mobileDown;

    if (this.onLadder) {
      if (jumpPressed || (fwd > 0.3 && this.pitch > 0.2)) {
        this.vel.y = 4.2;
      } else if (downPressed || (fwd > 0.3 && this.pitch < -0.35)) {
        this.vel.y = -4.2;
      } else {
        this.vel.y = 0;
      }
    } else {
      if (jumpPressed && this.onGround) {
        this.vel.y = 7.4;
        this.onGround = false;
      }
      this.vel.y = Math.max(this.vel.y - 20 * clampedDt, -18);
    }

    const nextY = this.pos.y + this.vel.y * clampedDt;
    if (!this.collidesAt(this.pos.x, nextY, this.pos.z)) {
      this.pos.y = nextY;
      this.onGround = false;
    } else {
      if (this.vel.y < 0) this.onGround = true;
      this.vel.y = 0;
    }

    // Update avatar & camera
    this.avatar.group.position.copy(this.pos);
    this.avatar.group.rotation.y = this.yaw;
    if (len > 0.1) {
      this.walkAnim += clampedDt * 10;
      const swing = Math.sin(this.walkAnim) * 0.5;
      this.avatar.leftLeg.rotation.x = swing;
      this.avatar.rightLeg.rotation.x = -swing;
      this.avatar.leftArm.rotation.x = -swing * 0.7;
      this.avatar.rightArm.rotation.x = swing * 0.7;
    } else {
      this.avatar.leftLeg.rotation.x = 0;
      this.avatar.rightLeg.rotation.x = 0;
      this.avatar.leftArm.rotation.x = 0;
      this.avatar.rightArm.rotation.x = 0;
    }

    const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.5, this.pos.z);
    if (this.thirdPerson) {
      const back = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      ).multiplyScalar(4.0);
      this.camera.position.copy(eye).add(back).add(new THREE.Vector3(0, 0.5, 0));
      this.camera.lookAt(eye);
    } else {
      this.camera.position.copy(eye);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    }

    this.updateRaycast();
    this.world.updateDepthLighting(this.pos);
  }

  private updateRaycast(): void {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.raycaster.intersectObjects(this.world.blockGroup.children, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj && !obj.userData.blockPos) {
        obj = obj.parent;
      }
      if (!obj || !obj.userData.blockPos) continue;
      const [bx, by, bz] = obj.userData.blockPos as [number, number, number];
      const type = this.state.getBlock(bx, by, bz);
      if (!type) continue;
      const n = hit.face ? hit.face.normal : new THREE.Vector3(0, 1, 0);
      const px = bx + Math.round(n.x);
      const py = by + Math.round(n.y);
      const pz = bz + Math.round(n.z);
      this.currentTarget = { block: [bx, by, bz], place: [px, py, pz], type };
      this.world.highlightMesh.position.set(bx, by, bz);
      this.world.highlightMesh.visible = true;
      return;
    }
    this.currentTarget = null;
    this.world.highlightMesh.visible = false;
  }
}
