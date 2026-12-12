import * as THREE from 'three';
import { WEAPON_CATALOG } from '../catalog';
import { CombatEffects } from '../effects/combatEffects';
import { GameState } from '../types';
import { BulletSystem } from './bulletSystem';
import { GunGameMultiplayer } from './multiplayer';

export class CombatSystem {
    private lastFireTime = 0;
    private reloadStartTime = 0;
    public recoilAmount = 0;
    private aimProgress = 0;

    constructor(
        private effects: CombatEffects,
        private bullets: BulletSystem,
    ) {}

    public startReload(state: GameState): void {
        if (state.mode !== 'arena' || state.gameOver || state.isReloading) return;
        const weapon = WEAPON_CATALOG[state.playerWeaponIndex];
        if (state.ammoInMag >= weapon.magSize) return;
        state.isReloading = true;
        state.reloadProgress = 0;
        this.reloadStartTime = performance.now();
        this.effects.playReloadSound();
    }

    public update(dt: number, state: GameState, viewWeapon: THREE.Group, isAiming = false): void {
        this.recoilAmount = Math.max(0, this.recoilAmount - dt * 8);
        const targetAim = isAiming && !state.isReloading ? 1 : 0;
        this.aimProgress += (targetAim - this.aimProgress) * Math.min(1, dt * 14);

        if (state.isReloading) {
            const weapon = WEAPON_CATALOG[state.playerWeaponIndex];
            const elapsed = performance.now() - this.reloadStartTime;
            state.reloadProgress = Math.min(1, elapsed / weapon.reloadTimeMs);

            // Realistlik laadimisanimatsioon: relv kaldub alla/küljele, salv kukub välja ja läheb tagasi
            const tilt = Math.sin(state.reloadProgress * Math.PI);
            viewWeapon.position.set(0.28, -0.24 - tilt * 0.14, -0.45 + this.recoilAmount * 0.08);
            viewWeapon.rotation.set(-tilt * 0.55, tilt * 0.35, tilt * 0.4);

            const mag = viewWeapon.userData.magazine as THREE.Group | undefined;
            const baseY = (viewWeapon.userData.magBaseY as number | undefined) ?? -0.055;
            if (mag) {
                const magDrop = Math.sin(state.reloadProgress * Math.PI);
                mag.position.y = baseY - magDrop * 0.22;
            }

            if (state.reloadProgress >= 1) {
                state.isReloading = false;
                state.reloadProgress = 0;
                state.ammoInMag = weapon.magSize;
                viewWeapon.rotation.set(0, 0, 0);
                if (mag) mag.position.y = baseY;
            }
        } else {
            // Tagasilöök (recoil) + sihtimine (ADS)
            const wx = 0.28 * (1 - this.aimProgress);
            const wy = -0.24 + 0.075 * this.aimProgress;
            const wz = -0.45 + 0.09 * this.aimProgress + this.recoilAmount * 0.08;
            viewWeapon.position.set(wx, wy, wz);
            viewWeapon.rotation.set(this.recoilAmount * 0.16, 0, 0);
        }
    }

    public tryPlayerFire(
        camera: THREE.Camera,
        state: GameState,
        multiplayer: GunGameMultiplayer,
    ): void {
        if (state.gameOver || state.mode !== 'arena' || state.isReloading) return;

        const weapon = WEAPON_CATALOG[state.playerWeaponIndex];
        if (state.ammoInMag <= 0) {
            this.startReload(state);
            return;
        }

        const now = performance.now();
        if (now - this.lastFireTime < weapon.fireRateMs) return;
        this.lastFireTime = now;

        state.ammoInMag -= 1;
        this.recoilAmount = 1.0;

        this.effects.playShotSound(weapon.category === 'sniper' ? 0.65 : weapon.category === 'smg' ? 1.35 : 1.0);

        const origin = new THREE.Vector3();
        const dir = new THREE.Vector3();
        camera.getWorldPosition(origin);

        for (let p = 0; p < weapon.pellets; p++) {
            camera.getWorldDirection(dir);
            dir.x += (Math.random() - 0.5) * weapon.spread;
            dir.y += (Math.random() - 0.5) * weapon.spread;
            dir.z += (Math.random() - 0.5) * weapon.spread;
            dir.normalize();

            const muzzleOrigin = origin.clone().addScaledVector(dir, 0.7);
            this.bullets.spawnBullet(
                muzzleOrigin,
                dir,
                weapon.bulletSpeed,
                weapon.accentColor,
                multiplayer.localId,
                true,
                weapon.damage,
                weapon.name,
            );
            multiplayer.broadcastShoot(muzzleOrigin, dir, weapon.bulletSpeed, weapon.accentColor);
        }

        if (state.ammoInMag <= 0) {
            this.startReload(state);
        }
    }
}
