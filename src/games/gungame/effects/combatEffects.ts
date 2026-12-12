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

    public playReloadSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const now = ctx.currentTime;

        const playClick = (time: number, freq: number, dur: number, vol: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, time);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.45, time + dur);
            gain.gain.setValueAtTime(vol, time);
            gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(time);
            osc.stop(time + dur + 0.01);
        };

        // 1. Salve vabastus + väljatõmme
        playClick(now, 420, 0.06, 0.14);
        playClick(now + 0.09, 260, 0.08, 0.11);
        // 2. Uue salve sisestamine
        playClick(now + 0.48, 310, 0.07, 0.14);
        playClick(now + 0.56, 520, 0.06, 0.16);
        // 3. Kelgu/luku tõmme
        playClick(now + 0.82, 680, 0.05, 0.15);
        playClick(now + 0.90, 480, 0.07, 0.13);
    }

    public playCrateTickSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1150, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(750, ctx.currentTime + 0.035);
        gain.gain.setValueAtTime(0.09, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.04);
    }

    public playCrateWinSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
            const t = ctx.currentTime + i * 0.07;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.14, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.3);
        });
    }

    public playEmptyClickSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.03);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.035);
    }

    public playJumpSound(): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.11);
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

    public playKillSound(isHeadshot = false): void {
        try {
            const src = isHeadshot ? '/audio/gungame/headshot.mp3' : '/audio/gungame/kill.mp3';
            const audio = new Audio(src);
            audio.volume = 0.7;
            void audio.play().catch(() => {});
        } catch {
            // Fallback
        }
        const ctx = this.getAudio();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isHeadshot ? 660 : 520, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1320 : 1040, ctx.currentTime + 0.16);
        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    }

    public playStreakSound(streak: number): void {
        const ctx = this.getAudio();
        if (!ctx) return;
        const clamped = Math.max(1, Math.min(10, streak));
        const baseFreq = 330 + (clamped - 1) * 45;
        const noteCount = clamped >= 8 ? 4 : clamped >= 5 ? 3 : clamped >= 2 ? 2 : 1;
        const intervals = [1, 1.25, 1.5, 2];

        for (let i = 0; i < noteCount; i++) {
            const start = ctx.currentTime + i * 0.065;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = clamped >= 5 ? 'sawtooth' : 'triangle';
            osc.frequency.setValueAtTime(baseFreq * intervals[i], start);
            gain.gain.setValueAtTime(0.11, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.23);
        }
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
