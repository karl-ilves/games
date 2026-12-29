import * as THREE from 'three';
import { playDigSound, playPlaceSound } from '../audio';
import { HOTBAR_SLOTS, PROP_DEFS, WATER_LEVEL, WORLD_SIZE } from '../catalog';
import { AvatarRig } from '../models/avatarRig';
import { riverCenterZ, TreehouseState } from '../state/treehouseState';
import { PlacedProp, PropType } from '../types';
import { TerrainWorld } from '../world/terrainEngine';

export class PlayerController {
  public readonly pos = new THREE.Vector3(-4.5, 0.2, 4.5);
  public readonly vel = new THREE.Vector3();
  public yaw = -0.6;
  public pitch = -0.08;
  public onGround = false;
  public onLadder = false;
  public thirdPerson = false;
  public placeRotY = 0;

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

  public aimPoint: THREE.Vector3 | null = null;
  public aimProp: PlacedProp | null = null;
  public aimTreeId: string | null = null;
  public aimLabel = '';

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly state: TreehouseState,
    private readonly world: TerrainWorld,
    private readonly avatar: AvatarRig,
    private readonly onStatsChange: () => void,
    private readonly onSelectSlot: (idx: number) => void,
    private readonly onToast: (msg: string) => void
  ) {
    this.raycaster.far = 12;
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
        this.performPrimaryAction();
      } else if (e.code === 'KeyR') {
        this.rotatePlacement();
      } else if (e.code === 'KeyV') {
        this.toggleCameraMode();
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.dom.addEventListener('click', () => {
      if (!('ontouchstart' in window) && document.pointerLockElement !== this.dom) {
        this.dom.requestPointerLock?.();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.dom) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.42, 1.42);
      }
    });

    this.dom.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== this.dom) return;
      if (e.button === 0) {
        this.performPrimaryAction();
      } else if (e.button === 2) {
        this.performPlace();
      }
    });

    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());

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

  public rotatePlacement(): void {
    this.placeRotY = (this.placeRotY + Math.PI / 4) % (Math.PI * 2);
  }

  public toggleCameraMode(): boolean {
    this.thirdPerson = !this.thirdPerson;
    this.avatar.group.visible = this.thirdPerson;
    return this.thirdPerson;
  }

  public performPrimaryAction(): void {
    const slot = HOTBAR_SLOTS[this.state.selectedSlot];
    if (slot?.id === 'dig') {
      this.performDig();
    } else if (slot?.id === 'axe') {
      this.performChop();
    } else if (slot?.id === 'sapling') {
      this.performPlant();
    } else {
      this.performPlace();
    }
  }

  public performChop(): void {
    this.updateAim();
    if (!this.aimTreeId) {
      this.onToast('Aim at a forest tree to chop wood!');
      return;
    }
    if (this.state.chopTree(this.aimTreeId)) {
      this.world.unmountTree(this.aimTreeId);
      playDigSound(false);
      this.onToast('🪵 +4 Wood Logs · 🌱 +2 Saplings');
      this.state.save();
      this.onStatsChange();
    }
  }

  public performPlant(): void {
    this.updateAim();
    if (!this.aimPoint) return;
    const tree = this.state.plantTree(this.aimPoint.x, this.aimPoint.y, this.aimPoint.z);
    if (!tree) {
      this.onToast(this.aimPoint.y < WATER_LEVEL + 0.25 ? 'Cannot plant underwater!' : 'Out of saplings — chop a forest tree!');
      return;
    }
    this.world.mountTree(tree);
    playPlaceSound();
    this.onToast('🌱 Tree planted! Watch it grow!');
    this.state.save();
    this.onStatsChange();
  }

  public performDig(): void {
    this.updateAim();
    if (this.aimProp && !this.aimProp.id.startsWith('starter_lad_')) {
      this.state.removeProp(this.aimProp.id);
      this.world.unmountProp(this.aimProp.id);
      playDigSound(false);
      this.state.save();
      this.onStatsChange();
      return;
    }
    if (!this.aimPoint) return;
    const res = this.state.carveSmooth(this.aimPoint.x, this.aimPoint.z, 2.3, 0.72);
    if (res.modified) {
      playDigSound(res.oreType !== 'none');
      this.world.syncTerrainMesh();
      this.world.spawnDigParticles(this.aimPoint, res.oreType, res.newDepth);
      if (res.oreType === 'crystal') this.onToast('💎 Found Deep Crystal! +25 Coins');
      else if (res.oreType === 'gold') this.onToast('🥇 Found Gold Ore! +12 Coins');
      else if (res.oreType === 'iron') this.onToast('🪨 Found Iron Ore! +5 Coins');
      this.state.save();
      this.onStatsChange();
    }
  }

  public performPlace(): void {
    this.updateAim();
    if (!this.aimPoint) return;
    const slot = HOTBAR_SLOTS[this.state.selectedSlot];
    if (slot?.id === 'sapling') {
      this.performPlant();
      return;
    }
    const propType: PropType = slot?.propType || 'deck';
    const prop = this.state.addProp(propType, this.aimPoint.x, this.aimPoint.y, this.aimPoint.z, this.placeRotY);
    if (!prop) {
      const c = PROP_DEFS[propType].cost;
      this.onToast(`Need ${c.wood ? c.wood + ' Wood' : ''}${c.stone ? ' ' + c.stone + ' Stone' : ''}!`);
      return;
    }
    this.world.mountProp(prop);
    playPlaceSound();
    this.state.save();
    this.onStatsChange();
  }

  private getFloorHeight(x: number, y: number, z: number): number {
    let floor = this.state.getTerrainHeight(x, z);
    for (const p of this.state.props) {
      const def = PROP_DEFS[p.type];
      if (!def.walkableHeight) continue;
      const topY = p.y + def.walkableHeight;
      if (y + 0.65 < topY) continue;
      const dx = x - p.x;
      const dz = z - p.z;
      const cos = Math.cos(-p.rotY);
      const sin = Math.sin(-p.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= def.halfW && Math.abs(lz) <= def.halfD && topY > floor) {
        floor = topY;
      }
    }
    return floor;
  }

  private checkOnLadder(): boolean {
    for (const p of this.state.props) {
      if (p.type !== 'ladder') continue;
      const distXZ = Math.hypot(this.pos.x - p.x, this.pos.z - p.z);
      if (distXZ <= 0.95 && this.pos.y >= p.y - 0.5 && this.pos.y <= p.y + 3.6) {
        return true;
      }
    }
    return false;
  }

  public getBiomeLabel(): string {
    const y = this.pos.y;
    if (y >= 4.5 && Math.hypot(this.pos.x, this.pos.z) < 9) return `🌳 Treehouse (+${y.toFixed(1)}m)`;
    if (y < -0.6) return `⛏️ Underground (${y.toFixed(1)}m)`;
    if (this.pos.z < -29) return `🏔️ Mountain Ridge (+${y.toFixed(1)}m)`;
    if (Math.abs(this.pos.z - riverCenterZ(this.pos.x)) < 6.5) return `🌊 Riverbank (${y.toFixed(1)}m)`;
    return `🌿 Meadow Valley (${y.toFixed(1)}m)`;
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

    const inWater = this.pos.y < WATER_LEVEL + 0.1;
    const speed = inWater ? 3.8 : 6.4;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const moveX = (-sinY * fwd + cosY * strafe) * speed;
    const moveZ = (-cosY * fwd - sinY * strafe) * speed;

    const limit = WORLD_SIZE * 0.5 - 2.0;
    let nextX = THREE.MathUtils.clamp(this.pos.x + moveX * clampedDt, -limit, limit);
    let nextZ = THREE.MathUtils.clamp(this.pos.z + moveZ * clampedDt, -limit, limit);

    const trunkDist = Math.hypot(nextX, nextZ);
    if (trunkDist < 1.38 && this.pos.y < 12.2) {
      const push = 1.38 / (trunkDist || 0.001);
      nextX *= push;
      nextZ *= push;
    }

    this.pos.x = nextX;
    this.pos.z = nextZ;

    const jumpPressed = this.keys.has('Space') || this.mobileJump;
    const downPressed = this.keys.has('ShiftLeft') || this.keys.has('KeyC') || this.mobileDown;

    if (this.onLadder) {
      if (jumpPressed || (fwd > 0.3 && this.pitch > 0.15)) this.vel.y = 4.6;
      else if (downPressed || (fwd > 0.3 && this.pitch < -0.3)) this.vel.y = -4.6;
      else this.vel.y = 0;
    } else {
      if (jumpPressed && (this.onGround || inWater)) {
        this.vel.y = inWater ? 4.8 : 7.8;
        this.onGround = false;
      }
      this.vel.y = Math.max(this.vel.y - (inWater ? 9 : 20) * clampedDt, -20);
    }

    this.pos.y += this.vel.y * clampedDt;
    const floor = this.getFloorHeight(this.pos.x, this.pos.y, this.pos.z);
    if (this.pos.y <= floor) {
      this.pos.y = floor;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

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

    const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.55, this.pos.z);
    if (this.thirdPerson) {
      const back = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      ).multiplyScalar(4.4);
      this.camera.position.copy(eye).add(back).add(new THREE.Vector3(0, 0.6, 0));
      this.camera.lookAt(eye);
    } else {
      this.camera.position.copy(eye);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    }

    this.updateAim();
    this.world.updateEffects(clampedDt, this.pos);
  }

  private updateAim(): void {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const targets: THREE.Object3D[] = [
      this.world.terrainMesh,
      this.world.oakGroup,
      ...this.world.treesGroup.children,
      ...this.world.propsGroup.children,
    ];
    const hits = this.raycaster.intersectObjects(targets, true);

    const slot = HOTBAR_SLOTS[this.state.selectedSlot];
    const mode = slot?.id || 'dig';

    if (hits.length === 0) {
      this.aimPoint = null;
      this.aimProp = null;
      this.aimTreeId = null;
      this.aimLabel = '';
      this.world.digCursor.visible = false;
      this.world.setGhostPreview(null);
      return;
    }

    const hit = hits[0];
    this.aimPoint = hit.point.clone();

    let obj: THREE.Object3D | null = hit.object;
    let foundProp: PlacedProp | null = null;
    let foundTreeId: string | null = null;
    while (obj) {
      if (obj.userData.propId) {
        foundProp = this.state.props.find((p) => p.id === obj!.userData.propId) || null;
        break;
      }
      if (obj.userData.treeId) {
        foundTreeId = String(obj.userData.treeId);
        break;
      }
      obj = obj.parent;
    }
    this.aimProp = foundProp;
    this.aimTreeId = foundTreeId;

    if (mode === 'dig') {
      this.world.setGhostPreview(null);
      if (foundProp) {
        this.world.digCursor.visible = false;
        this.aimLabel = `Remove ${PROP_DEFS[foundProp.type].name}`;
      } else if (hit.object === this.world.terrainMesh) {
        this.world.digCursor.visible = true;
        this.world.digCursor.position.set(hit.point.x, hit.point.y + 0.06, hit.point.z);
        this.aimLabel = `Dig Earth (${hit.point.y.toFixed(1)}m)`;
      } else {
        this.world.digCursor.visible = false;
        this.aimLabel = foundTreeId ? 'Forest Tree' : 'Giant Oak Tree';
      }
    } else if (mode === 'axe') {
      this.world.setGhostPreview(null);
      this.world.digCursor.visible = false;
      this.aimLabel = foundTreeId ? '🪓 Click to Chop Tree (+4 Wood)' : 'Aim at a forest tree to chop';
    } else if (mode === 'sapling') {
      this.world.setGhostPreview(null);
      this.world.digCursor.visible = hit.object === this.world.terrainMesh;
      if (this.world.digCursor.visible) {
        this.world.digCursor.position.set(hit.point.x, hit.point.y + 0.06, hit.point.z);
      }
      this.aimLabel = `🌱 Plant Tree (${this.state.inventory.saplings} left)`;
    } else if (slot?.propType) {
      this.world.digCursor.visible = false;
      this.world.setGhostPreview(slot.propType, hit.point, this.placeRotY);
      this.aimLabel = `Place ${PROP_DEFS[slot.propType].name} (R to rotate)`;
    }
  }
}
