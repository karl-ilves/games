import * as THREE from 'three';
import { AvatarRig } from '../../../shared/avatar/AvatarRig';
import { AvatarConfig } from '../../../shared/avatar/types';
import { LeaderboardEntry } from '../types';

export interface PodiumEntry extends LeaderboardEntry {
    avatarConfig?: Partial<AvatarConfig>;
}

/**
 * 10-second end-of-match 3D podium showing 1st, 2nd, and 3rd place
 * with dancing avatars and kill counts above their heads.
 */
export class MatchPodium {
    public readonly group = new THREE.Group();
    private rigs: { rig: AvatarRig; danceType: number; baseY: number }[] = [];
    private time = 0;
    public active = false;
    public timer = 0;

    constructor(scene: THREE.Scene) {
        this.group.visible = false;
        scene.add(this.group);
    }

    public show(top3: PodiumEntry[]): void {
        this.clear();
        this.active = true;
        this.timer = 10.0;
        this.time = 0;
        this.group.visible = true;

        // 1st (center, tallest), 2nd (left, medium), 3rd (right, shortest)
        const slots = [
            { x: 0, h: 2.2, color: 0xfacc15, rank: '1ST', dance: 0 },
            { x: -2.6, h: 1.5, color: 0xcbd5e1, rank: '2ND', dance: 1 },
            { x: 2.6, h: 1.0, color: 0xd97706, rank: '3RD', dance: 2 },
        ];

        // Backdrop & spotlight
        const floor = new THREE.Mesh(
            new THREE.CylinderGeometry(5.5, 5.8, 0.2, 32),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.3 }),
        );
        floor.position.y = 0.1;
        this.group.add(floor);

        const light = new THREE.PointLight(0xffffff, 2.2, 20);
        light.position.set(0, 6, 4);
        this.group.add(light);

        for (let i = 0; i < Math.min(3, top3.length); i++) {
            const entry = top3[i];
            const slot = slots[i];

            const tower = new THREE.Mesh(
                new THREE.BoxGeometry(1.9, slot.h, 1.9),
                new THREE.MeshStandardMaterial({
                    color: slot.color,
                    roughness: 0.3,
                    metalness: 0.4,
                }),
            );
            tower.position.set(slot.x, slot.h / 2 + 0.2, 0);
            this.group.add(tower);

            const rig = new AvatarRig(entry.avatarConfig);
            rig.rootGroup.position.set(slot.x, slot.h + 0.2, 0);
            this.group.add(rig.rootGroup);
            this.rigs.push({ rig, danceType: slot.dance, baseY: slot.h + 0.2 });

            // Floating kill count & name sprite above avatar head
            const label = this.createKillSprite(slot.rank, entry.name, entry.kills);
            label.position.set(slot.x, slot.h + 2.75, 0);
            this.group.add(label);
        }
    }

    public update(dt: number, camera: THREE.Camera): boolean {
        if (!this.active) return false;
        this.timer -= dt;
        this.time += dt;

        // Position podium high above arena so no obstacles block the view
        this.group.position.set(0, 60, 0);
        camera.rotation.order = 'XYZ';
        camera.rotation.z = 0;
        camera.position.set(0, 63.6, 8.2);
        camera.lookAt(0, 62.2, 0);

        for (const item of this.rigs) {
            const t = this.time * 5.0;
            const rigAny = item.rig as any;
            const lArm = rigAny.leftArm || rigAny.leftArmPivot;
            const rArm = rigAny.rightArm || rigAny.rightArmPivot;
            const lLeg = rigAny.leftLeg || rigAny.leftLegPivot;
            const rLeg = rigAny.rightLeg || rigAny.rightLegPivot;

            if (item.danceType === 0) {
                // 1st place: energetic jump + arm wave
                item.rig.rootGroup.position.y = item.baseY + Math.abs(Math.sin(t)) * 0.35;
                item.rig.rootGroup.rotation.y = Math.sin(t * 0.5) * 0.4;
                if (lArm) lArm.rotation.x = -Math.PI * 0.7 + Math.sin(t) * 0.4;
                if (rArm) rArm.rotation.x = -Math.PI * 0.7 - Math.sin(t) * 0.4;
            } else if (item.danceType === 1) {
                // 2nd place: side-to-side groove
                item.rig.rootGroup.position.y = item.baseY + Math.abs(Math.sin(t * 0.8)) * 0.15;
                item.rig.rootGroup.rotation.z = Math.sin(t * 0.8) * 0.12;
                if (lArm) lArm.rotation.z = 0.5 + Math.sin(t) * 0.4;
                if (rArm) rArm.rotation.z = -0.5 - Math.sin(t) * 0.4;
            } else {
                // 3rd place: spin & clap
                item.rig.rootGroup.rotation.y = this.time * 2.2;
                if (lArm) lArm.rotation.x = -1.2 + Math.sin(t * 1.5) * 0.3;
                if (rArm) rArm.rotation.x = -1.2 + Math.sin(t * 1.5) * 0.3;
            }
            if (lLeg) lLeg.rotation.x = Math.sin(t) * 0.3;
            if (rLeg) rLeg.rotation.x = -Math.sin(t) * 0.3;
        }

        if (this.timer <= 0) {
            this.hide();
            return false;
        }
        return true;
    }

    public hide(): void {
        this.active = false;
        this.group.visible = false;
        this.clear();
    }

    private clear(): void {
        while (this.group.children.length > 0) {
            this.group.remove(this.group.children[0]);
        }
        this.rigs = [];
    }

    private createKillSprite(rank: string, name: string, kills: number): THREE.Sprite {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 110;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(8, 8, 304, 94);
        ctx.strokeStyle = rank === '1ST' ? '#facc15' : rank === '2ND' ? '#cbd5e1' : '#d97706';
        ctx.lineWidth = 4;
        ctx.strokeRect(8, 8, 304, 94);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${rank} • ${name.slice(0, 14)}`, 160, 46);

        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 30px sans-serif';
        ctx.fillText(`${kills} KILLS`, 160, 84);

        const tex = new THREE.CanvasTexture(canvas);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(2.4, 0.85, 1);
        return sprite;
    }
}
