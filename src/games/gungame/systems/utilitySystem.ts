import * as THREE from 'three';
import { UTILITY_CATALOG } from '../catalog';
import { GameState, UtilityId } from '../types';
import { BotEntity, killBot } from './enemyAI';
import { GunGameMultiplayer } from './multiplayer';

interface ThrownUtility {
    type: UtilityId;
    mesh: THREE.Mesh;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    fuse: number;
}

interface ActiveZone {
    type: 'smoke' | 'molotov' | 'explosion';
    group: THREE.Group;
    pos: THREE.Vector3;
    life: number;
    maxLife: number;
    tickTimer: number;
}

export class UtilitySystem {
    private thrown: ThrownUtility[] = [];
    private zones: ActiveZone[] = [];
    private flashOverlay: HTMLDivElement;
    private flashTimer = 0;

    constructor(private scene: THREE.Scene) {
        this.flashOverlay = document.createElement('div');
        this.flashOverlay.style.cssText = 'position:fixed;inset:0;background:#ffffff;opacity:0;pointer-events:none;z-index:40;transition:opacity 0.1s;';
        document.body.appendChild(this.flashOverlay);
    }

    public tryUseUtility(
        camera: THREE.Camera,
        state: GameState,
    ): boolean {
        if (state.mode !== 'arena' || state.gameOver || state.utilityCooldownSec > 0) return false;

        const def = UTILITY_CATALOG.find((u) => u.id === state.equippedUtilityId) ?? UTILITY_CATALOG[0];
        state.utilityCooldownSec = def.cooldownSec;

        if (def.id === 'medkit') {
            state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 60);
            return true;
        }

        const origin = new THREE.Vector3();
        const dir = new THREE.Vector3();
        camera.getWorldPosition(origin);
        camera.getWorldDirection(dir);
        origin.addScaledVector(dir, 0.8);

