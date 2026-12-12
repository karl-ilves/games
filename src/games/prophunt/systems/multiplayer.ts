import * as THREE from 'three';
import { supabase } from '../../../lib/supabase';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { AvatarConfig } from '../../../shared/avatar/types';
import { MAX_PLAYERS } from '../catalog';
import { buildPropMesh } from '../models/propModels';
import { PlayerRole, PropType, RemotePlayerState } from '../types';

export interface RemotePropPlayer {
    state: RemotePlayerState;
    rig: AvatarRig;
    propGroup: THREE.Group;
    propType: PropType;
    root: THREE.Group;
}

export class PropHuntMultiplayer {
    public readonly localId: string;
    private channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    private remotePlayers = new Map<string, RemotePropPlayer>();
    private isSubscribed = false;
    private lastSyncTime = 0;

    constructor(
        private scene: THREE.Scene,
        private localName: string,
        private localAvatarConfig: AvatarConfig,
        private onCountsChange: (realCount: number, aliveHiders: number) => void,
        private onTagged: (seekerName: string) => void,
    ) {
        this.localId = `ph_${Math.random().toString(36).slice(2, 10)}`;
        const params = new URLSearchParams(window.location.search);
        const roomId = params.get('server') || params.get('room') || '1';
        this.connect(roomId);
    }

    private connect(roomId: string): void {
        if (!supabase) return;
        this.isSubscribed = false;
        this.channel = supabase.channel(`playard-prophunt-room-${roomId}`, {
            config: { presence: { key: this.localId } },
        });

        this.channel
            .on('presence', { event: 'sync' }, () => {
                const state = this.channel?.presenceState() ?? {};
                const keys = Object.keys(state);
                if (keys.length > MAX_PLAYERS && !new URLSearchParams(window.location.search).get('server')) {
                    const nextNum = (parseInt(roomId, 10) || 1) + 1;
                    void supabase?.removeChannel(this.channel!);
                    this.connect(String(nextNum));
                    return;
                }
                for (const id of Array.from(this.remotePlayers.keys())) {
                    if (!keys.includes(id)) {
                        const rp = this.remotePlayers.get(id);
                        if (rp) this.scene.remove(rp.root);
                        this.remotePlayers.delete(id);
                    }
                }
                this.emitCounts(keys.length);
            })
            .on('broadcast', { event: 'pos' }, ({ payload }) => {
                if (!payload || payload.id === this.localId) return;
                this.upsertRemote(payload as RemotePlayerState);
            })
            .on('broadcast', { event: 'tag' }, ({ payload }) => {
                if (payload?.targetId === this.localId) {
                    this.onTagged(String(payload.seekerName || 'Seeker'));
                }
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    this.isSubscribed = true;
                    await this.channel?.track({ id: this.localId, name: this.localName });
                    this.lastSyncTime = 0;
                }
            });
    }

    private emitCounts(presenceCount?: number): void {
        const remotes = Array.from(this.remotePlayers.values());
        const realCount = Math.max(1, presenceCount ?? (1 + remotes.length));
        const aliveHiders = remotes.filter((r) => r.state.role === 'hider' && !r.state.caught).length;
        this.onCountsChange(realCount, aliveHiders);
    }

    private upsertRemote(data: RemotePlayerState): void {
        let entity = this.remotePlayers.get(data.id);
        if (!entity) {
            const root = new THREE.Group();
            const rig = new AvatarRig(data.avatarConfig);
            rig.rootGroup.scale.setScalar(0.68);
            const propGroup = buildPropMesh(data.propType || 'crate');
            root.add(rig.rootGroup, propGroup);
            this.scene.add(root);

            entity = { state: { ...data }, rig, propGroup, propType: data.propType || 'crate', root };
            this.remotePlayers.set(data.id, entity);
        } else {
            entity.state = { ...data };
            if (data.propType && data.propType !== entity.propType) {
                entity.root.remove(entity.propGroup);
                entity.propGroup = buildPropMesh(data.propType);
                entity.propType = data.propType;
                entity.root.add(entity.propGroup);
            }
        }

        entity.root.position.set(data.x, data.y, data.z);
        entity.root.rotation.y = data.yaw;
        entity.root.visible = !data.caught;
        entity.rig.rootGroup.visible = data.role === 'seeker';
        entity.propGroup.visible = data.role === 'hider';
        this.emitCounts();
    }

    public trackLocal(pos: THREE.Vector3, yaw: number, role: PlayerRole, propType: PropType, caught: boolean): void {
        if (!this.channel || !this.isSubscribed) return;
        const now = performance.now();
        if (now - this.lastSyncTime < 65) return;
        this.lastSyncTime = now;

        const payload: RemotePlayerState = {
            id: this.localId,
            name: this.localName,
            role,
            propType,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw,
            caught,
            avatarConfig: this.localAvatarConfig,
        };
        void this.channel.send({ type: 'broadcast', event: 'pos', payload });
    }

    public broadcastTag(targetId: string): void {
        if (!this.channel || !this.isSubscribed) return;
        void this.channel.send({
            type: 'broadcast',
            event: 'tag',
            payload: { targetId, seekerName: this.localName },
        });
    }

    public getRemoteList(): RemotePropPlayer[] {
        return Array.from(this.remotePlayers.values());
    }

    public destroy(): void {
        if (this.channel && supabase) {
            void supabase.removeChannel(this.channel);
        }
    }
}
