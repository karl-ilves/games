import * as THREE from 'three';
import { ArenaObstacle } from '../types';
import { BotEntity } from './enemyAI';
import { RemotePlayerEntity } from './multiplayer';

export interface ActiveBullet {
    mesh: THREE.Mesh;
    position: THREE.Vector3;
    velocity: THREE.Vector3;
    ownerId: string;
    isLocal: boolean;
    damage: number;
    weaponName: string;
    life: number;
}

export class BulletSystem {
    private bullets: ActiveBullet[] = [];
    private bulletGeo = new THREE.SphereGeometry(0.11, 8, 8);

    constructor(private scene: THREE.Scene) {}

    public spawnBullet(
        origin: THREE.Vector3,
        dir: THREE.Vector3,
        speed: number,
        color: number,
        ownerId: string,
        isLocal: boolean,
        damage: number,
        weaponName: string,
    ): void {
        const mat = new THREE.MeshBasicMaterial({ color });
        const mesh = new THREE.Mesh(this.bulletGeo, mat);
        mesh.position.copy(origin);
        mesh.scale.set(1, 1, 2.4);
        mesh.lookAt(origin.clone().add(dir));
        this.scene.add(mesh);

        this.bullets.push({
            mesh,
            position: origin.clone(),
            velocity: dir.clone().normalize().multiplyScalar(speed),
            ownerId,
            isLocal,
            damage,
            weaponName,
            life: 1.8,
        });
    }

    public update(
        dt: number,
        obstacles: ArenaObstacle[],
        bots: BotEntity[],
        remotePlayers: RemotePlayerEntity[],
        onHitBot: (bot: BotEntity, bullet: ActiveBullet) => void,
        onHitRemotePlayer: (player: RemotePlayerEntity, bullet: ActiveBullet) => void,
    ): void {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.life -= dt;
            if (b.life <= 0) {
                this.removeAt(i);
                continue;
            }

            b.position.addScaledVector(b.velocity, dt);
            b.mesh.position.copy(b.position);

            // Takistuste kontroll
            let hitObstacle = false;
            for (const obs of obstacles) {
                if (obs.box.containsPoint(b.position)) {
                    hitObstacle = true;
                    break;
                }
            }
            if (hitObstacle || b.position.y <= 0.05) {
                this.removeAt(i);
                continue;
            }

            if (!b.isLocal) continue;

            // Kontrolli tabamust NPC-le
            let hitTarget = false;
            for (const bot of bots) {
                if (!bot.state.alive) continue;
                const dx = b.position.x - bot.state.position.x;
                const dz = b.position.z - bot.state.position.z;
                const dy = b.position.y - 1.1;
                if (dx * dx + dz * dz < 0.55 * 0.55 && Math.abs(dy) < 1.1) {
                    onHitBot(bot, b);
                    hitTarget = true;
                    break;
                }
            }
            if (hitTarget) {
                this.removeAt(i);
                continue;
            }

            // Kontrolli tabamust päris mängijale
            for (const rp of remotePlayers) {
                if (!rp.state.alive || rp.state.mode !== 'arena') continue;
                const dx = b.position.x - rp.state.x;
                const dz = b.position.z - rp.state.z;
                const dy = b.position.y - (rp.state.y + 1.0);
                if (dx * dx + dz * dz < 0.6 * 0.6 && Math.abs(dy) < 1.15) {
                    onHitRemotePlayer(rp, b);
                    hitTarget = true;
                    break;
                }
            }
            if (hitTarget) {
                this.removeAt(i);
            }
        }
    }

    private removeAt(idx: number): void {
        const b = this.bullets[idx];
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bullets.splice(idx, 1);
    }
}
