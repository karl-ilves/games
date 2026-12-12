import * as THREE from 'three';

interface Tracer {
    line: THREE.Line;
    life: number;
}

export class CombatEffects {
    private tracers: Tracer[] = [];
    private audioCtx: AudioContext | null = null;

    constructor(private scene: THREE.Scene) {}

    public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number): void {
        const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
        const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
        const line = new THREE.Line(geo, mat);
        this.scene.add(line);
        this.tracers.push({ line, life: 0.08 });
    }

    public playShotSound(pitch = 1): void {
        try {
            if (!this.audioCtx) {
                this.audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
            }
            const ctx = this.audioCtx;
            if (ctx.state === 'suspended') {
                void ctx.resume();
            }
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(180 * pitch, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.09);

            gain.gain.setValueAtTime(0.14, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.09);
        } catch {
            // Audio pole saadaval
        }
    }

    public update(dt: number): void {
        for (let i = this.tracers.length - 1; i >= 0; i--) {
            const t = this.tracers[i];
            t.life -= dt;
            if (t.life <= 0) {
                this.scene.remove(t.line);
                t.line.geometry.dispose();
                (t.line.material as THREE.Material).dispose();
                this.tracers.splice(i, 1);
            }
        }
    }
}
