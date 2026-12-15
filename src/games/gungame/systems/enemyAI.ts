import * as THREE from 'three';
import { BOT_COLORS, BOT_NAMES, WEAPON_CATALOG } from '../catalog';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { buildViewWeapon } from '../models/weaponModels';
import { ArenaObstacle, EnemyState, GameModeType, TeamId } from '../types';

export interface BotEntity {
    state: EnemyState;
    mesh: THREE.Group;
    rig: AvatarRig;
    walkPhase: number;
    enabled: boolean;
}

const MAX_NPCS = 11;

export function spawnBots(scene: THREE.Scene, spawnPoints: THREE.Vector3[]): BotEntity[] {
    const bots: BotEntity[] = [];

    for (let i = 0; i < MAX_NPCS; i++) {
        const color = BOT_COLORS[i % BOT_COLORS.length];
        const topColors = [0x2563eb, 0xdc2626, 0x16a34a, 0x9333ea, 0xea580c, 0x0d9488, 0x475569];
        const pantsColors = [0x1e293b, 0x334155, 0x1e3a8a, 0x3f3f46, 0x27272a];
        const hairColors = [0x1c1917, 0x451a03, 0x78350f, 0xd97706, 0x52525b];
        const rig = new AvatarRig({
            topColor: topColors[i % topColors.length],
            pantsColor: pantsColors[i % pantsColors.length],
            hairColor: '#' + hairColors[i % hairColors.length].toString(16).padStart(6, '0'),
        } as any);
        const mesh = rig.rootGroup;
        mesh.scale.setScalar(0.65);
        const rArm = rig.bones.rightArm;
        if (rArm) {
            const gun = buildViewWeapon(WEAPON_CATALOG[0]);
            gun.scale.setScalar(0.85);
            gun.position.set(0, -0.65, 0.25);
            rArm.add(gun);
            rArm.rotation.x = -Math.PI * 0.42;
        }
        const sp = spawnPoints[(i + 1) % spawnPoints.length];
        mesh.position.set(sp.x, 0, sp.z);

        const teamSquare = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.32, 0.32),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
        );
        teamSquare.position.set(0, 3.6, 0);
        teamSquare.visible = false;
        mesh.add(teamSquare);
        mesh.userData.teamSquare = teamSquare;

        scene.add(mesh);

        const state: EnemyState = {
            id: `bot_${i}`,
            name: `${BOT_NAMES[i % BOT_NAMES.length]} (NPC)`,
            isBot: true,
            weaponIndex: 0,
            hp: 100,
            maxHp: 100,
            kills: 0,
            deaths: 0,
            alive: true,
            dying: false,
            fallProgress: 0,
            respawnTimer: 0,
            position: new THREE.Vector3(sp.x, 0, sp.z),
            velocity: new THREE.Vector3(),
            yaw: Math.random() * Math.PI * 2,
            fireCooldown: 0.9 + Math.random() * 1.2,
            strafeDir: Math.random() > 0.5 ? 1 : -1,
            strafeTimer: 1 + Math.random() * 2,
            color,
        };

        bots.push({ state, mesh, rig, walkPhase: 0, enabled: true });
    }

    return bots;
}

export function syncNpcCount(bots: BotEntity[], targetCount: number): void {
    for (let i = 0; i < bots.length; i++) {
        const shouldEnable = i < targetCount;
        bots[i].enabled = shouldEnable;
        bots[i].mesh.visible = shouldEnable && (bots[i].state.alive || bots[i].state.dying);
    }
}

export function assignBotTeams(bots: BotEntity[], localTeam: TeamId = 'blue'): void {
    const otherTeam: TeamId = localTeam === 'blue' ? 'red' : 'blue';
    // Local player takes 1 slot on localTeam, so give first 5 bots to localTeam and 6 to otherTeam (6v6)
    let localTeamBots = 0;
    for (let i = 0; i < bots.length; i++) {
        if (i % 2 === 1 && localTeamBots < 5) {
            bots[i].state.team = localTeam;
            localTeamBots++;
        } else {
            bots[i].state.team = otherTeam;
        }
    }
}

export function syncBotTeamVisuals(bots: BotEntity[], mode: GameModeType, localTeam: TeamId): void {
    const isTeam = mode === 'team';
    for (const bot of bots) {
        const sq = bot.mesh.userData.teamSquare as THREE.Mesh | undefined;
        if (sq) {
            sq.visible = isTeam && bot.state.team === localTeam && bot.state.alive;
        }
    }
}

export function killBot(bot: BotEntity): void {
    bot.state.alive = false;
    bot.state.dying = true;
    bot.state.fallProgress = 0;
    bot.state.deaths += 1;
    bot.state.respawnTimer = 2.6;
}

