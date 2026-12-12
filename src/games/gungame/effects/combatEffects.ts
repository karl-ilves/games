import * as THREE from 'three';

interface SparkParticle {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
}

export class CombatEffects {
    private sparks: SparkParticle[] = [];
    private sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    private audioCtx: AudioContext | null = null;

    constructor(private scene: THREE.Scene) {}

    private getAudio(): AudioContext | null {
        try {
            if (!this.audioCtx) {
                this.audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
            }
            if (this.audioCtx.state === 'suspended') {
                void this.audioCtx.resume();
            }
            return this.audioCtx;
        } catch {
            return null;
        }
    }

    public spawnHitSparks(pos: THREE.Vector3, color: number, count = 8): void {
        for (let i = 0; i < count; i++) {
            const mat = new THREE.MeshBasicMaterial({ color });
            const mesh = new THREE.Mesh(this.sparkGeo, mat);
            mesh.position.copy(pos);
            this.scene.add(mesh);

            const vel = new THREE.Vector3(
                (Math.random() - 0.5) * 9,
                Math.random() * 6 + 1,
                (Math.random() - 0.5) * 9,
            );
            this.sparks.push({ mesh, vel, life: 0.28 + Math.random() * 0.15 });
        }
    }

    public playShotSound(pitch = 1): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190 * pitch, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.09);
        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.09);
    }

    public playHitSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(950, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.05);
        gain.gain.setValueAtTime(0.16, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.06);
    }

    public playKillSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1040, ctx.currentTime + 0.16);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    }

    public update(dt: number): void {
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life -= dt;
            if (s.life <= 0) {
                this.scene.remove(s.mesh);
                (s.mesh.material as THREE.Material).dispose();
                this.sparks.splice(i, 1);
                continue;
            }
            s.vel.y -= 18 * dt;
            s.mesh.position.addScaledVector(s.vel, dt);
            s.mesh.scale.setScalar(Math.max(0.2, s.life * 3));
        }
    }
}
