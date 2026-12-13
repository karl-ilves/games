import * as THREE from 'three';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { DEFAULT_AVATAR_CONFIG } from '../../../shared/avatar/catalog';
import { StudioObject } from '../types';

export class StudioPlaytest {
    public active = false;
    public rig: AvatarRig;
    public pos = new THREE.Vector3(0, 1, 0);
    private velY = 0;
    private grounded = false;
    private spawnPoint = new THREE.Vector3(0, 1, 0);
    private speedBoostTimer = 0;
    public coinsCollected = 0;
    private collectedIds = new Set<string>();
    private keys = new Set<string>();
    public yaw = 0;

    constructor(private scene: THREE.Scene) {
        this.rig = new AvatarRig({ ...DEFAULT_AVATAR_CONFIG });
        this.rig.rootGroup.scale.setScalar(0.68);
        this.rig.rootGroup.visible = false;
        this.scene.add(this.rig.rootGroup);

        window.addEventListener('keydown', (e) => this.keys.add(e.code));
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    }

    public start(objects: StudioObject[]): void {
        this.active = true;
        this.coinsCollected = 0;
        this.collectedIds.clear();
        this.speedBoostTimer = 0;
        this.velY = 0;
        const sp = objects.find((o) => o.kind === 'spawn');
        this.spawnPoint.set(sp?.x ?? 0, (sp?.y ?? 0) + 1.2, sp?.z ?? 0);
        this.pos.copy(this.spawnPoint);
        this.rig.rootGroup.position.copy(this.pos);
        this.rig.rootGroup.visible = true;
    }

    public stop(): void {
        this.active = false;
        this.rig.rootGroup.visible = false;
    }

    public update(dt: number, objects: StudioObject[], camera: THREE.PerspectiveCamera): void {
        if (!this.active) return;

        let mx = 0;
        let mz = 0;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

        this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
        const moveSpeed = this.speedBoostTimer > 0 ? 15.5 : 9.0;

        if (mx !== 0 || mz !== 0) {
            const len = Math.hypot(mx, mz);
            this.pos.x += (mx / len) * moveSpeed * dt;
            this.pos.z += (mz / len) * moveSpeed * dt;
            this.yaw = Math.atan2(mx, mz);
        }

        if (this.keys.has('Space') && this.grounded) {
            this.velY = 10.5;
            this.grounded = false;
        }

        this.velY -= 24 * dt;
        const prevY = this.pos.y;
        this.pos.y += this.velY * dt;
        this.grounded = false;

        for (const o of objects) {
            const halfW = o.w * 0.5 + 0.4;
            const halfD = o.d * 0.5 + 0.4;
            const topY = o.y + o.h * 0.5;
            const botY = o.y - o.h * 0.5;

            const insideXZ = Math.abs(this.pos.x - o.x) <= halfW && Math.abs(this.pos.z - o.z) <= halfD;
            const insideY = this.pos.y >= botY - 0.5 && this.pos.y <= topY + 0.3;

            if (o.kind === 'coin' && !this.collectedIds.has(o.id) && insideXZ && insideY) {
                this.collectedIds.add(o.id);
                this.coinsCollected += 1;
            }
            if (o.kind === 'lava' && insideXZ && insideY) {
                this.pos.copy(this.spawnPoint);
                this.velY = 0;
                return;
            }
            if (o.kind === 'checkpoint' && insideXZ && insideY) {
                this.spawnPoint.set(o.x, topY + 0.8, o.z);
            }
            if (o.kind === 'jumppad' && insideXZ && insideY) {
                this.velY = 17.5;
                this.grounded = false;
            }
            if (o.kind === 'speedpad' && insideXZ && insideY) {
                this.speedBoostTimer = 3.0;
            }

            if (o.canCollide && insideXZ && this.velY <= 0 && prevY >= topY - 0.4 && this.pos.y <= topY) {
                this.pos.y = topY;
                this.velY = 0;
                this.grounded = true;
            }
        }

        if (this.pos.y < -25) {
            this.pos.copy(this.spawnPoint);
            this.velY = 0;
        }

        this.rig.rootGroup.position.copy(this.pos);
        this.rig.rootGroup.rotation.y = this.yaw;

        camera.position.lerp(new THREE.Vector3(this.pos.x, this.pos.y + 5.5, this.pos.z + 10.5), Math.min(1, dt * 8));
        camera.lookAt(this.pos.x, this.pos.y + 1.2, this.pos.z);
    }
}
