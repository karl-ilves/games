import * as THREE from 'three';
import { supabase } from '../../../lib/supabase';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { AvatarConfig } from '../../../shared/avatar/types';
import { RemotePlayerState } from '../types';

export interface RemoteLavaPlayer {
    state: RemotePlayerState;
    rig: AvatarRig;
}

export class LavaMultiplayer {
    public readonly localId: string;
    private channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    private remotePlayers = new Map<string, RemoteLavaPlayer>();
    private isSubscribed = false;
    private lastSyncTime = 0;

    constructor(
        private scene: THREE.Scene,
        private localName: string,
        private localAvatarConfig: AvatarConfig,
        private onCountsChange: (realCount: number, aliveCount: number) => void,
    ) {
        this.localId = `lava_${Math.random().toString(36).slice(2, 10)}`;
        const params = new URLSearchParams(window.location.search);
        const roomId = params.get('server') || params.get('room') || '1';
        this.connect(roomId);
    }

    private connect(roomId: string): void {
        if (!supabase) return;
        this.isSubscribed = false;
        this.channel = supabase.channel(`playard-lava-room-${roomId}`, {
            config: { presence: { key: this.localId } },
        });

        this.channel
            .on('presence', { event: 'sync' }, () => {
                const state = this.channel?.presenceState() ?? {};
                const keys = Object.keys(state);
                if (keys.length > 10 && !new URLSearchParams(window.location.search).get('server')) {
                    const nextNum = (parseInt(roomId, 10) || 1) + 1;
                    void supabase?.removeChannel(this.channel!);
                    this.connect(String(nextNum));
                    return;
                }
                for (const id of Array.from(this.remotePlayers.keys())) {
                    if (!keys.includes(id)) {
                        const rp = this.remotePlayers.get(id);
                        if (rp) this.scene.remove(rp.rig.rootGroup);
                        this.remotePlayers.delete(id);
                    }
                }
                this.emitCounts(keys.length);
            })
            .on('broadcast', { event: 'pos' }, ({ payload }) => {
                if (!payload || payload.id === this.localId) return;
                this.upsertRemote(payload as RemotePlayerState);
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
        const aliveRemotes = remotes.filter((r) => r.state.alive).length;
        this.onCountsChange(realCount, aliveRemotes);
    }

    private upsertRemote(data: RemotePlayerState): void {
        let entity = this.remotePlayers.get(data.id);
        if (!entity) {
            const rig = new AvatarRig(data.avatarConfig);
            rig.rootGroup.scale.setScalar(0.68);
            rig.rootGroup.position.set(data.x, data.y, data.z);
            rig.rootGroup.rotation.y = data.yaw;

            const nameSprite = createNameSprite(data.name || 'Player');
            nameSprite.position.set(0, 3.2, 0);
            rig.rootGroup.add(nameSprite);

            this.scene.add(rig.rootGroup);
            entity = { state: { ...data }, rig };
            this.remotePlayers.set(data.id, entity);
        } else {
            entity.state = { ...data };
            entity.rig.rootGroup.position.set(data.x, data.y, data.z);
            entity.rig.rootGroup.rotation.y = data.yaw;
            entity.rig.rootGroup.visible = data.alive;
        }
        this.emitCounts();
    }

    public trackLocal(pos: THREE.Vector3, yaw: number, alive: boolean): void {
        if (!this.channel || !this.isSubscribed) return;
        const now = performance.now();
        if (now - this.lastSyncTime < 65) return;
        this.lastSyncTime = now;

        const payload: RemotePlayerState = {
            id: this.localId,
            name: this.localName,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw,
            alive,
            avatarConfig: this.localAvatarConfig,
        };
        void this.channel.send({ type: 'broadcast', event: 'pos', payload });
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
