import * as THREE from 'three';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { AvatarConfig } from '../../../shared/avatar/types';
import { MAX_SERVER_PLAYERS, WEAPON_CATALOG } from '../catalog';
import { buildViewWeapon } from '../models/weaponModels';
import { GameMode, RemotePlayerState } from '../types';

export interface RemotePlayerEntity {
    state: RemotePlayerState;
    rig: AvatarRig;
    nameSprite: THREE.Sprite;
    weaponMesh: THREE.Group;
    weaponIndex: number;
    walkPhase: number;
    reloadPhase: number;
    targetPos: THREE.Vector3;
}

export class GunGameMultiplayer {
    public readonly localId: string;
    public serverRoomId = 'server-1';
    public serverDisplayName = 'Server #1';
    public remotePlayers = new Map<string, RemotePlayerEntity>();
    private channel: RealtimeChannel | null = null;
    private isSubscribed = false;
    private lastSyncTime = 0;
    private roomIndex = 1;

    constructor(
        private scene: THREE.Scene,
        private localName: string,
        private localAvatarConfig: AvatarConfig,
        private onPlayerCountChange: (realCount: number) => void,
        private onRemoteShoot: (
            ownerId: string,
            origin: THREE.Vector3,
            dir: THREE.Vector3,
            speed: number,
            color: number,
        ) => void,
        private onLocalDamaged: (
            damage: number,
            attackerName: string,
            weaponName: string,
            attackerX?: number,
            attackerZ?: number,
            attackerId?: string,
            isHeadshot?: boolean,
        ) => void,
        private onTimerSync?: (matchEndsAt: number) => void,
        private onPhaseSync?: (lobbyPhase: string, phaseEndsAt: number, selectedMapId: string) => void,
        private onMapVote?: (mapId: string, prevMapId: string | null) => void,
        private onModeVote?: (modeId: string, prevModeId: string | null) => void,
        private onKillFeed?: (text: string) => void,
        private onKillCredit?: (victimName: string, weaponName: string, isHeadshot: boolean) => void,
        private onRoundState?: (cycleIndex: number, mapId: string, gameMode: string) => void,
    ) {
        this.localId = `p_${Math.random().toString(36).slice(2, 10)}`;
        const params = new URLSearchParams(window.location.search);
        const requestedRoom = params.get('server') || params.get('room');
        if (requestedRoom) {
            this.serverRoomId = requestedRoom;
            this.serverDisplayName = requestedRoom.replace('server-', 'Server #');
        }
        this.connectToRoom(this.serverRoomId);
    }