        const color = def.id === 'smoke' ? 0x94a3b8 : def.id === 'molotov' ? 0xf97316 : def.id === 'flashbang' ? 0xfacc15 : 0xef4444;
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 10, 10),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4 }),
        );
        mesh.position.copy(origin);
        this.scene.add(mesh);

        const vel = dir.clone().multiplyScalar(19);
        vel.y += 4.5;

        this.thrown.push({ type: def.id, mesh, pos: origin, vel, fuse: 1.05 });
        return true;
    }

    public update(
        dt: number,
        state: GameState,
        playerPos: THREE.Vector3,
        bots: BotEntity[],
        multiplayer: GunGameMultiplayer,
        onBotKilled: (bot: BotEntity, weaponLabel: string) => void,
    ): void {
        if (state.utilityCooldownSec > 0) {
            state.utilityCooldownSec = Math.max(0, state.utilityCooldownSec - dt);
        }

        this.flashTimer = Math.max(0, this.flashTimer - dt);
        this.flashOverlay.style.opacity = this.flashTimer > 0 ? String(Math.min(0.95, this.flashTimer * 0.6)) : '0';

        // Update thrown projectiles
        for (let i = this.thrown.length - 1; i >= 0; i--) {
            const t = this.thrown[i];
            t.vel.y -= 18 * dt;
            t.pos.addScaledVector(t.vel, dt);
            if (t.pos.y <= 0.25) {
                t.pos.y = 0.25;
                t.vel.y *= -0.35;
                t.vel.x *= 0.65;
                t.vel.z *= 0.65;
            }
            t.mesh.position.copy(t.pos);
            t.fuse -= dt;

            if (t.fuse <= 0) {
                this.detonate(t, state, playerPos, bots, multiplayer, onBotKilled);
                this.scene.remove(t.mesh);
                this.thrown.splice(i, 1);
            }
        }

        // Update active zones (smoke, molotov, explosion)
        for (let i = this.zones.length - 1; i >= 0; i--) {
            const z = this.zones[i];
            z.life -= dt;
            if (z.type === 'explosion') {
                const s = 1 + (1 - z.life / z.maxLife) * 3.5;
                z.group.scale.setScalar(s);
            } else if (z.type === 'molotov') {
                z.tickTimer -= dt;
                if (z.tickTimer <= 0) {
                    z.tickTimer = 0.5;
                    for (const bot of bots) {
                        if (!bot.enabled || !bot.state.alive) continue;
                        if (state.activeGameMode === 'team' && bot.state.team === state.localTeam) continue;
                        if (bot.state.position.distanceTo(z.pos) <= 4.5) {
                            bot.state.hp -= 15;
                            if (bot.state.hp <= 0) {
                                killBot(bot);
                                onBotKilled(bot, 'Molotov');
                            }
                        }
                    }
                }
            }
            if (z.life <= 0) {
                this.scene.remove(z.group);
                this.zones.splice(i, 1);
            }
        }
    }

    private detonate(
        t: ThrownUtility,
        state: GameState,
        playerPos: THREE.Vector3,
        bots: BotEntity[],
        multiplayer: GunGameMultiplayer,
        onBotKilled: (bot: BotEntity, weaponLabel: string) => void,
    ): void {
        if (t.type === 'grenade') {
            const grp = new THREE.Group();
            const sphere = new THREE.Mesh(
                new THREE.SphereGeometry(1.4, 12, 12),
                new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.75 }),
            );
            grp.add(sphere);
            grp.position.copy(t.pos);
            this.scene.add(grp);
            this.zones.push({ type: 'explosion', group: grp, pos: t.pos.clone(), life: 0.45, maxLife: 0.45, tickTimer: 0 });

            for (const bot of bots) {
                if (!bot.enabled || !bot.state.alive) continue;
                if (state.activeGameMode === 'team' && bot.state.team === state.localTeam) continue;
                const d = bot.state.position.distanceTo(t.pos);
                if (d <= 7.0) {
                    bot.state.hp -= Math.round(75 * (1 - d / 8.5));
                    if (bot.state.hp <= 0) {
                        killBot(bot);
                        onBotKilled(bot, 'Grenade');
                    }
                }
            }
            for (const rp of multiplayer.getRemoteList()) {
                if (!rp.state.alive || (state.activeGameMode === 'team' && rp.state.team === state.localTeam)) continue;
                const d = rp.rig.rootGroup.position.distanceTo(t.pos);
                if (d <= 7.0) {
                    multiplayer.broadcastHit(rp.state.id, Math.round(75 * (1 - d / 8.5)), 'Grenade', t.pos.x, t.pos.z, false);
                }
            }
        } else if (t.type === 'smoke') {
            const grp = new THREE.Group();
            const mat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.65 });
            for (let k = 0; k < 6; k++) {
                const puff = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 10), mat);
                puff.position.set((Math.random() - 0.5) * 3.2, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 3.2);
                grp.add(puff);
            }
            grp.position.copy(t.pos);
            this.scene.add(grp);
            this.zones.push({ type: 'smoke', group: grp, pos: t.pos.clone(), life: 8.0, maxLife: 8.0, tickTimer: 0 });
        } else if (t.type === 'molotov') {
            const grp = new THREE.Group();
            const pool = new THREE.Mesh(
                new THREE.CylinderGeometry(4.2, 4.2, 0.15, 16),
                new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.7 }),
            );
            pool.position.y = 0.08;
            grp.add(pool);
            grp.position.set(t.pos.x, 0, t.pos.z);
            this.scene.add(grp);
            this.zones.push({ type: 'molotov', group: grp, pos: new THREE.Vector3(t.pos.x, 0, t.pos.z), life: 6.0, maxLife: 6.0, tickTimer: 0 });
        } else if (t.type === 'flashbang') {
            if (playerPos.distanceTo(t.pos) < 12) {
                this.flashTimer = 1.8;
            }
            for (const bot of bots) {
                if (!bot.enabled || !bot.state.alive) continue;
                if (state.activeGameMode === 'team' && bot.state.team === state.localTeam) continue;
                if (bot.state.position.distanceTo(t.pos) <= 9.0) {
                    bot.state.fireCooldown = 4.0;
                }
            }
        }
    }

    public destroy(): void {
        this.flashOverlay.remove();
    }
}
