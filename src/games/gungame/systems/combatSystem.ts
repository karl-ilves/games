import * as THREE from 'three';
import { WEAPON_CATALOG } from '../catalog';
import { CombatEffects } from '../effects/combatEffects';
import { advancePlayerWeapon, pushKillFeed } from '../state/gameState';
import { GameState } from '../types';
import { BotEntity } from './enemyAI';

export class CombatSystem {
    private lastFireTime = 0;
    private raycaster = new THREE.Raycaster();

    constructor(private effects: CombatEffects) {}

    public tryPlayerFire(
        camera: THREE.Camera,
        bots: BotEntity[],
        state: GameState,
        onWeaponUpgraded: () => void,
    ): void {
        if (state.gameOver || !state.started) return;

        const now = performance.now();
        const weapon = WEAPON_CATALOG[state.playerWeaponIndex];
        if (now - this.lastFireTime < weapon.fireRateMs) return;
        this.lastFireTime = now;

        this.effects.playShotSound(weapon.category === 'sniper' ? 0.65 : weapon.category === 'smg' ? 1.35 : 1.0);

        const origin = new THREE.Vector3();
        const dir = new THREE.Vector3();
        camera.getWorldPosition(origin);

        const activeBotMeshes = bots.filter((b) => b.state.alive).map((b) => b.mesh);

        for (let p = 0; p < weapon.pellets; p++) {
            camera.getWorldDirection(dir);
            dir.x += (Math.random() - 0.5) * weapon.spread;
            dir.y += (Math.random() - 0.5) * weapon.spread;
            dir.z += (Math.random() - 0.5) * weapon.spread;
            dir.normalize();

            this.raycaster.set(origin, dir);
            this.raycaster.far = weapon.range;

            const hits = this.raycaster.intersectObjects(activeBotMeshes, true);
            const endPoint = hits.length > 0
                ? hits[0].point
                : origin.clone().addScaledVector(dir, Math.min(weapon.range, 45));

            const startPoint = origin.clone().addScaledVector(dir, 0.5);
            this.effects.spawnTracer(startPoint, endPoint, weapon.accentColor);

            if (hits.length > 0) {
                const hitObj = hits[0].object;
                const bot = bots.find((b) => b.mesh === hitObj || b.mesh.children.includes(hitObj));
                if (bot && bot.state.alive) {
                    bot.state.hp -= weapon.damage;
                    if (bot.state.hp <= 0) {
                        bot.state.alive = false;
                        bot.state.deaths += 1;
                        bot.state.respawnTimer = 2.5;
                        bot.mesh.visible = false;

                        state.playerKills += 1;
                        pushKillFeed(state, `Sina [${weapon.name}] -> ${bot.state.name}`);

                        const won = advancePlayerWeapon(state);
                        if (!won) {
                            onWeaponUpgraded();
                        }
                    }
                }
            }
        }
    }
}
