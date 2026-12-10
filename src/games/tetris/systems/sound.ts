class TetrisSound {
    private ctx: AudioContext | null = null;
    public muted: boolean = false;

    private ensureContext(): AudioContext | null {
        if (this.muted) return null;
        if (!this.ctx && typeof window !== 'undefined') {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    private tone(freq: number, duration: number, type: OscillatorType = 'square', gainVal = 0.06): void {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(gainVal, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
    }

    playMove(): void {
        this.tone(240, 0.04, 'triangle', 0.04);
    }

    playRotate(): void {
        this.tone(380, 0.06, 'sine', 0.06);
    }

    playDrop(): void {
        this.tone(140, 0.08, 'square', 0.07);
    }

    playClear(lines: number): void {
        if (lines >= 4) {
            this.tone(523, 0.1, 'square', 0.08);
            setTimeout(() => this.tone(659, 0.1, 'square', 0.08), 70);
            setTimeout(() => this.tone(784, 0.18, 'square', 0.09), 140);
        } else {
            this.tone(440, 0.09, 'triangle', 0.07);
            setTimeout(() => this.tone(587, 0.12, 'triangle', 0.07), 60);
        }
    }

    playGameOver(): void {
        this.tone(220, 0.18, 'sawtooth', 0.08);
        setTimeout(() => this.tone(165, 0.28, 'sawtooth', 0.08), 160);
    }
}

export const tetrisSound = new TetrisSound();