    private connectToRoom(roomId: string): void {
        if (!supabase) return;
        this.isSubscribed = false;

        this.channel = supabase.channel(`playard-gungame-room-${roomId}`, {
            config: { presence: { key: this.localId } },
        });

        this.channel
            .on('presence', { event: 'sync' }, () => {
                this.handlePresenceSync();
            })
            .on('broadcast', { event: 'pos' }, ({ payload }) => {
                if (!payload || payload.id === this.localId) return;
                this.upsertRemotePlayer(payload as RemotePlayerState);
            })
            .on('broadcast', { event: 'shoot' }, ({ payload }) => {
                if (!payload || payload.ownerId === this.localId) return;
                this.onRemoteShoot(
                    payload.ownerId,
                    new THREE.Vector3(payload.ox, payload.oy, payload.oz),
                    new THREE.Vector3(payload.dx, payload.dy, payload.dz),
                    payload.speed ?? 100,
                    payload.color ?? 0xfacc15,
                );
            })
            .on('broadcast', { event: 'hit' }, ({ payload }) => {
                if (!payload || payload.targetId !== this.localId) return;
                this.onLocalDamaged(
                    payload.damage ?? 25,
                    payload.attackerName ?? 'Player',
                    payload.weaponName ?? 'Weapon',
                    payload.ax,
                    payload.az,
                    payload.attackerId,
                    !!payload.isHeadshot,
                );
            })
            .on('broadcast', { event: 'kill_credit' }, ({ payload }) => {
                if (!payload || payload.attackerId !== this.localId || !this.onKillCredit) return;
                this.onKillCredit(
                    String(payload.victimName ?? 'Player'),
                    String(payload.weaponName ?? 'Weapon'),
                    !!payload.isHeadshot,
                );
            })
            .on('broadcast', { event: 'round_state' }, ({ payload }) => {
                if (payload?.mapId && payload?.gameMode && this.onRoundState) {
                    this.onRoundState(
                        Number(payload.cycleIndex ?? 0),
                        String(payload.mapId),
                        String(payload.gameMode),
                    );
                }
            })
            .on('broadcast', { event: 'timer_sync' }, ({ payload }) => {
                if (payload?.matchEndsAt && this.onTimerSync) {
                    this.onTimerSync(Number(payload.matchEndsAt));
                }
            })
            .on('broadcast', { event: 'phase_sync' }, ({ payload }) => {
                if (payload?.lobbyPhase && payload?.phaseEndsAt && this.onPhaseSync) {
                    this.onPhaseSync(String(payload.lobbyPhase), Number(payload.phaseEndsAt), String(payload.selectedMapId || 'neon_arena'));
                }
            })
            .on('broadcast', { event: 'map_vote' }, ({ payload }) => {
                if (payload?.mapId && this.onMapVote) {
                    this.onMapVote(String(payload.mapId), payload.prevMapId ? String(payload.prevMapId) : null);
                }
            })
            .on('broadcast', { event: 'mode_vote' }, ({ payload }) => {
                if (payload?.modeId && this.onModeVote) {
                    this.onModeVote(String(payload.modeId), payload.prevModeId ? String(payload.prevModeId) : null);
                }
            })
            .on('broadcast', { event: 'kill_feed' }, ({ payload }) => {
                if (payload?.text && this.onKillFeed) {
                    this.onKillFeed(String(payload.text));
                }
            })
            .on('broadcast', { event: 'flashbang' }, ({ payload }) => {
                if (payload && payload.senderId !== this.localId && this.onRemoteFlashbang) {
                    this.onRemoteFlashbang(
                        new THREE.Vector3(Number(payload.x) || 0, Number(payload.y) || 0, Number(payload.z) || 0),
                        String(payload.team || ''),
                    );
                }
            })
            .on('broadcast', { event: 'podium' }, ({ payload }) => {
                if (payload?.top3 && Array.isArray(payload.top3) && this.onRemotePodium) {
                    this.onRemotePodium(payload.top3);
                }
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    this.isSubscribed = true;
                    await this.channel?.track({
                        id: this.localId,
                        name: this.localName,
                        mode: 'gunhub',
                        x: 0,
                        y: 0,
                        z: -116,
                        yaw: Math.PI,
                        weaponIndex: 0,
                        hp: 100,
                        alive: true,
                        avatarConfig: this.localAvatarConfig,
                    });
                }
            });
    }

    private handlePresenceSync(): void {
        if (!this.channel || !supabase) return;
        const pres = this.channel.presenceState<RemotePlayerState>();
        const activeIds = new Set<string>();

        for (const key of Object.keys(pres)) {
            const entries = pres[key];
            if (!entries || entries.length === 0) continue;
            activeIds.add(key);
            if (key === this.localId) continue;
            this.upsertRemotePlayer(entries[entries.length - 1]);
        }

        // Kui server on täis (>= 20 mängijat) ja me pole sõbra lingiga, liigu järgmisse serverisse
        const params = new URLSearchParams(window.location.search);
        const hasExplicitRoom = !!(params.get('server') || params.get('room'));
        if (!hasExplicitRoom && activeIds.size > MAX_SERVER_PLAYERS && this.roomIndex < 10) {
            void supabase.removeChannel(this.channel);
            this.remotePlayers.forEach((e) => this.scene.remove(e.rig.rootGroup));
            this.remotePlayers.clear();
            this.roomIndex += 1;
            this.serverRoomId = `server-${this.roomIndex}`;
            this.serverDisplayName = `Server #${this.roomIndex}`;
            this.connectToRoom(this.serverRoomId);
            return;
        }

        for (const [id, entity] of this.remotePlayers.entries()) {
            if (!activeIds.has(id)) {
                this.scene.remove(entity.rig.rootGroup);
                this.remotePlayers.delete(id);
            }
        }

        this.onPlayerCountChange(Math.max(1, activeIds.size));
    }

    private attachWeaponToRig(rig: AvatarRig, weaponIndex: number): THREE.Group {
        const w = WEAPON_CATALOG[weaponIndex] ?? WEAPON_CATALOG[0];
        const weaponMesh = buildViewWeapon(w);
        weaponMesh.scale.setScalar(1.35);
        // Arm points down (-Y); when rightArm.rotation.x = -PI/2, arm points forward (+Z).
        // Weapon points -Z in local space, so rotating X by -PI/2 aligns barrel with +Z when arm is raised!
        weaponMesh.rotation.set(-Math.PI / 2, Math.PI, 0);
        weaponMesh.position.set(0, -0.58, 0.08);
        rig.bones.rightArm.add(weaponMesh);
        return weaponMesh;
    }

    private upsertRemotePlayer(data: RemotePlayerState): void {
        let entity = this.remotePlayers.get(data.id);
        const wIdx = Math.max(0, Math.min(WEAPON_CATALOG.length - 1, data.weaponIndex ?? 0));
        if (!entity) {
            const rig = new AvatarRig(data.avatarConfig);
            rig.rootGroup.scale.setScalar(0.68);
            rig.rootGroup.position.set(data.x, data.y, data.z);
            rig.rootGroup.rotation.y = data.yaw;
            const nameSprite = createNameSprite(data.name || 'Player');
            nameSprite.position.set(0, 3.2, 0);
            rig.rootGroup.add(nameSprite);

            const teamSquare = new THREE.Mesh(
                new THREE.BoxGeometry(0.45, 0.45, 0.45),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
            );
            teamSquare.position.set(0, 3.75, 0);
            teamSquare.visible = false;
            rig.rootGroup.add(teamSquare);
            rig.rootGroup.userData.teamSquare = teamSquare;

            const weaponMesh = this.attachWeaponToRig(rig, wIdx);
            weaponMesh.visible = data.mode === 'arena';

            this.scene.add(rig.rootGroup);

            entity = {
                state: { ...data },
                rig,
                nameSprite,
                weaponMesh,
                weaponIndex: wIdx,
                walkPhase: 0,
                reloadPhase: 0,
                targetPos: new THREE.Vector3(data.x, data.y, data.z),
            };
            this.remotePlayers.set(data.id, entity);
        } else {
            entity.state = { ...data };
            entity.targetPos.set(data.x, data.y, data.z);
            entity.rig.rootGroup.rotation.y = data.yaw;
            entity.rig.rootGroup.visible = data.alive;
            if (wIdx !== entity.weaponIndex) {
                entity.rig.bones.rightArm.remove(entity.weaponMesh);
                entity.weaponMesh = this.attachWeaponToRig(entity.rig, wIdx);
                entity.weaponIndex = wIdx;
            }
            entity.weaponMesh.visible = data.mode === 'arena';
        }
    }

    public updateRemoteAnimations(dt: number): void {
        for (const entity of this.remotePlayers.values()) {
            const { rig, state, targetPos, weaponMesh } = entity;
            const prevPos = rig.rootGroup.position;
            const moveDist = prevPos.distanceTo(targetPos);
            rig.rootGroup.position.lerp(targetPos, Math.min(1, dt * 16));

            const moving = state.isMoving || moveDist > 0.03;
            if (moving) {
                entity.walkPhase += dt * 11;
                const swing = Math.sin(entity.walkPhase) * 0.65;
                rig.bones.leftLeg.rotation.x = swing;
                rig.bones.rightLeg.rotation.x = -swing;
                rig.bones.hips.position.y = 1.25 + Math.abs(Math.cos(entity.walkPhase)) * 0.06;
                if (state.mode !== 'arena') {
                    rig.bones.leftArm.rotation.x = -swing * 0.55;
                    rig.bones.rightArm.rotation.x = swing * 0.55;
                }
            } else {
                rig.bones.leftLeg.rotation.x *= 0.8;
                rig.bones.rightLeg.rotation.x *= 0.8;
                rig.bones.hips.position.y += (1.25 - rig.bones.hips.position.y) * 0.2;
                if (state.mode !== 'arena') {
                    rig.bones.leftArm.rotation.x *= 0.8;
                    rig.bones.rightArm.rotation.x *= 0.8;
                }
            }

            if (state.mode === 'arena') {
                const pitch = state.pitch ?? 0;
                rig.bones.head.rotation.x = -pitch * 0.6;
                if (state.isReloading) {
                    entity.reloadPhase += dt * 7;
                    const tilt = Math.sin(entity.reloadPhase) * 0.45;
                    rig.bones.rightArm.rotation.x = -Math.PI / 2 + 0.45 + tilt * 0.4;
                    rig.bones.rightArm.rotation.z = 0.35;
                    rig.bones.leftArm.rotation.x = -Math.PI / 2 + 0.35 - tilt * 0.5;
                    const mag = weaponMesh.userData.magazine as THREE.Group | undefined;
                    const baseY = (weaponMesh.userData.magBaseY as number | undefined) ?? -0.055;
                    if (mag) mag.position.y = baseY - Math.abs(Math.sin(entity.reloadPhase)) * 0.22;
                } else {
                    entity.reloadPhase = 0;
                    rig.bones.rightArm.rotation.x = -Math.PI / 2 - pitch;
                    rig.bones.rightArm.rotation.z = 0;
                    rig.bones.leftArm.rotation.x = -Math.PI / 2 * 0.82 - pitch * 0.8;
                    const mag = weaponMesh.userData.magazine as THREE.Group | undefined;
                    const baseY = (weaponMesh.userData.magBaseY as number | undefined) ?? -0.055;
                    if (mag) mag.position.y = baseY;
                }
            } else {
                rig.bones.head.rotation.x = 0;
                rig.bones.rightArm.rotation.z = 0;
            }
        }
    }

    public syncRemoteTeamVisuals(isTeamMode: boolean, localTeam: 'blue' | 'red'): void {
        for (const entity of this.remotePlayers.values()) {
            const sq = entity.rig.rootGroup.userData.teamSquare as THREE.Mesh | undefined;
            if (sq) {
                sq.visible = isTeamMode && entity.state.team === localTeam && entity.state.alive;
            }
        }
    }

    public trackLocal(
        mode: GameMode,
        pos: THREE.Vector3,
        yaw: number,
        weaponIndex: number,
        hp: number,
        alive: boolean,
        team?: 'blue' | 'red',
        pitch = 0,
        isReloading = false,
        isMoving = false,
        kills = 0,
    ): void {
        if (!this.channel || !this.isSubscribed) return;
        const now = performance.now();
        if (now - this.lastSyncTime < 65) return;
        this.lastSyncTime = now;

        const payload: RemotePlayerState = {
            id: this.localId,
            name: this.localName,
            mode,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw,
            pitch,
            weaponIndex,
            hp,
            alive,
            isReloading,
            isMoving,
            kills,
            team,
            avatarConfig: this.localAvatarConfig,
        };
        void this.channel.send({ type: 'broadcast', event: 'pos', payload });
    }

    public broadcastShoot(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, color: number): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'shoot',
            payload: {
                ownerId: this.localId,
                ox: origin.x,
                oy: origin.y,
                oz: origin.z,
                dx: dir.x,
                dy: dir.y,
                dz: dir.z,
                speed,
                color,
            },
        });
    }

    public broadcastHit(targetId: string, damage: number, weaponName: string, ax: number, az: number, isHeadshot = false): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'hit',
            payload: {
                targetId,
                damage,
                attackerId: this.localId,
                attackerName: this.localName,
                weaponName,
                ax,
                az,
                isHeadshot,
            },
        });
    }

    public broadcastKillCredit(attackerId: string, weaponName: string, isHeadshot: boolean): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'kill_credit',
            payload: {
                attackerId,
                victimName: this.localName,
                weaponName,
                isHeadshot,
            },
        });
    }

    public broadcastRoundState(cycleIndex: number, mapId: string, gameMode: string): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'round_state',
            payload: { cycleIndex, mapId, gameMode },
        });
    }

    public broadcastTimer(matchEndsAt: number): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'timer_sync',
            payload: { matchEndsAt },
        });
    }

    public broadcastPhase(lobbyPhase: string, phaseEndsAt: number, selectedMapId: string): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'phase_sync',
            payload: { lobbyPhase, phaseEndsAt, selectedMapId },
        });
    }

    public broadcastMapVote(mapId: string, prevMapId: string | null): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'map_vote',
            payload: { mapId, prevMapId },
        });
    }

    public broadcastModeVote(modeId: string, prevModeId: string | null): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'mode_vote',
            payload: { modeId, prevModeId },
        });
    }

    public broadcastKillFeed(text: string): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'kill_feed',
            payload: { text },
        });
    }

    public onRemoteFlashbang?: (pos: THREE.Vector3, team: string) => void;

    public broadcastFlashbang(pos: THREE.Vector3, senderTeam: string): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'flashbang',
            payload: { senderId: this.localId, x: pos.x, y: pos.y, z: pos.z, team: senderTeam },
        });
    }

    public onRemotePodium?: (top3: { name: string; kills: number }[]) => void;

    public broadcastPodium(top3: { name: string; kills: number }[]): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'podium',
            payload: { top3 },
        });
    }

    public getRemoteList(): RemotePlayerEntity[] {
        return Array.from(this.remotePlayers.values());
    }

    public destroy(): void {
        if (this.channel && supabase) {
            void supabase.removeChannel(this.channel);
        }
    }
}

function createNameSprite(name: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(16, 12, 224, 40);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 16), 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.0, 0.5, 1);
    return sprite;
}
