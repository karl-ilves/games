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
    private tmpSeg = new THREE.Line3();
    private tmpClosest = new THREE.Vector3();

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
        mesh.scale.set(1, 1, 2.6);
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

    private segmentHitsTarget(p0: THREE.Vector3, p1: THREE.Vector3, center: THREE.Vector3, radius: number): boolean {
        this.tmpSeg.set(p0, p1);
        this.tmpSeg.closestPointToPoint(center, true, this.tmpClosest);
        return this.tmpClosest.distanceToSquared(center) <= radius * radius;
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

            const prevPos = b.position.clone();
            b.position.addScaledVector(b.velocity, dt);
            b.mesh.position.copy(b.position);

            // Kontrolli takistusi (tee lõik)
            let hitObstacle = false;
            for (const obs of obstacles) {
                if (obs.box.containsPoint(b.position) || obs.box.containsPoint(prevPos)) {
                    hitObstacle = true;
                    break;
                }
            }
            if (hitObstacle || b.position.y <= 0.05) {
                this.removeAt(i);
                continue;
            }

            if (!b.isLocal) continue;

            // Pidev lõigu-tabamuse kontroll NPC-dele (et kiired kuulid läbi ei lendaks)
            let hitTarget = false;
            for (const bot of bots) {
                if (!bot.enabled || !bot.state.alive || bot.state.dying) continue;
                const targetCenter = new THREE.Vector3(bot.state.position.x, 1.05, bot.state.position.z);
                if (this.segmentHitsTarget(prevPos, b.position, targetCenter, 0.85)) {
                    onHitBot(bot, b);
                    hitTarget = true;
                    break;
                }
            }
            if (hitTarget) {
                this.removeAt(i);
                continue;
            }

            // Pidev lõigu-tabamuse kontroll päris mängijatele
            for (const rp of remotePlayers) {
                if (!rp.state.alive || rp.state.mode !== 'arena') continue;
                const targetCenter = new THREE.Vector3(rp.state.x, rp.state.y + 1.05, rp.state.z);
                if (this.segmentHitsTarget(prevPos, b.position, targetCenter, 0.85)) {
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
