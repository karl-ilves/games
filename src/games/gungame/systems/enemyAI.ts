import * as THREE from 'three';
import { BOT_COLORS, BOT_NAMES, MAX_SERVER_PLAYERS } from '../catalog';
import { buildBotMesh } from '../models/targetModels';
import { ArenaObstacle, EnemyState } from '../types';

export interface BotEntity {
    state: EnemyState;
    mesh: THREE.Group;
}

export function spawnBots(scene: THREE.Scene, spawnPoints: THREE.Vector3[]): BotEntity[] {
    const bots: BotEntity[] = [];
    const botCount = MAX_SERVER_PLAYERS - 1; // 19 botti + 1 mängija = 20 mängijat serveris

    for (let i = 0; i < botCount; i++) {
        const color = BOT_COLORS[i % BOT_COLORS.length];
        const mesh = buildBotMesh(color);
        const sp = spawnPoints[(i + 1) % spawnPoints.length];
        mesh.position.set(sp.x, 0, sp.z);
        scene.add(mesh);

        const state: EnemyState = {
            id: `bot_${i}`,
            name: BOT_NAMES[i % BOT_NAMES.length],
            isBot: true,
            weaponIndex: 0,
            hp: 100,
            maxHp: 100,
            kills: 0,
            deaths: 0,
            alive: true,
            respawnTimer: 0,
            position: new THREE.Vector3(sp.x, 0, sp.z),
            velocity: new THREE.Vector3(),
            yaw: Math.random() * Math.PI * 2,
            fireCooldown: 0.8 + Math.random() * 1.2,
            strafeDir: Math.random() > 0.5 ? 1 : -1,
            strafeTimer: 1 + Math.random() * 2,
            color,
        };

        bots.push({ state, mesh });
    }

    return bots;
}

export function updateBots(
    bots: BotEntity[],
    playerPos: THREE.Vector3,
    obstacles: ArenaObstacle[],
    spawnPoints: THREE.Vector3[],
    bounds: number,
    dt: number,
    onBotShootPlayer: (bot: BotEntity, distance: number) => void,
): void {
    for (const bot of bots) {
        const s = bot.state;
        if (!s.alive) {
            s.respawnTimer -= dt;
            if (s.respawnTimer <= 0) {
                const sp = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
                s.position.set(sp.x, 0, sp.z);
                s.hp = s.maxHp;
                s.alive = true;
                bot.mesh.visible = true;
                bot.mesh.position.copy(s.position);
            }
            continue;
        }

        const toPlayer = new THREE.Vector3().subVectors(playerPos, s.position);
        toPlayer.y = 0;
        const dist = toPlayer.length();

        if (dist > 0.01) {
            s.yaw = Math.atan2(toPlayer.x, toPlayer.z);
            bot.mesh.rotation.y = s.yaw;
        }

        s.strafeTimer -= dt;
        if (s.strafeTimer <= 0) {
            s.strafeDir *= -1;
            s.strafeTimer = 1.2 + Math.random() * 2.0;
        }

        const forward = toPlayer.clone().normalize();
        const right = new THREE.Vector3(-forward.z, 0, forward.x);
        const move = new THREE.Vector3();

        if (dist > 14) {
            move.addScaledVector(forward, 1);
        } else if (dist < 7) {
            move.addScaledVector(forward, -0.7);
        }
        move.addScaledVector(right, s.strafeDir * 0.65);

        if (move.lengthSq() > 0) {
            move.normalize().multiplyScalar(5.2 * dt);
            const nextPos = s.position.clone().add(move);
            nextPos.x = Math.max(-bounds, Math.min(bounds, nextPos.x));
            nextPos.z = Math.max(-bounds, Math.min(bounds, nextPos.z));

            if (!collidesWithObstacles(nextPos, 0.55, obstacles)) {
                s.position.copy(nextPos);
            } else {
                s.strafeDir *= -1;
            }
        }

        bot.mesh.position.copy(s.position);

        s.fireCooldown -= dt;
        if (s.fireCooldown <= 0 && dist < 38) {
            s.fireCooldown = 0.9 + Math.random() * 0.9;
            onBotShootPlayer(bot, dist);
        }
    }
}

export function collidesWithObstacles(pos: THREE.Vector3, radius: number, obstacles: ArenaObstacle[]): boolean {
    const pBox = new THREE.Box3(
        new THREE.Vector3(pos.x - radius, 0.1, pos.z - radius),
        new THREE.Vector3(pos.x + radius, 1.8, pos.z + radius),
    );
    for (const obs of obstacles) {
        if (pBox.intersectsBox(obs.box)) return true;
    }
    return false;
}