export function updateBots(
    bots: BotEntity[],
    playerPos: THREE.Vector3,
    playerInArena: boolean,
    obstacles: ArenaObstacle[],
    spawnPoints: THREE.Vector3[],
    bounds: number,
    dt: number,
    onBotShoot: (bot: BotEntity, origin: THREE.Vector3, dir: THREE.Vector3) => void,
    activeGameMode: GameModeType = 'ffa',
    localTeam: TeamId = 'blue',
    allowRespawn = true,
): void {
    for (const bot of bots) {
        if (!bot.enabled) continue;
        const s = bot.state;

        // Visuaalne maha kukkumise animatsioon surma korral
        if (s.dying) {
            s.fallProgress = Math.min(1, s.fallProgress + dt * 3.2);
            const eased = 1 - Math.pow(1 - s.fallProgress, 3);
            bot.mesh.rotation.x = -(Math.PI / 2) * eased;
            bot.mesh.position.y = 0.25 * eased;

            if (allowRespawn) {
                s.respawnTimer -= dt;
                if (s.respawnTimer <= 0) {
                s.dying = false;
                s.alive = true;
                s.hp = s.maxHp;
                const sp = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
                s.position.set(sp.x, 0, sp.z);
                bot.mesh.rotation.x = 0;
                bot.mesh.position.set(sp.x, 0, sp.z);
                bot.mesh.visible = true;
                }
            }
            continue;
        }

        if (!s.alive) continue;

        const isTeam = activeGameMode === 'team';
        const isTeammate = isTeam && s.team === localTeam;
        let targetPos = new THREE.Vector3(0, 0, 0);
        let hasShootTarget = false;
        let bestDistSq = Infinity;

        if (playerInArena && !isTeammate) {
            bestDistSq = s.position.distanceToSquared(playerPos);
            targetPos = playerPos;
            hasShootTarget = true;
        }

        for (const other of bots) {
            if (other === bot || !other.enabled || !other.state.alive || other.state.dying) continue;
            if (isTeam && other.state.team === s.team) continue;
            const d = s.position.distanceToSquared(other.state.position);
            if (d < bestDistSq) {
                bestDistSq = d;
                targetPos = other.state.position;
                hasShootTarget = true;
            }
        }

        const toTarget = new THREE.Vector3().subVectors(targetPos, s.position);
        toTarget.y = 0;
        const dist = toTarget.length();

        if (dist > 0.01) {
            s.yaw = Math.atan2(toTarget.x, toTarget.z);
            bot.mesh.rotation.y = s.yaw;
        }

        s.strafeTimer -= dt;
        if (s.strafeTimer <= 0) {
            s.strafeDir *= -1;
            s.strafeTimer = 1.2 + Math.random() * 2.0;
        }

        const forward = dist > 0.01 ? toTarget.clone().normalize() : new THREE.Vector3(0, 0, 1);
        const right = new THREE.Vector3(-forward.z, 0, forward.x);
        const move = new THREE.Vector3();

        if (dist > 14) {
            move.addScaledVector(forward, 1);
        } else if (dist < 7) {
            move.addScaledVector(forward, -0.7);
        }
        move.addScaledVector(right, s.strafeDir * 0.65);

        if (move.lengthSq() > 0) {
            move.normalize().multiplyScalar(5.0 * dt);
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

        const moving = move.lengthSq() > 0.00001;
        bot.walkPhase = moving ? bot.walkPhase + dt * 9.0 : 0;
        const swing = moving ? Math.sin(bot.walkPhase) * 0.55 : 0;
        const lLeg = bot.rig.bones.leftLeg;
        const rLeg = bot.rig.bones.rightLeg;
        const lArm = bot.rig.bones.leftArm;
        const rArm = bot.rig.bones.rightArm;
        if (lLeg) lLeg.rotation.x = swing;
        if (rLeg) rLeg.rotation.x = -swing;
        if (lArm) lArm.rotation.x = -swing * 0.6;
        if (rArm) rArm.rotation.x = -Math.PI * 0.42 + (moving ? Math.cos(bot.walkPhase) * 0.08 : 0);

        s.fireCooldown -= dt;
        if (hasShootTarget && s.fireCooldown <= 0 && dist < 60) {
            s.fireCooldown = 0.55 + Math.random() * 0.5;
            const origin = s.position.clone().add(new THREE.Vector3(0, 1.45, 0));
            const dir = new THREE.Vector3().subVectors(
                targetPos.clone().add(new THREE.Vector3(0, 1.25, 0)),
                origin,
            ).normalize();
            dir.x += (Math.random() - 0.5) * 0.03;
            dir.y += (Math.random() - 0.5) * 0.02;
            dir.z += (Math.random() - 0.5) * 0.03;
            dir.normalize();
            origin.addScaledVector(dir, 0.65);
            onBotShoot(bot, origin, dir);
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
