import * as THREE from 'three';
import { WEAPON_CATALOG } from '../catalog';
import { CombatEffects } from '../effects/combatEffects';
import { GameState } from '../types';
import { BulletSystem } from './bulletSystem';
import { GunGameMultiplayer } from './multiplayer';

export class CombatSystem {
    private lastFireTime = 0;

    constructor(
        private effects: CombatEffects,
        private bullets: BulletSystem,
    ) {}

    public tryPlayerFire(
        camera: THREE.Camera,
        state: GameState,
        multiplayer: GunGameMultiplayer,
    ): void {
        if (state.gameOver || state.mode !== 'arena') return;

        const now = performance.now();
        const weapon = WEAPON_CATALOG[state.playerWeaponIndex];
        if (now - this.lastFireTime < weapon.fireRateMs) return;
        this.lastFireTime = now;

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
    }
}
