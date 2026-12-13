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
    flames?: THREE.Mesh[];
    pos: THREE.Vector3;
    life: number;
    maxLife: number;
    tickTimer: number;
}

export class UtilitySystem {
    private thrown: ThrownUtility[] = [];
    private zones: ActiveZone[] = [];
    private burningBots = new Map<string, { bot: BotEntity; timer: number; flames: THREE.Group }>();
    private burningRemotes = new Map<string, { root: THREE.Group; timer: number; flames: THREE.Group }>();
    private flashOverlay: HTMLDivElement;
    private flashTimer = 0;
    private trajectoryLine: THREE.Line;
    private trajectoryMarker: THREE.Mesh;

    constructor(private scene: THREE.Scene) {
        this.flashOverlay = document.createElement('div');
        this.flashOverlay.style.cssText = 'position:fixed;inset:0;background:#ffffff;opacity:0;pointer-events:none;z-index:40;transition:opacity 0.1s;';
        document.body.appendChild(this.flashOverlay);

        const lineGeo = new THREE.BufferGeometry().setFromPoints(
            Array.from({ length: 26 }, () => new THREE.Vector3()),
        );
        const lineMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 });
        this.trajectoryLine = new THREE.Line(lineGeo, lineMat);
        this.trajectoryLine.visible = false;
        this.trajectoryLine.frustumCulled = false;
        this.scene.add(this.trajectoryLine);

        this.trajectoryMarker = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.52, 24),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
        );
        this.trajectoryMarker.rotation.x = -Math.PI / 2;
        this.trajectoryMarker.visible = false;
        this.scene.add(this.trajectoryMarker);
    }

    private createFlameCluster(count: number, radius: number): { group: THREE.Group; flames: THREE.Mesh[] } {
        const group = new THREE.Group();
        const flames: THREE.Mesh[] = [];
        const colors = [0xf97316, 0xfacc15, 0xef4444];
        const geo = new THREE.ConeGeometry(0.24, 0.9, 6);
        for (let i = 0; i < count; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: colors[i % colors.length],
                transparent: true,
                opacity: 0.88,
            });
            const cone = new THREE.Mesh(geo, mat);
            const ang = Math.random() * Math.PI * 2;
            const r = Math.random() * radius;
            cone.position.set(Math.cos(ang) * r, 0.45, Math.sin(ang) * r);
            group.add(cone);
            flames.push(cone);
        }
        return { group, flames };
    }

    public clearTrajectoryPreview(): void {
        this.trajectoryLine.visible = false;
        this.trajectoryMarker.visible = false;
    }

    public updateTrajectoryPreview(camera: THREE.Camera, utilityId: UtilityId, active: boolean): void {
        if (!active || utilityId === 'medkit') {
            this.clearTrajectoryPreview();
            return;
        }

        const color = utilityId === 'smoke'
            ? 0x94a3b8
            : utilityId === 'molotov'
                ? 0xf97316
                : utilityId === 'flashbang'
                    ? 0xfacc15
                    : 0xef4444;
        (this.trajectoryLine.material as THREE.LineBasicMaterial).color.setHex(color);
        (this.trajectoryMarker.material as THREE.MeshBasicMaterial).color.setHex(color);

        const pos = new THREE.Vector3();
        const dir = new THREE.Vector3();
        camera.getWorldPosition(pos);
        camera.getWorldDirection(dir);
        pos.addScaledVector(dir, 0.8);

        const vel = dir.clone().multiplyScalar(19);
        vel.y += 4.5;

        const steps = 25;
        const stepDt = 1.05 / steps;
        const attr = this.trajectoryLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        attr.setXYZ(0, pos.x, pos.y, pos.z);

        for (let i = 1; i <= steps; i++) {
            vel.y -= 18 * stepDt;
            pos.addScaledVector(vel, stepDt);
            if (pos.y <= 0.25) {
                pos.y = 0.25;
                vel.y *= -0.35;
                vel.x *= 0.65;
                vel.z *= 0.65;
            }
            attr.setXYZ(i, pos.x, pos.y, pos.z);
        }
        attr.needsUpdate = true;

        this.trajectoryLine.visible = true;
        this.trajectoryMarker.position.set(pos.x, 0.06, pos.z);
        this.trajectoryMarker.visible = true;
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
        camera: THREE.Camera,
        bots: BotEntity[],
        multiplayer: GunGameMultiplayer,
        onBotKilled: (bot: BotEntity, weaponLabel: string) => void,
    ): void {
        if (state.utilityCooldownSec > 0) {
            state.utilityCooldownSec = Math.max(0, state.utilityCooldownSec - dt);
        }

        this.flashTimer = Math.max(0, this.flashTimer - dt);
        // Full white for 5s (timer 6.5 -> 1.5), then smoothly fades out over 1.5s
        if (this.flashTimer > 1.5) {
            this.flashOverlay.style.opacity = '1';
        } else if (this.flashTimer > 0) {
            this.flashOverlay.style.opacity = String(this.flashTimer / 1.5);
        } else {
            this.flashOverlay.style.opacity = '0';
        }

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
                this.detonate(t, state, playerPos, camera, bots, multiplayer, onBotKilled);
                this.scene.remove(t.mesh);
                this.thrown.splice(i, 1);
            }
        }

        const nowSec = performance.now() * 0.001;

        // Update active zones (smoke, molotov, explosion)
        for (let i = this.zones.length - 1; i >= 0; i--) {
            const z = this.zones[i];
            z.life -= dt;
            if (z.type === 'explosion') {
                const s = 1 + (1 - z.life / z.maxLife) * 3.5;
                z.group.scale.setScalar(s);
            } else if (z.type === 'molotov') {
                if (z.flames) {
                    z.flames.forEach((cone, idx) => {
                        const flicker = 0.75 + Math.sin(nowSec * 18 + idx * 1.7) * 0.45;
                        cone.scale.set(1, Math.max(0.4, flicker * 1.3), 1);
                    });
                }
                z.tickTimer -= dt;
                if (z.tickTimer <= 0) {
                    z.tickTimer = 0.45;
                    for (const bot of bots) {
                        if (!bot.enabled || !bot.state.alive) continue;
                        if (state.activeGameMode === 'team' && bot.state.team === state.localTeam) continue;
                        if (bot.state.position.distanceTo(z.pos) <= 4.5) {
                            bot.state.hp -= 15;
                            this.igniteBot(bot);
                            if (bot.state.hp <= 0) {
                                killBot(bot);
                                onBotKilled(bot, 'Molotov');
                            }
                        }
                    }
                    for (const rp of multiplayer.getRemoteList()) {
                        if (!rp.state.alive || (state.activeGameMode === 'team' && rp.state.team === state.localTeam)) continue;
                        if (rp.rig.rootGroup.position.distanceTo(z.pos) <= 4.5) {
                            this.igniteRemote(rp.state.id, rp.rig.rootGroup);
                            multiplayer.broadcastHit(rp.state.id, 15, 'Molotov', z.pos.x, z.pos.z, false);
                        }
                    }
                }
            }
            if (z.life <= 0) {
                this.scene.remove(z.group);
                this.zones.splice(i, 1);
            }
        }

        // Update burning flames on bots
        for (const [id, entry] of this.burningBots.entries()) {
            entry.timer -= dt;
            entry.flames.children.forEach((c, idx) => {
                c.scale.y = 0.8 + Math.sin(nowSec * 20 + idx) * 0.45;
            });
            if (entry.timer <= 0 || !entry.bot.state.alive) {
                entry.bot.mesh.remove(entry.flames);
                this.burningBots.delete(id);
            }
        }

        // Update burning flames on remote players
        for (const [id, entry] of this.burningRemotes.entries()) {
            entry.timer -= dt;
            entry.flames.children.forEach((c, idx) => {
                c.scale.y = 0.8 + Math.sin(nowSec * 20 + idx) * 0.45;
            });
            if (entry.timer <= 0) {
                entry.root.remove(entry.flames);
                this.burningRemotes.delete(id);
            }
        }
    }

    private igniteBot(bot: BotEntity): void {
        const existing = this.burningBots.get(bot.state.id);
        if (existing) {
            existing.timer = 2.5;
            return;
        }
        const { group } = this.createFlameCluster(5, 0.38);
        group.position.y = 0.4;
        bot.mesh.add(group);
        this.burningBots.set(bot.state.id, { bot, timer: 2.5, flames: group });
    }

    private igniteRemote(id: string, root: THREE.Group): void {
        const existing = this.burningRemotes.get(id);
        if (existing) {
            existing.timer = 2.5;
            return;
        }
        const { group } = this.createFlameCluster(5, 0.45);
        group.position.y = 0.6;
        root.add(group);
        this.burningRemotes.set(id, { root, timer: 2.5, flames: group });
    }

    private detonate(
        t: ThrownUtility,
        state: GameState,
        playerPos: THREE.Vector3,
        camera: THREE.Camera,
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
                    bot.state.hp -= 120;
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
                    multiplayer.broadcastHit(rp.state.id, 120, 'Grenade', t.pos.x, t.pos.z, false);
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
            const { group: flameGroup, flames } = this.createFlameCluster(20, 3.8);
            grp.add(pool, flameGroup);
            grp.position.set(t.pos.x, 0, t.pos.z);
            this.scene.add(grp);
            this.zones.push({ type: 'molotov', group: grp, flames, pos: new THREE.Vector3(t.pos.x, 0, t.pos.z), life: 6.0, maxLife: 6.0, tickTimer: 0 });
        } else if (t.type === 'flashbang') {
            this.onFlashbangExplode?.(t.pos);
            this.applyRemoteFlashbang(t.pos, camera, playerPos);
            for (const bot of bots) {
                if (!bot.enabled || !bot.state.alive) continue;
                if (state.activeGameMode === 'team' && bot.state.team === state.localTeam) continue;
                if (bot.state.position.distanceTo(t.pos) <= 9.0) {
                    bot.state.fireCooldown = 4.0;
                }
            }
        }
    }

    public onFlashbangExplode?: (pos: THREE.Vector3) => void;

    public applyRemoteFlashbang(pos: THREE.Vector3, camera: THREE.Camera, playerPos: THREE.Vector3): void {
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const toFlash = new THREE.Vector3().subVectors(pos, playerPos.clone().add(new THREE.Vector3(0, 1.6, 0)));
        const dist = toFlash.length();
        if (dist < 24 && toFlash.normalize().dot(camDir) > 0.2) {
            this.flashTimer = 6.5; // 5s solid white + 1.5s fade out
        }
    }

    public destroy(): void {
        this.flashOverlay.remove();
    }
}
