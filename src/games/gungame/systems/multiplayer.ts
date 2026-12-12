import * as THREE from 'three';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../lib/supabase';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { AvatarConfig } from '../../../shared/avatar/types';
import { MAX_SERVER_PLAYERS } from '../catalog';
import { GameMode, RemotePlayerState } from '../types';

export interface RemotePlayerEntity {
    state: RemotePlayerState;
    rig: AvatarRig;
    nameSprite: THREE.Sprite;
}

export class GunGameMultiplayer {
    public readonly localId: string;
    public serverRoomId = 'server-1';
    public serverDisplayName = 'Server #1';
    public remotePlayers = new Map<string, RemotePlayerEntity>();
    private channel: RealtimeChannel | null = null;
    private lastSyncTime = 0;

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
        ) => void,
    ) {
        this.localId = `p_${Math.random().toString(36).slice(2, 10)}`;
        void this.initMatchmaking();
    }

    private async initMatchmaking(): Promise<void> {
        if (!supabase) return;

        // 1. Kui URL-is on sõbra serveri ID (?server=... või ?room=...), liitu otse sellega
        const params = new URLSearchParams(window.location.search);
        const requestedRoom = params.get('server') || params.get('room');
        if (requestedRoom) {
            this.serverRoomId = requestedRoom;
            this.serverDisplayName = requestedRoom.replace('server-', 'Server #');
            this.connectToRoom(this.serverRoomId);
            return;
        }

        // 2. Leia esimene server, kus on veel kohti (< 20 mängijat). Kui on 19, liitub samaga!
        for (let idx = 1; idx <= 10; idx++) {
            const candidate = `server-${idx}`;
            const count = await this.peekRoomPlayerCount(candidate);
            if (count < MAX_SERVER_PLAYERS) {
                this.serverRoomId = candidate;
                this.serverDisplayName = `Server #${idx}`;
                break;
            }
        }
        this.connectToRoom(this.serverRoomId);
    }

    private peekRoomPlayerCount(roomId: string): Promise<number> {
        return new Promise((resolve) => {
            if (!supabase) {
                resolve(0);
                return;
            }
            const client = supabase;
            const tempChannel = client.channel(`playard-gungame-${roomId}`);
            let settled = false;
            const finish = (count: number) => {
                if (settled) return;
                settled = true;
                void client.removeChannel(tempChannel);
                resolve(count);
            };
            tempChannel
                .on('presence', { event: 'sync' }, () => {
                    const pres = tempChannel.presenceState();
                    finish(Object.keys(pres).length);
                })
                .subscribe();
            setTimeout(() => finish(0), 900);
        });
    }

    private connectToRoom(roomId: string): void {
        if (!supabase) return;

        this.channel = supabase.channel(`playard-gungame-${roomId}`, {
            config: { presence: { key: this.localId } },
        });

        this.channel
            .on('presence', { event: 'sync' }, () => {
                this.handlePresenceSync();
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
                    payload.attackerName ?? 'Mängija',
                    payload.weaponName ?? 'Relv',
                    payload.ax,
                    payload.az,
                );
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    await this.trackLocal('gunhub', new THREE.Vector3(0, 0, -116), 0, 0, 100, true);
                }
            });
    }

    private handlePresenceSync(): void {
        if (!this.channel) return;
        const pres = this.channel.presenceState<RemotePlayerState>();
        const activeIds = new Set<string>();

        for (const key of Object.keys(pres)) {
            const entries = pres[key];
            if (!entries || entries.length === 0) continue;
            const latest = entries[entries.length - 1];
            activeIds.add(key);

            if (key === this.localId) continue;

            let entity = this.remotePlayers.get(key);
            if (!entity) {
                const rig = new AvatarRig(latest.avatarConfig);
                rig.rootGroup.position.set(latest.x, latest.y, latest.z);
                const nameSprite = createNameSprite(latest.name || 'Mängija');
                nameSprite.position.set(0, 2.35, 0);
                rig.rootGroup.add(nameSprite);
                this.scene.add(rig.rootGroup);

                entity = { state: { ...latest }, rig, nameSprite };
                this.remotePlayers.set(key, entity);
            } else {
                entity.state = { ...latest };
                entity.rig.rootGroup.position.set(latest.x, latest.y, latest.z);
                entity.rig.rootGroup.rotation.y = latest.yaw;
                entity.rig.rootGroup.visible = latest.alive;
            }
        }

        for (const [id, entity] of this.remotePlayers.entries()) {
            if (!activeIds.has(id)) {
                this.scene.remove(entity.rig.rootGroup);
                this.remotePlayers.delete(id);
            }
        }

        const realCount = Math.max(1, activeIds.size);
        this.onPlayerCountChange(realCount);
    }

    public async trackLocal(
        mode: GameMode,
        pos: THREE.Vector3,
        yaw: number,
        weaponIndex: number,
        hp: number,
        alive: boolean,
    ): Promise<void> {
        if (!this.channel) return;
        const now = performance.now();
        if (now - this.lastSyncTime < 90) return;
        this.lastSyncTime = now;

        const payload: RemotePlayerState = {
            id: this.localId,
            name: this.localName,
            mode,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw,
            weaponIndex,
            hp,
            alive,
            avatarConfig: this.localAvatarConfig,
        };
        await this.channel.track(payload);
    }

    public broadcastShoot(origin: THREE.Vector3, dir: THREE.Vector3, speed: number, color: number): void {
        if (!this.channel) return;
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

    public broadcastHit(targetId: string, damage: number, weaponName: string, ax: number, az: number): void {
        if (!this.channel) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'hit',
            payload: {
                targetId,
                damage,
                attackerName: this.localName,
                weaponName,
                ax,
                az,
            },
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
